'use strict';
const Folio = (() => {
  const $ = (id) => document.getElementById('folio-' + id),
    viewer = document.getElementById('booktext');
  let current = null,
    position = 0,
    count = 0,
    goto = null,
    marks = {},
    drafts = new Map(),
    storage = '',
    query = '',
    panel = '',
    isVisual = false;
  const toggles = { display: 'prefs', journal: 'note', search: 'find' };
  const info = (t) => {
    $('info').textContent = t;
  };
  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  }
  function write(key, o) {
    try {
      localStorage.setItem(key, JSON.stringify(o));
      return true;
    } catch {
      info('Sem espaço para persistir. Baixe as notas antes de fechar.');
      return false;
    }
  }
  const prefs = ['theme', 'size', 'lines', 'font'];
  function apply() {
    const state = Object.fromEntries(prefs.map((k) => [k, $(k).value]));
    viewer.dataset.paper = state.theme;
    viewer.style.setProperty(
      '--folio-face',
      { sans: 'DM, sans-serif', mono: 'monospace', serif: 'Georgia, serif' }[state.font],
    );
    viewer.style.setProperty('--folio-size', state.size + 'px');
    viewer.style.setProperty('--folio-lines', state.lines);
    $('size-text').textContent = state.size + ' px';
    return state;
  }
  const saved = read('folio-prefs-1');
  for (const name of prefs) {
    const input = $(name);
    if (saved[name]) input.value = saved[name];
    input.oninput = () => write('folio-prefs-1', apply());
  }
  apply();
  function open(which) {
    panel = which;
    for (const [btn, id] of Object.entries(toggles)) {
      $(id).hidden = which !== id;
      $(btn).setAttribute('aria-pressed', String(which === id));
    }
    $('panel').hidden = !panel;
    if (which === 'find') $('query').focus();
    if (which === 'note') list();
  }
  for (const [btn, id] of Object.entries(toggles)) $(btn).onclick = () => open(panel === id ? '' : id);
  $('close').onclick = () => open('');
  function button(label, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiet';
    b.textContent = label;
    b.onclick = fn;
    return b;
  }
  function badge() {
    $('star').textContent = Object.hasOwn(marks, position) ? '★ Marcada' : '☆ Marcar página';
    $('star').setAttribute('aria-pressed', String(Object.hasOwn(marks, position)));
    $('journal').textContent = 'Caderno (' + Object.keys(marks).length + ')';
  }
  function list() {
    const box = $('list');
    box.replaceChildren();
    badge();
    const keys = Object.keys(marks)
      .map(Number)
      .sort((a, b) => a - b);
    $('export').disabled = !keys.length;
    if (!keys.length) box.textContent = 'Nenhuma página marcada ainda.';
    for (const i of keys) {
      const row = document.createElement('div');
      row.className = 'tools';
      const link = button('Pág. ' + (i + 1) + '   ·   ' + (marks[i] || 'Marcador'), () => {
        open('');
        goto(i);
      });
      link.classList.add('stretch');
      row.append(
        link,
        button('Remover', () => remove(i)),
      );
      box.append(row);
    }
  }
  function remove(i) {
    if ((marks[i] || drafts.get(i)) && !confirm('Remover o marcador e a nota da página ' + (i + 1) + '?'))
      return;
    delete marks[i];
    drafts.delete(i);
    if (i === position) $('input').value = '';
    if (write(storage, marks)) info('Marcador removido.');
    list();
  }
  function save() {
    if (!current) return;
    marks[position] = $('input').value.trim();
    drafts.delete(position);
    if (write(storage, marks)) info('Página ' + (position + 1) + ' salva neste navegador.');
    list();
  }
  $('input').oninput = () => {
    if ($('input').value === (marks[position] ?? '')) {
      drafts.delete(position);
      info('');
      return;
    }
    drafts.set(position, $('input').value);
    info('Nota em edição. Clique em Salvar nota para guardar.');
  };
  $('star').onclick = () => (Object.hasOwn(marks, position) ? remove(position) : save());
  $('save').onclick = save;
  $('export').onclick = () => {
    const file = new Blob(
      [
        '\uFEFF' +
          $('title').textContent +
          '\n\n' +
          Object.entries(marks)
            .map(([i, v]) => 'Página ' + (+i + 1) + '\n' + (v || '★'))
            .join('\n\n'),
      ],
      { type: 'text/plain;charset=utf-8' },
    );
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'Caderno_Lunaria.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  };
  function highlight() {
    if (!current || isVisual) return;
    const cells=viewer.querySelectorAll('.leaf32');
    for(const target of cells.length?cells:[viewer])markText32(target);
  }
  function markText32(target) {
    const text = target.textContent;
    target.textContent = text;
    if (!query) return;
    const re = new RegExp(query.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&'), 'giu');
    const fragment = document.createDocumentFragment();
    let last = 0,
      n = 0;
    for (const match of text.matchAll(re)) {
      const m = document.createElement('mark');
      m.textContent = match[0];
      fragment.append(text.slice(last, match.index), m);
      last = match.index + match[0].length;
      if (++n >= 400) break;
    }
    fragment.append(text.slice(last));
    target.replaceChildren(fragment);
    const first = target.querySelector('mark');
    if (first) viewer.scrollTop += first.getBoundingClientRect().top - viewer.getBoundingClientRect().top - 36;
  }
  function find() {
    if (!current) return;
    query = $('query').value.trim();
    const box = $('matches');
    box.replaceChildren();
    highlight();
    if (!query) {
      scope();
      return;
    }
    const needle = query.toLowerCase();
    let hits = 0;
    const scan = (text, i) => {
      if (!text) return;
      const at = text.toLowerCase().indexOf(needle);
      if (at < 0 || ++hits > 150) return;
      const snippet = text.slice(Math.max(0, at - 28), at + needle.length + 60);
      box.append(
        button('Pág. ' + (i + 1) + '   ·   ' + snippet, () => {
          open('');
          goto(i);
        }),
      );
    };
    if (current.local) current.local.forEach(scan);
    else for (const [i, d] of [...current.pages].sort((a, b) => a[0] - b[0])) scan(d.text, i);
    scope();
    $('label').textContent +=
      ' · ' + hits + ' página(s) com resultados' + (hits > 150 ? ' · mostrando as primeiras 150' : '');
  }
  function scope() {
    $('label').textContent = current?.local
      ? 'Busca em todo o TXT'
      : 'Busca no texto das páginas carregadas ou reconhecidas até agora';
  }
  $('form').onsubmit = (e) => {
    e.preventDefault();
    find();
  };
  $('query').oninput = () => {
    if (!$('query').value) find();
  };
  window.addEventListener('beforeunload', (e) => {
    if (drafts.size) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  function allowSwitch() {
    return (
      !drafts.size ||
      confirm('Há notas que ainda não foram salvas. Descartar os rascunhos e trocar de leitura?')
    );
  }
  function reset() {
    globalThis.Read33?.reset();
    current = null;
    marks = {};
    drafts.clear();
    query = '';
    open('');
    info('');
    badge();
    $('input').value = $('query').value = '';
    $('matches').replaceChildren();
    $('list').replaceChildren();
    for (const k of ['star', 'journal', 'search']) $(k).disabled = true;
    $('title').textContent = 'Leitura imersiva';
    $('progress').textContent = 'Sem livro';
  }
  function display(book, data, go, visual) {
    const key = 'folio-v1:' + (book.fingerprint || book.key) + ':' + (book.comic?.reverse ? 'rev' : 'normal');
    if (book !== current || key !== storage) {
      reset();
      current = book;
      storage = key;
      marks = read(storage);
      scope();
      for (const k of ['star', 'journal', 'search']) $(k).disabled = false;
    }
    isVisual = visual;
    goto = go;
    position = data.page;
    count = data.total;
    globalThis.Read33?.page(book,data,goto,key,visual);
    $('title').textContent = document.getElementById('bookname').textContent;
    $('progress').textContent =
      position + 1 + ' / ' + count + ' · ' + Math.round((100 * (position + 1)) / Math.max(1, count)) + '%';
    $('input').value = drafts.get(position) ?? marks[position] ?? '';
    info(drafts.has(position) ? 'Nota em edição. Clique em Salvar nota para guardar.' : '');
    badge();
    if (panel === 'note') list();
    if (query) highlight();
  }
  async function fingerprint(file) {
    try {
      const data = await new Blob([
        file.slice(0, 65536),
        file.slice(Math.max(65536, file.size - 65536)),
      ]).arrayBuffer();
      const key = await crypto.subtle.digest('SHA-256', data);
      return file.name + ':' + file.size + ':' + Array.from(new Uint8Array(key).slice(0, 12)).join('.');
    } catch {
      return file.name + ':' + file.size;
    }
  }
  return { display, reset, fingerprint, allowSwitch };
})();
