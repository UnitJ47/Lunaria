package pack

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"sync"
	"testing"
	"testing/fstest"
)

func fixture(t *testing.T) (*Files, []byte, []byte) {
	t.Helper()
	src := make([]byte, 5*MaxChunk+103)
	for i := range src {
		src[i] = byte(i*i + 23*(i>>6))
	}
	vfs := fstest.MapFS{
		"tts/pt_BR-fixture.onnx": &fstest.MapFile{Data: src},
		"blank":                  &fstest.MapFile{Data: nil},
		"small":                  &fstest.MapFile{Data: []byte("Olá, mundo!")},
		"tts/X.ms16":             &fstest.MapFile{Data: src[:MaxChunk+41]},
		"audio":                  &fstest.MapFile{Data: src[:9385]},
	}
	var dst bytes.Buffer
	dst.WriteString("prefix data")
	if e := Build(&dst, vfs, nil); e != nil {
		t.Fatal(e)
	}
	ar, e := Open(bytes.NewReader(dst.Bytes()), int64(dst.Len()))
	if e != nil {
		t.Fatal(e)
	}
	for name, entry := range ar.Items {
		var out bytes.Buffer
		if e = ar.Stream(context.Background(), &out, entry); e != nil {
			t.Fatal(e)
		}
		if !bytes.Equal(out.Bytes(), vfs[name].Data) {
			t.Fatal(name)
		}
		if fmt.Sprintf("%x", sha256.Sum256(out.Bytes())) != entry.SHA {
			t.Fatal(name)
		}
	}
	return ar, dst.Bytes(), src
}
func TestByteFaithful(t *testing.T) { fixture(t) }
func TestBlockAndIndexValidation(t *testing.T) {
	ar, b, _ := fixture(t)
	for _, pos := range []int{1, len(b) - 1, len(b) - tailSize - 4} {
		if pos == 1 {
			a := ar.Items["small"]
			b[int(ar.base+a.Blocks[0].Offset)] ^= 1
			if e := ar.Stream(context.Background(), io.Discard, a); e == nil {
				t.Fatal("damaged payload accepted")
			}
		} else {
			b[pos] ^= 1
			if _, e := Open(bytes.NewReader(b), int64(len(b))); e == nil {
				t.Fatal("damaged index accepted")
			}
			b[pos] ^= 1
		}
	}
	for _, n := range []int{0, 3, len(b) - 1} {
		if _, e := Open(bytes.NewReader(b[:n]), int64(n)); e == nil {
			t.Fatal("accepted a truncated file")
		}
	}
}

type failWriter struct{}

func (failWriter) Write(p []byte) (int, error) { return 0, io.ErrClosedPipe }
func TestConcurrentAndAbandonedStreams(t *testing.T) {
	ar, _, src := fixture(t)
	a := ar.Items["tts/pt_BR-fixture.onnx"]
	var wg sync.WaitGroup
	for i := 0; i < 18; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			var w io.Writer
			h := sha256.New()
			switch i % 3 {
			case 0:
				w = h
			case 1:
				w = failWriter{}
			case 2:
				w = io.Discard
				cancel()
			}
			err := ar.Stream(ctx, w, a)
			if i%3 != 0 {
				if err == nil {
					t.Error("missing failure")
				}
				return
			}
			want := sha256.Sum256(src)
			if err != nil || !bytes.Equal(h.Sum(nil), want[:]) {
				t.Error(i, err)
			}
		}()
	}
	wg.Wait()
	if len(permits) != 0 {
		t.Fatal("unreleased worker")
	}
}
