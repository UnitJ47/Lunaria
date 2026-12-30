package main

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type cacheRecord struct {
	Key  string     `json:"key"`
	Item resultItem `json:"item"`
}
type translationCache struct {
	mu    sync.Mutex
	items map[string]resultItem
	path  string
	size  int64
}

const cacheLimit = 32 << 20

func openCache(path string) *translationCache {
	c := &translationCache{items: make(map[string]resultItem), path: path}
	if f, err := os.Open(path); err == nil {
		defer f.Close()
		if st, e := f.Stat(); e == nil {
			c.size = st.Size()
		}
		sc := bufio.NewScanner(f)
		sc.Buffer(make([]byte, 4096), 65536)
		for sc.Scan() {
			var r cacheRecord
			if json.Unmarshal(sc.Bytes(), &r) == nil && r.Item.Error == "" && r.Item.Text != "" && len(c.items) < 50000 {
				c.items[r.Key] = r.Item
			}
		}
	}
	return c
}
func (c *translationCache) get(key string) (resultItem, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.items[key]
	return v, ok
}
func (c *translationCache) put(key string, v resultItem) {
	if v.Error != "" || v.Text == "" || v.Quality == "sem-alteracao" {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.items[key]; ok {
		return
	}
	if len(c.items) >= 50000 {
		return
	}
	c.items[key] = v
	if c.path == "" || c.size >= cacheLimit {
		return
	}
	b, err := json.Marshal(cacheRecord{key, v})
	if err != nil {
		return
	}
	if err = os.MkdirAll(filepath.Dir(c.path), 0700); err != nil {
		return
	}
	f, err := os.OpenFile(c.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	n, _ := f.Write(append(b, '\n'))
	c.size += int64(n)
}
func (e *engine) translateEach(ctx context.Context, texts []string, lang string, emit func(int, resultItem) bool, phase func(string) bool) {
	if e.cache == nil {
		e.translateUncached(ctx, texts, lang, emit, phase)
		return
	}
	missing := []string{}
	indices := [][]int{}
	seen := map[string]int{}
	for i, t := range texts {
		key := lang + "\x00" + t
		if v, ok := e.cache.get(key); ok {
			v.Service = "Memória local · " + v.Service
			if !emit(i, v) {
				return
			}
			continue
		}
		if j, ok := seen[t]; ok {
			indices[j] = append(indices[j], i)
			continue
		}
		seen[t] = len(missing)
		missing = append(missing, t)
		indices = append(indices, []int{i})
	}
	if len(missing) == 0 {
		return
	}
	e.translateUncached(ctx, missing, lang, func(i int, v resultItem) bool {
		e.cache.put(lang+"\x00"+missing[i], v)
		for _, j := range indices[i] {
			if !emit(j, v) {
				return false
			}
		}
		return true
	}, phase)
}
