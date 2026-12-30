package main

import (
	"guardatexto/internal/pack"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"os"
	"path"
	"strconv"
	"strings"
)

func staticFiles() http.Handler {
	exe, e := os.Executable()
	if e != nil {
		panic(e)
	}
	if strings.HasSuffix(exe, ".test") || strings.HasSuffix(exe, ".test.exe") {
		exe = "bundle.pack"
	}
	file, e := os.Open(exe)
	if e != nil {
		panic(e)
	}
	st, e := file.Stat()
	if e != nil {
		panic(e)
	}
	arc, e := pack.Open(file, st.Size())
	if e != nil {
		file.Close()
		panic(e)
	}
	return serveAssets(arc)
}
func serveAssets(arc *pack.Files) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" && r.Method != "HEAD" {
			http.Error(w, "Método inválido", 405)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "" {
			name = "index.html"
		}
		a := arc.Items[name]
		if !fs.ValidPath(name) || a == nil {
			http.NotFound(w, r)
			return
		}
		ext := path.Ext(name)
		typ := mime.TypeByExtension(ext)
		switch ext {
		case ".js", ".mjs":
			typ = "text/javascript; charset=utf-8"
		case ".svg":
			typ = "image/svg+xml"
		case ".ttf":
			typ = "font/ttf"
		case ".wasm":
			typ = "application/wasm"
		case ".html":
			typ = "text/html; charset=utf-8"
		case ".gz":
			typ = "application/gzip"
		}
		if typ == "" {
			typ = "application/octet-stream"
		}
		h := w.Header()
		tag := "\"" + a.SHA + "\""
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Cross-Origin-Embedder-Policy", "credentialless")
		h.Set("ETag", tag)
		h.Set("Cache-Control", "no-cache")
		h.Set("X-Content-Type-Options", "nosniff")
		if r.Header.Get("If-None-Match") == tag {
			w.WriteHeader(304)
			return
		}
		h.Set("Content-Type", typ)
		h.Set("Content-Length", strconv.FormatInt(a.Size, 10))
		if r.Method == "HEAD" {
			return
		}
		if e := arc.Stream(r.Context(), w, a); e != nil && r.Context().Err() == nil {
			log.Printf("Erro ao carregar %s: %v", name, e)
			panic(http.ErrAbortHandler)
		}
	})
}
