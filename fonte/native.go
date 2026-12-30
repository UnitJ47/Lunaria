package main

import (
	"archive/zip"
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed native/documents.py
var nativeScript []byte
var docID = regexp.MustCompile(`^[a-f0-9-]{36}$`)
var nativeSetup sync.Mutex
var documentLocks sync.Map

func lockDocument(id string) func() {
	v, _ := documentLocks.LoadOrStore(id, &sync.Mutex{})
	m := v.(*sync.Mutex)
	m.Lock()
	return m.Unlock
}
func nativeRoot() (string, error) {
	p, e := os.UserCacheDir()
	if e != nil {
		return "", e
	}
	p = filepath.Join(p, "NexoLingua", "studio-5")
	e = os.MkdirAll(p, 0700)
	return p, e
}
func configuredPython(root string) string { return os.Getenv("NEXO_PYTHON") }
func pythonPath(root string) string {
	if p := configuredPython(root); p != "" {
		return p
	}
	if runtime.GOOS != "windows" {
		return "python3"
	}
	return filepath.Join(root, "python", "python.exe")
}
func nativeCommand(ctx context.Context, root string, args ...string) *exec.Cmd {
	c := exec.CommandContext(ctx, pythonPath(root), args...)
	c.Dir = root
	c.Env = append(os.Environ(), "PYTHONUTF8=1", "PYTHONIOENCODING=utf-8", "PIP_DISABLE_PIP_VERSION_CHECK=1", "PYTHONUNBUFFERED=1")
	hideChild(c)
	return c
}
func fetchNative(ctx context.Context, url, dest string) error {
	c := &http.Client{Timeout: 10 * time.Minute}
	r, e := http.NewRequestWithContext(ctx, "GET", url, nil)
	if e != nil {
		return e
	}
	res, e := c.Do(r)
	if e != nil {
		return e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("download HTTP %d", res.StatusCode)
	}
	f, e := os.Create(dest + ".tmp")
	if e != nil {
		return e
	}
	n, e := io.Copy(f, io.LimitReader(res.Body, 512<<20))
	f.Close()
	if e != nil || n >= 512<<20 {
		os.Remove(dest + ".tmp")
		return fmt.Errorf("download incompleto")
	}
	return os.Rename(dest+".tmp", dest)
}
func ensureNative(ctx context.Context, root, feature string) error {
	nativeSetup.Lock()
	defer nativeSetup.Unlock()
	if ctx.Err() != nil {
		return ctx.Err()
	}
	script := filepath.Join(root, "documents.py")
	if old, _ := os.ReadFile(script); !bytes.Equal(old, nativeScript) {
		if e := os.WriteFile(script+".tmp", nativeScript, 0600); e != nil {
			return e
		}
		if e := os.Rename(script+".tmp", script); e != nil {
			return e
		}
	}
	check := "import pymupdf,lxml.etree"
	packages := []string{"pymupdf==1.26.5", "lxml==5.4.0"}
	if nativeCommand(ctx, root, "-c", check).Run() == nil {
		return nil
	}
	if runtime.GOOS != "windows" || configuredPython(root) != "" {
		return fmt.Errorf("Instale no Python selecionado: %s", strings.Join(packages, " "))
	}
	pyDir := filepath.Join(root, "python")
	py := pythonPath(root)
	if _, e := os.Stat(py); e != nil {
		if e = os.MkdirAll(pyDir, 0700); e != nil {
			return e
		}
		archive := filepath.Join(root, "python.zip")
		if e = fetchNative(ctx, "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip", archive); e != nil {
			return e
		}
		z, e := zip.OpenReader(archive)
		if e != nil {
			return e
		}
		for _, f := range z.File {
			if f.Name != filepath.Base(f.Name) || f.FileInfo().IsDir() {
				continue
			}
			r, e := f.Open()
			if e != nil {
				z.Close()
				return e
			}
			out, e := os.Create(filepath.Join(pyDir, f.Name))
			if e == nil {
				_, e = io.Copy(out, r)
				out.Close()
			}
			r.Close()
			if e != nil {
				z.Close()
				return e
			}
		}
		z.Close()
		os.Remove(archive)
	}
	// Embedded Python has no site-packages by default. Enable the private folder only.
	if e := os.WriteFile(filepath.Join(pyDir, "python312._pth"), []byte("python312.zip\n.\nLib\\site-packages\nimport site\n"), 0600); e != nil {
		return e
	}
	if nativeCommand(ctx, root, "-m", "pip", "--version").Run() != nil {
		gp := filepath.Join(root, "get-pip.py")
		if e := fetchNative(ctx, "https://bootstrap.pypa.io/get-pip.py", gp); e != nil {
			return e
		}
		if out, e := nativeCommand(ctx, root, gp, "--no-warn-script-location").CombinedOutput(); e != nil {
			return fmt.Errorf("pip: %s", tailNative(out))
		}
	}
	args := append([]string{"-m", "pip", "install", "--only-binary=:all:", "--timeout", "30", "--retries", "2", "--no-warn-script-location", "--index-url", "https://pypi.org/simple"}, packages...)
	if out, e := nativeCommand(ctx, root, args...).CombinedOutput(); e != nil {
		return fmt.Errorf("Instalação: %s", tailNative(out))
	}
	if out, e := nativeCommand(ctx, root, "-c", check).CombinedOutput(); e != nil {
		return fmt.Errorf("Motor: %s", tailNative(out))
	}
	return nil
}
func tailNative(b []byte) string {
	if len(b) > 1000 {
		b = b[len(b)-1000:]
	}
	return strings.TrimSpace(string(b))
}
func invokeNative(ctx context.Context, root string, body []byte, args ...string) ([]byte, error) {
	c := nativeCommand(ctx, root, append([]string{filepath.Join(root, "documents.py")}, args...)...)
	if body != nil {
		c.Stdin = bytes.NewReader(body)
	}
	var stderr bytes.Buffer
	c.Stderr = &stderr
	out, e := c.Output()
	if e != nil {
		var v map[string]string
		if json.Unmarshal(out, &v) == nil && v["error"] != "" {
			return nil, fmt.Errorf("%s", v["error"])
		}
		return nil, fmt.Errorf("Motor local: %s %s", e, tailNative(stderr.Bytes()))
	}
	return out, nil
}
func nativeAPI(w http.ResponseWriter, r *http.Request) {
	fail := func(status int, e error) { reply(w, status, map[string]string{"error": e.Error()}) }
	root, e := nativeRoot()
	if e != nil {
		fail(500, e)
		return
	}
	// Require same-origin JS for all native requests, including GET of local documents.
	if r.Header.Get("X-Nexo-Local") != "1" {
		fail(403, fmt.Errorf("Requisição local inválida"))
		return
	}
	op := strings.TrimPrefix(r.URL.Path, "/api/studio/")
	q := r.URL.Query()
	ctx := r.Context()
	if op == "setup" && r.Method == "POST" {
		if q.Get("feature") != "docs" {
			fail(400, fmt.Errorf("Recurso inválido"))
			return
		}
		setupCtx, cancel := context.WithTimeout(ctx, 45*time.Minute)
		defer cancel()
		if e = ensureNative(setupCtx, root, "docs"); e != nil {
			fail(500, e)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	if op == "speech" || op == "voice-ready" || op == "voice-progress" {
		fail(410, fmt.Errorf("Narração movida para o navegador"))
		return
	}
	id := q.Get("id")
	if !docID.MatchString(id) {
		fail(400, fmt.Errorf("Identificador inválido"))
		return
	}
	d := filepath.Join(root, "jobs", id)
	if op == "render-progress" && r.Method == "GET" {
		w.Header().Set("Content-Type", "application/json")
		http.ServeFile(w, r, filepath.Join(d, "render-progress.json"))
		return
	}
	unlock := lockDocument(id)
	defer unlock()
	if op == "delete" && r.Method == "POST" {
		if e = os.RemoveAll(d); e != nil {
			fail(500, e)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	if op == "upload" && r.Method == "POST" {
		kind := q.Get("kind")
		if kind != "pdf" && kind != "docx" && kind != "xlsx" && kind != "txt" {
			fail(400, fmt.Errorf("Formato inválido"))
			return
		}
		if e = os.MkdirAll(d, 0700); e != nil {
			fail(500, e)
			return
		}
		if _, e = os.Stat(filepath.Join(d, "meta.json")); e != nil {
			f, e := os.Create(filepath.Join(d, "original.tmp"))
			if e != nil {
				fail(500, e)
				return
			}
			_, e = io.Copy(f, http.MaxBytesReader(w, r.Body, 512<<20))
			f.Close()
			if e != nil {
				os.Remove(f.Name())
				fail(413, e)
				return
			}
			if e = os.Rename(f.Name(), filepath.Join(d, "original")); e != nil {
				fail(500, e)
				return
			}
		}
		out, e := invokeNative(ctx, root, nil, "init", d, kind)
		if e != nil {
			fail(400, e)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(out)
		return
	}
	if _, e = os.Stat(filepath.Join(d, "meta.json")); e != nil {
		fail(404, fmt.Errorf("Documento não encontrado"))
		return
	}
	if op == "meta" && r.Method == "GET" {
		w.Header().Set("Content-Type", "application/json")
		http.ServeFile(w, r, filepath.Join(d, "meta.json"))
		return
	}
	if op == "download" && r.Method == "GET" {
		var m struct{ Kind string }
		b, _ := os.ReadFile(filepath.Join(d, "meta.json"))
		if json.Unmarshal(b, &m) != nil || !regexp.MustCompile(`^(pdf|docx|xlsx|txt)$`).MatchString(m.Kind) {
			fail(500, fmt.Errorf("Formato inválido"))
			return
		}
		http.ServeFile(w, r, filepath.Join(d, "output."+m.Kind))
		return
	}
	if op == "warnings" && r.Method == "GET" {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		http.ServeFile(w, r, filepath.Join(d, "warnings.txt"))
		return
	}
	index, e := strconv.Atoi(q.Get("index"))
	if q.Get("index") == "" {
		index = 0
		e = nil
	}
	if e != nil || index < 0 || index > 10000000 {
		fail(400, fmt.Errorf("Índice inválido"))
		return
	}
	var b []byte
	args := []string{op, d, strconv.Itoa(index)}
	switch op {
	case "apply", "apply-window":
		if r.Method != "POST" {
			fail(405, fmt.Errorf("Método inválido"))
			return
		}
		b, e = io.ReadAll(http.MaxBytesReader(w, r.Body, 32<<20))
		if e != nil {
			fail(400, e)
			return
		}
	case "finish":
		if r.Method != "POST" {
			fail(405, fmt.Errorf("Método inválido"))
			return
		}
	case "plan", "plan-window", "image", "read":
		if r.Method != "GET" {
			fail(405, fmt.Errorf("Método inválido"))
			return
		}
		if (op == "read" || op == "image") && q.Get("translated") == "1" {
			args = append(args, "translated")
		}
	default:
		fail(404, fmt.Errorf("Operação inválida"))
		return
	}
	out, e := invokeNative(ctx, root, b, args...)
	if e != nil {
		fail(500, e)
		return
	}
	if op == "image" {
		p := filepath.Join(d, fmt.Sprintf("page-%d.png", index))
		defer os.Remove(p)
		w.Header().Set("Content-Type", "image/png")
		http.ServeFile(w, r, p)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(out)
}
