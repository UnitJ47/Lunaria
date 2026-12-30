/* Local comic OCR: enclosed light, colored and inverted speech balloon candidates, gutter-based ordering.
   Contour proposals, visual classifier and the optional neural detector. */
'use strict';
(function (root) {
  const width = (b) => b.x1 - b.x0,
    height = (b) => b.y1 - b.y0,
    centerX = (b) => (b.x0 + b.x1) / 2,
    centerY = (b) => (b.y0 + b.y1) / 2;
  function detect(rgba, w, h) {
    const n = w * h,
      mask = new Uint8Array(n),
      darkMask = new Uint8Array(n),
      labels = new Uint8Array(n),
      seen = new Uint8Array(n),
      q = new Int32Array(n),
      out = [];
    for (let i = 0; i < n; i++) {
      const j = i * 4,
        r = rgba[j],
        g = rgba[j + 1],
        b = rgba[j + 2],
        min = Math.min(r, g, b),
        max = Math.max(r, g, b),
        light = (r + g + b) / 3;
      mask[i] = rgba[j + 3] < 30 || min >= 190 ? 1 : 0;
      darkMask[i] = max <= 65 ? 1 : 0;
      if (rgba[j + 3] < 30 || (min >= 190 && max - min < 35)) labels[i] = 1;
      else if (max <= 68) labels[i] = 8;
      else if (min >= 105 && light >= 158 && max >= 180 && max - min >= 25) {
        const delta = max - min;
        let hue = max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
        hue = (hue + 6) % 6;
        labels[i] = 2 + (Math.round(hue) % 6);
      }
    }
    for (let i = 0; i < n; i++) {
      if (!labels[i] || seen[i]) continue;
      const label = labels[i];
      let head = 0,
        end = 1,
        x0 = w,
        y0 = h,
        x1 = 0,
        y1 = 0,
        edge = false;
      q[0] = i;
      seen[i] = 1;
      while (head < end) {
        const p = q[head++],
          x = p % w,
          y = (p / w) | 0;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
        const add = (k) => {
          if (labels[k] === label && !seen[k]) {
            seen[k] = 1;
            q[end++] = k;
          }
        };
        if (x > 0) add(p - 1);
        if (x < w - 1) add(p + 1);
        if (y > 0) add(p - w);
        if (y < h - 1) add(p + w);
      }
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1,
        area = bw * bh,
        fill = end / area;
      if (
        edge ||
        bw < 22 ||
        bh < 18 ||
        area < n * 0.00018 ||
        area > n * 0.36 ||
        fill < 0.28 ||
        bw / bh > 7 ||
        bh / bw > 7
      )
        continue;
      // Keep only the interior outline, excluding exterior artwork even inside the bbox.
      const left = new Int32Array(bh).fill(bw),
        right = new Int32Array(bh).fill(-1);
      for (let j = 0; j < end; j++) {
        const p = q[j],
          y = ((p / w) | 0) - y0,
          x = (p % w) - x0;
        left[y] = Math.min(left[y], x);
        right[y] = Math.max(right[y], x);
      }
      let dark = 0,
        inside = 0;
      for (let y = 2; y < bh - 2; y++)
        for (let x = left[y] + 3; x <= right[y] - 3; x++) {
          const p = ((y + y0) * w + x + x0) * 4;
          inside++;
          if (
            label === 8
              ? Math.min(rgba[p], rgba[p + 1], rgba[p + 2]) > 150
              : Math.max(rgba[p], rgba[p + 1], rgba[p + 2]) < 155
          )
            dark++;
        }
      if (dark < 12 || dark / Math.max(1, inside) > 0.32 || dark / Math.max(1, inside) < 0.002) continue;
      // Rectangular caption boxes have a nearly constant interior width. Keep them
      // alongside oval balloons, even when their aspect ratio is wide.
      const middle = [];
      for (let y = Math.floor(bh * 0.15); y < Math.ceil(bh * 0.85); y++)
        if (right[y] >= left[y]) middle.push(right[y] - left[y] + 1);
      const rectangular =
        fill >= 0.69 &&
        middle.length > 0 &&
        middle.filter((v) => v >= bw * 0.82).length >= middle.length * 0.8;
      if (label === 8 && (fill < 0.42 || bw < w * 0.035 || bh < h * 0.018 || area > n * 0.17)) continue;
      if (label !== 1 && label !== 8 && (bw < w * 0.035 || bh < h * 0.012 || bw > w * 0.55 || bh > h * 0.2))
        continue;
      // Reject unbounded patches: sample dark outlines around the connected interior.
      let edgeHits = 0,
        edgeSamples = 0;
      const border = (x, y) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        edgeSamples++;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
            const k = (yy * w + xx) * 4;
            if (
              label === 8
                ? Math.min(rgba[k], rgba[k + 1], rgba[k + 2]) > 140
                : Math.max(rgba[k], rgba[k + 1], rgba[k + 2]) < 115
            ) {
              edgeHits++;
              return;
            }
          }
      };
      for (let y = 2; y < bh - 2; y += Math.max(2, Math.floor(bh / 35))) {
        if (right[y] - left[y] > 6) {
          border(x0 + left[y] - 2, y0 + y);
          border(x0 + right[y] + 2, y0 + y);
        }
      }
      const outline = edgeHits / Math.max(1, edgeSamples);
      let hull = 0,
        wide = 0,
        slim = 0,
        rough = 0;
      for (let i = 0; i < bh; i++) {
        const span = right[i] - left[i] + 1;
        hull += span;
        if (span >= bw * 0.94) wide++;
        if (span < bw * 0.42) slim++;
        if (i) rough += Math.abs(right[i] - right[i - 1]) + Math.abs(left[i] - left[i - 1]);
      }
      if(area>n*0.24 && (outline<0.72 || fill<0.52 || wide/bh>0.8))continue;
      const metrics = [
        bw / h,
        bh / h,
        bw / bh,
        fill,
        outline,
        dark / inside,
        hull / area,
        wide / bh,
        slim / bh,
        rough / bw,
        Number(label === 8),
        Number(label !== 1 && label !== 8),
      ];
      out.push({
        metrics,
        x0,
        y0,
        x1: x1 + 1,
        y1: y1 + 1,
        left,
        right,
        inverse: label === 8,
        colored: label !== 1 && label !== 8,
        rectangular: rectangular && fill > 0.78,
        outline,
      });
    }
    // Eliminate enclosed glyph holes that would otherwise be scanned as extra balloons.
    const sorted = out.sort((a, b) => width(b) * height(b) - width(a) * height(a)),
      boxes = [];
    for (const b of sorted) {
      if (
        boxes.some(
          (a) =>
            a.x0 <= b.x0 &&
            a.x1 >= b.x1 &&
            a.y0 <= b.y0 &&
            a.y1 >= b.y1 &&
            width(b) * height(b) < 0.19 * width(a) * height(a) &&
            a.left[Math.floor(centerY(b) - a.y0)] <= centerX(b) - a.x0 &&
            a.right[Math.floor(centerY(b) - a.y0)] >= centerX(b) - a.x0,
        )
      )
        continue;
      boxes.push(b);
    }
    if (root.HQForest) {
      for (const b of boxes) {
        const score = [0, 0, 0];
        for (let t of root.HQForest) {
          while (t.length === 4) t = b.metrics[t[0]] <= t[1] ? t[2] : t[3];
          for (let j = 0; j < 3; j++) score[j] += t[j] / root.HQForest.length;
        }
        b.regionScore = score[1] + score[2];
        if (!b.inverse && score[2] > 0.53) b.rectangular = true;
        if (score[1] > 0.58) b.rectangular = false;
        if (!b.inverse && b.metrics[7] > 0.94 && b.metrics[6] > 0.97) b.rectangular = true;
      }
    }
    return { boxes, mask, darkMask };
  }
  function order(boxes, rtl, mask, w, h, darkMask) {
    let group = 0;
    const fallback = (items) => {
      if (items.length) {
        group++;
        for (const b of items) b.group = group;
      }
      const pending = items.slice().sort((a, b) => a.y0 - b.y0),
        result = [];
      while (pending.length) {
        const first = pending.shift(),
          row = [first];
        for (let i = pending.length - 1; i >= 0; i--) {
          const b = pending[i],
            overlap = Math.min(first.y1, b.y1) - Math.max(first.y0, b.y0);
          if (
            (overlap >= Math.min(height(first), height(b)) * 0.4 &&
              Math.abs(centerY(first) - centerY(b)) <= Math.max(height(first), height(b)) * 0.55) ||
            Math.abs(b.y0 - first.y0) < Math.min(height(first), height(b)) * 0.25
          )
            row.push(...pending.splice(i, 1));
        }
        row.sort((a, b) => (rtl ? -1 : 1) * (centerX(a) - centerX(b)));
        result.push(...row);
      }
      return result;
    };
    function divide(items, region, depth) {
      if (items.length < 2 || depth > 12 || !mask) return fallback(items);
      const [x0, y0, x1, y1] = region;
      for (const axis of ['y', 'x']) {
        const low = axis === 'y' ? y0 : x0,
          high = axis === 'y' ? y1 : x1,
          other0 = axis === 'y' ? x0 : y0,
          other1 = axis === 'y' ? x1 : y1;
        let start = -1;
        const gaps = [];
        for (let p = low; p <= high; p++) {
          let white = 0,
            dark = 0,
            count = 0;
          if (p < high) {
            const inset = Math.floor((other1 - other0) * 0.045);
            for (let v = other0 + inset; v < other1 - inset; v += 3) {
              const k = axis === 'y' ? p * w + v : v * w + p;
              white += mask[k];
              dark += darkMask?.[k] || 0;
              count++;
            }
          }
          if (count && Math.max(white, dark) / count > 0.91) {
            if (start < 0) start = p;
          } else if (start >= 0) {
            if (p - start >= Math.max(3, (high - low) * 0.0035)) gaps.push([start, p]);
            start = -1;
          }
        }
        gaps.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
        for (const [a, b] of gaps) {
          const cut = Math.floor((a + b) / 2),
            before = items.filter((t) => (axis === 'y' ? t.y1 : t.x1) <= cut),
            after = items.filter((t) => (axis === 'y' ? t.y0 : t.x0) >= cut);
          if (!before.length || !after.length || before.length + after.length !== items.length) continue;
          const r1 = axis === 'y' ? [x0, y0, x1, cut] : [x0, y0, cut, y1],
            r2 = axis === 'y' ? [x0, cut, x1, y1] : [cut, y0, x1, y1],
            one = divide(before, r1, depth + 1),
            two = divide(after, r2, depth + 1);
          return axis === 'x' && rtl ? two.concat(one) : one.concat(two);
        }
      }
      return fallback(items);
    }
    const ordered = divide(boxes, [0, 0, w, h], 0);
    let panel = 0,
      last = -1;
    for (const b of ordered) {
      if (last !== b.group) {
        panel++;
        last = b.group;
      }
      b.panel = panel;
    }
    return ordered;
  }
  // Reject publication furniture before any dictionary repair or translation.
  function isMetadata(raw) {
    const t = String(raw || '')
      .normalize('NFKC')
      .trim();
    if (!t) return true;
    const flat = t.replace(/\s+/gu, ' ');
    if (/^[\s#№.·|—–\-()\[\]<>]*\d+(?:\s*[/|–-]\s*\d+)?[\s.·|—–\-()\[\]<>]*$/u.test(flat)) return true;
    if (
      /^(?:p(?:ág(?:ina)?|age)?\.?|pag(?:ina|e)?\.?|第)\s*[:#]?\s*\d+(?:\s*(?:de|of|\/)\s*\d+)?\s*(?:頁|页|ページ)?[.]*$/iu.test(
        flat,
      )
    )
      return true;
    if (/^(?:[IVXLCDM]{2,8}|[—–-]\s*[IVXLCDM]+\s*[—–-])$/u.test(flat)) return true;
    if (
      /©|\bcopyright\b|todos os direitos reservados|all rights reserved|derechos reservados|著作権|版權所有|版权所有/iu.test(
        flat,
      )
    )
      return true;
    if (
      /^(?:https?:\/\/|www\.|@[\w.-]+$)|\b(?:https?:\/\/|www\.)\S+|^[\w.-]+\.(?:com|net|org|br|io|me|site)(?:\/\S*)?$/iu.test(
        flat,
      )
    )
      return true;
    if (
      /^(?:scanlation|scan(?:s| team)?|tradu[cç][aã]o|traduzido(?: por)?|revis[aã]o|edi[cç][aã]o|digitaliza[cç][aã]o|diagrama[cç][aã]o|cr[eé]ditos|translation|translated by|typeset(?:ting)?|proofread(?:ing)?|editor|publisher|lettering|cleaning|raw provider|read online|leia online|isbn|issn)(?:\s*[:：—–-]|\s+(?:por|by)\b)/iu.test(
        flat,
      )
    )
      return true;
    return /^(?:página|page|pag\.?|pág\.?)\s+[IVXLCDM]+[.]?$/iu.test(flat);
  }
  // In optional recovery, OCR covers the page. Reject marginal regions before grouping.
  function recoveryFilter(lines, w, h) {
    return lines.filter((l) => {
      const b = l.bbox;
      if (!b || isMetadata(l.text)) return false;
      const x = centerX(b) / w,
        y = centerY(b) / h;
      return x > 0.035 && x < 0.965 && y > 0.065 && y < 0.935 && b.y0 >= h * 0.018 && b.y1 <= h * 0.982;
    });
  }
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function crop(source, b, alternate = false) {
    const w = width(b),
      h = height(b),
      c = canvas(w + 24, h + 24),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < h; y++)
      if (b.right[y] - b.left[y] > 5)
        ctx.rect(12 + b.left[y] + 2, 12 + y, Math.max(0, b.right[y] - b.left[y] - 3), 1);
    ctx.clip();
    if (b.inverse) ctx.filter = 'invert(1)';
    ctx.drawImage(source, b.x0, b.y0, w, h, 12, 12, w, h);
    ctx.restore();
    const img = ctx.getImageData(0, 0, c.width, c.height),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      const g = alternate
        ? v >= 138
          ? 255
          : 0
        : v >= 175
          ? 255
          : v < 45
            ? 0
            : Math.round(((v - 45) * 255) / 130);
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
    if (alternate && h < 230) {
      const k = Math.min(2, Math.max(1, 230 / h)),
        large = canvas(Math.round(c.width * k), Math.round(c.height * k * (w > h * 2 && h < 150 ? 1.35 : 1)));
      large.getContext('2d').drawImage(c, 0, 0, large.width, large.height);
      c.width = c.height = 1;
      return large;
    }
    return c;
  }
  const blob = (c) =>
    new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(Error('Falha ao preparar OCR.'))), 'image/png'),
    );
  // A balloon is one paragraph. Recompose only hyphens at a physical line end,
  // not literal hyphens, dialogue dashes, or negative numbers within a line.
  function paragraph(raw, vertical = false) {
    return String(raw || '')
      .normalize('NFC')
      .replace(/\r\n?/g, '\n')
      .replace(/\u00ad[ \t]*(?:\n[ \t]*)?/gu, '')
      .replace(/(\p{L})[-\u2010][ \t]*\n[ \t]*(?=\p{L})/gu, '$1')
      .split(/\n+/u)
      .map((t) => t.trim().replace(/[\t ]+/g, ' '))
      .filter(Boolean)
      .join(vertical ? '' : ' ')
      .trim();
  }
  function combine(lines, vertical) {
    const sorted = lines
      .slice()
      .sort((a, b) => (vertical ? b.bbox.x0 - a.bbox.x0 : a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0));
    return paragraph(
      sorted
        .map((l) => l.text.trim())
        .filter(Boolean)
        .join('\n'),
      vertical,
    );
  }
  // Recovery OCR has no balloon boundaries: merge only adjacent, overlapping lines
  // with comparable heights. Never merge unrelated side-by-side dialogue.
  function recoveryParagraphs(lines, vertical) {
    if (vertical) return lines.map((l) => paragraph(l.text, true)).filter(Boolean);
    const groups = [];
    for (const line of lines) {
      const b = line.bbox,
        h = height(b);
      let best = null,
        bestScore = -Infinity;
      for (const g of groups) {
        const a = g.last.bbox,
          ph = height(a),
          overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0),
          gap = b.y0 - a.y1,
          hyphen = /\p{L}[-\u2010]\s*$/u.test(g.lines.at(-1).text);
        if (
          h > 0 &&
          ph > 0 &&
          gap >= -Math.min(h, ph) * 0.2 &&
          gap <= Math.max(h, ph) * (hyphen ? 1.2 : 0.65) &&
          Math.min(h, ph) / Math.max(h, ph) >= 0.55 &&
          overlap >= Math.min(width(a), width(b)) * 0.35
        ) {
          const score = overlap / Math.min(width(a), width(b)) - Math.abs(gap) / Math.max(h, ph);
          if (score > bestScore) {
            best = g;
            bestScore = score;
          }
        }
      }
      if (best) {
        best.lines.push(line);
        best.last = line;
      } else groups.push({ lines: [line], last: line });
    }
    return groups.map((g) => combine(g.lines, false)).filter(Boolean);
  }

  // Preserve paragraph boundaries in the extracted text, but group consecutive
  // balloons into short speech requests to avoid a network startup per balloon.
  function speechSegments(raw, page, chunk, limit = 550) {
    const paragraphs = String(raw || '')
        .replace(/\r\n?/g, '\n')
        .split(/\n[ \t]*\n+/u)
        .map((t) => paragraph(t))
        .filter(Boolean),
      out = [];
    let pending = '';
    const flush = () => {
      if (pending) {
        out.push({ text: pending, page, endPage: page, boundaries: [] });
        pending = '';
      }
    };
    for (const p of paragraphs) {
      const spoken = /[.!?…。！？,;:][”»"’')\]]*$/u.test(p) ? p : p + '.';
      if (spoken.length > limit) {
        flush();
        for (const text of chunk(spoken)) out.push({ text, page, endPage: page, boundaries: [] });
        continue;
      }
      if (pending && pending.length + 1 + spoken.length > limit) flush();
      pending += (pending ? ' ' : '') + spoken;
    }
    flush();
    return out;
  }

  // Consensus never invents a word: it selects a complete observed reading.
  const canonical = (s) =>
    String(s || '')
      .normalize('NFC')
      .toLocaleLowerCase('pt-BR')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  function consensus(readings, min = 68) {
    const valid = readings.filter(
      (x) => x && x.clean && !isMetadata(x.text) && x.avg >= min && x.meaningful >= 0.8,
    );
    const groups = new Map();
    for (const r of valid) {
      const k = canonical(r.text);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const ranked = [...groups.values()].sort(
      (a, b) => b.length - a.length || Math.max(...b.map((x) => x.avg)) - Math.max(...a.map((x) => x.avg)),
    );
    const winner = ranked[0] || [],
      best = winner.slice().sort((a, b) => {
        const score = (r) => r.avg + (/[.!?…。？！]$/u.test(r.text) ? 2 : 0);
        return score(b) - score(a);
      })[0];
    const agreed = winner.length >= 2 && (!ranked[1] || winner.length > ranked[1].length);
    return {
      text: best?.text || '',
      suggestion: best?.clean || '',
      accepted: agreed,
      confidence: best?.avg || 0,
      votes: winner.length,
      alternatives: readings
        .filter((x) => x?.text && !isMetadata(x.text))
        .map((x) => ({ text: x.text, confidence: x.avg })),
    };
  }
  function looseLines(lines, regions, w, h, rtl, vertical) {
    // Unbounded writing stays in the review queue even at high confidence.
    const candidates = recoveryFilter(lines, w, h)
      .filter((l) => {
        if (l.confidence < 62 || !/[\p{L}]{2}/u.test(l.text) || !l.bbox) return false;
        const b = l.bbox,
          area = width(b) * height(b);
        if (area <= 0 || area > w * h * 0.1) return false;
        return !regions.some((r) => {
          const overlap =
            Math.max(0, Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0)) *
            Math.max(0, Math.min(r.y1, b.y1) - Math.max(r.y0, b.y0));
          return (
            overlap / area > 0.22 ||
            (centerX(b) >= r.x0 && centerX(b) <= r.x1 && centerY(b) >= r.y0 && centerY(b) <= r.y1)
          );
        });
      })
      .slice(0, 60);
    const groups = [];
    for (const line of candidates.sort(
      (a, b) => a.bbox.y0 - b.bbox.y0 || (rtl ? -1 : 1) * (a.bbox.x0 - b.bbox.x0),
    )) {
      const b = line.bbox;
      const group = vertical
        ? null
        : groups.find((g) => {
            const a = g.at(-1).bbox,
              gap = b.y0 - a.y1;
            return (
              gap >= -2 &&
              gap < Math.max(height(a), height(b)) * 0.85 &&
              Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.4 * Math.min(width(a), width(b))
            );
          });
      if (group) group.push(line);
      else groups.push([line]);
    }
    return groups.slice(0, 24).map((group) => {
      const boxes = group.map((l) => l.bbox);
      const [x0, y0, x1, y1] = ['x0', 'y0', 'x1', 'y1'].map((k, i) =>
        (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[k])),
      );
      return {
        x0,
        y0,
        x1,
        y1,
        loose: true,
        box: [x0 / w, y0 / h, x1 / w, y1 / h],
        type: 'texto solto',
        text: combine(group, vertical),
        accepted: false,
        confidence: Math.min(...group.map((l) => l.confidence)),
        votes: 1,
        alternatives: [],
      };
    });
  }
  function mergeNeural(boxes, results, w, h) {
    const out = boxes.slice(),
      area = (b) => width(b) * height(b);
    for (const item of results?.boxes || []) {
      if (
        item.label !== 0 ||
        item.score < 0.55 ||
        !Array.isArray(item.rect) ||
        item.rect.length !== 4 ||
        !item.rect.every(Number.isFinite)
      )
        continue;
      const [a, b, c, d] = item.rect,
        x0 = Math.max(0, Math.floor((a * w) / results.width)),
        y0 = Math.max(0, Math.floor((b * h) / results.height)),
        x1 = Math.min(w, Math.ceil((c * w) / results.width)),
        y1 = Math.min(h, Math.ceil((d * h) / results.height));
      const v = { x0, y0, x1, y1 };
      if (width(v) < 15 || height(v) < 12 || area(v) > w * h * 0.25) continue;
      const same = out.find((r) => {
        const ov =
          Math.max(0, Math.min(r.x1, x1) - Math.max(r.x0, x0)) *
          Math.max(0, Math.min(r.y1, y1) - Math.max(r.y0, y0));
        return (
          ov / Math.max(1, Math.min(area(r), area(v))) > 0.72 &&
          Math.min(area(r), area(v)) / Math.max(area(r), area(v)) > 0.4
        );
      });
      if (same) {
        same.neural = true;
        continue;
      }
      out.push({
        ...v,
        left: new Int32Array(height(v)),
        right: new Int32Array(height(v)).fill(width(v) - 1),
        neural: true,
        outline: 1,
        colored: false,
        rectangular: false,
      });
    }
    return out;
  }
  // Limit simultaneous full-resolution pixel buffers when flipping pages rapidly.
  let geometryQueue = Promise.resolve(), warmWorker, idleTimer;
  function geometry(canvas, rtl, neural) {
    const run = async () => {
      const width = canvas.width,
        height = canvas.height;
      const pixels = () => canvas.getContext('2d').getImageData(0, 0, width, height).data;
      if (typeof Worker !== 'undefined' && /^https?:$/.test(globalThis.location?.protocol || '')) {
        let worker, timer;
        try {
          clearTimeout(idleTimer);
          worker = warmWorker || new Worker('/comic-geometry.js');warmWorker=null;
          const result=await new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(Error('Detector ocupado')), 20000);
            worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.ordered));
            worker.onmessageerror = reject;
            worker.onerror = (e) => {
              e.preventDefault();
              reject(Error(e.message));
            };
            const rgba = pixels();
            worker.postMessage({ pixels: rgba, width, height, rtl, neural }, [rgba.buffer]);
          });
          worker.onmessage=worker.onerror=worker.onmessageerror=null;
          warmWorker=worker;worker=null;
          idleTimer=setTimeout(()=>{warmWorker?.terminate();warmWorker=null},30000);
          return result;
        } catch {
          /* Browsers with workers disabled can run the same detector inline. */
        } finally {
          clearTimeout(timer);
          worker?.terminate();
        }
      }
      const { boxes, mask, darkMask } = detect(pixels(), width, height);
      const found = neural ? mergeNeural(boxes, neural, width, height) : boxes;
      return order(found, rtl, mask, width, height, darkMask);
    };
    const result = geometryQueue.then(run, run);
    geometryQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  async function read(image, opts, ocr, notify = () => {}) {
    if (root.HQ14) {
      try {
        const saved = await root.HQ14.page(image, opts);
        if (saved) return saved;
      } catch {
        notify('Usando reconhecimento local…');
      }
    }
    const bm = await createImageBitmap(image);
    let c;
    try {
      const scale = Math.min(3.25, (opts.fresh ? 2800 : 2080) / Math.max(bm.width, bm.height));
      c = canvas(Math.max(1, Math.round(bm.width * scale)), Math.max(1, Math.round(bm.height * scale)));
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bm, 0, 0, c.width, c.height);
    } finally {
      bm.close();
    }
    notify('Detectando balões…');
    const picture=(opts.discover||opts.vision)?blob(c):null;
    const locatorTask=picture?.then(data=>ocr(data,opts.lang,notify,opts.lang==='jpn_vert',true,opts.lang==='jpn_vert'?5:11)).catch(()=>[]);
    let neural = null,
      engine = 'Contornos + OCR LSTM';
    if (opts.vision) {
      try {
        notify('Modelo neural de balões…');
        const model = await opts.vision(await picture);
        if (!model || !Array.isArray(model.boxes) || !model.width || !model.height)
          throw Error('Resposta inválida');
        neural = model;
        engine = 'RT-DETR + contornos + OCR LSTM';
      } catch (e) {
        engine = 'Contornos + OCR LSTM (modelo neural indisponível)';
        notify(engine);
      }
    }
    const proposals = await geometry(c, opts.rtl, neural),
      vertical = opts.lang === 'jpn_vert',
      out = [],
      review = [];
    let retries = 0,
      uncertain = 0;
    // Full-page OCR is ONLY a geometric locator. A line cannot be narrated
    // unless its bounding box lies inside the detected balloon interior.
    let located = [];
    if (proposals.length || opts.discover) {
      try {
        notify('Localizando linhas dentro das regiões…');
        located = await (locatorTask||blob(c).then(data=>ocr(data,opts.lang,notify,vertical,true,vertical?5:11)));
      } catch {}
    }
    function belongs(line, b) {
      const q = line.bbox;
      if (!q || q.x0 < b.x0 - 2 || q.x1 > b.x1 + 2 || q.y0 < b.y0 - 2 || q.y1 > b.y1 + 2) return false;
      let covered = 0,
        total = 0;
      for (let y = q.y0 + 1; y < q.y1; y += Math.max(1, Math.floor(height(q) / 5)))
        for (let x = q.x0 + 1; x < q.x1; x += Math.max(1, Math.floor(width(q) / 8))) {
          const yy = Math.floor(y - b.y0),
            xx = x - b.x0;
          total++;
          if (yy >= 0 && yy < b.left.length && xx >= b.left[yy] && xx <= b.right[yy]) covered++;
        }
      return total > 0 && covered / total >= 0.85;
    }
    const assigned = new Map(proposals.map((b) => [b, []]));
    for (const line of located) {
      const candidates = proposals
        .filter((b) => belongs(line, b))
        .sort((a, b) => width(a) * height(a) - width(b) * height(b));
      if (candidates.length) assigned.get(candidates[0]).push(line);
    }
    // Full scan is kept on fresh OCR. In normal mode, bypass weak contours
    // before packing the atlas, but retain independent evidence from real lines.
    const ordered =
      opts.fresh || vertical || opts.lang !== 'por' || !root.HQ14
        ? proposals
        : proposals.filter(
            (r) =>
              r.neural ||
              r.regionScore == null ||
              r.regionScore >= (proposals.length > 20 ? 0.38 : 0.17) ||
              (r.inverse && r.regionScore > 0.13) ||
              assigned.get(r).some((l) => l.confidence >= 68 && /[\p{L}]{2}/u.test(l.text)),
          );
    const priority = new Set(
      ordered
        .slice()
        .sort((a, b) => {
          const rank = (r) =>
            (r.regionScore ?? 0.5) * 3 +
            Math.min(1, r.outline) * 3 +
            Number(r.rectangular) * 0.5 +
            Number(!r.colored) * 0.6 +
            Number(assigned.get(r).length > 0) * 4;
          return rank(b) - rank(a);
        })
        .slice(0, 24),
    );
    // Pack multiple regions into a single OCR image; batch size bounds memory.
    let start=0;
    async function prepareBatch() {
      const batch = [],
        regions = [];
      let h = 0;
      while (start < ordered.length && batch.length < (vertical ? 1 : 10)) {
        const b = ordered[start],
          v = height(b) + 24;
        if (batch.length && h + v > 3100) break;
        batch.push(crop(c, b));
        regions.push(b);
        h += v + 24;
        start++;
      }
      const atlas = canvas(Math.max(...batch.map((x) => x.width)) + 24, h),
        ctx = atlas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, atlas.width, atlas.height);
      let y = 0;
      const spans = [];
      for (const tile of batch) {
        ctx.drawImage(tile, 12, y);
        spans.push({ y0: y, y1: y + tile.height });
        y += tile.height + 24;
        tile.width = tile.height = 1;
      }
      notify(`OCR · ${start}/${ordered.length} balões`);
      try{
        const data=await blob(atlas);
        atlas.width=atlas.height=1;
        return {lines:await ocr(data,opts.lang,notify,vertical,true),spans,regions};
      }finally{atlas.width=atlas.height=1}
    }
    const parallel=typeof NexoOCR!=='undefined'&&NexoOCR.capacity()>1;
    const pending=[];
    function fill(){
      while(start<ordered.length&&pending.length<(parallel?2:1))pending.push(prepareBatch().catch(error=>({error})));
    }
    fill();
    while(pending.length){
      const {error,lines,spans,regions}=await pending.shift();
      if(error)throw error;
      fill();
      for (let i = 0; i < spans.length; i++) {
        const span = spans[i],
          matched = lines.filter((l) => centerY(l.bbox) >= span.y0 && centerY(l.bbox) < span.y1),
          region = regions[i];
        const assess = (ls) => {
          const text = combine(ls, vertical),
            conf = ls.filter((l) => Number.isFinite(l.confidence) && l.confidence >= 0),
            avg = conf.length ? conf.reduce((n, l) => n + l.confidence, 0) / conf.length : 0;
          let meaningful = 1,
            wordCount = (text.match(/\p{L}+/gu) || []).length,
            clean = text,
            bad = 0;
          if (opts.lang === 'por' && typeof NexoComicSpeech !== 'undefined') {
            const repaired = NexoComicSpeech.repair(text);
            clean = repaired.text;
            bad = repaired.discarded;
            meaningful = clean ? Math.max(0, 1 - bad / Math.max(1, wordCount)) : 0;
          }
          return { text, clean, avg, meaningful, wordCount, bad, score: avg * 0.65 + meaningful * 35 };
        };
        const a = assess(matched),
          locator = assess(assigned.get(region) || []),
          threshold = region.colored ? 78 : 68;
        const readings = [a, locator];
        const symbols = root.HQ14?.symbols;
        a.words = symbols?.(matched, region.x0 - 24, region.y0 - span.y0 - 12, 1, 1);
        locator.words = symbols?.(assigned.get(region) || [], 0, 0, 1, 1);
        let verdict = consensus(readings, threshold);
        if (!verdict.accepted && priority.has(region) && retries < 24) {
          retries++;
          notify('Conferindo balão com OCR alternativo…');
          const tile = crop(c, region, true);
          try {
            const again = await ocr(await blob(tile), opts.lang, notify, vertical, true, vertical ? 5 : 6);
            const alt = assess(again);
            alt.words = symbols?.(
              again,
              region.x0 - 12,
              region.y0 - 12,
              (width(region) + 24) / tile.width,
              (height(region) + 24) / tile.height,
            );
            readings.push(alt);
          } catch {
          } finally {
            tile.width = tile.height = 1;
          }
          verdict = consensus(readings, threshold);
        }
        // Refuse ambiguous or partially discarded text rather than quietly changing its meaning.
        const accepted =
          verdict.accepted &&
          readings.filter(
            (x) => canonical(x.text) === canonical(verdict.text) && x.bad === 0 && x.avg >= threshold,
          ).length >= 2;
        const chosen = verdict.text && !isMetadata(verdict.text) ? verdict.text : '';
        if (
          !accepted &&
          !region.neural &&
          !vertical &&
          (width(region) < c.width * 0.027 || height(region) < c.height * 0.018) &&
          !assigned.get(region).length &&
          verdict.confidence < 72
        )
          continue;

        const best = readings
          .filter((v) => v.words?.length)
          .sort(
            (a, b) =>
              Number(canonical(b.text) === canonical(chosen)) -
                Number(canonical(a.text) === canonical(chosen)) || b.avg - a.avg,
          )[0];
        if (
          !accepted &&
          !region.neural &&
          !region.inverse &&
          !region.rectangular &&
          region.regionScore < 0.08 &&
          !best &&
          !chosen
        )
          continue;
        if (accepted) out.push(chosen);
        else uncertain++;
        review.push({
          panel: region.panel || 1,
          words: best?.words || [],
          dims: [c.width, c.height],
          x0: region.x0,
          y0: region.y0,
          x1: region.x1,
          y1: region.y1,
          box: [region.x0 / c.width, region.y0 / c.height, region.x1 / c.width, region.y1 / c.height],
          type: region.inverse ? 'balão escuro' : region.rectangular ? 'narração' : 'balão',
          text: chosen || verdict.alternatives[0]?.text || '',
          accepted,
          confidence: verdict.confidence,
          votes: verdict.votes,
          alternatives: verdict.alternatives,
        });
      }
    }
    // Strict comics mode never narrates whole-page recovery.
    if (opts.discover) {
      const extra = looseLines(located, ordered, c.width, c.height, opts.rtl, vertical);
      uncertain += extra.length;
      // Preserve established panel order and insert proposals for review without speaking them.
      for (const proposal of extra) {
        const at = review.findIndex((r) => centerY(r) > proposal.y1);
        review.splice(at < 0 ? review.length : at, 0, proposal);
      }
    }
    if (opts.lang === 'por' && root.HQ14) await root.HQ14.suggest(review, c).catch(() => {});
    const fallback = false;
    c.width = c.height = 1;
    return {
      text: out.join('\n\n'),
      count: out.length,
      candidates: review.length,
      fallback,
      uncertain,
      review,
      engine,
    };
  }
  const api = {
    looseLines,
    detect,
    order,
    combine,
    paragraph,
    recoveryParagraphs,
    speechSegments,
    read,
    isMetadata,
    recoveryFilter,
    consensus,
    mergeNeural,
    canonical,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NexoComic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
