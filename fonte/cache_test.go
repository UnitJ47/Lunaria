package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestNexoPersistentCache(t *testing.T) {
	p := filepath.Join(t.TempDir(), "cache.jsonl")
	c := openCache(p)
	c.put("en\x00Hello", resultItem{Text: "Olá", Quality: "traduzido", Service: "test"})
	c.put("en\x00bad", resultItem{Error: "failed"})
	e := newEngine("http://invalid", "http://invalid")
	e.cache = openCache(p)
	r := e.translate(context.Background(), []string{"Hello", "Hello"}, "en")
	if r[0].Text != "Olá" || r[1].Text != "Olá" {
		t.Fatal(r)
	}
	if _, ok := e.cache.get("en\x00bad"); ok {
		t.Fatal("cached error")
	}
}
func TestNexoLocalProvider(t *testing.T) {
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/translate" {
			t.Fatal(r.URL.Path)
		}
		w.Write([]byte(`{"translatedText":["Olá"]}`))
	}))
	defer s.Close()
	e := newEngine("http://invalid", "http://invalid")
	e.localURL = s.URL
	got := e.translate(context.Background(), []string{"Hello"}, "en")
	if got[0].Text != "Olá" || got[0].Service != "Motor local" {
		t.Fatal(got)
	}
}
