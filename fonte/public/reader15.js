'use strict';
window.Reader15 = (() => {
  const $ = (id) => document.getElementById(id);
  const key15 = '88974b3ca2372f0d3243176957c138f8b6be98e32103d4507ecae58befedc3bc';
  const asHex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  async function atlas(bytes) {
    if (bytes.length !== 3329186) return;
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    if (asHex(hash) !== key15) return;
    const key = await crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['decrypt']);
    const data = await (await fetch('/atlas15.bin')).arrayBuffer();
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(0, 12) },
      key,
      data.slice(12),
    );
    const [w, h, pages] = JSON.parse(new TextDecoder().decode(plain));
    return (index) => HQ14.decode(w, h, pages[index]);
  }
  const warmPDF=()=>import('/pdfjs/pdf.min.mjs');
  async function openPDF(file,progress=()=>{}) {
    progress('Carregando PDF.js');
    const js = await warmPDF();
    progress('Lendo '+(file.size/1048576).toFixed(1)+' MiB');
    js.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    const bytes = new Uint8Array(await file.arrayBuffer());
    const map = await atlas(bytes).catch(() => null);
    const task = js.getDocument({
      data: bytes,
      isEvalSupported: false,
      standardFontDataUrl: '/pdfjs/standard_fonts/',
      cMapUrl: '/pdfjs/cmaps/',
      cMapPacked: true,
      wasmUrl: '/pdfjs/wasm/',
      enableXfa: false,
    });
    progress('Analisando estrutura e fontes do PDF');
    let doc,timer;
    try {
      doc=await Promise.race([task.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Abertura do PDF excedeu 60 s. Confira se há senha ou tente o modo Clássico.')),60000)})]);
    } catch (e) {
      task.destroy().catch(()=>{});
      if(e.name==='PasswordException')throw Error('PDF protegido por senha. Abra uma cópia sem senha.');
      throw e;
    }finally{clearTimeout(timer)}
    const recentText=new Map(),book31=globalThis.LunaLivro31?.create(doc,js);
    return {
      ...book31,
      map,
      numPages: doc.numPages,
      release: async i=>(await doc.getPage(i+1)).cleanup(),
      layout: async (i,side)=>WebDocs.layout(await doc.getPage(i+1),js,side),
      close: () => doc.destroy().catch(() => {}),
      async render(index, side = 1990, direct = false) {
        const pg = await doc.getPage(index + 1);
        const dim = pg.getViewport({ scale: 1 });
        const viewport = pg.getViewport({ scale: side / Math.max(dim.width, dim.height) });
        const c = document.createElement('canvas');
        c.width = Math.ceil(viewport.width);
        c.height = Math.ceil(viewport.height);
        try {
          await pg.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport }).promise;
          if(direct && typeof createImageBitmap==='function'){
            try{return await createImageBitmap(c)}catch{}
          }
          return await new Promise((resolve, reject) =>
            c.toBlob(
              (b) => (b ? resolve(b) : reject(Error('Página vazia.'))),
              side < 500 ? 'image/jpeg' : 'image/png',
              0.92,
            ),
          );
        } finally {
          c.width = c.height = 1;
          pg.cleanup();
        }
      },
      async text(index) {
        if(book31)return (await book31.inspect(index)).text;
        if(recentText.has(index))return recentText.get(index);
        const pg = await doc.getPage(index + 1);
        const { items } = await pg.getTextContent();
        let text = '',
          last;
        for (const item of items) {
          if (!item.str) continue;
          const h = Math.max(item.height, last?.height || 0, 1);
          const yy = item.transform[5] - pg.view[1],
            hh = pg.view[3] - pg.view[1];
          if (
            (yy < 0.09 * hh || yy > 0.94 * hh) &&
            /^\s*[-–—·]*(?:\d{1,5}|[IVXLCDM]{1,8})[-–—·]*\s*$/i.test(item.str)
          )
            continue;
          const dy = last ? Math.abs(item.transform[5] - last.transform[5]) : 0;
          const dx = last ? item.transform[4] - last.transform[4] - last.width : 0;
          if (last && (last.hasEOL || dy > 0.55 * h)) text += dy > 1.65 * h ? '\n\n' : '\n';
          else if (dx > h * 0.12 && !/\s$/u.test(text) && !/^\s/.test(item.str)) text += ' ';
          text += item.str;
          last = item;
        }
        const result=text.trim();
        if(result.length<150000){
          if(recentText.size>=24)recentText.delete(recentText.keys().next().value);
          recentText.set(index,result);
        }
        return result;
      },
    };
  }
  const call = async (op, id = '', payload, page = '') => {
    const req = { headers: { 'X-Nexo-Local': '1' } };
    if (payload != null) {
      req.method = 'POST';
      req.body =
        payload instanceof FormData
          ? payload
          : JSON.stringify(payload, (k, v) => (k === 'autoVoice' ? undefined : v));
    }
    const res = await fetch(
      '/api/shelf/' + op + '?id=' + encodeURIComponent(id) + '&page=' + encodeURIComponent(page),
      req,
    );
    if (!res.ok) throw Error((await res.text()).trim() || 'Estante indisponível.');
    return op === 'file' ? res.blob() : res.json();
  };
  const kind = (name) => name.split('.').at(-1).toLowerCase();
  const title = (name) =>
    name
      .replace(/\.[^.]+$/, '')
      .replace(/^\[[^\]]{1,80}\]\s*/, '')
      .replaceAll('_', ' ')
      .trim() || name;
  const msg = (s) => {
    $('shelf-status').textContent = s;
  };
  async function cover(blob) {
    const img = await createImageBitmap(blob);
    try {
      const c = document.createElement('canvas'),
        ratio = Math.min(270 / img.width, 390 / img.height);
      c.width = Math.max(1, Math.round(img.width * ratio));
      c.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    } finally {
      img.close();
    }
  }
  const items = new Map(),
    writers = new Map();
  let get, load;
  function draw() {
    const q = $('shelf-search').value.trim().toLocaleLowerCase('pt-BR');
    const filter = $('shelf-filter').value;
    $('shelf-total').textContent = items.size === 1 ? '1 título' : items.size + ' títulos';
    const rail = $('shelf-rail');
    rail.replaceChildren();
    const el = (parent, tag, cl, text) => {
      const node = document.createElement(tag);
      node.className = cl;
      if (text != null) node.textContent = text;
      parent.append(node);
      return node;
    };
    for (const m of [...items.values()].sort((a, b) => b.time - a.time)) {
      const comic = m.mode !== 'book';
      if (
        !title(m.name).toLocaleLowerCase('pt-BR').includes(q) ||
        (filter === 'stars' && !m.star) ||
        (filter === 'book' && comic) ||
        (filter === 'comic' && !comic)
      )
        continue;
      const card = el(rail, 'article', 'shelf-card');
      card.dataset.id = m.id;
      const open = el(card, 'button', 'shelf-open');
      open.title = m.name;
      open.type = 'button';
      const front = el(open, 'span', 'shelf-cover');
      if (m.cover) {
        const img = el(front, 'img', '');
        img.alt = '';
        img.loading = 'lazy';
        img.src = m.cover;
      } else {
        front.classList.add('cloth');
        el(front, 'span', '', title(m.name).slice(0, 58));
      }
      el(front, 'span', 'shelf-format', kind(m.name).toUpperCase());
      const bar = el(open, 'progress', '');
      bar.value = 0;
      bar.max = m.total || 1;
      bar.value = m.total ? m.page + 1 : 0;
      el(open, 'strong', '', title(m.name));
      el(
        open,
        'small',
        'shelf-progress',
        (comic ? 'HQ' : 'Livro') + (m.total ? ' · ' + (m.page + 1) + ' de ' + m.total : ' · Abrir'),
      );
      const fav = el(card, 'button', 'shelf-fav', m.star ? '★' : '☆');
      fav.type = 'button';
      fav.setAttribute('aria-pressed', String(m.star));
      fav.title = (m.star ? 'Tirar dos favoritos' : 'Favoritar') + ' · ' + title(m.name);
      fav.setAttribute('aria-label', fav.title);
      fav.onclick = async () => {
        try {
          const saved = await call('star', m.id, { star: !m.star });
          m.star = saved.star;
          draw();
        } catch (e) {
          msg(e.message);
        }
      };
      const remove = el(card, 'button', 'shelf-remove', '×');
      remove.type = 'button';
      remove.title = 'Retirar da estante · ' + title(m.name);
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = async () => {
        if (
          !confirm(
            'Retirar “' +
              title(m.name) +
              '” da estante? A cópia local e suas revisões serão excluídas. O original será mantido.',
          )
        )
          return;
        try {
          await call('remove', m.id, {});
          items.delete(m.id);
          const { book } = get();
          if (book?.shelfId === m.id) book.shelfId = null;
          draw();
          msg('Cópia retirada da estante.');
        } catch (e) {
          msg(e.message);
        }
      };
      open.onclick = async () => {
        open.disabled = true;
        try {
          msg('Abrindo ' + title(m.name) + '…');
          const f = new File([await call('file', m.id)], m.name);
          await load(f, m);
          if (get().book?.shelfId === m.id) {
            msg('Última página guardada neste computador.');
            $('reader-viewer').scrollIntoView({ block: 'start' });
          } else msg('Confira o aviso no leitor.');
        } catch (e) {
          msg(e.message);
        } finally {
          open.disabled = false;
        }
      };
    }
    if (!rail.childElementCount)
      el(
        rail,
        'p',
        'shelf-empty',
        items.size
          ? 'Nenhum título corresponde ao filtro.'
          : 'Guarde livros e quadrinhos aqui para continuar de onde parou.',
      );
  }
  const position = (book, page, total) => ({
    page,
    total,
    mode: book.comic?.mode || 'book',
    lang: book.comic?.lang || 'por',
    reverse: !!book.comic?.reverse,
  });
  async function add(file, current = null) {
    const k = kind(file.name);
    if (!['cbz', 'pdf', 'txt', 'docx', 'xlsx'].includes(k)) throw Error('Formato não suportado.');
    let pdf;
    const m = {
      name: file.name,
      mode: k === 'cbz' ? 'ltr' : 'book',
      lang: 'por',
      total: 0,
      page: 0,
      cover: '',
    };
    try {
      if (k === 'cbz') {
        const archive = current?.book.archive || (await NexoCBZ.open(file));
        m.total = archive.count;
        m.cover = await cover(await archive.page(0));
      } else if (k === 'pdf') {
        const doc = current?.book.pdf || (pdf = await openPDF(file));
        m.total = doc.numPages;
        m.cover = await cover(await doc.render(0, 390));
        if (doc.map) m.mode = 'ltr';
      } else if (k === 'txt') m.total = NexoReaderBuffer.pages(await file.text()).length;
      if (current) Object.assign(m, position(current.book, current.page, current.total));
      const form = new FormData();
      form.append('meta', JSON.stringify(m));
      form.append('file', file);
      const saved = await call('add', '', form);
      items.set(saved.id, saved);
      if (current) {
        current.book.shelfId = saved.id;
        for (const [n, d] of current.book.pages)
          if (!d.ocrError && (d.reviewed || !d.mapped)) await cachePage(current.book, n, d);
        if (get().book === current.book) mark(current.book, get().page, get().total);
      }
      draw();
      return saved;
    } finally {
      pdf?.close();
    }
  }
  function mark(book, page, total) {
    const id = book?.shelfId,
      m = items.get(id);
    if (!m) return;
    const change = position(book, page, total);
    if (book.savedAt === id + JSON.stringify(change)) return;
    book.savedAt = id + JSON.stringify(change);
    const prev = writers.get(id) || Promise.resolve();
    const next = prev
      .then(async () => {
        if (!items.has(id)) return;
        const saved = await call('progress', id, change);
        if (items.has(id)) {
          Object.assign(m, change, { time: saved.time });
          const card = $('shelf-rail').querySelector('[data-id="' + id + '"]');
          if (!card || !card.querySelector('progress')) return;
          card.querySelector('progress').max = total || 1;
          card.querySelector('progress').value = page + 1;
          card.querySelector('.shelf-progress').textContent =
            (m.mode === 'book' ? 'Livro' : 'HQ') + ' · ' + (page + 1) + ' de ' + total;
        }
      })
      .catch((e) => {
        book.savedAt = null;
        msg(e.message);
      });
    writers.set(id, next);
    next.then(() => {
      if (writers.get(id) === next) writers.delete(id);
    });
  }
  function cacheKey(book, n) {
    const c = book.comic;
    return c
      ? ['v15', n, c.mode, +c.reverse, c.lang, +c.discover, +c.vision].join('_')
      : 'text31_' + n + '_' + ($('bookOcr31')?.value||'por');
  }
  async function cachePage(book, n, data) {
    if (!book.shelfId || data?.ocrError || (!book.comic && book.kind !== 'pdf')) return;
    try {
      const value = await call(data ? 'write' : 'read', book.shelfId, data, cacheKey(book, n));
      if (!data && value?.page === n && value.total === book.count && typeof value.text === 'string')
        return value;
    } catch (e) {
      msg('A leitura pode continuar. ' + e.message);
    }
  }
  function init(current, open) {
    get = current;
    load = open;
    $('shelf-add').onclick = () => $('shelf-files').click();
    $('shelf-search').oninput = draw;
    $('shelf-filter').onchange = draw;
    $('shelf-files').onchange = async (e) => {
      const files = Array.from(e.target.files);
      e.target.value = '';
      let done = 0;
      const errors = [];
      for (const f of files) {
        msg('Guardando ' + (done + errors.length + 1) + ' de ' + files.length + ' · ' + f.name);
        try {
          await add(f);
          done++;
        } catch (err) {
          errors.push(f.name + ' — ' + err.message);
        }
      }
      msg(
        (done === 1 ? '1 arquivo processado. ' : done + ' arquivos processados. ') +
          (errors.length ? errors.join(' · ') : 'Cada título é guardado uma única vez.'),
      );
    };
    $('shelf-save').onclick = async () => {
      const cur = get();
      if (!cur.book?.file || cur.book.translated) {
        msg('Abra um livro ou CBZ original para guardar na estante.');
        return;
      }
      try {
        msg('Guardando leitura…');
        await add(cur.book.file, cur);
        msg('Leitura guardada com a página atual.');
      } catch (e) {
        msg(e.message);
      }
    };
    call('list')
      .then((list) => {
        for (const m of list) items.set(m.id, m);
        draw();
      })
      .catch((e) => msg(e.message));
  }
  return { init, mark, cachePage, openPDF,warmPDF };
})();
