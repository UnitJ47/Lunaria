'use strict';
(()=>{
  const MAX_FILE_BYTES = 40 * 1024 * 1024;
  const MAX_PIXELS = 30_000_000;
  const MAX_SIDE = 10_000;
  const OCR_MAX_SIDE = 2_800;
  const OCR_MAX_PIXELS = 8_000_000;
  const IMAGE_EXTENSIONS = new Set([
    'png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'bmp', 'dib', 'tif', 'tiff',
    'avif', 'heic', 'heif', 'svg', 'svgz', 'ico', 'apng', 'jxl'
  ]);
  const extOf = name => String(name || '').split('.').pop().toLowerCase();
  function isSupportedImage(file) {
    if (!file) return false;
    if (/^image\//i.test(file.type || '')) return true;
    return IMAGE_EXTENSIONS.has(extOf(file.name));
  }
  function extractLines(data) {
    const out = [], seen = new Set();
    const add = line => {
      const text = String(line?.text || '').replace(/\s+/gu, ' ').trim();
      const b = line?.bbox;
      if (!text || !b || ![b.x0, b.y0, b.x1, b.y1].every(Number.isFinite)) return;
      if (!/[\p{L}\p{N}]/u.test(text)) return;
      // CJK OCR confidence is often lower than Latin OCR; use a lower cutoff to
      // avoid dropping every short vertical Japanese line.
      if (Number.isFinite(line.confidence) && line.confidence < 12) return;
      const key=[text,Math.round(b.x0/3),Math.round(b.y0/3)].join('|');
      if(seen.has(key))return;seen.add(key);
      out.push({ text, ...(line.words?.length?{words:line.words}:{}), bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, confidence: line.confidence ?? 0 });
    };
    for (const block of data?.blocks || []) for (const para of block.paragraphs || []) for (const line of para.lines || []) add(line);
    if (!out.length) for (const line of data?.lines || []) add(line);
    return out.sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
  }
  function groupVerticalColumns(lines) {
    const vertical = [], other = [];
    for (const line of lines || []) {
      const w = Math.max(1, line.bbox.x1 - line.bbox.x0);
      const h = Math.max(1, line.bbox.y1 - line.bbox.y0);
      if (h >= w * 1.4 && h >= 18) vertical.push(line);
      else other.push(line);
    }
    vertical.sort((a, b) => a.bbox.y0 - b.bbox.y0 || b.bbox.x0 - a.bbox.x0);
    const groups = [];
    for (const line of vertical) {
      let best = null, bestGap = Infinity;
      for (const group of groups) {
        const g = group.bbox;
        const overlap = Math.max(0, Math.min(g.y1, line.bbox.y1) - Math.max(g.y0, line.bbox.y0));
        const minHeight = Math.max(1, Math.min(g.y1 - g.y0, line.bbox.y1 - line.bbox.y0));
        const overlapRatio = overlap / minHeight;
        const gap = Math.max(0, Math.max(g.x0, line.bbox.x0) - Math.min(g.x1, line.bbox.x1));
        const maxWidth = Math.max(g.x1 - g.x0, line.bbox.x1 - line.bbox.x0);
        if (overlapRatio >= .42 && gap <= Math.max(12, Math.min(24, maxWidth * 1.35)) && gap < bestGap) {
          best = group; bestGap = gap;
        }
      }
      if (best) {
        best.items.push(line);
        best.bbox.x0 = Math.min(best.bbox.x0, line.bbox.x0);
        best.bbox.y0 = Math.min(best.bbox.y0, line.bbox.y0);
        best.bbox.x1 = Math.max(best.bbox.x1, line.bbox.x1);
        best.bbox.y1 = Math.max(best.bbox.y1, line.bbox.y1);
      } else groups.push({ items: [line], bbox: { ...line.bbox } });
    }
    const combined = groups.map(group => {
      const items = group.items.sort((a, b) => b.bbox.x0 - a.bbox.x0);
      return {
        text: items.map(item => String(item.text).replace(/\s+/gu, '')).join(''),
        bbox: group.bbox,
        confidence: items.reduce((sum, item) => sum + (item.confidence || 0), 0) / Math.max(1, items.length)
      };
    });
    return [...other, ...combined].sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
  }
  function utf8Length(text) { return new TextEncoder().encode(text).length; }
  function splitForAPI(text, maxBytes = 460) {
    if (utf8Length(text) <= maxBytes) return [text];
    const sentences = text.match(/[^.!?。！？]+[.!?。！？]?/gu) || [text];
    const result = [];
    let current = '';
    for (const sentence of sentences) {
      if (utf8Length(sentence) > maxBytes) {
        if (current.trim()) result.push(current.trim());
        current = '';
        let piece = '';
        for (const char of sentence) {
          if (piece && utf8Length(piece + char) > maxBytes) { result.push(piece); piece = ''; }
          piece += char;
        }
        if (piece.trim()) result.push(piece.trim());
      } else if (current && utf8Length(current + sentence) > maxBytes) {
        result.push(current.trim()); current = sentence;
      } else current += sentence;
    }
    if (current.trim()) result.push(current.trim());
    return result.filter(Boolean);
  }
  function clampRect(box, width, height, pad = 3) {
    const x0 = Math.max(0, Math.floor(box.x0 - pad));
    const y0 = Math.max(0, Math.floor(box.y0 - pad));
    const x1 = Math.min(width, Math.ceil(box.x1 + pad));
    const y1 = Math.min(height, Math.ceil(box.y1 + pad));
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  function sampleBorder(imageData, width, height, r) {
    const d = imageData.data, samples = [];
    const add = (x, y) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const i = (y * width + x) * 4;
      samples.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
    };
    const stepX = Math.max(1, Math.floor(r.w / 30)), stepY = Math.max(1, Math.floor(r.h / 30));
    for (let x = r.x; x < r.x + r.w; x += stepX) { add(x, r.y - 2); add(x, r.y + r.h + 1); }
    for (let y = r.y; y < r.y + r.h; y += stepY) { add(r.x - 2, y); add(r.x + r.w + 1, y); }
    if (!samples.length) return null;
    const mean = [0, 0, 0, 0];
    for (const p of samples) p.forEach((v, i) => mean[i] += v / samples.length);
    let variance = 0;
    for (const p of samples) variance += Math.pow((p[0] * .299 + p[1] * .587 + p[2] * .114) - (mean[0] * .299 + mean[1] * .587 + mean[2] * .114), 2) / samples.length;
    return { color: mean, deviation: Math.sqrt(variance) };
  }
  function estimateInk(imageData, width, height, r, bg) {
    const d = imageData.data, dark = [], light = [];
    const step = Math.max(1, Math.floor(Math.min(r.w, r.h) / 30));
    for (let y = r.y + 1; y < r.y + r.h - 1; y += step) for (let x = r.x + 1; x < r.x + r.w - 1; x += step) {
      const i = (y * width + x) * 4, lum = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
      if (lum < 100) dark.push([d[i], d[i + 1], d[i + 2]]);
      else if (lum > 215) light.push([d[i], d[i + 1], d[i + 2]]);
    }
    const bgLuma = bg ? bg.color[0] * .299 + bg.color[1] * .587 + bg.color[2] * .114 : 255;
    const pixels = bgLuma > 128 ? dark : light;
    if (!pixels.length) return bgLuma > 128 ? '#202020' : '#ffffff';
    const avg = [0, 0, 0];
    pixels.forEach(p => p.forEach((v, i) => avg[i] += v / pixels.length));
    return `rgb(${avg.map(v => Math.round(v)).join(',')})`;
  }
  function wrapText(ctx, text, maxWidth) {
    const words = String(text).split(/\s+/u).filter(Boolean), lines = [];
    let line = '';
    for (const word of words) {
      if (ctx.measureText(word).width > maxWidth) {
        if (line) { lines.push(line); line = ''; }
        let part = '';
        for (const char of word) {
          if (part && ctx.measureText(part + char).width > maxWidth) { lines.push(part); part = ''; }
          part += char;
        }
        line = part;
        continue;
      }
      const candidate = line ? line + ' ' + word : word;
      if (line && ctx.measureText(candidate).width > maxWidth) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
    return lines;
  }
  function fitText(ctx, text, rect, ink) {
    const maxWidth = Math.max(8, rect.w - 5), maxHeight = Math.max(8, rect.h - 4);
    let fontSize = Math.max(7, Math.min(32, rect.h * 0.76));
    let lines = [];
    while (fontSize >= 5.5) {
      ctx.font = `600 ${fontSize}px Arial, "Segoe UI", "Noto Sans", "Liberation Sans", sans-serif`;
      lines = wrapText(ctx, text, maxWidth);
      const lineHeight = fontSize * 1.12;
      if (lines.length * lineHeight <= maxHeight && lines.every(line => ctx.measureText(line).width <= maxWidth)) break;
      fontSize -= 0.5;
    }
    fontSize = Math.max(5.5, fontSize);
    ctx.font = `600 ${fontSize}px Arial, "Segoe UI", "Noto Sans", "Liberation Sans", sans-serif`;
    const lineHeight = Math.max(6, fontSize * 1.12);
    const totalHeight = lines.length * lineHeight;
    const centerY = rect.y + rect.h / 2;
    const lum = (() => { const m = String(ink).match(/\d+/gu); return m?.length >= 3 ? Number(m[0]) * .299 + Number(m[1]) * .587 + Number(m[2]) * .114 : 32; })();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(.8, fontSize * .09);
    ctx.strokeStyle = lum > 128 ? 'rgba(0,0,0,.72)' : 'rgba(255,255,255,.82)';
    ctx.fillStyle = ink;
    lines.forEach((line, i) => {
      const y = centerY - totalHeight / 2 + lineHeight * (i + .5);
      ctx.strokeText(line, rect.x + rect.w / 2, y, maxWidth);
      ctx.fillText(line, rect.x + rect.w / 2, y, maxWidth);
    });
    return { fontSize, lines: lines.length, overflowRisk: fontSize <= 6 };
  }
  function scaledOCRCanvas(sourceCanvas,fast=false) {
    const side = Math.max(sourceCanvas.width, sourceCanvas.height);
    const pixels = sourceCanvas.width * sourceCanvas.height;
    // Small manga pages frequently contain tiny vertical glyphs. Upscale those
    // for OCR, while downscaling very large images to cap memory and CPU usage.
    const scale = fast ? Math.min(1, 1750 / side, Math.sqrt(2_500_000 / pixels)) : side < 1_500
      ? Math.min(3, 2_200 / side, Math.sqrt(OCR_MAX_PIXELS / pixels))
      : Math.min(1, OCR_MAX_SIDE / side, Math.sqrt(OCR_MAX_PIXELS / pixels));
    if (Math.abs(scale - 1) < .001) return { canvas: sourceCanvas, scaleX: 1, scaleY: 1 };
    const width = Math.max(1, Math.round(sourceCanvas.width * scale));
    const height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const canvas = (typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
    return { canvas, scaleX: sourceCanvas.width / width, scaleY: sourceCanvas.height / height };
  }
  function extensionForMime(mime) {
    if (mime === 'image/jpeg') return 'jpg';
    if (mime === 'image/webp') return 'webp';
    return 'png';
  }
  function preferredMime(file) {
    const type = String(file.type || '').toLowerCase();
    const ext = extOf(file.name);
    if (type === 'image/jpeg' || ['jpg', 'jpeg', 'jfif'].includes(ext)) return 'image/jpeg';
    if (type === 'image/webp' || ext === 'webp') return 'image/webp';
    if (type === 'image/png' || ['png', 'apng'].includes(ext)) return 'image/png';
    // Canvas encoders are broadly guaranteed for PNG; GIF, TIFF, BMP, AVIF,
    // HEIC, SVG and other decodable inputs are exported as PNG still images.
    return 'image/png';
  }
  function mimeFor(file) { return preferredMime(file); }
  function outputNameFor(file, mime) {
    const wantedExt = extensionForMime(mime);
    const originalExt = extOf(file.name);
    const originalMime = preferredMime(file);
    if(originalMime===mime && ['png','jpg','jpeg','jfif','webp'].includes(originalExt))return file.name;
    const outputExt = mime === originalMime && ['png', 'apng', 'jpg', 'jpeg', 'jfif', 'webp'].includes(originalExt)
      ? (originalExt === 'apng' ? 'png' : originalExt === 'jfif' ? 'jpg' : originalExt)
      : wantedExt;
    const stem = file.name.replace(/\.[^.]+$/u, '') || 'imagem';
    return `${stem}.${outputExt}`;
  }
  const MAX_INPAINT_PATCH_PIXELS = 65_536;
  const MAX_INPAINT_PATCH_SIDE = 384;
  function samplePatch(bitmap, outputCtx, rect, imageWidth, imageHeight) {
    const pad = Math.max(8, Math.min(24, Math.round(Math.max(rect.w, rect.h) * .22)));
    const left = Math.max(0, rect.x - pad), top = Math.max(0, rect.y - pad);
    const right = Math.min(imageWidth, rect.x + rect.w + pad), bottom = Math.min(imageHeight, rect.y + rect.h + pad);
    const width = Math.max(1, right - left), height = Math.max(1, bottom - top);
    const scale = Math.min(
      1,
      MAX_INPAINT_PATCH_SIDE / Math.max(width, height),
      Math.sqrt(MAX_INPAINT_PATCH_PIXELS / (width * height))
    );
    const patchWidth = Math.max(1, Math.round(width * scale));
    const patchHeight = Math.max(1, Math.round(height * scale));
    const sx = patchWidth / width, sy = patchHeight / height;
    const localX = Math.floor((rect.x - left) * sx);
    const localY = Math.floor((rect.y - top) * sy);
    const localRight = Math.min(patchWidth, Math.ceil((rect.x + rect.w - left) * sx));
    const localBottom = Math.min(patchHeight, Math.ceil((rect.y + rect.h - top) * sy));
    const patch = patchCanvas ||= (typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')); patch.width = patchWidth; patch.height = patchHeight;
    const pctx = patch.getContext('2d', { willReadFrequently: true });
    if (!pctx) throw new Error('Memória insuficiente para preparar a restauração da imagem.');
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(bitmap, left, top, width, height, 0, 0, patchWidth, patchHeight);
    return {
      patch, pctx, left, top, width: patchWidth, height: patchHeight,
      localRect: {
        x: localX, y: localY,
        w: Math.max(1, localRight - localX), h: Math.max(1, localBottom - localY)
      }
    };
  }
  let patchCanvas;
  const api={isSupportedImage,extractLines,groupVerticalColumns,splitForAPI,clampRect,wrapText,fitText,sampleBorder,estimateInk,samplePatch,mimeFor,preferredMime,outputNameFor,scaledOCRCanvas,MAX_PIXELS,MAX_FILE_BYTES};
  (typeof window==='undefined'?self:window).GuardatextoImageCore=api;
})();
