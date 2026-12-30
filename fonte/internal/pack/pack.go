// Package pack stores independently readable lossless blocks after the executable.
// All offsets are relative to the start of the assets, never to a host file path.
package pack

import (
	"bufio"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/klauspost/compress/zstd"
	"hash/crc32"
	"io"
	"io/fs"
	"path"
	"sort"
	"strings"
)

const MaxChunk = 1 << 20
const Magic = "MS17PK01"
const tailSize = 8 + 8 + 8 + sha256.Size

type Block struct {
	Offset             int64
	Stored, Size, Lane int
	CRC                uint32
}
type Asset struct {
	Name   string
	Size   int64
	SHA    string
	Blocks []Block
}
type Files struct {
	reader io.ReaderAt
	base   int64
	Items  map[string]*Asset
}

func (f *Files) Names() []string {
	out := make([]string, 0, len(f.Items))
	for n := range f.Items {
		out = append(out, n)
	}
	sort.Strings(out)
	return out
}

// Width is a byte shuffle only. No model is requantized. Any tail stays unchanged.
func width(name string) int {
	switch {
	case strings.HasSuffix(name, ".ms16"):
		return 2
	case strings.HasSuffix(name, ".onnx") && strings.Contains(name, "pt_BR-"):
		return 4
	case strings.HasPrefix(name, "models/lex."), strings.HasPrefix(name, "tts/pm_"), strings.HasPrefix(name, "tts/pf_"):
		return 4
	}
	return 1
}
func transpose(dst, src []byte, width int) {
	n := len(src) / width
	for k := 0; k < width; k++ {
		d := dst[k*n : (k+1)*n]
		p := k
		for i := range d {
			d[i] = src[p]
			p += width
		}
	}
	copy(dst[n*width:], src[n*width:])
}
func reverse(dst, src []byte, width int) {
	n := len(src) / width
	if width == 2 {
		a, b := src[:n], src[n:2*n]
		for i := range a {
			dst[2*i], dst[2*i+1] = a[i], b[i]
		}
	} else {
		a, b, c, d := src[:n], src[n:2*n], src[2*n:3*n], src[3*n:4*n]
		for i := range a {
			dst[4*i], dst[4*i+1], dst[4*i+2], dst[4*i+3] = a[i], b[i], c[i], d[i]
		}
	}
	copy(dst[n*width:], src[n*width:])
}
func Build(target io.Writer, source fs.FS, progress func(int, int, string)) error {
	var names []string
	if err := fs.WalkDir(source, ".", func(name string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			return nil
		}
		if !d.Type().IsRegular() || !fs.ValidPath(name) || strings.ContainsAny(name, "\\:") {
			return fmt.Errorf("nome inválido %q", name)
		}
		names = append(names, name)
		return nil
	}); err != nil {
		return err
	}
	sort.Strings(names)
	if len(names) == 0 {
		return fmt.Errorf("nenhum recurso para compactar")
	}
	enc, e := zstd.NewWriter(nil, zstd.WithEncoderConcurrency(1), zstd.WithWindowSize(MaxChunk), zstd.WithEncoderLevel(zstd.SpeedBetterCompression), zstd.WithEncoderCRC(false))
	if e != nil {
		return e
	}
	defer enc.Close()
	out := bufio.NewWriterSize(target, 256<<10)
	buf, shuffle, compressed := make([]byte, MaxChunk), make([]byte, MaxChunk), make([]byte, 0, MaxChunk+4096)
	var size int64
	list := make([]Asset, 0, len(names))
	for i, name := range names {
		if progress != nil {
			progress(i, len(names), name)
		}
		a := Asset{Name: name}
		src, err := source.Open(name)
		if err != nil {
			return err
		}
		sum := sha256.New()
		for {
			n, re := io.ReadFull(src, buf)
			if re != nil && re != io.EOF && re != io.ErrUnexpectedEOF {
				src.Close()
				return re
			}
			if n == 0 {
				break
			}
			raw := buf[:n]
			sum.Write(raw)
			a.Size += int64(n)
			b := Block{Offset: size, Size: n, CRC: crc32.ChecksumIEEE(raw)}
			content := raw
			if n >= 80 && path.Ext(name) != ".gz" && path.Ext(name) != ".woff2" {
				input := raw
				lane := width(name)
				if lane > 1 {
					input = shuffle[:n]
					transpose(input, raw, lane)
				}
				compressed = enc.EncodeAll(input, compressed[:0])
				if len(compressed)+8 < n {
					content = compressed
					b.Lane = lane
				}
			}
			b.Stored = len(content)
			if _, err = out.Write(content); err != nil {
				src.Close()
				return err
			}
			size += int64(b.Stored)
			a.Blocks = append(a.Blocks, b)
			if re == io.ErrUnexpectedEOF {
				break
			}
		}
		if err = src.Close(); err != nil {
			return err
		}
		a.SHA = hex.EncodeToString(sum.Sum(nil))
		list = append(list, a)
	}
	table, e := json.Marshal(list)
	if e != nil {
		return e
	}
	digest := sha256.Sum256(table)
	footer := make([]byte, tailSize)
	copy(footer, Magic)
	binary.LittleEndian.PutUint64(footer[8:], uint64(size))
	binary.LittleEndian.PutUint64(footer[16:], uint64(len(table)))
	copy(footer[24:], digest[:])
	if _, e = out.Write(table); e != nil {
		return e
	}
	if _, e = out.Write(footer); e != nil {
		return e
	}
	return out.Flush()
}
