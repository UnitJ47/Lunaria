'use strict';
// Scan quoted records in place. All bytes outside edited fields remain ordered.
const MosaicoTables = (() => {
  function scan(source, sep, visit) {
    let i = 0,
      row = 1,
      col = 1;
    while (i < source.length) {
      const start = i,
        quoted = source[i] === '"';
      if (quoted) {
        ++i;
        for (;;) {
          const end = source.indexOf('"', i);
          if (end < 0) throw Error('Aspas não fechadas no registro ' + row + '.');
          i = end + 1;
          if (source[i] !== '"') break;
          ++i;
        }
        if (i < source.length && source[i] !== sep && !/[\r\n]/.test(source[i]))
          throw Error('Confira o separador ou as aspas no registro ' + row + '.');
      } else {
        while (i < source.length && source[i] !== sep && source[i] !== '\r' && source[i] !== '\n') {
          if (source[i] === '"') throw Error('Aspas inesperadas no registro ' + row + '.');
          ++i;
        }
      }
      visit(start, i, row, col, quoted);
      if (i === source.length) break;
      const c = source[i++];
      if (c === sep) col++;
      else {
        if (c === '\r' && source[i] === '\n') ++i;
        row++;
        col = 1;
      }
    }
  }
  const unsafe = /^\s*[=+@-]/u;
  function plan(source, kind, core, settings) {
    const sep = kind === 'tsv' ? '\t' : settings.sep === ';' ? ';' : ',',
      target = settings.column ?? 2;
    if (!Number.isSafeInteger(target) || target < 1) throw Error('Escolha uma coluna a partir de 1.');
    const fields = [],
      candidates = [];
    let found = false;
    scan(source, sep, (start, end, row, col, quoted) => {
      if (col !== target) return;
      found = true;
      if (row === 1 && settings.head !== false) return;
      const value = quoted ? source.slice(start + 1, end - 1).replaceAll('""', '"') : source.slice(start, end);
      if (
        !value.trim() ||
        unsafe.test(value) ||
        /^(?:true|false|null|\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)$/i.test(value.trim())
      )
        return;
      const parts = [];
      for (const line of core.splitLinesKeepingEol(value)) {
        for (const part of core.splitProtected(line.text, true, settings.lang, settings.tokens)) {
          parts.push(part);
          if (part.type === 'text') candidates.push(part.text);
        }
        if (line.eol) parts.push({ text: line.eol, type: 'protected' });
      }
      fields.push({ start, end, row, value, quoted, parts });
    });
    if (!found && source.trim())
      throw Error('Coluna ' + target + ' ausente. Confira a coluna e o separador nas opções de tabelas.');
    return { source, fields, candidates, sep };
  }
  function render(plan, map) {
    const pieces = [];
    let cursor = 0;
    for (const f of plan.fields) {
      const value = f.parts
        .map((p) => {
          if (p.type !== 'text') return p.text;
          const v = map.get(p.text);
          if (typeof v !== 'string' || !v.trim() || /[\r\n\u0000]/.test(v))
            throw Error('Valor inválido no registro ' + f.row);
          return v;
        })
        .join('');
      if (value === f.value) continue;
      if (unsafe.test(value)) throw Error('A tradução criaria uma fórmula no registro ' + f.row + '.');
      const quote = f.quoted || value.includes(plan.sep) || /["\r\n]/.test(value);
      pieces.push(plan.source.slice(cursor, f.start), quote ? '"' + value.replaceAll('"', '""') + '"' : value);
      cursor = f.end;
    }
    pieces.push(plan.source.slice(cursor));
    return pieces.join('');
  }
  return { plan, render, scan };
})();
if (typeof module !== 'undefined') module.exports = MosaicoTables;
