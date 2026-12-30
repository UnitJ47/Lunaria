/* Local save codecs. LZ-String compatible bitstream, implemented here. */
(function (root) {
  'use strict';
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const max = 64 * 1024 * 1024,
    own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function lzDecode(s) {
    s = s.trim();
    let pos = 0,
      bit = 0;
    function read(n) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        if (pos >= s.length) throw Error('Fluxo LZ incompleto');
        let a = alphabet.indexOf(s[pos]);
        if (a < 0) throw Error('Base64 inválido');
        v |= ((a >> (5 - bit)) & 1) << i;
        if (++bit === 6) {
          bit = 0;
          pos++;
        }
      }
      return v;
    }
    let dict = [null, null, null],
      size = 4,
      width = 3,
      remaining = 4;
    let first = read(2);
    if (first === 2) return '';
    if (first > 1) throw Error('Cabeçalho LZ inválido');
    let prev = String.fromCharCode(read(first ? 16 : 8));
    dict[3] = prev;
    let out = [prev],
      len = 1;
    function use() {
      if (--remaining === 0) {
        remaining = 2 ** width;
        width++;
      }
    }
    while (true) {
      let code = read(width);
      if (code === 2) return out.join('');
      if (code < 2) {
        dict[size] = String.fromCharCode(read(code ? 16 : 8));
        code = size++;
        use();
      }
      let entry = dict[code];
      if (entry === undefined && code === size) entry = prev + prev[0];
      if (typeof entry !== 'string') throw Error('Dicionário LZ inválido');
      len += entry.length;
      if (len > max) throw Error('Save descompactado excede 64 MB');
      out.push(entry);
      dict[size++] = prev + entry[0];
      use();
      prev = entry;
    }
  }
  function lzEncode(s) {
    let dict = new Map(),
      fresh = new Set(),
      size = 3,
      width = 2,
      remaining = 2,
      acc = 0,
      bits = 0,
      out = [];
    function write(v, n) {
      for (let i = 0; i < n; i++) {
        acc = (acc << 1) | ((v >> i) & 1);
        if (++bits === 6) {
          out.push(alphabet[acc]);
          acc = bits = 0;
        }
      }
    }
    function use() {
      if (--remaining === 0) {
        remaining = 2 ** width;
        width++;
      }
    }
    function emit(w) {
      if (fresh.has(w)) {
        let c = w.charCodeAt(0);
        write(c < 256 ? 0 : 1, width);
        write(c, c < 256 ? 8 : 16);
        fresh.delete(w);
        use();
      } else write(dict.get(w), width);
      use();
    }
    let w = '';
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (!dict.has(c)) {
        dict.set(c, size++);
        fresh.add(c);
      }
      let wc = w + c;
      if (dict.has(wc)) {
        w = wc;
      } else {
        emit(w);
        dict.set(wc, size++);
        w = c;
      }
    }
    if (w) emit(w);
    write(2, width);
    if (bits) write(0, 6 - bits);
    while (out.length % 4) out.push('=');
    return out.join('');
  }
  const utf = new TextDecoder('utf-8', { fatal: true }),
    enc = new TextEncoder();
  async function transform(bytes, mode, format='deflate') {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(mode === 'compress' ? new CompressionStream(format) : new DecompressionStream(format));
    let reader = stream.getReader(),
      chunks = [],
      n = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > max) {
        await reader.cancel();
        throw Error('Save excede 64 MB descompactado');
      }
      chunks.push(value);
    }
    let result = new Uint8Array(n),
      at = 0;
    for (const c of chunks) {
      result.set(c, at);
      at += c.length;
    }
    return result;
  }
  function binaryString(b) {
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return s;
  }
  function parse(s) {
    let j = JSON.parse(s.replace(/^\uFEFF/, ''), (k, v) => {
      if (typeof v === 'number' && (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))))
        throw Error('Número fora da precisão suportada. O arquivo foi preservado.');
      return v;
    });
    if (!j || typeof j !== 'object') throw Error('Save não contém objeto JSON');
    return j;
  }
  async function decode(bytes, name = '') {
    bytes = new Uint8Array(bytes);
    if (bytes.length > max) throw Error('Arquivo excede 64 MB');
    if(bytes[0]===80&&bytes[1]===75&&typeof RenSave!=='undefined')return RenSave.decode(bytes);
    if(bytes[0]===31&&bytes[1]===139){
      const raw=await transform(bytes,'decompress','gzip');
      return {codec:'gzip',data:parse(utf.decode(raw))};
    }
    let text;
    try {
      text = utf.decode(bytes);
    } catch {}
    if (text && /^[\s\uFEFF]*[\[{]/.test(text)) return { codec: 'json', data: parse(text) };
    if (text && /^[A-Za-z0-9+/=\s]+$/.test(text)) {
      return { codec: 'mv', data: parse(lzDecode(text.replace(/\s/g, ''))) };
    }
    let errs = [];
    for (const codec of ['mz-utf8', 'zlib']) {
      try {
        let input = bytes;
        if (codec === 'mz-utf8') {
          if (!text || [...text].some((c) => c.charCodeAt(0) > 255)) continue;
          input = Uint8Array.from(text, (c) => c.charCodeAt(0));
        }
        return { codec, data: parse(utf.decode(await transform(input, 'decompress'))) };
      } catch (e) {
        errs.push(e.message);
      }
    }
    throw Error('Formato não reconhecido ou corrompido. ' + errs.join(' / '));
  }
  async function encode(data, codec) {
    let s = JSON.stringify(data);
    if (codec === 'json') return enc.encode(s);
    if(codec==='gzip')return transform(enc.encode(s),'compress','gzip');
    if (codec === 'mv') return enc.encode(lzEncode(s));
    let b = await transform(enc.encode(s), 'compress');
    return codec === 'mz-utf8' ? enc.encode(binaryString(b)) : b;
  }
  const ptr = (p) => '/' + p.map((k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
  function walk(o, fn, p = []) {
    if (o !== null && typeof o === 'object') {
      for (const k of Object.keys(o)) walk(o[k], fn, p.concat(k));
    } else fn(o, p);
  }
  function diff(a, b) {
    const result = [];
    function go(x, y, p, hasX = true, hasY = true) {
      if (!hasX || !hasY) {
        result.push({ path: ptr(p), kind: hasX ? 'Removido' : 'Adicionado', before: x, after: y, parts: p });
        return;
      }
      if (Object.is(x, y)) return;
      let ox = x !== null && typeof x === 'object',
        oy = y !== null && typeof y === 'object';
      if (ox && oy && Array.isArray(x) === Array.isArray(y)) {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
          go(x[k], y[k], p.concat(k), own(x, k), own(y, k));
      } else result.push({ path: ptr(p), kind: 'Alterado', before: x, after: y, parts: p });
    }
    go(a, b, []);
    return result;
  }
  function get(o, p) {
    for (const k of p) {
      if (!o || !own(o, k)) return undefined;
      o = o[k];
    }
    return o;
  }
  function set(o, p, value, allowNew = false) {
    if (!p.length || p.some((k) => ['__proto__', 'prototype', 'constructor'].includes(String(k))))
      throw Error('Caminho protegido');
    const parent = get(o, p.slice(0, -1)),
      k = p.at(-1);
    if (!parent || typeof parent !== 'object' || (!allowNew && !own(parent, k)))
      throw Error('Caminho inexistente');
    if (k === '@' || k === '@c' || k === '@r' || k === '@a') throw Error('Metadado de serialização protegido');
    parent[k] = value;
  }
  function rows(data, db = {}) {
    const out = [];
    const add = (cat, p, id, label, value) => out.push({ cat, p, id, label, value, path: ptr(p) });
    const label = (cat, id) => db[cat]?.[id] || '';
    const arrPath = (p) =>
      Array.isArray(get(data, p)) ? p : Array.isArray(get(data, p)?.['@a']) ? p.concat('@a') : p;
    if (get(data, ['party', '_gold']) !== undefined)
      add('Dinheiro', ['party', '_gold'], '—', 'Ouro', data.party._gold);
    for (const [key, cat] of [
      ['_items', 'Itens'],
      ['_weapons', 'Armas (jogo)'],
      ['_armors', 'Equipamentos'],
    ]) {
      const o = data.party?.[key];
      if (o && typeof o === 'object')
        for (const k of Object.keys(o))
          if (/^\d+$/.test(k)) add(cat, ['party', key, k], k, label(cat, k) || cat + ' #' + k, o[k]);
    }
    for (const [key, cat] of [
      ['variables', 'Variáveis'],
      ['switches', 'Interruptores'],
    ]) {
      const base = arrPath([key, '_data']),
        arr = get(data, base);
      if (Array.isArray(arr))
        for (let i = 1; i < arr.length; i++)
          if (arr[i] !== null && typeof arr[i] !== 'object')
            add(cat, base.concat(String(i)), i, label(cat, i) || cat + ' #' + i, arr[i]);
    }
    const actorBase = arrPath(['actors', '_data']),
      actors = get(data, actorBase);
    if (Array.isArray(actors))
      for (let i = 1; i < actors.length; i++) {
        let a = actors[i];
        if (!a || typeof a !== 'object') continue;
        let name = (typeof a._name === 'string' && a._name) || label('Atores', i) || 'Ator #' + i;
        const base = actorBase.concat(String(i));
        for (const [k, l] of [
          ['_hp', 'HP'],
          ['_mp', 'MP'],
          ['_tp', 'TP'],
          ['_level', 'Nível'],
        ])
          if (typeof a[k] === 'number') add('Atores', base.concat(k), i, name + ' · ' + l, a[k]);
        for (const k of Object.keys(a._exp || {}))
          if (/^\d+$/.test(k)) add('Atores', base.concat('_exp', k), i, name + ' · EXP classe ' + k, a._exp[k]);
        const skillBase = arrPath(base.concat('_skills')),
          skills = get(data, skillBase);
        for (const [k, id] of (Array.isArray(skills) ? skills : []).entries())
          if (typeof id === 'number')
            add(
              'Habilidades',
              skillBase.concat(String(k)),
              id,
              name + ' · ' + (label('Habilidades', id) || 'Habilidade #' + id),
              id,
            );
      }
    return out;
  }
  // Build a complete, typed preview before mutating any field. All writes go
  // through the same undoable transaction as the single-field editor.
  function planBatch(data, original, rows, action, input, find = '') {
    let textBytes = 0;
    const changes = [],
      paths = new Set();
    for (const row of rows) {
      const p = row.p,
        path = ptr(p),
        id = p.at(-1);
      const inventory = p[0] === 'party' && p.length === 3 && ['_items', '_weapons', '_armors'].includes(p[1]);
      const variable =
        ['variables', 'switches'].includes(p[0]) &&
        p[1] === '_data' &&
        (p.length === 3 || (p.length === 4 && p[2] === '@a'));
      const parent = get(data, p.slice(0, -1)),
        value = get(data, p);
      const fail = (msg) => {
        throw Error('#' + id + ' · ' + msg);
      };
      if (paths.has(path)) continue;
      paths.add(path);
      const ren=p.length===1&&id.startsWith('store.')&&own(original,id)&&own(data,id);
      if (!ren&&(!/^([1-9]\d*)$/.test(id) || !Number.isSafeInteger(Number(id)) || !(inventory || variable)))
        fail('Campo inválido.');
      if (inventory && (!parent || typeof parent !== 'object' || Array.isArray(parent)))
        fail('Inventário não reconhecido.');
      if (variable && !Array.isArray(parent)) fail('Variável não reconhecida.');
      const missing = inventory && value === undefined && row.catalog === true;
      if (!missing && (!Object.is(row.value, value) || !['number', 'string', 'boolean'].includes(typeof value)))
        fail('O valor mudou. Atualize a seleção.');
      const v = missing ? 0 : value;
      if (inventory && (!Number.isSafeInteger(v) || v < 0)) fail('Quantidade original inválida.');
      let next;
      const raw = action === 'draft' ? row.draft : input;
      const op =
        action !== 'draft'
          ? action
          : typeof v === 'number'
            ? 'set'
            : typeof v === 'string'
              ? 'text'
              : raw === 'true'
                ? 'on'
                : 'off';
      if (op === 'restore') next = get(original, p);
      else if (typeof v === 'number') {
        if (!['set', 'add', 'subtract'].includes(op)) fail('Escolha uma operação numérica.');
        const str = String(raw).trim().replace(',', '.');
        if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(str)) fail('Informe um número válido.');
        const n = Number(str);
        if (
          !Number.isFinite(n) ||
          Math.abs(n) > Number.MAX_SAFE_INTEGER ||
          (inventory && !Number.isSafeInteger(n))
        )
          fail('Número inválido ou fora do limite.');
        if (op !== 'set' && n < 0) fail('Use um valor positivo para somar ou subtrair.');
        next = op === 'set' ? n : op === 'add' ? v + n : v - n;
      } else if (typeof v === 'string') {
        if (op === 'replace') {
          if (!find) fail('Informe o texto a localizar.');
          const count =
            raw.length > find.length
              ? Math.floor((max / 2 - textBytes - v.length) / (raw.length - find.length))
              : Infinity;
          if (count < v.length / find.length) {
            let k = 0,
              from = 0;
            while ((from = v.indexOf(find, from)) >= 0) {
              if (++k > count) fail('Texto de substituição grande demais.');
              from += find.length;
            }
          }
          next = v.replaceAll(find, () => raw);
        } else if (op === 'text') next = String(raw);
        else fail('Escolha uma operação de texto.');
      } else {
        if (!['on', 'off', 'invert'].includes(op)) fail('Escolha uma operação para interruptores.');
        next = op === 'invert' ? !v : op === 'on';
      }
      if (typeof next === 'string' && (textBytes += next.length) > max / 2)
        fail('Texto grande demais para alteração em lote.');
      if (inventory) {
        if (next !== undefined && (!Number.isSafeInteger(next) || next < 0))
          fail('A quantidade precisa ser inteira e não pode ficar negativa.');
        if (next === 0 && op !== 'restore') next = undefined;
      } else if (typeof next !== typeof v) fail('O tipo do campo não pode mudar.');
      if (typeof next === 'number' && (!Number.isFinite(next) || Math.abs(next) > Number.MAX_SAFE_INTEGER))
        fail('Resultado fora do limite.');
      if (!Object.is(value, next)) changes.push({ p, v: next, before: value, id, label: row.label });
    }
    return changes;
  }
  const api = { planBatch, decode, encode, lzEncode, lzDecode, diff, walk, get, set, rows, ptr };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SaveCore = api;
})(globalThis);
