package main

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http/httptest"
	"testing"
)

func TestShelfRoundTrip(t *testing.T) {
	t.Setenv("MOSAICO_SHELF", t.TempDir())
	api := apiHandler(newEngine("", ""))
	run := func(method, op, body, mime string, expected int) []byte {
		r := httptest.NewRequest(method, "http://127.0.0.1/api/shelf/"+op, bytes.NewBufferString(body))
		if mime != "no-header" {
			r.Header.Set("X-Nexo-Local", "1")
		}
		r.Header.Set("Content-Type", mime)
		w := httptest.NewRecorder()
		api.ServeHTTP(w, r)
		if w.Code != expected {
			t.Fatalf("%s returned %d %s", op, w.Code, w.Body.String())
		}
		return w.Body.Bytes()
	}
	run("GET", "list", "", "no-header", 403)
	run("GET", "file?id=..%2Ffolder", "", "", 400)
	run("GET", "remove?id=test", "", "", 405)
	var b bytes.Buffer
	form := multipart.NewWriter(&b)
	_ = form.WriteField("meta", `{"name":"Páginas.txt","page":0,"total":3,"mode":"book"}`)
	file, _ := form.CreateFormFile("file", "Livro.txt")
	file.Write([]byte("Teste de leitura."))
	form.Close()
	var item bookmark15
	add := func() {
		if err := json.Unmarshal(run("POST", "add", b.String(), form.FormDataContentType(), 200), &item); err != nil {
			t.Fatal(err)
		}
	}
	add()
	if !shelfKey.MatchString(item.ID) {
		t.Fatal("invalid shelf id")
	}
	suffix := "?id=" + item.ID
	if got := run("GET", "file"+suffix, "", "", 200); string(got) != "Teste de leitura." {
		t.Fatal("book data changed")
	}
	run("POST", "progress"+suffix, `{"page":1,"total":3,"mode":"book"}`, "application/json", 200)
	run("POST", "star"+suffix, `{"star":true}`, "application/json", 200)
	add()
	if !item.Star || item.Page != 1 {
		t.Fatal("duplicate import lost data")
	}
	key := suffix + "&page=v15_2_ltr_0_por_1_0"
	run("POST", "write"+suffix+"&page=..%2Ftest", "{}", "application/json", 400)
	run("POST", "write"+key, `{"text":"Oi"}`, "application/json", 200)
	if got := run("GET", "read"+key, "", "", 200); string(got) != `{"text":"Oi"}` {
		t.Fatal("cache changed")
	}
	run("POST", "remove"+suffix, "{}", "application/json", 200)
	run("GET", "file"+suffix, "", "", 404)
	run("GET", "read"+key, "", "", 404)
	if len(bytes.TrimSpace(run("GET", "list", "", "", 200))) != 2 {
		t.Fatal("item remains")
	}
}
