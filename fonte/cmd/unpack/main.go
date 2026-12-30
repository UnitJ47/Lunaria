package main

import (
	"context"
	"crypto/sha256"
	"fmt"
	"guardatexto/internal/pack"
	"io"
	"log"
	"os"
	"path/filepath"
)

func unpack() error {
	if len(os.Args) != 3 {
		return fmt.Errorf("uso: unpack caminho-do-exe pasta-de-saida")
	}
	f, e := os.Open(os.Args[1])
	if e != nil {
		return e
	}
	defer f.Close()
	stat, e := f.Stat()
	if e != nil {
		return e
	}
	z, e := pack.Open(f, stat.Size())
	if e != nil {
		return e
	}
	for _, name := range z.Names() {
		a := z.Items[name]
		rel := filepath.FromSlash(name)
		if !filepath.IsLocal(rel) {
			return fmt.Errorf("nome inválido")
		}
		p := filepath.Join(os.Args[2], rel)
		if _, e := os.Lstat(p); e == nil {
			continue
		}
		if e = os.MkdirAll(filepath.Dir(p), 0755); e != nil {
			return e
		}
		out, e := os.OpenFile(p, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
		if e != nil {
			return e
		}
		h := sha256.New()
		err := z.Stream(context.Background(), io.MultiWriter(out, h), a)
		if e = out.Close(); err == nil {
			err = e
		}
		if err == nil && fmt.Sprintf("%x", h.Sum(nil)) != a.SHA {
			err = fmt.Errorf("falha de integridade em %s", name)
		}
		if err != nil {
			os.Remove(p)
			return err
		}
	}
	return nil
}
func main() {
	if e := unpack(); e != nil {
		log.Fatal(e)
	}
}
