package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestDirecao30(t *testing.T) {
	var calls atomic.Int32
	svc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		q := r.URL.Query()
		if q.Get("sl") != "pt" || q.Get("tl") != "en" {
			t.Error(q)
		}
		fmt.Fprint(w, `["The door is open."]`)
	}))
	defer svc.Close()
	e := newEngine(svc.URL, svc.URL)
	e.cache = openCache(t.TempDir() + "/mem")
	h := apiHandler(e)
	post := func(path, source, target string, fast bool) *httptest.ResponseRecorder {
		body := fmt.Sprintf(`{"texts":["A porta está aberta."],"sourceLanguage":"%s","targetLanguage":"%s","fast":%t}`, source, target, fast)
		r := httptest.NewRequest("POST", "http://127.0.0.1"+path, strings.NewReader(body))
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for _, path := range []string{"/api/translate-stream", "/api/translate-batch"} {
		for _, fast := range []bool{false, true} {
			w := post(path, "pt", "en", fast)
			if w.Code != 200 || !strings.Contains(w.Body.String(), "The door is open.") {
				t.Fatal(w.Body.String())
			}
		}
		if post(path, "es", "en", false).Code != 400 || post(path, "pt", "xx", false).Code != 400 {
			t.Fatal("invalid pair accepted")
		}
	}
	if !strings.Contains(post("/api/translate-batch", "pt", "pt", false).Body.String(), "A porta está aberta.") || calls.Load() != 2 {
		t.Fatal(calls.Load())
	}
}
func TestCooldownAndCancel30(t *testing.T) {
	e := newEngine("", "")
	ctx, cancel := context.WithCancel(context.Background())
	if e.throttle(ctx, "google") != nil {
		t.Fatal("first")
	}
	ch := make(chan error, 1)
	go func() { ch <- e.throttle(ctx, "google") }()
	time.Sleep(20 * time.Millisecond)
	if e.throttle(ctx, "memory") != nil {
		t.Fatal("independent")
	}
	cancel()
	select {
	case err := <-ch:
		if err == nil {
			t.Fatal("cancellation ignored")
		}
	case <-time.After(200 * time.Millisecond):
		t.Fatal("blocked")
	}
	e.markLimit("google", 5*time.Minute)
	if e.throttle(context.Background(), "google") == nil {
		t.Fatal("cooldown ignored")
	}
}
func TestMyMemoryReverse30(t *testing.T) {
	svc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("langpair") != "pt|en" {
			t.Error("wrong language")
		}
		fmt.Fprint(w, `{"responseStatus":200,"responseData":{"translatedText":"Good morning."}}`)
	}))
	defer svc.Close()
	e := newEngine(svc.URL, svc.URL)
	got, err := e.memory(context.Background(), "Bom dia.", reversePair)
	if err != nil || got.Text != "Good morning." {
		t.Fatal(got, err)
	}
}
