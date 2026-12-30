package main

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCatalog32(t *testing.T) {
	w := httptest.NewRecorder()
	music32(w, httptest.NewRequest("GET", "/api/music32/catalog", nil))
	var items []struct {
		ID, File, Title string
		Sec             int
	}
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &items) != nil || len(items) <= 300 || len(items) != len(trackFiles32) {
		t.Fatalf("catálogo %d", len(items))
	}
	files := map[string]bool{}
	for _, song := range items {
		if files[song.File] || song.ID == "" || song.Title == "" || song.Sec <= 0 || strings.ContainsAny(song.File, "/\\") || trackFiles32[song.ID] != song.File {
			t.Fatalf("registro %q", song.ID)
		}
		files[song.File] = true
	}
}
func TestGuard32(t *testing.T) {
	var id string
	for name := range trackFiles32 {
		id = name
		break
	}
	for _, q := range []struct {
		method, key, origin, part string
		code                      int
	}{
		{"GET", "inexistente", "", "", 404}, {"POST", "catalog", "", "", 405}, {"GET", "catalog", "cross-site", "", 403}, {"GET", id, "", "bytes=6-9,1-3", 416}, {"HEAD", id, "", "abc", 416}} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(q.method, "/api/music32/"+q.key, nil)
		r.Header.Set("Sec-Fetch-Site", q.origin)
		r.Header.Set("Range", q.part)
		music32(w, r)
		if w.Code != q.code {
			t.Fatalf("esperado %d, obtido %d", q.code, w.Code)
		}
	}
}
