package main

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

//go:embed soundtrack32.json
var musicCatalog32 []byte
var trackFiles32 = func() map[string]string {
	var tracks []struct{ ID, File string }
	if err := json.Unmarshal(musicCatalog32, &tracks); err != nil {
		panic(err)
	}
	out := make(map[string]string, len(tracks))
	for _, t := range tracks {
		if !strings.ContainsAny(t.File, "/\\") && strings.HasSuffix(t.File, ".mp3") {
			out[t.ID] = t.File
		}
	}
	return out
}()
var byteRange32 = regexp.MustCompile(`^bytes=([0-9]{1,14}-[0-9]{0,14}|-[0-9]{1,14})$`)
var radio32 = &http.Client{Timeout: 25 * time.Minute, Transport: &http.Transport{Proxy: http.ProxyFromEnvironment, MaxIdleConnsPerHost: 2, MaxConnsPerHost: 5, IdleConnTimeout: 60 * time.Second, TLSHandshakeTimeout: 10 * time.Second, ResponseHeaderTimeout: 15 * time.Second}, CheckRedirect: func(req *http.Request, via []*http.Request) error {
	host := req.URL.Hostname()
	if req.URL.Scheme != "https" || (host != "incompetech.com" && !strings.HasSuffix(host, ".incompetech.com")) || len(via) > 3 {
		return http.ErrUseLastResponse
	}
	return nil
}}

func music32(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" && r.Method != "HEAD" {
		http.Error(w, "Método inválido", 405)
		return
	}
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		http.Error(w, "Origem inválida", 403)
		return
	}
	key := strings.TrimPrefix(r.URL.Path, "/api/music32/")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	if key == "catalog" {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "private, max-age=3600")
		http.ServeContent(w, r, "catalog.json", time.Time{}, bytes.NewReader(musicCatalog32))
		return
	}
	f, ok := trackFiles32[key]
	if !ok {
		http.NotFound(w, r)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), r.Method, "https://incompetech.com/music/royalty-free/mp3-royaltyfree/"+url.PathEscape(f), nil)
	if err != nil {
		http.Error(w, "Faixa inválida", 400)
		return
	}
	if part := r.Header.Get("Range"); part != "" {
		if !byteRange32.MatchString(part) {
			http.Error(w, "Intervalo inválido", 416)
			return
		}
		req.Header.Set("Range", part)
	}
	req.Header.Set("Accept", "audio/mpeg, application/octet-stream")
	req.Header.Set("User-Agent", "Lunaria/33 Soundtrack")
	resp, err := radio32.Do(req)
	if err != nil {
		http.Error(w, "Faixa indisponível", 502)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 && resp.StatusCode != 206 || strings.Contains(resp.Header.Get("Content-Type"), "text/") {
		http.Error(w, "Faixa indisponível", 502)
		return
	}
	for _, key := range []string{"Content-Length", "Content-Range", "Accept-Ranges", "Last-Modified", "ETag"} {
		if v := resp.Header.Get(key); v != "" {
			w.Header().Set(key, v)
		}
	}
	w.Header().Set("Content-Type", "audio/mpeg")
	w.Header().Set("Cache-Control", "private, max-age=86400")
	w.WriteHeader(resp.StatusCode)
	if r.Method == "GET" {
		_, _ = io.Copy(w, resp.Body)
	}
}
