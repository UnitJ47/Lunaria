// This offline converter never executes any input. It accepts only the verified
// 17.0 program, read-only, and creates a separate portable program alongside
// the converter. The old program, user books and settings remain untouched.
package main

import (
	"archive/zip"
	"bufio"
	"context"
	"crypto/sha256"
	"embed"
	"errors"
	"fmt"
	"guardatexto/internal/pack"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing/fstest"
)

const (
	oldName           = "Mosaico_Studio_17.0_Windows_x64.exe"
	oldZip            = "Mosaico_Studio_17.0_Windows_x64.zip"
	newName           = "Mosaico_Studio_18.0_Windows_x64.exe"
	compactName       = "Mosaico_Studio_17.0_Compacto_Windows_x64.exe"
	compactZip        = "Mosaico_Studio_17.0_Compacto_Windows_x64.zip"
	compactSize int64 = 433623360
	compactHash       = "42cbcaf027d06a757e7fd774fa295c58a26947fb3c3c5ab4a3db8f963c303cd5"
	oldSize     int64 = 458499072
	oldStart    int64 = 7016608
	oldLen      int64 = 451153033
	oldHash           = "27732f5524c16a4eec1d713a37750275ef4b144246583cf89a7c5c08e14bb136"
)

//go:embed stub/*
var base embed.FS
var targetHash string
var badFile = errors.New("use o EXE ou o ZIP original do Mosaico Studio 17.0 para Windows de 64 bits")

// Directory records are generated from the signed-off build manifest.
// The converter reads each unchanged asset only while encoding that file.
type overlay struct {
	fstest.MapFS
	original *zip.Reader
	compact  *pack.Files
}
type streamFile struct{ *io.PipeReader }

