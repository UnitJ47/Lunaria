package pack

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/klauspost/compress/zstd"
	"hash/crc32"
	"io"
	"io/fs"
	"runtime"
	"strings"
)

var errBad = errors.New("pacote de recursos incompleto ou incompatível")

func Open(src io.ReaderAt, size int64) (*Files, error) {
	var footer [tailSize]byte
	if size < tailSize {
		return nil, errBad
	}
	if _, e := src.ReadAt(footer[:], size-tailSize); e != nil {
		return nil, e
	}
	if string(footer[:8]) != Magic {
		return nil, errBad
	}
	stored := int64(binary.LittleEndian.Uint64(footer[8:]))
	n := int64(binary.LittleEndian.Uint64(footer[16:]))
	if n <= 0 || n > 8<<20 || stored < 0 || stored > size-tailSize-n {
		return nil, errBad
	}
	pos := size - tailSize - n
	table := make([]byte, n)
	if _, e := src.ReadAt(table, pos); e != nil {
		return nil, e
	}
	digest := sha256.Sum256(table)
	if !bytes.Equal(footer[24:], digest[:]) {
		return nil, errBad
	}
	list := []*Asset{}
	if err := json.Unmarshal(table, &list); err != nil {
		return nil, err
	}
	arch := &Files{reader: src, base: pos - stored, Items: make(map[string]*Asset, len(list))}
	var cursor int64
	for _, a := range list {
		if a == nil || !fs.ValidPath(a.Name) || a.Name == "." || strings.ContainsAny(a.Name, "\\:") || arch.Items[a.Name] != nil || len(a.SHA) != 64 {
			return nil, errBad
		}
		var raw int64
		for _, b := range a.Blocks {
			if b.Size <= 0 || b.Size > MaxChunk || b.Stored <= 0 || b.Stored > b.Size || b.Offset != cursor {
				return nil, errBad
			}
			switch b.Lane {
			case 0:
				if b.Size != b.Stored {
					return nil, errBad
				}
			case 1, 2, 4:
			default:
				return nil, errBad
			}
			cursor += int64(b.Stored)
			raw += int64(b.Size)
		}
		if raw != a.Size {
			return nil, errBad
		}
		arch.Items[a.Name] = a
	}
	if len(list) == 0 || cursor != stored {
		return nil, errBad
	}
	return arch, nil
}

// Bound the total amount of in-flight data across simultaneous requests.
// Decoding a whole 120 MB voice file at once is never necessary.
var lanes = max(1, min(runtime.GOMAXPROCS(0), 4))
var permits = make(chan struct{}, lanes+1)
var workers = make(chan *scratch, lanes+1)

type scratch struct {
	z                    *zstd.Decoder
	input, expanded, raw []byte
}

func reserve(ctx context.Context) (*scratch, error) {
	select {
	case permits <- struct{}{}:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	select {
	case w := <-workers:
		return w, nil
	default:
	}
	d, e := zstd.NewReader(nil, zstd.WithDecoderConcurrency(1), zstd.WithDecoderLowmem(true),
		zstd.WithDecoderMaxMemory(2*MaxChunk), zstd.WithDecoderMaxWindow(MaxChunk), zstd.WithDecodeAllCapLimit(true))
	if e != nil {
		<-permits
		return nil, e
	}
	return &scratch{z: d}, nil
}
func (w *scratch) release() { workers <- w; <-permits }
func buffer(x []byte, n int) []byte {
	if cap(x) < n {
		if n > 128<<10 {
			return make([]byte, n, MaxChunk)
		}
		return make([]byte, n, 128<<10)
	}
	return x[:n]
}
func (arch *Files) decode(b Block, w *scratch) ([]byte, error) {
	w.input = buffer(w.input, b.Stored)
	if _, e := arch.reader.ReadAt(w.input, arch.base+b.Offset); e != nil {
		return nil, e
	}
	raw := w.input
	if b.Lane != 0 {
		w.expanded = buffer(w.expanded, b.Size)
		var e error
		raw, e = w.z.DecodeAll(w.input, w.expanded[:0:b.Size])
		if e != nil {
			return nil, e
		}
		if len(raw) != b.Size {
			return nil, errBad
		}
		if b.Lane > 1 {
			w.raw = buffer(w.raw, b.Size)
			reverse(w.raw, raw, b.Lane)
			raw = w.raw
		}
	}
	if crc32.ChecksumIEEE(raw) != b.CRC {
		return nil, fmt.Errorf("bloco de recurso corrompido")
	}
	return raw, nil
}
func emit(w io.Writer, p []byte) error {
	n, e := w.Write(p)
	if e == nil && n != len(p) {
		return io.ErrShortWrite
	}
	return e
}
func (arch *Files) Stream(ctx context.Context, dst io.Writer, a *Asset) error {
	if len(a.Blocks) == 0 {
		return nil
	}
	if len(a.Blocks) == 1 || lanes == 1 {
		w, err := reserve(ctx)
		if err != nil {
			return err
		}
		defer w.release()
		for _, b := range a.Blocks {
			if err := ctx.Err(); err != nil {
				return err
			}
			p, e := arch.decode(b, w)
			if e != nil {
				return e
			}
			if e = emit(dst, p); e != nil {
				return e
			}
		}
		return nil
	}
	// A single producer reserves memory in order, so clients cannot deadlock
	// by each holding a later block. Release blocks on disconnect as well.
	type task struct {
		w     *scratch
		data  []byte
		err   error
		ready chan struct{}
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	tasks := make(chan *task, lanes-1)
	go func() {
		defer close(tasks)
		for _, b := range a.Blocks {
			if ctx.Err() != nil {
				return
			}
			w, e := reserve(ctx)
			if e != nil {
				if ctx.Err() == nil {
					tasks <- &task{err: e}
				}
				return
			}
			t := &task{w: w, ready: make(chan struct{})}
			tasks <- t
			go func() { t.data, t.err = arch.decode(b, w); close(t.ready) }()
		}
	}()
	var result error
	for t := range tasks {
		if t.ready != nil {
			<-t.ready
		}
		if result == nil {
			result = ctx.Err()
		}
		if result == nil {
			result = t.err
		}
		if result == nil {
			result = emit(dst, t.data)
		}
		if result != nil {
			cancel()
		}
		if t.w != nil {
			t.w.release()
		}
	}
	if result == nil {
		result = ctx.Err()
	}
	return result
}
