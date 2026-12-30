package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
)

// Optional user-installed LibreTranslate-compatible loopback server; no setup subprocess.
func (e *engine) local(ctx context.Context, texts []string, lang string) ([]resultItem, error) {
	u, err := url.Parse(e.localURL)
	if err != nil || u.Scheme != "http" || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") {
		return nil, fmt.Errorf("motor local inválido")
	}
	u.Path = strings.TrimRight(u.Path, "/") + "/translate"
	source, target := pair(lang)
	data, _ := json.Marshal(map[string]any{"q": texts, "source": source, "target": target, "format": "text"})
	r, err := http.NewRequestWithContext(ctx, "POST", u.String(), bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	r.Header.Set("Content-Type", "application/json")
	resp, err := e.client.Do(r)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("local HTTP %d", resp.StatusCode)
	}
	var v struct {
		TranslatedText []string `json:"translatedText"`
	}
	if err = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&v); err != nil || len(v.TranslatedText) != len(texts) {
		return nil, fmt.Errorf("resposta local inválida")
	}
	out := make([]resultItem, len(texts))
	for i, t := range texts {
		out[i], err = cleaned(t, v.TranslatedText[i], "Motor local")
		if err != nil {
			return nil, err
		}
	}
	return out, nil
}
