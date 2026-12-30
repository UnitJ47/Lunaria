package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

func providerGoogle(t *testing.T, status int, count *int) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		*count++
		if r.URL.Path != "/translate_a/t" {
			t.Errorf("google path: %s", r.URL.Path)
		}
		if r.Method != "GET" {
			t.Errorf("google method: %s", r.Method)
		}
		if status != 200 {
			if status == 429 {
				w.Header().Set("Retry-After", "90")
			}
			w.WriteHeader(status)
			return
		}
		texts := r.URL.Query()["q"]
		if len(texts) == 0 {
			t.Error("no q field")
		}
		out := make([]any, len(texts))
		for i, s := range texts {
			out[i] = []any{"PT: " + s, "en"}
		}
		json.NewEncoder(w).Encode(out)
	}))
}
func providerMemory(t *testing.T, status int, count *int) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		*count++
		if status != 200 {
			w.WriteHeader(status)
			return
		}
		q := r.URL.Query().Get("q")
		json.NewEncoder(w).Encode(map[string]any{"responseStatus": 200, "responseData": map[string]any{"translatedText": "PT: " + q}})
	}))
}
func callBatch(t *testing.T, h http.Handler, texts []string) (int, []resultItem) {
	t.Helper()
	data, _ := json.Marshal(translateRequest{Texts: texts, SourceLanguage: "auto"})
	req := httptest.NewRequest("POST", "http://127.0.0.1:4173/api/translate-batch", bytes.NewReader(data))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	var doc struct {
		Results []resultItem `json:"results"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &doc)
	return w.Code, doc.Results
}
func TestHealthAndStatics(t *testing.T) {
	h := apiHandler(newEngine("http://localhost:123/foo", "http://localhost:123/bar"))
	for _, p := range []string{"/", "/app.js", "/engine.js", "/turbo.js", "/accents.js", "/json-support.js", "/encoding-browser.js", "/image-translation.js", "/styles.css", "/api/health"} {
		req := httptest.NewRequest("GET", "http://localhost:4173"+p, nil)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != 200 {
			t.Errorf("%s: %d", p, w.Code)
		}
	}
	req := httptest.NewRequest("GET", "http://127.0.0.1:4173/api/health", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	var data map[string]any
	json.Unmarshal(w.Body.Bytes(), &data)
	if data["ollamaRequired"] != false || data["persistentMemory"] != false || data["version"] != version {
		t.Fatal(data)
	}
}
func TestGoogleBatched(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 200, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	e := newEngine(g.URL+"/translate_a/t", m.URL+"/get")
	texts := []string{"Hello", "Bonjour", "こんにちは", "Estoy bien", "Goodbye", "Thanks"}
	status, res := callBatch(t, apiHandler(e), texts)
	if status != 200 || len(res) != len(texts) || gc != 1 || mc != 0 {
		t.Fatalf("status %d, n=%d, Google=%d, MyMemory=%d", status, len(res), gc, mc)
	}
	for i, r := range res {
		if r.Text != "PT: "+texts[i] {
			t.Errorf("result %d: %+v", i, r)
		}
	}
}
func TestGoogleTurboBatch48Items(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 200, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	texts := make([]string, 48)
	for i := range texts {
		texts[i] = fmt.Sprintf("Phrase %02d", i)
	}
	status, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get")), texts)
	if status != 200 || len(res) != 48 || gc != 1 || mc != 0 {
		t.Fatalf("status %d, n=%d, Google=%d, MyMemory=%d", status, len(res), gc, mc)
	}
	for i, r := range res {
		if r.Text != "PT: "+texts[i] {
			t.Errorf("result %d: %+v", i, r)
		}
	}
}

func TestGoogleEmptyOneItemDoesNotDiscardBatch(t *testing.T) {
	gc, sc, mc := 0, 0, 0
	g := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/translate_a/t":
			gc++
			json.NewEncoder(w).Encode([]any{
				[]any{"PT: Hello", "en"},
				[]any{"", "en"},
				[]any{"PT: Goodbye", "en"},
			})
		case "/translate_a/single":
			sc++
			json.NewEncoder(w).Encode([]any{
				[]any{[]any{"PT: Middle", "Middle", nil, nil, 1}},
				nil,
				"en",
			})
		default:
			t.Errorf("unexpected Google path %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	_, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get")), []string{"Hello", "Middle", "Goodbye"})
	if gc != 1 || sc != 1 || mc != 0 {
		t.Fatalf("Google batch=%d single=%d MyMemory=%d", gc, sc, mc)
	}
	want := []string{"PT: Hello", "PT: Middle", "PT: Goodbye"}
	for i := range want {
		if res[i].Text != want[i] {
			t.Fatalf("result %d: got %+v want %q", i, res[i], want[i])
		}
	}
}

func TestGoogleBatchMalformedRetriesItemsIndividually(t *testing.T) {
	batchCalls, singleCalls := 0, 0
	g := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/translate_a/t" {
			batchCalls++
			fmt.Fprint(w, `[]`)
			return
		}
		if r.URL.Path == "/translate_a/single" {
			singleCalls++
			q := r.URL.Query().Get("q")
			json.NewEncoder(w).Encode([]any{[]any{[]any{"PT: " + q, q, nil, nil, 1}}, nil, "en"})
			return
		}
		http.NotFound(w, r)
	}))
	defer g.Close()
	mc := 0
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	_, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get")), []string{"Alpha", "Beta"})
	if batchCalls != 1 || singleCalls != 2 || mc != 0 {
		t.Fatalf("batch=%d single=%d memory=%d", batchCalls, singleCalls, mc)
	}
	if res[0].Text != "PT: Alpha" || res[1].Text != "PT: Beta" {
		t.Fatalf("unexpected results: %+v", res)
	}
}

func TestMyMemory429StopsFurtherRequestsInSameBatch(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 429, &gc)
	defer g.Close()
	m := providerMemory(t, 429, &mc)
	defer m.Close()
	_, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get")), []string{"A", "B", "C", "D"})
	if gc != 1 || mc != 1 {
		t.Fatalf("expected one call per unavailable provider, got Google=%d MyMemory=%d", gc, mc)
	}
	if len(res) != 4 {
		t.Fatalf("got %d results", len(res))
	}
	for i, r := range res {
		if r.Text != "" || !strings.Contains(r.Error, "limite") && !strings.Contains(r.Error, "429") {
			t.Fatalf("result %d should be explicitly unresolved: %+v", i, r)
		}
	}
}

func Test429MyMemoryFallback(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 429, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	e := newEngine(g.URL+"/translate_a/t", m.URL+"/get")
	_, res := callBatch(t, apiHandler(e), []string{"Hello", "Goodbye"})
	if gc != 1 || mc != 2 || res[0].Text != "PT: Hello" || res[1].Text != "PT: Goodbye" {
		t.Fatalf("google %d memory %d result %+v", gc, mc, res)
	}
	_, res = callBatch(t, apiHandler(e), []string{"Hi"})
	if gc != 1 || mc != 3 || res[0].Text != "PT: Hi" {
		t.Fatalf("no cooldown honored: %d, %d, %+v", gc, mc, res)
	}
}
func TestBoth429NoFakeResult(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 429, &gc)
	defer g.Close()
	m := providerMemory(t, 429, &mc)
	defer m.Close()
	e := newEngine(g.URL+"/translate_a/t", m.URL+"/get")
	_, res := callBatch(t, apiHandler(e), []string{"Hello"})
	if len(res) != 1 || res[0].Text != "" || !strings.Contains(res[0].Error, "429") {
		t.Fatal(res)
	}
}
func TestHTTPFallback503(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 503, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	_, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL)), []string{"Hello"})
	if res[0].Text != "PT: Hello" || mc != 1 {
		t.Fatal(res)
	}
}
func TestNoOllamaOrCheckpointEndpoints(t *testing.T) {
	h := apiHandler(newEngine("http://example", "http://example"))
	for _, path := range []string{"/api/checkpoint", "/api/auto-setup", "/api/local-start", "/api/local-models"} {
		req := httptest.NewRequest("POST", "http://127.0.0.1:4173"+path, nil)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code == 200 {
			t.Fatalf("obsolete endpoint active: %s", path)
		}
	}
}
func TestConcurrentRequestsKeepProviderSpacing(t *testing.T) {
	var mu sync.Mutex
	starts := make([]time.Time, 0, 4)
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		starts = append(starts, time.Now())
		mu.Unlock()
		fmt.Fprint(w, `[]`)
	}))
	defer provider.Close()
	e := newEngine(provider.URL, provider.URL)
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := e.getJSON(context.Background(), provider.URL, "google"); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	mu.Lock()
	got := append([]time.Time(nil), starts...)
	mu.Unlock()
	if len(got) != 4 {
		t.Fatalf("got %d provider requests", len(got))
	}
	sort.Slice(got, func(i, j int) bool { return got[i].Before(got[j]) })
	for i := 1; i < len(got); i++ {
		if gap := got[i].Sub(got[i-1]); gap < 450*time.Millisecond {
			t.Fatalf("provider calls too close together: %s", gap)
		}
	}
}

func TestRateLimitRetryAfter(t *testing.T) {
	e := newEngine("http://example", "http://example")
	if retryAfter("12") != 12*time.Second {
		t.Fatal("wrong Retry-After seconds")
	}
	e.markLimit("google", 3*time.Minute)
	if d := e.cooldown("google"); d < 2*time.Minute {
		t.Fatal(d)
	}
	if d := e.cooldown("memory"); d > 0 {
		t.Fatal(d)
	}
}
func TestGoogleResponseShapes(t *testing.T) {
	for _, tc := range []struct {
		json string
		n    int
		want string
	}{
		{`[["Olá","en"]]`, 1, "Olá"},
		{`["Olá","Tchau"]`, 2, "Olá"},
		{`[["Olá","en"],["Adeus","en"]]`, 2, "Olá"},
	} {
		var x any
		json.Unmarshal([]byte(tc.json), &x)
		r, err := decodeGoogle(x, tc.n)
		if err != nil || r[0] != tc.want {
			t.Errorf("%s => %v, %v", tc.json, r, err)
		}
	}
	for _, bad := range []string{`{}`, `[]`, `[["Olá","en"]]`} {
		var x any
		json.Unmarshal([]byte(bad), &x)
		_, err := decodeGoogle(x, 2)
		if err == nil {
			t.Errorf("accepted mismatched: %s", bad)
		}
	}
}
func TestSanitizeRejectsBrokenOutput(t *testing.T) {
	for _, bad := range []string{"", "  ", `hello \N[1]`, "Ol\rá"} {
		if _, err := cleaned("Hello", bad, "Google"); err == nil {
			t.Errorf("accepted malformed %q", bad)
		}
	}
	if x, err := cleaned("Hello", "Olá", "Google"); err != nil || x.Text != "Olá" {
		t.Fatal(x, err)
	}
}

func TestSanitizePreservesLiteralJapaneseBackslash(t *testing.T) {
	src := `\とは段違いだろう！`
	dst := `\É de outro nível!`
	x, err := cleaned(src, dst, "Google")
	if err != nil {
		t.Fatalf("literal backslash before Japanese text must be allowed: %v", err)
	}
	if x.Text != dst {
		t.Fatalf("literal backslash was not preserved: %q", x.Text)
	}
}

func TestSanitizeRejectsAddedOrChangedEscapeTokens(t *testing.T) {
	cases := []struct{ src, dst string }{
		{"Hello", `\N[1] Olá`},                    // new RPG Maker command
		{`\N[1] Hello`, `\N[2] Olá`},              // changed command argument
		{`\とは段違いだろう！`, "É de outro nível!"},       // dropped literal slash
		{`\とは段違いだろう！`, `\N[1] É de outro nível!`}, // literal slash replaced by command
	}
	for _, tc := range cases {
		if _, err := cleaned(tc.src, tc.dst, "Google"); err == nil {
			t.Errorf("accepted altered backslash/command: src=%q dst=%q", tc.src, tc.dst)
		}
	}
	if x, err := cleaned(`\N[1] Hello`, `\N[1] Olá`, "Google"); err != nil || x.Text != `\N[1] Olá` {
		t.Fatalf("unchanged RPG Maker command should be accepted: %+v, %v", x, err)
	}
}
func TestValidateInputAndHost(t *testing.T) {
	h := apiHandler(newEngine("http://example", "http://example"))
	bodies := []string{`{no}`, `{"texts":[]}`, `{"texts":[""]}`, `{"texts":["Hello"],"sourceLanguage":"invalid"}`, `{"texts":["` + strings.Repeat("a", 501) + `"]}`}
	for _, b := range bodies {
		req := httptest.NewRequest("POST", "http://127.0.0.1:4173/api/translate-batch", strings.NewReader(b))
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != 400 {
			t.Errorf("accepted %s: %d", b[:min(20, len(b))], w.Code)
		}
	}
	// The turbo endpoint accepts up to 48 short phrases, but rejects 49.
	tooMany := make([]string, 49)
	for i := range tooMany {
		tooMany[i] = "x"
	}
	body, _ := json.Marshal(translateRequest{Texts: tooMany, SourceLanguage: "en"})
	reqTurbo := httptest.NewRequest("POST", "http://127.0.0.1:4173/api/translate-batch", bytes.NewReader(body))
	wTurbo := httptest.NewRecorder()
	h.ServeHTTP(wTurbo, reqTurbo)
	if wTurbo.Code != 400 {
		t.Fatalf("accepted 49 phrases: %d", wTurbo.Code)
	}
	req := httptest.NewRequest("GET", "http://evil.example/", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != 403 {
		t.Fatal(w.Code)
	}
	req = httptest.NewRequest("POST", "http://127.0.0.1:4173/api/translate-batch", strings.NewReader(`{"texts":["Hello"]}`))
	req.Header.Set("Origin", "https://evil.com")
	w = httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != 403 {
		t.Fatal(w.Code)
	}
}
func TestPortugueseSourceWithoutNetwork(t *testing.T) {
	e := newEngine("http://unreachable", "http://unreachable")
	res := e.translate(context.Background(), []string{"Bom dia", "Olá"}, "pt")
	if len(res) != 2 || res[0].Text != "Bom dia" || res[1].Service != "Original" {
		t.Fatal(res)
	}
}
func TestPortSelection(t *testing.T) {
	l1, err := listen()
	if err != nil {
		t.Fatal(err)
	}
	defer l1.Close()
	l2, err := listen()
	if err != nil {
		t.Fatal(err)
	}
	defer l2.Close()
	if l1.Addr().String() == l2.Addr().String() {
		t.Fatal("port collision")
	}
}
func TestBatchWith16Languages(t *testing.T) {
	languages := []string{"Hello", "Bonjour", "Hola", "こんにちは", "안녕하세요", "你好", "Здравствуйте", "مرحبا", "Hallo", "Ciao", "Obrigado", "Sawadee", "Dia dhuit", "Sveiki", "Selamat pagi", "Merhaba"}
	gc, mc := 0, 0
	g := providerGoogle(t, 200, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	_, res := callBatch(t, apiHandler(newEngine(g.URL+"/translate_a/t", m.URL)), languages)
	if len(res) != 16 || gc != 1 || mc != 0 {
		t.Fatal(len(res), gc, mc)
	}
	for i, r := range res {
		if r.Text != "PT: "+languages[i] {
			t.Errorf("line %d mismatch", i)
		}
	}
}

func TestTranslateStreamEmitsIndexedResults(t *testing.T) {
	gc, mc := 0, 0
	g := providerGoogle(t, 200, &gc)
	defer g.Close()
	m := providerMemory(t, 200, &mc)
	defer m.Close()
	h := apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get"))
	payload, _ := json.Marshal(translateRequest{Texts: []string{"Tea Gift Voucher", "A second description"}, SourceLanguage: "auto"})
	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:4173/api/translate-stream", bytes.NewReader(payload))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	lines := strings.Split(strings.TrimSpace(w.Body.String()), "\n")
	if len(lines) != 5 {
		t.Fatalf("want 2 phases + 2 results + done, got %d lines: %s", len(lines), w.Body.String())
	}
	var phase, phase2, first, second, done map[string]any
	for i, target := range []*map[string]any{&phase, &phase2, &first, &second, &done} {
		if err := json.Unmarshal([]byte(lines[i]), target); err != nil {
			t.Fatalf("line %d invalid JSON: %v", i, err)
		}
	}
	if phase["type"] != "phase" || phase2["type"] != "phase" || first["type"] != "result" || second["type"] != "result" || done["type"] != "done" {
		t.Fatalf("unexpected stream event sequence: %v %v %v %v %v", phase["type"], phase2["type"], first["type"], second["type"], done["type"])
	}
	if first["index"] != float64(0) || second["index"] != float64(1) || gc != 1 || mc != 0 {
		t.Fatalf("unexpected indexed results / provider calls: first=%v second=%v Google=%d MyMemory=%d", first["index"], second["index"], gc, mc)
	}
}

func TestTurboFastRouteNeverUsesIndividualFallback(t *testing.T) {
	for _, status := range []int{200, 429} {
		t.Run(fmt.Sprint(status), func(t *testing.T) {
			gc, mc := 0, 0
			g := providerGoogle(t, status, &gc)
			defer g.Close()
			m := providerMemory(t, 200, &mc)
			defer m.Close()
			h := apiHandler(newEngine(g.URL+"/translate_a/t", m.URL+"/get"))
			data, _ := json.Marshal(translateRequest{Texts: []string{"Hello friend", "The house is nice"}, SourceLanguage: "en", Fast: true})
			w := httptest.NewRecorder()
			h.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "http://127.0.0.1:4173/api/translate-stream", bytes.NewReader(data)))
			if w.Code != 200 || gc != 1 || mc != 0 {
				t.Fatalf("fast route: code=%d Google=%d MyMemory=%d", w.Code, gc, mc)
			}
			lines := strings.Split(strings.TrimSpace(w.Body.String()), "\n")
			if len(lines) != 4 {
				t.Fatalf("unexpected events: %s", w.Body.String())
			}
			for i := 0; i < 2; i++ {
				var event translationEvent
				if err := json.Unmarshal([]byte(lines[i+1]), &event); err != nil || event.Index != i || event.Result == nil {
					t.Fatalf("result %d: %v", i, err)
				}
				if (event.Result.Error != "") != (status != 200) {
					t.Fatalf("unexpected result: %+v", event.Result)
				}
			}
		})
	}
}

func TestWrapNormalization(t *testing.T) {
	x, err := cleaned("Hello traveler", "Olá,\r\n viajante", "Google")
	if err != nil || x.Text != "Olá, viajante" {
		t.Fatal(x, err)
	}
	if _, err := cleaned("Hello", "Olá\n\\N[1]", "Google"); err == nil {
		t.Fatal("introduced command accepted")
	}
}