func (streamFile) Stat() (fs.FileInfo, error) { return nil, fs.ErrInvalid }
func (o *overlay) Open(name string) (fs.File, error) {
	if _, ok := o.MapFS[name]; !ok {
		return o.MapFS.Open(name)
	}
	if f, e := base.Open("stub/delta/" + name); e == nil {
		return f, nil
	}
	if o.original != nil {
		return o.original.Open(name)
	}
	a := o.compact.Items[name]
	if a == nil {
		return nil, badFile
	}
	rd, w := io.Pipe()
	go func() { w.CloseWithError(o.compact.Stream(context.Background(), w, a)) }()
	return streamFile{rd}, nil
}
func original(f *os.File) (*overlay, func(), error) {
	empty := func() {}
	stat, e := f.Stat()
	if e != nil || !stat.Mode().IsRegular() {
		return nil, empty, badFile
	}
	size := stat.Size()
	var input io.ReaderAt = f
	cleanup := empty
	if size != oldSize && size != compactSize {
		if size < 390<<20 || size > 540<<20 {
			return nil, empty, badFile
		}
		z, err := zip.NewReader(f, size)
		if err != nil {
			return nil, empty, badFile
		}
		var entry *zip.File
		for _, x := range z.File {
			if x.Name == compactName || x.Name == oldName {
				if entry != nil || x.UncompressedSize64 != uint64(oldSize) && x.UncompressedSize64 != uint64(compactSize) {
					return nil, empty, badFile
				}
				entry = x
			}
		}
		if entry == nil {
			return nil, empty, badFile
		}
		size = int64(entry.UncompressedSize64)
		if entry.Method == zip.Store {
			start, err := entry.DataOffset()
			if err != nil {
				return nil, empty, err
			}
			input = io.NewSectionReader(f, start, size)
		} else {
			tmp, err := os.CreateTemp("", "mosaico17-*.tmp")
			if err != nil {
				return nil, empty, err
			}
			cleanup = func() { tmp.Close(); os.Remove(tmp.Name()) }
			x, err := entry.Open()
			if err != nil {
				return nil, cleanup, err
			}
			n, err := io.Copy(tmp, io.LimitReader(x, size+1))
			x.Close()
			if err != nil || n != size {
				return nil, cleanup, badFile
			}
			input = tmp
		}
	}
	digest := sha256.New()
	if _, err := io.Copy(digest, io.NewSectionReader(input, 0, size)); err != nil {
		return nil, cleanup, err
	}
	sha := fmt.Sprintf("%x", digest.Sum(nil))
	o := &overlay{MapFS: fstest.MapFS{}}
	if size == compactSize && sha == compactHash {
		o.compact, e = pack.Open(input, size)
	} else if size == oldSize && sha == oldHash {
		o.original, e = zip.NewReader(io.NewSectionReader(input, oldStart, oldLen), oldLen)
	} else {
		return nil, cleanup, badFile
	}
	if e != nil {
		return nil, cleanup, e
	}
	manifest, e := base.ReadFile("stub/files.txt")
	if e != nil {
		return nil, cleanup, e
	}
	for _, name := range strings.Split(strings.TrimSpace(string(manifest)), "\n") {
		o.MapFS[name] = &fstest.MapFile{Mode: 0444}
	}
	return o, cleanup, nil
}
func create(input, dir string) error {
	out := filepath.Join(dir, newName)
	if len(targetHash) != 64 {
		return errors.New("este conversor não foi preparado com o build.py")
	}
	if _, err := os.Lstat(out); err == nil {
		return errors.New("a versão 18.0 já existe nesta pasta. Ela foi mantida sem alterações")
	} else if !os.IsNotExist(err) {
		return err
	}
	source, err := os.Open(input)
	if err != nil {
		return err
	}
	defer source.Close()
	fmt.Println("Conferindo a versão 17.0…")
	z, cleanup, err := original(source)
	defer cleanup()
	if err != nil {
		return err
	}
	core, err := base.Open("stub/windows.bin")
	if err != nil {
		return err
	}
	defer core.Close()
	file, err := os.CreateTemp(dir, "Mosaico-*.tmp")
	if err != nil {
		return err
	}
	tmp := file.Name()
	defer os.Remove(tmp)
	defer file.Close()
	if _, err = io.Copy(file, core); err != nil {
		return err
	}
	fmt.Println("Atualizando o programa e reutilizando os recursos originais…")
	err = pack.Build(file, z, func(i, n int, s string) {
		if i%48 == 0 {
			fmt.Printf("  %d de %d\n", i, n)
		}
	})
	if err != nil {
		return err
	}
	if err = file.Sync(); err != nil {
		return err
	}
	if _, err = file.Seek(0, io.SeekStart); err != nil {
		return err
	}
	hash := sha256.New()
	if _, err = io.Copy(hash, file); err != nil {
		return err
	}
	if fmt.Sprintf("%x", hash.Sum(nil)) != targetHash {
		return errors.New("a verificação final falhou. Use o pacote 18.0 completo")
	}
	if err = file.Close(); err != nil {
		return err
	}
	// Link without replacing another copy. FAT and exFAT require a copy instead.
	if err = os.Link(tmp, out); err != nil {
		in, e := os.Open(tmp)
		if e != nil {
			return e
		}
		defer in.Close()
		dst, e := os.OpenFile(out, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
		if e != nil {
			return e
		}
		_, e = io.Copy(dst, in)
		if e == nil {
			e = dst.Sync()
		}
		if stop := dst.Close(); e == nil {
			e = stop
		}
		if e != nil {
			os.Remove(out)
			return e
		}
	}
	fmt.Println("Tudo certo. Abra o novo arquivo na mesma pasta do conversor.")
	fmt.Println(out)
	fmt.Println("O arquivo original continua no lugar.")
	return nil
}
func main() {
	fmt.Println("Mosaico Studio 18.0 • Atualização da versão 17.0 sem internet")
	self, e := os.Executable()
	if e != nil {
		fmt.Println(e)
		os.Exit(1)
	}
	dir := filepath.Dir(self)
	input := ""
	reader := bufio.NewReader(os.Stdin)
	if len(os.Args) > 1 {
		input = os.Args[1]
	} else {
		for _, name := range []string{compactName, oldName, compactZip, oldZip} {
			p := filepath.Join(dir, name)
			if s, e := os.Stat(p); e == nil && s.Mode().IsRegular() {
				input = p
				break
			}
		}
		if input == "" {
			fmt.Println("Arraste o EXE ou o ZIP da versão 17.0 para cá e aperte Enter.")
			input, _ = reader.ReadString('\n')
		}
	}
	input = strings.Trim(strings.TrimSpace(input), "\"")
	if input == "" {
		e = badFile
	} else {
		e = create(input, dir)
	}
	if e != nil {
		fmt.Println("Não foi possível gerar a versão 18.0.", e)
	}
	if len(os.Args) == 1 || e != nil {
		fmt.Println("Pressione Enter para sair.")
		reader.ReadString('\n')
	}
	if e != nil {
		os.Exit(1)
	}
}
