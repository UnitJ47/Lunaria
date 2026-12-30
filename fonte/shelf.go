package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

type bookmark15 struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Cover   string `json:"cover"`
	Page    int    `json:"page"`
	Total   int    `json:"total"`
	Mode    string `json:"mode"`
	Reverse bool   `json:"reverse"`
	Lang    string `json:"lang"`
	Star    bool   `json:"star"`
	Time    int64  `json:"time"`
}

var shelfLock sync.Mutex
var shelfKey = regexp.MustCompile("^[a-f0-9]{64}$")
var shelfExt = regexp.MustCompile("(?i)[.](pdf|cbz|txt|docx|xlsx)$")
var pageKey = regexp.MustCompile("^[a-z0-9_-]{1,64}$")

func shelfRoot() (string, error) {
	root := os.Getenv("MOSAICO_SHELF")
	if root == "" {
		d, err := os.UserConfigDir()
		if err != nil {
			return "", err
		}
		root = filepath.Join(d, "MosaicoStudio", "Estante")
	}
	return root, os.MkdirAll(root, 0700)
}
func readShelf(root, id string) (b bookmark15, ok bool) {
	if !shelfKey.MatchString(id) {
		return
	}
	raw, err := os.ReadFile(filepath.Join(root, id+".json"))
	if err != nil || json.Unmarshal(raw, &b) != nil || b.ID != id {
		return
	}
	_, err = os.Stat(filepath.Join(root, id+".book"))
	return b, err == nil
}
func saveShelfData(path string, data []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".save-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
func shelfHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	fail := func(code int, s string) { http.Error(w, s, code) }
	if r.Header.Get("X-Nexo-Local") != "1" {
		fail(403, "Acesso local necessário.")
		return
	}
	op := strings.TrimPrefix(r.URL.Path, "/api/shelf/")
	fetch := op == "list" || op == "file" || op == "read"
	if (fetch && r.Method != "GET") || (!fetch && r.Method != "POST") {
		fail(405, "Método inválido.")
		return
	}
	root, err := shelfRoot()
	if err != nil {
		fail(500, "Não foi possível abrir a estante.")
		return
	}
	id := r.URL.Query().Get("id")
	var b bookmark15
	var temp string
	if op == "add" {
		r.Body = http.MaxBytesReader(w, r.Body, 2<<30)
		mr, e := r.MultipartReader()
		if e != nil {
			fail(400, "Faltam os dados do livro.")
			return
		}
		meta, e := mr.NextPart()
		if e != nil || meta.FormName() != "meta" || json.NewDecoder(io.LimitReader(meta, 256<<10)).Decode(&b) != nil || len(b.Name) > 1024 || !shelfExt.MatchString(b.Name) || strings.ContainsAny(b.Name, "/\\\r\n\x00") || (b.Cover != "" && !strings.HasPrefix(b.Cover, "data:image/jpeg;base64,")) {
			fail(400, "Ficha do livro inválida.")
			return
		}
		part, e := mr.NextPart()
		if e != nil || part.FormName() != "file" {
			fail(400, "Arquivo ausente.")
			return
		}
		f, e := os.CreateTemp(root, ".book-*")
		if e != nil {
			fail(500, "Não foi possível gravar a cópia.")
			return
		}
		temp = f.Name()
		defer os.Remove(temp)
		hash := sha256.New()
		n, e := io.Copy(io.MultiWriter(f, hash), part)
		closed := f.Close()
		if e != nil || closed != nil || n == 0 {
			fail(400, "Falha ao copiar o livro. Verifique o arquivo e o espaço disponível.")
			return
		}
		id = hex.EncodeToString(hash.Sum(nil))
		b.ID = id
	}
	shelfLock.Lock()
	defer shelfLock.Unlock()
	if op == "list" {
		files, e := os.ReadDir(root)
		if e != nil {
			fail(500, "Não foi possível listar os livros.")
			return
		}
		items := []bookmark15{}
		for _, f := range files {
			if strings.HasSuffix(f.Name(), ".json") {
				if item, ok := readShelf(root, strings.TrimSuffix(f.Name(), ".json")); ok {
					items = append(items, item)
				}
			}
		}
		reply(w, 200, items)
		return
	}
	if !shelfKey.MatchString(id) {
		fail(400, "Identificador inválido.")
		return
	}
	old, exists := readShelf(root, id)
	if !exists && op != "add" {
		fail(404, "Título ausente da estante.")
		return
	}
	base := filepath.Join(root, id)
	switch op {
	case "file":
		f, e := os.Open(base + ".book")
		if e != nil {
			fail(404, "Cópia não encontrada.")
			return
		}
		defer f.Close()
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", "attachment")
		http.ServeContent(w, r, "livro", time.Time{}, f)
		return
	case "remove":
		if os.Remove(base+".book") != nil {
			fail(500, "Feche o arquivo e tente novamente.")
			return
		}
		os.Remove(base + ".json")
		os.RemoveAll(base + ".pages")
		reply(w, 200, true)
		return
	case "read", "write":
		key := r.URL.Query().Get("page")
		if !pageKey.MatchString(key) {
			fail(400, "Página inválida.")
			return
		}
		path := filepath.Join(base+".pages", key+".json")
		if op == "read" {
			data, e := os.ReadFile(path)
			if e != nil {
				reply(w, 200, nil)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			w.Write(data)
			return
		}
		data, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 4<<20))
		if e != nil || !json.Valid(data) || os.MkdirAll(base+".pages", 0700) != nil || saveShelfData(path, data) != nil {
			fail(400, "Falha ao gravar a página.")
			return
		}
		reply(w, 200, true)
		return
	case "add":
		if exists {
			reply(w, 200, old)
			return
		}
		if os.Rename(temp, base+".book") != nil {
			fail(500, "Não foi possível guardar este livro.")
			return
		}
	case "progress", "star":
		var change bookmark15
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&change) != nil {
			fail(400, "Dados inválidos.")
			return
		}
		b = old
		if op == "star" {
			b.Star = change.Star
		} else {
			b.Page = change.Page
			b.Total = change.Total
			b.Mode = change.Mode
			b.Lang = change.Lang
			b.Reverse = change.Reverse
		}
	default:
		fail(404, "Ação desconhecida.")
		return
	}
	if b.Mode != "ltr" && b.Mode != "rtl" {
		b.Mode = "book"
	}
	if b.Page < 0 || b.Page >= b.Total {
		b.Page = 0
	}
	if op != "star" {
		b.Time = time.Now().UnixMilli()
	}
	data, _ := json.Marshal(b)
	if saveShelfData(base+".json", data) != nil {
		if op == "add" {
			os.Remove(base + ".book")
		}
		fail(500, "A estante não pôde ser atualizada.")
		return
	}
	reply(w, 200, b)
}
