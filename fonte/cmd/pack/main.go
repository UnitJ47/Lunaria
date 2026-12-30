package main

import (
	"fmt"
	"guardatexto/internal/pack"
	"log"
	"os"
	"time"
)

func run() error {
	if len(os.Args) != 3 {
		return fmt.Errorf("uso: pack public bundle.pack")
	}
	start := time.Now()
	p := os.Args[2] + ".tmp"
	out, e := os.Create(p)
	if e != nil {
		return e
	}
	e = pack.Build(out, os.DirFS(os.Args[1]), nil)
	if err := out.Close(); e == nil {
		e = err
	}
	if e != nil {
		os.Remove(p)
		return e
	}
	if err := os.Rename(p, os.Args[2]); err != nil {
		return err
	}
	s, _ := os.Stat(os.Args[2])
	fmt.Println(s.Size(), time.Since(start))
	return nil
}
func main() {
	if e := run(); e != nil {
		log.Fatal(e)
	}
}
