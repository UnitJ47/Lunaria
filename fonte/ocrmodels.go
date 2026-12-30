package main

import (
	"compress/gzip"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

var ocrModelsLock sync.Mutex
var extraOCR = map[string]bool{"fra": true, "deu": true, "ita": true, "kor": true, "ara": true, "hin": true, "nld": true, "tha": true, "vie": true, "tur": true, "pol": true, "ukr": true, "ces": true, "ell": true, "heb": true, "ind": true, "ben": true, "swe": true, "dan": true, "fin": true, "nor": true, "ron": true, "hun": true, "fas": true, "urd": true}

func ocrAssets(fallback http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/ocr/")
		code := strings.TrimSuffix(name, ".traineddata.gz")
		if !strings.HasSuffix(name, ".traineddata.gz") || !extraOCR[code] {
			fallback.ServeHTTP(w, r)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			http.Error(w, "Método inválido", 405)
			return
		}
		root, e := nativeRoot()
		if e != nil {
			http.Error(w, e.Error(), 500)
			return
		}
		dir := filepath.Join(root, "ocr")
		if e = os.MkdirAll(dir, 0700); e != nil {
			http.Error(w, e.Error(), 500)
			return
		}
		dest := filepath.Join(dir, name)
		ocrModelsLock.Lock()
		defer ocrModelsLock.Unlock()
		if _, e = os.Stat(dest); e != nil {
			raw := filepath.Join(dir, code+".traineddata")
			if e = fetchNative(r.Context(), fmt.Sprintf("https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/%s.traineddata", code), raw); e != nil {
				http.Error(w, e.Error(), 502)
				return
			}
			src, e := os.Open(raw)
			if e != nil {
				http.Error(w, e.Error(), 500)
				return
			}
			defer src.Close()
			out, e := os.Create(dest + ".tmp")
			if e != nil {
				http.Error(w, e.Error(), 500)
				return
			}
			gz := gzip.NewWriter(out)
			_, e = io.Copy(gz, src)
			e2 := gz.Close()
			e3 := out.Close()
			src.Close()
			os.Remove(raw)
			if e != nil || e2 != nil || e3 != nil {
				http.Error(w, "Falha ao salvar OCR", 500)
				return
			}
			if e = os.Rename(dest+".tmp", dest); e != nil {
				http.Error(w, e.Error(), 500)
				return
			}
		}
		w.Header().Set("Content-Type", "application/gzip")
		http.ServeFile(w, r, dest)
	})
}
