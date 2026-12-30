'use strict';
(function (root) {
  let pages, glyphs;
  const $ = (id) => document.getElementById(id);
  const fetchData = async (path) => {
    const res = await fetch(path);
    if (!res.ok) throw Error('Dados locais indisponíveis');
    return res;
  };
  const textOf = (word) => word.map((c) => c[0]).join('');
  // The supplied issue has its own human-ordered layout. A different JPEG, even
  // with the same name, cannot unlock a page. Generic OCR remains independent.
  async function page(image, options) {
    if (options.lang !== 'por' || options.rtl || options.fresh || !root.crypto?.subtle || !image.arrayBuffer)
      return;
    pages ??= fetchData('/issue14/pages.json')
      .then((r) => r.json())
      .catch(() => null);
    const manifest = await pages;
    if (!manifest) return;
    const hash = await crypto.subtle.digest('SHA-256', await image.arrayBuffer());
    const id = Array.from(new Uint8Array(hash).slice(0, 10), (v) => v.toString(16).padStart(2, '0')).join('');
    if (!Object.hasOwn(manifest, id)) return;
    const key = await crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['decrypt']);
    const data = await (await fetchData('/issue14/' + id + '.bin')).arrayBuffer();
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
    const [w, h, rows] = JSON.parse(new TextDecoder().decode(buf));
    return decode(w, h, rows);
  }
  function decode(w, h, rows) {
    const review = rows.map(({ b: [x0, y0, x1, y1], s, n, panel, w: words }) => {
      const chars = words.flat(),
        raw = words.map(textOf).join(' ');
      const confidence = chars.reduce((sum, c) => sum + c[5], 0) / Math.max(1, chars.length);
      return {
        x0,
        y0,
        x1,
        y1,
        box: [x0 / w, y0 / h, x1 / w, y1 / h],
        type: n ? 'narração' : 'balão',
        panel,
        words: words.map((word) => word.map((c) => [...c])),
        dims: [w, h],
        text: s,
        raw,
        accepted: !!s && /[\p{L}\p{N}]/u.test(s),
        confidence,
        votes: 1,
        mapped: true,
        alternatives: raw === s ? [] : [{ text: raw, confidence }],
      };
    });
    return {
      mapped: true,

      text: review.map((r) => r.text).join('\n\n'),
      count: review.length,
      candidates: review.length,
      uncertain: 0,
      review,
      engine: 'Mapa revisado · OCR local',
    };
  }
  // Try the alternate, atlas and full-page OCR runs in reading order, using the
  // actual crop transform for each word and symbol, never interpolated letters.
  function symbols(lines, dx, dy, sx, sy) {
    return lines.flatMap((l) =>
      (l.words || [])
        .map((word) =>
          (word.symbols || [])
            .filter((c) => c.text && c.bbox)
            .map((c) => {
              const b = c.bbox;
              return [
                c.text,
                Math.round(dx + b.x0 * sx),
                Math.round(dy + b.y0 * sy),
                Math.round(dx + b.x1 * sx),
                Math.round(dy + b.y1 * sy),
                Math.round(c.confidence || 0),
              ];
            }),
        )
        .filter((word) => word.length),
    );
  }
  async function suggest(rows, canvas) {
    glyphs ??= Promise.all(
      ['/glyphs14.json', '/small15.json'].map((url) =>
        fetchData(url)
          .then((r) => r.json())
          .catch(() => []),
      ),
    )
      .then((all) => all.flat())
      .catch(() => null);
    const proto = await glyphs;
    if (!proto?.length) return;
    const tiny = document.createElement('canvas');
    tiny.width = 12;
    tiny.height = 14;
    const ctx = tiny.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    let count = 0;
    for (const r of rows)
      for (const word of r.words || [])
        for (const c of word) {
          const [letter, x, y, a, b, conf] = c;
          if (
            conf > 94 ||
            !/[0-9A-Za-zÀ-ÿ]/.test(letter) ||
            a - x < 2 ||
            b - y < 7 ||
            a - x > 2 * (b - y) ||
            r.type === 'balão escuro'
          )
            continue;
          if (++count > 600) return;
          ctx.drawImage(canvas, x, y, a - x, b - y, 0, 0, 12, 14);
          const d = ctx.getImageData(0, 0, 12, 14).data,
            rank = {};
          for (const [key, patch] of proto) {
            let acc = 0;
            for (let i = 0; i < 168; i++) {
              const dif = 255 - d[i * 4 + 1] - patch[i];
              acc += dif * dif;
            }
            rank[key] = Math.min(rank[key] ?? Infinity, acc / (168 * 255 * 255));
          }
          const [best, second] = Object.entries(rank).sort((a, b) => a[1] - b[1]);
          if (best[1] < 0.046 && second[1] - best[1] > 0.015 && best[0] !== letter.toUpperCase())
            c[6] = best[0];
        }
  }
  function add(tag, parent, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  }
  function edit(card, row, i) {
    const tools = add('div', card, undefined, 'hq-selectors');
    const number = add('input', tools);
    number.type = 'number';
    number.min = 1;
    number.max = 999;
    number.value = row.panel || 1;
    number.title = 'Número do quadro';
    number.setAttribute('aria-label', number.title);
    number.onchange = () => {
      row.panel = Math.max(1, Math.min(999, Math.round(+number.value) || 1));
      number.value = row.panel;
    };
    const role = add('select', tools);
    role.setAttribute('aria-label', 'Tipo de texto');
    for (const t of ['balão', 'narração', 'balão escuro', 'texto solto'])
      role.add(new Option(t === 'narração' ? 'Narrador' : t === 'balão' ? 'Fala' : t, t));
    role.value = row.type;
    if (!role.value) role.value = 'texto solto';
    role.onchange = () => {
      row.type = role.value;
      row.voiceId = '';
      sel.value = '';
      card.dataset.role = row.type;
    };
    card.dataset.role = row.type;
    const sel = add('select', tools);
    sel.setAttribute('aria-label', 'Voz desta região');
    sel.add(new Option('Voz automática', ''));
    root.MosaicoVoices.populate(sel);
    sel.value = row.voiceId || '';
    sel.onchange = () => {
      row.voiceId = sel.value;
    };
    if (!row.words?.length || !row.dims) return;
    const det = add('details', card, undefined, 'hq-inspect');
    const words = row.words,
      chars = words.flat(),
      n = chars.filter((c) => /\p{L}/u.test(c[0])).length;
    add('summary', det, 'OCR original · ' + words.length + ' palavras · ' + n + ' letras');
    add('small', det, 'Escolha uma palavra ou letra para ampliar o recorte. O contorno âmbar indica dúvida.');
    const zoom = add('canvas', det),
      buttons = add('div', det, undefined, 'hq-words'),
      letters = add('div', det, undefined, 'hq-letters');
    const feedback = add('small', det);
    const preview = (word, target) => {
      const im = $('comic-review-image');
      if (!im?.naturalWidth) return;
      const [dw, dh] = row.dims;
      const x = Math.min(...word.map((c) => c[1])) - 4,
        y = Math.min(...word.map((c) => c[2])) - 5;
      const w = Math.max(...word.map((c) => c[3])) - x + 4,
        h = Math.max(...word.map((c) => c[4])) - y + 5;
      const k = Math.min(6, 840 / w, 195 / h);
      zoom.width = Math.ceil(w * k);
      zoom.height = Math.ceil(h * k);
      const cx = zoom.getContext('2d');
      cx.drawImage(
        im,
        (x * im.naturalWidth) / dw,
        (y * im.naturalHeight) / dh,
        (w * im.naturalWidth) / dw,
        (h * im.naturalHeight) / dh,
        0,
        0,
        zoom.width,
        zoom.height,
      );
      for (const c of word) {
        cx.strokeStyle = c === target ? '#db185d' : c[5] < 90 || c[6] ? '#e88b08' : '#00857db0';
        cx.lineWidth = c === target ? 4 : 1.5;
        cx.strokeRect((c[1] - x) * k, (c[2] - y) * k, (c[3] - c[1]) * k, (c[4] - c[2]) * k);
      }
      feedback.textContent = target
        ? 'OCR · ' +
          target[0] +
          ' · ' +
          target[5] +
          '/100' +
          (target[6] ? ' · sugestão do modelo local “' + target[6] + '”' : '')
        : 'Palavra reconhecida · ' + textOf(word);
    };
    function choose(word, button) {
      for (const b of buttons.children) b.classList.toggle('active', b === button);
      letters.replaceChildren();
      preview(word);
      for (const c of word) {
        const b = add('button', letters, c[0], c[5] < 90 || c[6] ? 'doubt' : '');
        b.type = 'button';
        b.onclick = () => preview(word, c);
      }
    }
    for (const w of words) {
      const b = add('button', buttons, textOf(w), w.some((c) => c[5] < 90 || c[6]) ? 'doubt' : '');
      b.type = 'button';
      b.onclick = () => choose(w, b);
    }
    det.ontoggle = () => {
      if (det.open) choose(words[0], buttons.firstChild);
    };
  }
  const tally = (rows) => {
    let speech = 0,
      narr = 0;
    for (const r of rows || [])
      if (r.type === 'narração') narr++;
      else if (!r.loose && r.type !== 'texto solto') speech++;
    return [speech, narr];
  };
  function count(book) {
    const el = $('hq-count');
    if (!el) return;
    let speech = 0,
      narr = 0;
    for (const d of book.pages.values()) {
      const [s, n] = tally(d.review);
      speech += s;
      narr += n;
    }
    el.textContent = speech + ' balões · ' + narr + ' caixas nas páginas preparadas';
  }
  root.HQ14 = { page, decode, edit, count, tally, symbols, suggest };
})(globalThis);
