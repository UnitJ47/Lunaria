/* Lunária 33.0 — workspace navigation polish */
'use strict';
(() => {
  const map = {
    translate: { tab: 'tab-translate', panel: 'translation-studio', label: 'Tradutor' },
    reader: { tab: 'tab-reader', panel: 'reader', label: 'Leitor' },
    save: { tab: 'tab-save', panel: 'save-studio', label: 'Editor de saves' },
  };
  const $ = (id) => document.getElementById(id);
  const shortcuts = {
    translate: [
      ['Arquivos', 'drop'],
      ['Fila', 'queue'],
      ['Atividade', 'history'],
    ],
    reader: [
      ['Biblioteca', 'shelf-title'],
      ['Leitura', 'reader-viewer'],
      ['Vozes', 'voice-select'],
    ],
    save: [
      ['Arquivos', 'save-studio'],
      ['Seções', 'save-nav'],
      ['Edição', 'sl-section-title'],
    ],
  };
  function icon(n) {
    const i = document.createElement('i');
    i.className = 'gem';
    i.dataset.icon = n;
    i.setAttribute('aria-hidden', 'true');
    return i;
  }
  document.querySelectorAll('.studio-tabs .tab-icon').forEach((e, i) => {
    e.classList.add('gem');
    e.dataset.icon = [8, 11, 0][i];
    e.textContent = '';
  });
  document.querySelectorAll('.sl-file').forEach((e, i) => e.prepend(icon([9, 10, 5][i])));
  document.querySelector('.sl-money-card')?.append(icon(0));
  function activate(key) {
    document.querySelector('.mastlinks')?.replaceChildren(
      ...shortcuts[key].map(([name, id]) => {
        const a = document.createElement('a');
        a.textContent = name;
        a.href = '#' + id;
        return a;
      }),
    );
    const item = map[key];
    if (!item) return;
    document.body.dataset.workspace = key;
    for (const [name, x] of Object.entries(map)) {
      const active = name === key,
        button = $(x.tab),
        panel = $(x.panel);
      if (panel) panel.hidden = !active;
      button?.setAttribute('aria-selected', String(active));
      button?.classList.toggle('selected', active);
      if (active && panel) {
        panel.classList.remove('workspace-enter');
        void panel.offsetWidth;
        panel.classList.add('workspace-enter');
      }
    }
    document.title = 'Lunária 33.0 · ' + item.label;
    document.dispatchEvent(new Event('mosaico-tab'));
  }
  for (const [key, item] of Object.entries(map)) $(item.tab)?.addEventListener('click', () => activate(key));
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')||document.querySelector('.in-cinema'))return;
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const target = e.target,
      tag = target?.tagName?.toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || target?.isContentEditable) return;
    const key = { 1: 'translate', 2: 'reader', 3: 'save' }[e.key];
    if (key) {
      e.preventDefault();
      $(map[key].tab)?.click();
    }
  });
  activate('translate');
})();
