'use strict';
const NexoStudio = (() => {
  const $ = (id) => document.getElementById(id),
    api = '/api/studio/',
    headers = { 'X-Nexo-Local': '1' },
    setups = new Map();
  const ocrLanguages = {
    pt: 'por',
    es: 'spa',
    fr: 'fra',
    de: 'deu',
    it: 'ita',
    ru: 'rus',
    ko: 'kor',
    ar: 'ara',
    hi: 'hin',
    nl: 'nld',
    th: 'tha',
    vi: 'vie',
    tr: 'tur',
    pl: 'pol',
    uk: 'ukr',
    cs: 'ces',
    el: 'ell',
    he: 'heb',
    id: 'ind',
    bn: 'ben',
    sv: 'swe',
    da: 'dan',
    fi: 'fin',
    no: 'nor',
    ro: 'ron',
    hu: 'hun',
    fa: 'fas',
    ur: 'urd',
    en: 'eng',
    ja: 'jpn',
    zh: 'chi_sim',
    'zh-Hant': 'chi_tra',
  };
  const docs = new Set(['pdf', 'docx', 'xlsx']),
    ext = (name) => name.split('.').pop().toLowerCase();
  async function call(op, params = {}, body, mode = 'json', signal) {
    const r = await fetch(api + op + '?' + new URLSearchParams(params), {
      headers: { ...headers, ...(body instanceof Blob ? {} : { 'Content-Type': 'application/json' }) },
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
      signal,
    });
    if (!r.ok) {
      let msg;
      try {
        msg = (await r.json()).error;
      } catch {}
      throw Error(msg || 'Motor de documentos: HTTP ' + r.status);
    }
    return mode === 'blob' ? r.blob() : mode === 'text' ? r.text() : r.json();
  }
  async function setup(feature) {
    if (!setups.has(feature))
      setups.set(
        feature,
        call('setup', { feature }, {}).catch((e) => {
          setups.delete(feature);
          throw e;
        }),
      );
    return setups.get(feature);
  }
  function ocr(...args){return NexoOCR.read(...args)}
  const split = (t) => GuardatextoTurbo.splitUtf8(t, 420);
  const fix = (t) =>
    t.normalize('NFC').replace(
      /\b(?:excessão|previlégio|concerteza|derrepente|impecilho|paralização|reinvindicação)\b/gu,
      (m) =>
        ({
          excessão: 'exceção',
          previlégio: 'privilégio',
          concerteza: 'com certeza',
          derrepente: 'de repente',
          impecilho: 'empecilho',
          paralização: 'paralisação',
          reinvindicação: 'reivindicação',
        })[m],
    );
  async function translateFile(j, notify, save, shouldStop = () => false) {
    function checkpoint() {
      if (shouldStop()) {
        const e = Error('Processamento interrompido');
        e.interrupted = true;
        throw e;
      }
    }
    const id = j.id,
      kind = ext(j.file.name),
      s = j.settings,
      lang = s.doclang || 'auto';
    if(s.target==='en'&&['docx','xlsx'].includes(kind)){
      j.unit='partes';
      return WebDocs.translateFile(j,notify,shouldStop,ocr,ocrLanguages,fix);
    }
    if(kind==='pdf' && s.pdfMode!=='native'){
      j.unit='páginas';
      return WebDocs.translateFile(j,notify,shouldStop,ocr,ocrLanguages,fix);
    }
    j.phase = 'Preparando o motor de documentos · primeiro uso pode baixar componentes';
    notify();
    if(kind==='pdf'){
      let timer;
      try{await Promise.race([setup('docs'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo esgotado')),10000)})])}
      catch(e){
        checkpoint();
        j.unit='páginas';
        j.settings={...s,pdfMode:'visual',fastPDF:false};
        notify('Motor clássico indisponível','Continuando no modo Visual');
        return WebDocs.translateFile(j,notify,shouldStop,ocr,ocrLanguages,fix);
      }finally{clearTimeout(timer)}
    }else await setup('docs');
    checkpoint();
    let m;
    try {
      m = await call('meta', { id });
    } catch {
      m = await call('upload', { id, kind }, j.file);
    }
    j.total = m.total;
    j.done = m.next;
    j.unit = m.unit;
    j.phase = 'Documento pronto · ' + m.total + ' ' + m.unit;
    j.docWarnings = m.warnings;
    notify();
    async function prepare(p) {
      const warnings = [],
        ocrRows = [];
      j.phase = `Analisando ${m.unit} ${p.start + 1}–${p.end} de ${m.total}`;
      notify();
      for (const scan of p.scans) {
        checkpoint();
        if (scan.rotation) {
          warnings.push('Página ' + (scan.page + 1) + ': digitalização rotacionada, mantida para revisão.');
          continue;
        }
        try {
          const blob = await call('image', { id, index: scan.page }, undefined, 'blob'),
            img = await createImageBitmap(blob),
            sx = scan.width / img.width,
            sy = scan.height / img.height;
          img.close();
          const o = s.ocr === 'auto' ? ocrLanguages[lang] || 'eng+jpn+jpn_vert+chi_sim' : s.ocr;
          const lines = await ocr(
            blob,
            o,
            (msg) => {
              j.phase = 'OCR · página ' + (scan.page + 1) + ' · ' + msg;
              notify();
            },
            s.detail,
          );
          for (const [i, l] of lines.entries()) {
            const b = l.bbox,
              rect = [b.x0 * sx, b.y0 * sy, b.x1 * sx, b.y1 * sy];
            if (!l.text?.trim() || rect[2] <= rect[0] || rect[3] <= rect[1]) continue;
            ocrRows.push({
              id: 'ocr:' + scan.page + ':' + i,
              page: scan.page,
              text: l.text,
              rect,
              erase: [rect],
              size: Math.max(4, (rect[3] - rect[1]) * 0.7),
              flags: 0,
              color: 0,
              font: 'Helvetica',
              scan: true,
            });
          }
          warnings.push(
            'Página ' +
              (scan.page + 1) +
              ': OCR de imagem; confira reconhecimento e fundo.' +
              (lines.length ? '' : ' Nenhum texto reconhecido.'),
          );
        } catch (e) {
          warnings.push('Página ' + (scan.page + 1) + ': OCR falhou; original mantido. ' + e.message);
        }
      }
      const rows = [...p.rows, ...ocrRows],
        pieces = rows.map((r) =>
          GuardatextoCore.splitProtected(r.text, false, 'auto', s.tokens || []).map((x) =>
            x.type === 'text' ? { ...x, units: split(x.text) } : x,
          ),
        );
      const units = [
        ...new Set(
          pieces.flatMap((row) =>
            row.flatMap((x) => (x.type === 'text' ? x.units.filter((v) => v.trim()) : [])),
          ),
        ),
      ];
      return { p, rows, pieces, units, ocrRows, warnings };
    }
    while (m.next < m.total) {
      checkpoint();
      const start = m.next,
        window = await call('plan-window', { id, index: start }),
        prepared = [];
      for (const p of window.plans) {
        checkpoint();
        prepared.push(await prepare(p));
      }
      checkpoint();
      const end = prepared[prepared.length - 1].p.end,
        units = [...new Set(prepared.flatMap((x) => x.units))],
        base = { ...j.metrics };
      let result, pending;
      try {
        result =
          s.mode === 'accents'
            ? GuardatextoAccents.identityMap(units)
            : await TranslatorEngine.translate(
                units,
                lang,
                (n, total, phase, src, dst, metrics) => {
                  j.done = start;
                  j.phase = `${m.unit} ${start + 1}–${end} · ${n}/${total} trechos · ${phase}`;
                  j.metrics = Object.fromEntries(
                    ['cached', 'local', 'online'].map((k) => [k, (base[k] || 0) + (metrics?.[k] || 0)]),
                  );
                  notify(src, dst);
                },
                {
                  target: s.target, hybrid30:s.hybrid30, glossary: s.glossary, document: true,
                  shouldStop,
                  seed: new Map(j.docResume?.start === start ? j.docResume.entries : []),
                  fresh: !!j.fresh,
                  turbo: s.mode !== 'local',
                  offline: s.mode === 'local',
                },
              );
      } catch (e) {
        result = e.partial;
        pending = e;
      }
      if (result)
        j.docResume = {
          start,
          entries: [...new Map([...(j.docResume?.start === start ? j.docResume.entries : []), ...result])],
        };
      if (shouldStop() || pending?.interrupted) checkpoint();
      const blocks = [];
      if (result)
        for (const { p, rows, pieces, units, ocrRows, warnings } of prepared) {
          if (units.some((t) => !result.has(t))) break;
          const values = {};
          for (let i = 0; i < rows.length; i++)
            values[rows[i].id] = pieces[i]
              .map((x) =>
                x.type === 'text'
                  ? x.units
                      .map((t) => {
                        let v = result.get(t) ?? t;
                        if (!result.has(t)) return t;
                        if (v !== t && s.target!=='en' && s.docproof !== false) v = fix(v);
                        return GuardatextoAccents.convert(v, s.accent);
                      })
                      .join('')
                  : x.text,
              )
              .join('');
          blocks.push({ start: p.start, values, ocr: ocrRows, warnings });
        }
      if (blocks.length) {
        j.phase = 'Salvando ' + m.unit + ' ' + (start + 1) + '–' + prepared[blocks.length - 1].p.end;
        notify();
        m = await call('apply-window', { id, index: start }, { blocks });
        j.done = m.next;
        j.docWarnings = m.warnings;
        delete j.docResume;
        notify();
        await save(j);
      }
      if (pending) {
        j.done = m.next;
        j.phase = 'Trechos pendentes; blocos completos salvos';
        if (kind === 'pdf' && !m.staged && m.next > 0) {
          try {
            j.partial = await call('download', { id }, undefined, 'blob');
            j.partialName = j.file.name;
          } catch {}
        }
        throw pending;
      }
      if (!blocks.length) throw Error('Nenhum bloco foi reconstruído.');
    }
    checkpoint();
    j.phase = 'Finalizando e conferindo arquivo';
    notify();
    let monitor;
    if (m.staged)
      monitor = setInterval(async () => {
        try {
          const progress = await call('render-progress', { id });
          j.phase = `Reconstruindo PDF · ${progress.done}/${progress.total} páginas`;
          notify();
        } catch {}
      }, 1000);
    try {
      m = await call('finish', { id }, {});
    } finally {
      clearInterval(monitor);
    }
    const blob = await call('download', { id }, undefined, 'blob');
    return {
      blob,
      name: j.file.name,
      docWarnings: m.warnings,
      summary: `${m.total.toLocaleString('pt-BR')} ${m.unit} processados · ${m.warnings ? m.warnings + ' avisos de revisão' : 'sem avisos de layout detectados'}`,
    };
  }
  let book = null,
    page = 0,
    total = 0,
    parts = [],
    direction31 = {},
    part = 0,
    generation = 0,
    playing = false,
    paused = false,
    sample = false;
  const cast = window.MosaicoVoices,
    synth = cast?.wrap(window.speechSynthesis) || window.speechSynthesis,
    queue = [];
  let stream = null,
    nextIndex = 0,
    sourceDone = false,
    loading = null,
    currentData = null,
    viewURL = null,
    viewSerial = 0;
  let active = null,
    watch = null,
    selected = null,
    voiceId = cast ? 'local:br_faber' : 'francisca',
    voiceList = [], explicitVoice30='',refreshDialog30=null;
  try {
    const saved = localStorage.getItem('nexo-edge-voice');
    if (
      saved &&
      (cast?.lookup(saved) ||
        NexoReaderBuffer.catalog.some((v) => v.id === saved) ||
        saved.startsWith('system:') || saved.startsWith('remote:') ||
        saved.startsWith('natural:'))
    )
      voiceId = explicitVoice30 = saved;
  } catch {}
  $('voice-select').value = voiceId;
  const voiceLabel = () =>
    voiceList.find((v) => v.id === voiceId)?.label ||
    NexoReaderBuffer.catalog.find((v) => v.id === voiceId)?.label ||
    'Voz online salva';
  const shortVoice = () => voiceLabel().split(' · ')[0];
  const browserHint = () =>
    selected?.kokoro
      ? 'A geração local depende do desempenho do computador.'
      : voiceId.startsWith('google-')
        ? 'Abra o mesmo endereço da Lunária no Google Chrome.'
        : NexoReaderBuffer.catalog.slice(0, 3).some((v) => v.id === voiceId)
          ? 'Abra a Lunária no Microsoft Edge ou use a leitura nativa.'
          : 'Abra o navegador que disponibiliza essa voz.';
  function status(t) {
    $('reader-status').textContent = t;
    if(cast&&$('br27')?.open)$('note27').textContent=t;
    window.AtelieVoz?.tell(t);
  }
  function mark() {
    if (book?.shelfId) window.Reader15?.mark(book, page, total);
    if (book)
      try {
        localStorage.setItem('nexo-book:' + book.key, String(page));
      } catch {}
  }
  function controls() {
    const available = !!book;
    $('comic-retry').disabled = !book?.comic || !!book?.pending?.has(page);
    $('bookprev').disabled = !available || page === 0;
    $('booknext').disabled = !available || page >= total - 1;
    $('bookpage').disabled = !available;
    $('bookpage').max = total || 1;
    $('bookpage').value = page + 1;
    $('booktotal').textContent = total ? 'de ' + total : '—';
    $('bookbar').max = total || 1;
    $('bookbar').value = available ? page + 1 : 0;
    $('readplay').disabled = paused
      ? false
      : !available || !stream || !currentData || playing || needsReview(currentData);
    $('readpause').disabled = !playing || paused;
    $('readstop').disabled = !playing && !available;
    $('native-reader').disabled = !available || !currentData || needsReview(currentData);
    $('chrome-reader').disabled = !available || !currentData || needsReview(currentData);
    if(holdVoice())$('readplay').disabled=$('native-reader').disabled=$('chrome-reader').disabled=true;
    if ($('comic-review-open'))
      $('comic-review-open').disabled = !book?.comic || !currentData || !book.pages.has(page);
    $('viewprev').disabled = !available || page === 0;
    $('viewnext').disabled = !available || page >= total - 1;
    $('viewpage').disabled = !available;
    $('viewpage').max = total || 1;
    $('viewpage').value = page + 1;
    $('viewtotal').textContent = 'de ' + (total || '—');
    $('viewseek').disabled = !available;
    $('viewseek').max = total || 1;
    $('viewseek').value = page + 1;
    window.LunaSpread32?.controls(page,total,available,playing&&!paused&&!sample);
    window.LunaMusic32?.speaking(playing&&!paused&&!sample);
  }
  function updateVoice() {
    if (cast) {
      const helper=window.MosaicoVoz30;
      voiceList=helper.catalog(cast,synth.getVoices());
      const pick=voiceList.find(x=>x.id===explicitVoice30)||voiceList.find(x=>x.online)||voiceList.find(x=>x.id==='local:br_faber')||voiceList[0];
      const total=voiceList.filter(x=>x.online).length;
      voiceId=pick.id;selected=pick.voice;
      const menu=$('voice-select');
      helper.populate(menu,voiceList);menu.value=voiceId;
      $('voice-name').textContent=selected.name;
      $('voice-count').textContent=total+' online · '+(voiceList.length-cast.list.length-total)+' do dispositivo · '+cast.list.length+' incluídas';
      $('open-voice17').disabled=!selected.kokoro;
      $('open-voice17').title=selected.kokoro?'Ajustes desta voz':'Escolha uma voz incluída para editar o timbre';
      if(!selected.kokoro){
        $('voice-engine').textContent=pick.group;
        $('voice-help').textContent=pick.online?'O texto é enviado ao serviço de voz do navegador. O timbre e as pausas dependem da voz escolhida.':'Voz brasileira fornecida pelo sistema.';
        if($('voice-lab')){
          $('voice-mood').disabled=true;$('voice-detail').hidden=true;
          document.querySelector('label[for="voice-detail"]').hidden=true;
          $('use-mood').hidden=true;$('mood-help').textContent='Use o seletor antes da leitura para ajustar a entonação.';
        }
        return;
      }
      window.AtelieVoz?.sync(selected);
      $('voice-engine').textContent=selected.expressive?'Supertonic 3 · Português':'Português do Brasil · incluída';
      if($('voice-lab')){
        $('voice-mood').disabled=false;$('voice-detail').disabled=!selected.expressive;
        $('voice-detail').hidden=!selected.expressive;
        document.querySelector('label[for="voice-detail"]').hidden=!selected.expressive;
        $('use-mood').hidden=true;
        $('mood-help').textContent=
          ({natural:'Respira entre frases em trechos mais longos.',plain:'Lê com a entonação da própria voz.',theatre:'Pode rir ou suspirar conforme as palavras e a pontuação.',whisper:'Efeito de voz soprada. A fala pode ficar menos nítida.',laugh:'Uma risada no começo de cada trecho.',sigh:'Um suspiro no começo de cada trecho.',breath:'Um respiro no começo de cada trecho.'})[$('voice-mood').value];
      }
      $('voice-help').textContent =
        (selected.juvenile
          ? 'Personagem infantil simulado. O tom acompanha a fala. ' : selected.expressive ? 'Voz expressiva em português. O sotaque pode variar. '
          : selected.style.startsWith('br_')
            ? 'Leitura rápida, ideal para textos longos. '
            : 'Narração expressiva, exige mais processamento. ') + 'Sem assinatura ou cota de minutos.';
      if(!total)$('voice-help').textContent+=' O navegador ainda não informou vozes brasileiras online.';
      return;
    }
    const voices = synth?.getVoices() || [];
    voiceList = [...(cast?.list || []), ...NexoReaderBuffer.listVoices(voices)];
    if (!voiceList.some((v) => v.id === voiceId))
      voiceList.push({ id: voiceId, label: 'Voz online salva', voice: null });
    selected = voiceList.find((v) => v.id === voiceId)?.voice || null;
    const select = $('voice-select');
    select.replaceChildren();
    for (const v of voiceList) {
      const o = document.createElement('option');
      o.value = v.id;
      o.textContent = v.label + ' — ' + (v.voice ? 'disponível' : 'indisponível');
      select.append(o);
    }
    select.value = voiceId;
    $('voice-engine').textContent = selected
      ? (selected.localService ? 'Natural do sistema · ' : 'Online · ') + selected.lang
      : 'Não disponível';
    $('voice-name').textContent = voiceLabel();
    $('voice-help').textContent = selected
      ? 'Detectada: ' +
        selected.name +
        (selected.localService
          ? '. Voz instalada no sistema.'
          : '. O texto é enviado ao serviço de voz do navegador.')
      : 'A voz ' +
        voiceLabel() +
        ' não está disponível nesta página. ' +
        browserHint() +
        ' Nenhuma outra voz será usada automaticamente.';
    $('voice-count').textContent =
      voiceList.filter((v) => v.voice && v.voice.localService === false).length +
      ' online · ' +
      voiceList.filter((v) => v.voice && v.voice.localService === true).length +
      ' natural(is) do sistema';
  }

  function stop(reset = true) {
    generation++;
    playing = false;
    paused = false;
    sample = false;
    clearTimeout(watch);
    active = null;
    queue.length = 0;
    synth?.cancel();
    if (reset) part = 0;
    controls();
  }
  function fail(msg) {
    stop(false);
    status(msg + ' Retome no botão Ler. ' + browserHint());
  }
  function arm(token, delay, msg) {
    if (cast && (queue[0]?.u.voice||preview27||session27?.voices?.[0]||selected)?.kokoro) {
      delay = Math.max(180000, delay);
      msg = 'A geração de voz demorou demais.';
    }
    clearTimeout(watch);
    watch = setTimeout(() => {
      if (token === generation && playing && !paused&&!recoverVoice30(queue[0])) fail(msg);
    }, delay);
  }
  function updateBuffer() {
    $('reader-buffer').textContent = playing
      ? `Leitura contínua · ${queue.length} trecho(s) em áudio · página ${page + 1}/${total || 1}`
      : 'Narração independente da página · sem quebras artificiais';
  }
  const comicConfig = () => ({
    mode: $('comic-mode').value,
    reverse: $('comic-direction').value === 'reverse',
    lang: $('comic-lang').value,
    fallback: false,
    discover: !!$('comic-discover')?.checked,
    vision: !!$('comic-ai')?.checked,
  });
  const needsReview = (d) => !!(book?.comic && $('comic-manual')?.checked && !d?.reviewed);
  async function neuralVision(image) {
    const r = await fetch('/api/comic-vision', {
      method: 'POST',
      headers: { 'X-Nexo-Local': '1' },
      body: image,
      signal: AbortSignal.timeout(95000),
    });
    if (!r.ok) throw Error('Modelo local indisponível');
    return r.json();
  }

  function comicActive(current) {
    return !!current?.comic;
  }
  function visualBook(current) {
    return current.kind === 'pdf' || current.kind === 'comic-images' || current.kind === 'cbz';
  }
  function physical(current, n) {
    return current.comic?.reverse ? current.count - 1 - n : n;
  }
  function comicProgress(current, msg = '') {
    if (book !== current) return;
    if(current.scanning && current.lastDraw && Date.now()-current.lastDraw<220){
      if(!current.drawTimer)current.drawTimer=setTimeout(()=>{
        current.drawTimer=null;
        if(current.scanning)comicProgress(current);
      },230);
      return;
    }
    current.lastDraw=Date.now();
    showScript();
    window.HQ14?.count(current);
    const done = [...current.pages.values()].filter((d) => !d.ocrError).length;
    $('comic-progress').max = current.count || 1;
    $('comic-progress').value = done;
    $('comic-status').textContent = `${done}/${current.count} páginas preparadas${msg ? ' · ' + msg : ''}`;
    $('comic-scan').textContent = current.scanning ? 'Parar preparação' : 'Preparar todas as páginas';
    const review = $('comic-review');
    if (review) {
      const rows = [...current.pages.values()]
        .filter((d) => d.ocrError || (!d.mapped && !d.text.trim()) || d.uncertain)
        .sort((a, b) => a.page - b.page);
      review.replaceChildren();
      for (const d of rows) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quiet';
        b.textContent =
          'Página ' +
          (d.page + 1) +
          ' · ' +
          (d.ocrError
            ? 'falha de OCR'
            : !d.text.trim()
              ? 'sem fala reconhecida'
              : d.uncertain + ' região(ões) incerta(s)');
        b.onclick = () => jump(d.page);
        review.append(b);
      }
      if (!rows.length) review.textContent = 'Nenhuma página sinalizada até agora.';
    }
  }
  function pdfImage(current, n) {
    if (current.kind === 'comic-images') return Promise.resolve(current.files[physical(current, n)]);
    if (!current.images.has(n)) {
      const promise = current.pdf
        ? current.pdf.render(physical(current, n))
        : current.kind === 'cbz'
          ? current.archive.page(physical(current, n))
          : call(
              'image',
              { id: current.id, index: physical(current, n), translated: current.translated ? 1 : 0 },
              undefined,
              'blob',
            );
      current.images.set(n, promise);
      promise.catch(() => {
        if (current.images.get(n) === promise) current.images.delete(n);
      });
    }
    return current.images.get(n);
  }
  async function comicPage(current, n) {
    n = Math.max(0, Math.min(current.count - 1, n));
    if (current.pages.has(n)) return current.pages.get(n);
    if (current.pending.has(n)) return current.pending.get(n);
    const task = (async () => {
      const fresh = current.fresh?.has(n);
      if (!fresh && current.shelfId) {
        const cached = await Reader15.cachePage(current, n);
        if (cached && (cached.reviewed || cached.text.trim() || cached.engine25)) {
          current.pages.set(n, cached);
          comicProgress(current);
          return cached;
        }
      }
      const mapped =
        !fresh &&
        current.comic.mode === 'ltr' &&
        current.comic.lang === 'por' &&
        current.pdf?.map?.(physical(current, n));
      const image = mapped ? null : await pdfImage(current, n);
      const r =
        mapped ||
        (await NexoComic.read(
          image,
          {
            fresh: current.fresh?.has(n),
            rtl: current.comic.mode === 'rtl',
            lang: current.comic.lang,
            discover: current.comic.discover,
            vision: current.comic.vision ? neuralVision : null,
          },
          current.fresh?.has(n)?(blob,lang,tell,dense,raw,psm)=>ocr(blob,lang,tell,dense,raw,psm,true):ocr,
          (msg) => comicProgress(current, 'Página ' + (n + 1) + ' · ' + msg),
        ));
      const rows = r.review || [];
      const lang = current.comic.lang;
      let translations = new Map();
      const normalize = (t) =>
        String(t || '')
          .replace(/\s+/gu, ' ')
          .trim();
      if (lang !== 'por') {
        const code = { eng: 'en', spa: 'es', jpn: 'ja', jpn_vert: 'ja', chi_sim: 'zh', chi_tra: 'zh-Hant' }[
            lang
          ],
          units = [...new Set(rows.filter((x) => x.accepted && x.text).map((x) => normalize(x.text)))];
        if (code && units.length) {
          comicProgress(current, 'Página ' + (n + 1) + ' · traduzindo falas conferidas…');
          try {
            translations = await TranslatorEngine.translate(units, code, () => {}, {
              document:true,accelerate:true,
              turbo:$('textmode')?.value!=='local',offline:$('textmode')?.value==='local',
            });
          } catch (e) {
            translations = e.partial || new Map();
          }
        }
      }
      for (const row of rows) {
        const original = normalize(row.text);
        row.original = row.raw || original;
        if (row.mapped) continue;
        const translated = lang === 'por' ? original : translations.get(original) || '';
        const clean = NexoComicSpeech.dialogue(translated);
        row.text = clean.text || translated;
        if (
          lang !== 'por' &&
          translated &&
          JSON.stringify(original.match(/\p{N}+/gu)) !== JSON.stringify(translated.match(/\p{N}+/gu))
        )
          row.accepted = false;
        row.accepted = !!(
          row.accepted &&
          clean.text &&
          clean.discarded === 0 &&
          (lang === 'por' || translated.toLowerCase() !== original.toLowerCase())
        );
      }
      const text = rows
          .filter((x) => x.accepted)
          .map((x) => x.text)
          .join('\n\n'),
        uncertain = rows.filter((x) => !x.accepted).length;
      const data = {
        engine25:true,
        mapped: !!r.mapped,
        page: n,
        total: current.count,
        visual: true,
        text,
        review: rows,
        reviewed: false,
        engine: r.engine,
        uncertain,
        candidates: r.candidates,
        note:
          `${r.engine} · ${rows.length - uncertain}/${rows.length} regiões conferidas por OCR · ${uncertain} para revisão visual. ` +
          (rows.length
            ? 'Use Revisar página para corrigir falas e ordem.'
            : 'Nenhum balão confirmado; confira a página antes de seguir.'),
      };
      if (window.HQ14) {
        const [b, c] = HQ14.tally(rows);
        data.note =
          (r.mapped ? 'Mapa da edição · ' : 'Detecção estimada · ') +
          b +
          ' balões · ' +
          c +
          ' caixas · ' +
          (r.mapped ? 'Confira o OCR em Revisar página.' : data.note);
      }
      if (current.shelfId && !data.mapped && (data.review.length || data.text))
        await Reader15.cachePage(current, n, data);
      current.fresh?.delete(n);
      current.pages.set(n, data);
      if (n < page - 1 || n > page + 3) current.images.delete(n);
      comicProgress(current);
      return data;
    })();
    current.pending.set(n, task);
    try {
      return await task;
    } finally {
      current.pending.delete(n);
    }
  }
  async function readPage(current, n) {
    if (comicActive(current)) return comicPage(current, n);
    if(current.edits31?.has(n))return current.edits31.get(n);
    if (current.local) {
      const i = Math.max(0, Math.min(current.local.length - 1, n));
      return { text: current.local[i], page: i, total: current.local.length };
    }
    if (current.shelfId && current.kind === 'pdf') {
      const cached = await Reader15.cachePage(current, n);
      if (cached) return cached;
    }
    let data = current.pdf
      ? { page: n, total: current.count, ...(current.pdf.inspect?await current.pdf.inspect(n):{text: await current.pdf.text(n)}) }
      : await call('read', { id: current.id, index: n, translated: current.translated ? 1 : 0 });
    if (current.kind === 'pdf' && (data.needsOCR??!data.text.trim())) {
      try {
        const image = await pdfImage(current, data.page),
          setting = $('bookOcr31')?.value || 'por';
        const lines = await ocr(image, setting === 'auto' ? 'por+eng' : setting, () => {}, true);
        const bitmap = await createImageBitmap(image);
        try {
          const recognized = NexoReaderBuffer.ocrSpeech(lines, bitmap.height);
          if(recognized&&(!data.text.trim()||!globalThis.LunaLivro31?.quality(recognized))){
            data.text=recognized;data.ocr31=true;data.note='Página lida por OCR · confira a transcrição.';
          }
        } finally {
          bitmap.close();
        }
        if (!data.text.trim()) data.note = 'OCR não encontrou texto nesta página.';
      } catch (e) {
        data.note = 'OCR da página ' + (data.page + 1) + ' falhou: ' + e.message;
      }
    }
    if (current.shelfId && current.pdf && data.text.trim()) await Reader15.cachePage(current, n, data);
    return data;
  }
  function display(data) {
    const current = book;
    const sameImage =
      visualBook(current) && viewURL && current.visibleURL === viewURL && current.visibleIndex === data.page;
    const serial = sameImage ? viewSerial : ++viewSerial;
    currentData = data;
    window.LunaUI31?.page(data,current);
    window.LunaPanel32?.reader(data);
    page = data.page;
    total = data.total;
    const el = $('booktext');
    if (!sameImage) {
      if (viewURL) {
        URL.revokeObjectURL(viewURL);
        viewURL = null;
      }
      el.classList?.toggle('pdf-page', visualBook(current));
      el.scrollTop = 0;
      el.scrollLeft = 0;
    }
    mark();
    controls();
    updateBuffer();
    $('page-view-mode').textContent = current.comic
      ? (current.comic.mode === 'rtl' ? 'MANGÁ · DIREITA → ESQUERDA' : 'HQ · ESQUERDA → DIREITA') +
        (current.comic.reverse ? ' · PÁGINAS INVERSAS' : '')
      : current.kind === 'pdf'
        ? 'PÁGINA ORIGINAL · PDF'
        : current.kind === 'txt'
          ? 'TEXTO ORIGINAL · PÁGINAS VIRTUAIS'
          : 'TEXTO DO DOCUMENTO · PÁGINAS VIRTUAIS';
    $('page-view-note').textContent = data.note || '';
    const paired=window.LunaSpread32?.present(current,data,visualBook(current),pdfImage,readPage);
    if(paired){current.visibleURL=null}
    else if (visualBook(current) && !sameImage) {
      el.textContent = 'Renderizando página ' + (page + 1) + '…';
      pdfImage(current, page)
        .then((blob) => {
          if (book !== current || viewSerial !== serial) return;
          const img = document.createElement('img');
          img.alt =
            'Página ' +
            (data.page + 1) +
            ' do livro' +
            (current.comic?.reverse ? ' (arquivo: ' + (physical(current, data.page) + 1) + ')' : '');
          img.className = 'book-page-image';
          img.draggable = false;
          viewURL = URL.createObjectURL(blob);
          current.visibleURL = viewURL;
          current.visibleIndex = data.page;
          img.onload = () => {
            if (img.naturalHeight)
              img.style?.setProperty('--page-ratio', String(img.naturalWidth / img.naturalHeight));
          };
          img.onerror = () => {
            if (book === current && viewSerial === serial) {
              current.visibleURL = null;
              el.textContent = 'Não foi possível exibir a imagem desta página.';
            }
          };
          img.src = viewURL;
          el.replaceChildren(img);
        })
        .catch((e) => {
          if (book === current && viewSerial === serial)
            el.textContent = 'Não foi possível exibir a página: ' + e.message;
        });
      for (const n of current.images.keys()) if (n < page - 1 || n > page + 3) current.images.delete(n);
    } else if (!visualBook(current)) el.textContent = data.text || 'Página sem texto.';
    if (typeof Folio !== 'undefined') Folio.display(current, data, (n) => jump(n), visualBook(current));
  }
  function showIndex(n) {
    if (!book || n === page) return;
    const current = book,
      data = current.pages.get(n);
    if (data) display(data);
    else
      readPage(current, n)
        .then((d) => {
          if (book === current && playing) {
            current.pages.set(n, d);
            display(d);
          }
        })
        .catch((e) => status(e.message));
  }
  function addSegments31(chunks){
    for(const chunk of chunks){
      if(globalThis.LunaDirecao31&&!book?.comic)parts.push(...LunaDirecao31.parse(chunk,direction31));
      else parts.push(chunk);
    }
  }
  function addPage(data, final = false) {
    if (book.comic && $('comic-manual')?.checked) final = true;
    book.pages.set(data.page, data);
    if (book.comic) comicProgress(book);
    if (data.note) {
      status(data.note);
      $('page-view-note').textContent = data.note;
    }
    if (cast && book.comic && data.review?.length && !needsReview(data)) {
      for (const row of data.review)
        if (row.accepted && row.text) {
          const chunks = NexoComic.speechSegments(row.text, data.page, NexoReaderBuffer.chunk, 260);
          parts.push(...chunks.map((chunk) => ({ ...chunk, row })));
        }
    } else addSegments31(stream.push(needsReview(data) ? '' : data.text, data.page, final));
    nextIndex = data.page + 1;
    sourceDone = final;
  }
  function finalizeStream() {
    if (!sourceDone) {
      addSegments31(stream.push('', Math.max(0, nextIndex - 1), true));
      sourceDone = true;
    }
  }
  async function openBook(file, existing, record) {
    if (typeof Folio !== 'undefined' && !Folio.allowSwitch()) return;
    stop();
    if (typeof Folio !== 'undefined') Folio.reset();
    window.LunaSpread32?.reset();
    book?.pdf?.close();
    total = 0;
    page = 0;
    if (book?.temporary && book.id !== existing?.id) call('delete', { id: book.id }, {}).catch(() => {});
    const token = generation;
    book = null;
    parts = [];
    stream = null;
    loading = null;
    currentData = null;
    viewSerial++;
    if (viewURL) {
      URL.revokeObjectURL(viewURL);
      viewURL = null;
    }
    $('booktext').textContent = 'Abrindo livro…';
    controls();
    status('Abrindo livro…');
    try {
      const kind = ext(file.name),
        key = file.name + ':' + file.size;
      let id = existing?.id || crypto.randomUUID();
      let local, meta, pdf;
      const config = comicConfig();
      if (kind === 'txt') {
        const raw = new Uint8Array(await file.arrayBuffer());
        const encoding =
          raw[0] === 255 && raw[1] === 254
            ? 'utf-16le'
            : raw[0] === 254 && raw[1] === 255
              ? 'utf-16be'
              : 'utf-8';
        local = NexoReaderBuffer.pages(new TextDecoder(encoding).decode(raw));
      } else if (existing?.settings?.target==='en'&&['docx','xlsx'].includes(kind)) {
        local=NexoReaderBuffer.pages(await WebDocs.read(file,kind));
      } else if (kind === 'pdf' && !existing && window.Reader15) {
        status('Abrindo PDF neste computador…');
        pdf = await Reader15.openPDF(file);
        meta = { total: pdf.numPages };
        if (pdf.map && !record && config.mode === 'book') {
          config.mode = 'ltr';
          $('comic-mode').value = 'ltr';
        }
      } else {
        status('Preparando leitor de PDF/documentos · primeiro uso pode baixar componentes gratuitos…');
        await setup('docs');
        if (token !== generation) return;
        status('Carregando arquivo local…');
        if (!existing) meta = await call('upload', { id, kind }, file);
        else if (kind === 'pdf' && config.mode !== 'book') meta = await call('meta', { id });
      }
      if (token !== generation) {
        pdf?.close();
        return;
      }
      const fingerprint = typeof Folio === 'undefined' ? key : await Folio.fingerprint(file);
      if (token !== generation) {
        pdf?.close();
        return;
      }
      book = {
        id,
        key,
        kind,
        local,
        file,
        fingerprint,
        translated: !!existing,
        pdf,
        shelfId: record?.id,
        temporary: !pdf && !existing && !local,
        pages: new Map(),
        images: new Map(),
        pending: new Map(),
        count: meta?.total || local?.length,
        comic: kind === 'pdf' && config.mode !== 'book' ? config : null,
      };
      $('comic-scan').disabled = !book.comic;
      if (book.comic) {
        if ($('comic-settings')) $('comic-settings').open = true;
        comicProgress(book);
      } else {
        $('comic-progress').value = 0;
        $('comic-status').textContent = 'Modo livro normal.';
      }
      $('bookname').textContent = file.name;
      let savedPage = 0;
      try {
        savedPage = Number(localStorage.getItem('nexo-book:' + key)) || 0;
      } catch {}
      await goPage(Math.max(0, Math.min(book.count ? book.count - 1 : Infinity, record?.page ?? savedPage)));
    } catch (e) {
      if (token === generation) status(e.message);
    }
  }
  async function openImages(files) {
    if (typeof Folio !== 'undefined' && !Folio.allowSwitch()) return;
    if (!files.length) return;
    stop();
    if (typeof Folio !== 'undefined') Folio.reset();
    window.LunaSpread32?.reset();
    book?.pdf?.close();
    if (book?.temporary) call('delete', { id: book.id }, {}).catch(() => {});
    const sorted = Array.from(files).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    if ($('comic-mode').value === 'book') $('comic-mode').value = 'ltr';
    const config = comicConfig();
    book = {
      kind: 'comic-images',
      key: sorted.map((f) => f.name + ':' + f.size).join('|'),
      files: sorted,
      count: sorted.length,
      comic: config,
      pages: new Map(),
      images: new Map(),
      pending: new Map(),
    };
    total = book.count;
    $('bookname').textContent = sorted.length + ' imagem(ns) · ' + sorted[0].name;
    $('comic-scan').disabled = false;
    if ($('comic-settings')) $('comic-settings').open = true;
    comicProgress(book);
    await goPage(0);
  }
  async function openCBZ(file, record) {
    if (typeof Folio !== 'undefined' && !Folio.allowSwitch()) return;
    stop();
    if (typeof Folio !== 'undefined') Folio.reset();
    window.LunaSpread32?.reset();
    book?.pdf?.close();
    const token = generation;
    if (book?.temporary) call('delete', { id: book.id }, {}).catch(() => {});
    book = null;
    currentData = null;
    stream = null;
    controls();
    status('Indexando CBZ local…');
    try {
      const archive = await NexoCBZ.open(file);
      if (token !== generation) return;
      if ($('comic-mode').value === 'book') $('comic-mode').value = 'ltr';
      const fingerprint = typeof Folio === 'undefined' ? null : await Folio.fingerprint(file);
      if (token !== generation) return;
      book = {
        kind: 'cbz',
        file,
        shelfId: record?.id,
        fingerprint,
        key: file.name + ':' + file.size,
        archive,
        count: archive.count,
        comic: comicConfig(),
        pages: new Map(),
        images: new Map(),
        pending: new Map(),
      };
      total = archive.count;
      $('bookname').textContent = file.name + ' · ' + total + ' páginas';
      $('comic-scan').disabled = false;
      if ($('comic-settings')) $('comic-settings').open = true;
      comicProgress(book);
      let saved = 0;
      try {
        saved = Number(localStorage.getItem('nexo-book:' + book.key)) || 0;
      } catch {}
      await goPage(Math.max(0, Math.min(total - 1, record?.page ?? saved)));
    } catch (e) {
      if (token === generation) status(e.message);
    }
  }
  function comicStream() {
    return {
      push(raw, p) {
        return NexoComic.speechSegments(raw, p, NexoReaderBuffer.chunk);
      },
    };
  }
  async function goPage(n, autoplay = false) {
    if (!book) return;
    if(!book.comic)showScript();
    stop();
    parts = [];
    direction31 = {};
    stream = book.comic ? comicStream() : NexoReaderBuffer.flow(cast ? 118 : 550);
    const current = book,
      flow = stream;
    loading = null;
    sourceDone = false;
    currentData = null;
    controls();
    const token = generation;
    beginDialogs(current,n);
    status('Carregando página…');
    try {
      if ((current.comic || (current.kind === 'pdf' && (current.count || total))) && !current.pages.has(n)) {
        n = Math.max(0, Math.min((current.count || total) - 1, n));
        display({
          page: n,
          total: current.count || total,
          text: '',
          note: current.comic ? 'Reconhecendo balões desta página…' : 'Abrindo página…',
        });
        currentData = null;
        controls();
      }
      const data =
        current.pages.get(n) ||
        (await readPage(current, n).catch((e) => {
          if (!current.comic) throw e;
          return {
            page: n,
            total: current.count,
            visual: true,
            text: '',
            ocrError: true,
            note: 'OCR falhou nesta página: ' + e.message + ' · use Repetir OCR.',
          };
        }));
      if (token !== generation || book !== current || flow !== stream) return;
      display(data);
      addPage(data, !$('autonext').checked || data.page + 1 >= data.total);
      status(data.note || 'Página ' + (page + 1) + ' de ' + total + ' · pronta para ler');
      controls();
      if (autoplay) play();
      else prefetch();
    } catch (e) {
      if (token === generation) {
        stream = null;
        controls();
        status(e.message);
      }
    }
  }
  function prefetch() {
    if (!book || !stream || sourceDone || loading || !currentData) return;
    if(book.comic&&book.scanning&&!playing)return;
    if (!$('autonext').checked || nextIndex >= total) {
      finalizeStream();
      return;
    }
    if (parts.length - part >= 12) return;
    const current = book,
      flow = stream,
      index = nextIndex;
    if (current.local) {
      const data = current.edits31?.get(index)||{ text: current.local[index], page: index, total: current.local.length };
      addPage(data, index + 1 >= total);
      if (!sourceDone && parts.length - part < 12) prefetch();
      return;
    }
    const pending = Promise.resolve(current.pages.get(index) || readPage(current, index)).catch((e) => {
      if (!current.comic) throw e;
      return {
        page: index,
        total: current.count,
        visual: true,
        text: '',
        ocrError: true,
        note: 'OCR falhou nesta página: ' + e.message + ' · use Repetir OCR.',
      };
    });
    loading = pending;
    pending
      .then((data) => {
        if (book !== current || stream !== flow) return;
        addPage(data, !$('autonext').checked || index + 1 >= total);
        if (visualBook(current) && index <= page + 2) pdfImage(current, index).catch(() => {});
      })
      .catch((e) => {
        if (book === current && stream === flow) {
          loading = null;
          fail('Não foi possível preparar a página ' + (index + 1) + ': ' + e.message);
        }
      })
      .finally(() => {
        if (loading === pending) {
          loading = null;
          if (book === current && stream === flow) {
            if (playing) fill(generation);
            else if (parts.length < 6) prefetch();
          }
        }
      });
  }
  function complete() {
    cast?.caption();
    playing = false;
    queue.length = 0;
    part = parts.length;
    controls();
    updateBuffer();
    const empty = book?.comic
      ? [...book.pages.values()].filter((d) => !d.mapped && !d.text.trim()).length
      : 0;
    const flagged = book?.comic
      ? [...book.pages.values()].filter((d) => d.uncertain || d.ocrError).length
      : 0;
    status(
      empty || flagged
        ? 'Leitura concluída · ' +
            empty +
            ' página(s) sem fala, ' +
            flagged +
            ' com regiões incertas ou falha. Confira a revisão de páginas.'
        : 'Leitura concluída.',
    );
  }
  function recoverVoice30(entry){
    const plan=session27;
    if(!cast||!plan?.backup||plan.book!==book||sample||!entry||entry.u.voice?.localService!==false||plan.recovered)return false;
    const fallback=cast.lookup(plan.backup);
    if(!fallback||!window.MosaicoVoz30.brazil(fallback))return false;
    plan.recovered=true;plan.mode='fixed';plan.voices=[fallback];
    const resume=entry.index;stop(false);part=resume;
    play();status('Voz online indisponível. Retomando este trecho com '+fallback.name+'.');
    return true;
  }
  function enqueue(text, index, token, segment = null) {
    const chosen=chosen27(segment);
    if(cast&&(!chosen||!(chosen?.kokoro&&cast.lookup(chosen.id)===chosen)&&!/^pt[-_]BR$/i.test(chosen?.lang)||(!chosen.kokoro&&!synth.getVoices().some(v=>v.voiceURI===chosen.voiceURI&&/^pt[-_]BR$/i.test(v.lang))))){
      if(!chosen?.kokoro&&session27?.backup&&!sample){
        if(queue.length)return false;
        if(recoverVoice30({u:{voice:chosen},index}))return false;
      }
      fail('A voz brasileira não está disponível. Escolha outra voz.');return false;
    }
    const u = chosen?.kokoro ? { text } : new SpeechSynthesisUtterance(text);
    u.voice = chosen;
    if(chosen?.kokoro)u.dialogue=!!segment?.row&&segment.row.type!=='narração';
    u.lang = cast?'pt-BR':/^pt(?:[-_]|$)/i.test(selected?.lang || '') ? selected.lang : 'pt-BR';
    u.rate = Number($('readrate').value) || 1;
    u.pitch = 1;
    u.volume = 1;
    if(cast&&!chosen.kokoro)window.MosaicoVoz30.inflect(u,text,$('life28')?.value,!!segment?.row);
    globalThis.LunaDirecao31?.apply(u,segment?.fx);
    const entry = { u, index, text };
    queue.push(entry);
    u.onstart = () => {
      if (token !== generation) return;
      active = entry;
      if (!sample) {
        part = index;
        if (segment) showIndex(segment.page);
        cast?.caption(segment, chosen, text);
        window.LunaUI31?.caption(text,chosen?.name,segment?.fx);
      }
      status(sample ? 'Ouvindo amostra · '+chosen.name : `Narrando · ${chosen.name} · página ${page + 1}/${total}`);
      arm(token, Math.max(45000, (text.length * 220) / u.rate), 'O serviço de voz parou de responder.');
      updateBuffer();
    };
    u.onboundary = (e) => {
      if (token !== generation || active !== entry) return;
      if (segment && typeof e.charIndex === 'number') {
        const boundary = segment.boundaries.filter((b) => b.offset <= e.charIndex).at(-1);
        if (boundary) showIndex(boundary.page);
      }
      arm(token, Math.max(30000, (text.length * 180) / u.rate), 'O serviço de voz parou de responder.');
    };
    u.onerror = (e) => {
      if (token === generation&&!recoverVoice30(entry)) fail('Falha na voz · ' + (e.error || 'serviço indisponível') + '.');
    };
    u.onend = () => {
      if (token !== generation) return;
      clearTimeout(watch);
      if (active === entry) {
        active = null;
        cast?.caption();
      }
      const pos = queue.indexOf(entry);
      if (pos >= 0) queue.splice(pos, 1);
      if (sample) {
        stop(false);
        status('Amostra concluída.');
        return;
      }
      if (segment) showIndex(segment.endPage);
      if(!queue.length)window.LunaUI31?.caption();
      part = index + 1;
      fill(token);
      if (token === generation && playing && !active && queue.length) {
        if (queue[0].u.voice?.kokoro) status('Preparando o próximo áudio local…');
        arm(token, 18000, 'A voz não iniciou o próximo trecho.');
      }
    };
    synth.speak(u);
  }
  function fill(token) {
    if (token !== generation || !playing || paused || sample) return;
    prefetch();
    const wasEmpty = !queue.length;
    let index = queue.length ? queue[queue.length - 1].index + 1 : part;
    while (queue.length < 3 && index < parts.length) {
      const segment = parts[index];
      if(enqueue(segment.text,index,token,segment)===false||token!==generation)return;
      index++;
    }
    if (!queue.length) {
      clearTimeout(watch);
      if (sourceDone) {
        complete();
        return;
      }
      status('Preparando a continuação do livro…');
    } else if (wasEmpty && !active) arm(token, 18000, 'A voz online não iniciou o próximo trecho.');
    updateBuffer();
  }
  let session27=null, preview27=null;
  function chosen27(segment){
    if(sample)return preview27||selected;
    const plan=session27;
    if(!plan||plan.book!==book||plan.mode==='cast')return cast?.select(selected,segment)||selected;
    if(plan.mode==='fixed')return plan.voices[0];
    const key=segment?.row||segment;
    if(key&&plan.assigned.has(key))return plan.assigned.get(key);
    if(!plan.bag.length){
      plan.bag=plan.voices.slice();
      for(let i=plan.bag.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [plan.bag[i],plan.bag[j]]=[plan.bag[j],plan.bag[i]];
      }
      if(plan.bag.at(-1)===plan.last)plan.bag.unshift(plan.bag.pop());
    }
    plan.last=plan.bag.pop();
    if(key)plan.assigned.set(key,plan.last);
    return plan.last;
  }
  function requestPlay27(){
    const dlg=$('br27');
    if(!cast||!dlg?.showModal||paused||playing||!book||!currentData||holdVoice())return play();
    if(needsReview(currentData))return status('Revise a página antes de narrar.');
    const current=book,mode=$('mode27'),box=$('options27'),note=$('note27'),start=$('start27');
    let saved={};
    try{saved=JSON.parse(localStorage.getItem('br27')||'{}')||{}}catch{}
    const life=$('life28'),air=$('air28');
    if(['steady','natural','dramatic'].includes(saved.life))life.value=saved.life;
    air.checked=saved.air!==false;
    const filter=$('voiceFilter30'),fallback=$('fallback30'),backup=$('backup30'),helper=window.MosaicoVoz30;
    filter.value=['br','net','built'].includes(saved.filter)?saved.filter:'all';
    fallback.checked=!!saved.backup;
    backup.value=saved.backup==='local:br_faber'?saved.backup:'local:br_helena';
    backup.hidden=!fallback.checked;
    fallback.onchange=()=>{backup.hidden=!fallback.checked};
    let items=helper.catalog(cast,synth.getVoices());
    const visible=()=>helper.filter(items,filter.value);
    $('roles27').hidden=!book.comic;
    mode.value=saved.mode==='random'?'random':saved.mode==='cast'&&book.comic?'cast':'fixed';
    let fixed=items.some(x=>x.id===saved.fixed)?saved.fixed:voiceId;
    const suggested=items.filter(x=>x.online);
    const marked=new Set(Array.isArray(saved.marked)?saved.marked:(suggested.length>=2?suggested:cast.list).map(x=>x.id));
    const picked=()=>visible().filter(x=>mode.value==='random'?marked.has(x.id):x.id===fixed);
    function validate(){
      start.disabled=mode.value!=='cast'&&picked().length<(mode.value==='random'?2:1);
      note.textContent=start.disabled?(mode.value==='random'?'Marque pelo menos duas vozes disponíveis.':'Escolha uma voz disponível ou altere o filtro.'):'';
      const list=visible();
      $('voiceStatus30').textContent=items.some(x=>x.online)?list.length+' disponíveis neste filtro. '+(mode.value==='random'?picked().length+' selecionadas.':''):'Nenhuma voz online PT-BR detectada neste navegador. É possível usar as vozes incluídas.';
      $('voiceStatus30').hidden=mode.value==='cast';
    }
    function endPreview(){if(sample)stop(false);preview27=null}
    function draw(){
      endPreview();
      const random=mode.value==='random',roles=mode.value==='cast';
      $('help27').textContent=roles?'Mantém as vozes atribuídas na revisão, o narrador e as regras de alternância da HQ.':random?'Escolha pelo menos duas. A voz muda a cada balão ou trecho do livro.':'Escolha uma voz. Ela também lê as caixas de narração da HQ.';
      box.replaceChildren();
      const rows=visible();
      filter.hidden=roles;document.querySelector('label[for="voiceFilter30"]').hidden=roles;
      if(!roles)for(const [idx,item] of rows.entries()){
        if(idx===0||rows[idx-1].group!==item.group){
          const title=document.createElement('div');title.className='tag27';
          title.textContent=item.group.toLocaleUpperCase('pt-BR');
          box.append(title);
        }
        const row=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input'),test=document.createElement('button');
        row.className='vrow';check.type=random?'checkbox':'radio';check.name='pick27';
        check.checked=random?marked.has(item.id):fixed===item.id;
        check.onchange=()=>{if(random){if(check.checked)marked.add(item.id);else marked.delete(item.id)}else fixed=item.id;validate()};
        label.append(check,document.createTextNode(item.label));
        test.type='button';test.textContent='Ouvir';test.setAttribute('aria-label','Ouvir '+item.label);
        test.onclick=()=>{
          endPreview();preview27=item.voice;
          sampleVoice('— Você também ouviu isso? Que surpresa! Eu achei que a gente estava sozinho…');
        };
        row.append(label,test);box.append(row);
      }
      validate();
    }
    mode.onchange=draw;
    filter.onchange=()=>{
      if(!visible().some(x=>x.id===fixed))fixed=visible()[0]?.id||'';
      draw();
    };
    refreshDialog30=()=>{
      items=helper.catalog(cast,synth.getVoices());
      if(!fixed)fixed=visible()[0]?.id||'';
      draw();
    };
    $('cancel27').onclick=()=>dlg.close();
    dlg.onclose=()=>{refreshDialog30=null;endPreview();box.replaceChildren()};
    start.onclick=()=>{
      if(current!==book||!currentData||holdVoice()||start.disabled)return;
      endPreview();
      const safety=fallback.checked?backup.value:'';
      session27={book,mode:mode.value,voices:picked().map(x=>x.voice),bag:[],assigned:new WeakMap(),backup:safety};
      try{localStorage.setItem('br27',JSON.stringify({fixed,filter:filter.value,backup:safety,mode:mode.value,marked:[...marked],life:life.value,air:air.checked}))}catch{}
      if(mode.value==='fixed'&&items.some(v=>v.id===fixed)){
        voiceId=explicitVoice30=fixed;try{localStorage.setItem('nexo-edge-voice',fixed)}catch{}
      }
      dlg.close();play();
    };
    draw();dlg.showModal();
  }
  function play() {
    if(holdVoice())return;
    if (playing && !paused) return;
    if (paused) {
      paused = false;
      synth.resume();
      arm(generation, 30000, 'A voz online não retomou.');
      fill(generation);
      controls();
      status('Leitura retomada.');
      return;
    }
    if (!book || !stream || !currentData) return;
    if (needsReview(currentData)) {
      status('Revise e aprove esta página antes de narrar.');
      return;
    }
    if (sourceDone && part >= parts.length && parts.length) {
      goPage(page, true);
      return;
    }
    updateVoice();
    if (!selected && !(cast && book.comic && cast.enabled())) {
      status(shortVoice() + ' não disponível nesta página. ' + browserHint());
      return;
    }
    stop(false);
    playing = true;
    const token = generation;
    controls();
    status('Iniciando a voz selecionada…');
    arm(token, 18000, 'A voz online não iniciou.');
    fill(token);
  }
  function openNative(mode = 'edge') {
    if (!book || !currentData || needsReview(currentData)) return;
    stop(false);
    if (mode === 'edge' && book.kind === 'pdf' && book.file && !book.comic) {
      const pdf = URL.createObjectURL(book.file);
      const tab = window.open(pdf, '_blank');
      if (!tab) {
        URL.revokeObjectURL(pdf);
        status('Permita abrir uma nova aba para ler o PDF no Edge.');
        return;
      }
      setTimeout(() => URL.revokeObjectURL(pdf), 120000);
      status(
        'PDF completo aberto no navegador. No Edge, use Ler em voz alta e selecione ' +
          shortVoice() +
          ' se disponível.',
      );
      return;
    }
    const origin = window.location.origin,
      title = $('bookname').textContent,
      texts = book.local
        ? [NexoReaderBuffer.normalizeSpeech(book.local.slice(page).join(''))]
        : [book.comic ? currentData.text : NexoReaderBuffer.normalizeSpeech(currentData.text)];
    const w = window.open('/reading.html', '_blank');
    if (!w) {
      status('Permita abrir uma nova aba para usar a leitura nativa.');
      return;
    }
    let timer;
    const receive = (e) => {
      if (e.origin !== origin || e.source !== w || e.data?.type !== 'nexo-reading-ready') return;
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      w.postMessage({ type: 'nexo-reading-content', title, texts, mode }, origin);
    };
    window.addEventListener('message', receive);
    timer = setTimeout(() => window.removeEventListener('message', receive), 30000);
    status(
      (mode === 'chrome'
        ? 'Chrome: abra o Modo de leitura e selecione uma voz natural.'
        : 'Edge: pressione Ctrl+Shift+U e selecione a voz natural.') +
        ' ' +
        (book.local ? 'Texto restante do livro.' : 'Página atual do documento.'),
    );
  }

  $('autonext').onchange = () => {
    if (book && currentData) goPage(page);
  };
  let zoom = 100,
    zoomMode = 'page';
  function setZoom(mode, value = 100) {
    zoomMode = mode;
    zoom = Math.max(50, Math.min(350, value));
    const view = $('booktext'),
      button = $('bookzoom');
    view.classList.toggle('zoom-width', mode === 'width');
    view.classList.toggle('zoom-custom', mode === 'custom');
    view.style?.setProperty('--reader-zoom', zoom + '%');
    $('bookzoomlevel').textContent = mode === 'custom' ? zoom + '%' : mode === 'width' ? 'Largura' : 'Página';
    button.textContent = mode === 'page' ? 'Ajustar largura' : 'Ajustar página';
    button.setAttribute?.('aria-pressed', String(mode !== 'page'));
  }
  if ($('fit-page'))
    $('fit-page').onclick = () => {
      setZoom('page');
      view.scrollTop = 0;
      view.scrollLeft = 0;
    };
  $('bookzoom').onclick = () => setZoom(zoomMode === 'page' ? 'width' : 'page');
  $('bookzoomin').onclick = () => setZoom('custom', zoomMode === 'custom' ? zoom + 25 : 125);
  $('bookzoomout').onclick = () => setZoom('custom', zoomMode === 'custom' ? zoom - 25 : 75);
  const viewer = $('reader-viewer'),
    view = $('booktext');
  let immersive = false;
  function fullState(on) {
    if (on && !immersive) {
      setZoom('page');
      view.scrollTop = 0;
      view.scrollLeft = 0;
    }
    immersive = on;
    viewer.classList.toggle('in-cinema', on);
    if (viewer.dataset) viewer.dataset.immersive = String(on);
    viewer.classList.toggle('immersive-fallback', on && !document.fullscreenElement);
    document.body?.classList.toggle('reader-immersive', on && !document.fullscreenElement);
    $('bookfullscreen').textContent = on ? 'Sair da tela cheia' : 'Tela cheia';
    $('bookfullscreen').setAttribute?.('aria-pressed', String(on));
  }
  async function toggleFull() {
    if (immersive) {
      if (document.fullscreenElement === viewer && document.exitFullscreen)
        await document.exitFullscreen().catch(() => {});
      fullState(false);
      return;
    }
    try {
      if (viewer.requestFullscreen) await viewer.requestFullscreen();
    } catch {}
    fullState(true);
  }
  $('bookfullscreen').onclick = toggleFull;
  document.addEventListener?.('fullscreenchange', () => {
    if (document.fullscreenElement === viewer) fullState(true);
    else if (immersive && !viewer.classList.contains('immersive-fallback')) fullState(false);
  });
  function jump(n) {
    if (book && total && Number.isFinite(n)) {
      const resume = playing && !paused && !sample;
      goPage(Math.max(0, Math.min(total - 1, n)), resume);
    }
  }
  function move32(dir){
    const target=window.LunaSpread32?.step(dir,page,total)??(page+dir);
    if(target!==page)jump(target);
  }
  window.LunaView32={jump,refresh(){if(currentData&&book)display(currentData)}};
  $('viewprev').onclick = () => move32(-1);
  $('viewnext').onclick = () => move32(1);
  $('viewpage').onchange = () => jump(Number($('viewpage').value) - 1);
  $('viewseek').oninput = () => {
    $('viewpage').value = $('viewseek').value;
  };
  $('viewseek').onchange = () => jump(Number($('viewseek').value) - 1);
  document.addEventListener?.('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      immersive &&
      !document.fullscreenElement &&
      !document.querySelector?.('dialog[open]')
    ) {
      fullState(false);
      return;
    }
    if (
      $('reader').hidden ||
      document.querySelector?.('dialog[open]') ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '') ||
      e.target?.isContentEditable
    )
      return;
    if (e.key === 'Escape' && immersive && !document.fullscreenElement) {
      fullState(false);
      return;
    }
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFull();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      move32((e.key === 'ArrowLeft' ? -1 : 1)*(window.LunaSpread32?.direction()==='rtl'?-1:1));
    } else if (e.code === 'Space' && book && e.target?.tagName !== 'BUTTON') {
      e.preventDefault();
      if (playing && !paused) $('readpause').onclick();
      else requestPlay27();
    }
  });
  let drag = null;
  view.addEventListener?.('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !view.classList.contains('pdf-page')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop };
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
  });
  view.addEventListener?.('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    view.scrollLeft = drag.left + drag.x - e.clientX;
    view.scrollTop = drag.top + drag.y - e.clientY;
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    view.addEventListener?.(event, () => {
      drag = null;
      view.classList.remove('dragging');
    });
  $('comicfiles').onchange = (e) => {
    if (e.target.files.length) openImages(e.target.files).catch((err) => status(err.message));
    e.target.value = '';
  };
  async function changeComic() {
    if (typeof Folio !== 'undefined' && !Folio.allowSwitch()) return;
    const old = book;
    if (!old || !visualBook(old)) return;
    const config = comicConfig();
    if (
      !old.shelfId &&
      old.comic &&
      [...old.pages.values()].some((d) => d.reviewed) &&
      !confirm('A nova configuração vai refazer a leitura e apagar as revisões deste livro. Continuar?')
    ) {
      $('comic-mode').value = old.comic.mode;
      $('comic-direction').value = old.comic.reverse ? 'reverse' : 'forward';
      $('comic-lang').value = old.comic.lang;
      $('comic-ai').checked = old.comic.vision;
      $('comic-discover').checked = old.comic.discover;
      return;
    }
    if ((old.kind === 'comic-images' || old.kind === 'cbz') && config.mode === 'book') {
      $('comic-mode').value = 'ltr';
      config.mode = 'ltr';
    }
    stop();
    let count = old.count;
    if (!count && old.kind === 'pdf') {
      try {
        count = (await call('meta', { id: old.id })).total;
      } catch (e) {
        status(e.message);
        return;
      }
    }
    if (book !== old) return;
    book = {
      ...old,
      count,
      comic: config.mode === 'book' ? null : config,
      pages: new Map(),
      images: new Map(),
      pending: new Map(),
      scanning: false, drawTimer:null,lastDraw:0,dialogStarted:false,scanToken:null,
    };
    $('comic-scan').disabled = !book.comic;
    if (book.comic) {
      if ($('comic-settings')) $('comic-settings').open = true;
      comicProgress(book);
    } else $('comic-status').textContent = 'Modo livro normal.';
    goPage(0);
  }
  let reviewDraft = null,
    reviewURL = null,
    reviewTicket = 0,
    reviewDrag = null;
  function renderReview() {
    if (!reviewDraft) return;
    const list = $('comic-review-rows'),
      overlay = $('comic-review-overlay');
    list.replaceChildren();
    overlay.replaceChildren();
    reviewDraft.rows.forEach((r, i) => {
      const mark = document.createElement('button');
      mark.type = 'button';
      mark.className = 'vision-region ' + (r.accepted ? 'approved' : 'uncertain');
      mark.textContent = String(i + 1);
      mark.title = 'Região ' + (i + 1);
      const [x, y, x1, y1] = r.box || [0, 0, 0, 0];
      Object.assign(mark.style, {
        left: x * 100 + '%',
        top: y * 100 + '%',
        width: (x1 - x) * 100 + '%',
        height: (y1 - y) * 100 + '%',
      });
      mark.onclick = () => {
        list.children[i]?.scrollIntoView({ block: 'nearest' });
        list.children[i]?.querySelector('textarea')?.focus();
      };
      overlay.append(mark);
      const card = document.createElement('div');
      card.className = 'vision-row';
      const head = document.createElement('div');
      head.className = 'vision-row-head';
      const label = document.createElement('strong');
      label.textContent =
        i + 1 + ' · ' + r.type + ' · ' + (r.manual ? 'manual' : r.accepted ? 'conferido' : 'revisar');
      if (r.panel)
        label.textContent = 'Q' + r.panel + ' · ' + label.textContent.replace('conferido', 'incluído');
      head.append(label);
      if (r.confidence > 0) {
        const score = document.createElement('small');
        score.textContent = 'OCR ' + Math.round(r.confidence) + '/100 · ' + (r.votes || 1) + ' leitura(s)';
        head.append(score);
      }
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = !!r.accepted;
      check.setAttribute('aria-label', 'Incluir na narração');
      check.onchange = () => {
        r.accepted = check.checked;
        mark.classList.toggle('approved', r.accepted);
        mark.classList.toggle('uncertain', !r.accepted);
      };
      head.append(check);
      card.append(head);
      window.HQ14?.edit(card, r, i);
      const txt = document.createElement('textarea');
      txt.rows = 3;
      txt.value = r.text || '';
      txt.placeholder = 'Digite a fala correta em português';
      txt.oninput = () => {
        r.text = txt.value;
        r.manual = true;
      };
      card.append(txt);
      if (r.original && r.original !== r.text) {
        const orig = document.createElement('small');
        orig.textContent = 'OCR original: ' + r.original;
        card.append(orig);
      }
      const variants = [
        ...new Map(
          (r.alternatives || [])
            .slice()
            .sort((a, b) => b.confidence - a.confidence)
            .map((a) => [a.text, a])
            .reverse(),
        ).values(),
      ].reverse();
      if (variants.length) {
        const det = document.createElement('details'),
          sum = document.createElement('summary');
        sum.textContent = variants.length === 1 ? 'Leitura do OCR' : 'Leituras alternativas do OCR';
        det.append(sum);
        for (const a of variants) {
          const line = document.createElement('div');
          line.className = 'vision-alt';
          line.textContent = Math.round(a.confidence || 0) + ' · ' + a.text;
          if (reviewDraft.book.comic.lang === 'por') {
            const pick = document.createElement('button');
            pick.className = 'quiet';
            pick.textContent = 'Usar';
            pick.onclick = () => {
              r.text = txt.value = a.text;
              r.manual = true;
              txt.focus();
            };
            line.append(pick);
          }
          det.append(line);
        }
        card.append(det);
      }
      const actions = document.createElement('div');
      actions.className = 'vision-actions';
      const again = document.createElement('button');
      again.className = 'quiet';
      again.textContent = 'Reler recorte';
      actions.append(again);
      again.onclick = async () => {
        const draft = reviewDraft,
          im = $('comic-review-image');
        if (!im.naturalWidth || !draft) return;
        again.disabled = true;
        again.textContent = 'Lendo…';
        try {
          const w = (x1 - x) * im.naturalWidth,
            h = (y1 - y) * im.naturalHeight;
          const scale = Math.min(4, 1800 / Math.max(w, h));
          const tile = document.createElement('canvas');
          tile.width = Math.max(1, Math.ceil(w * scale)) + 36;
          tile.height = Math.max(1, Math.ceil(h * scale)) + 36;
          const ctx = tile.getContext('2d');
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, tile.width, tile.height);
          if (r.type === 'balão escuro') ctx.filter = 'invert(1)';
          ctx.drawImage(
            im,
            x * im.naturalWidth,
            y * im.naturalHeight,
            w,
            h,
            18,
            18,
            tile.width - 36,
            tile.height - 36,
          );
          const lang = draft.book.comic.lang,
            vertical = lang === 'jpn_vert';
          const lines = await ocr(
            await new Promise((resolve) => tile.toBlob(resolve)),
            lang,
            () => {},
            true,
            true,
            vertical ? 5 : 6,
          );
          if (reviewDraft !== draft || !draft.rows.includes(r)) return;
          const source = NexoComic.combine(lines, vertical);
          if (!source) throw Error('Sem texto legível.');
          if (window.HQ14) {
            r.mapped = false;
            r.words = HQ14.symbols(
              lines,
              x * im.naturalWidth - 18 / scale,
              y * im.naturalHeight - 18 / scale,
              1 / scale,
              1 / scale,
            );
            r.dims = [im.naturalWidth, im.naturalHeight];
          }
          const item = {
            text: source,
            confidence: lines.reduce((n, l) => n + l.confidence, 0) / lines.length,
          };
          (r.alternatives ??= []).unshift(item);
          r.original = source;
          if (!r.text && lang === 'por') r.text = source;
          renderReview();
          const row = list.children[draft.rows.indexOf(r)];
          row?.querySelector('details')?.setAttribute('open', '');
          row?.scrollIntoView({ block: 'nearest' });
        } catch (e) {
          if (reviewDraft === draft) $('comic-review-info').textContent = e.message;
        } finally {
          again.disabled = false;
          again.textContent = 'Reler recorte';
        }
      };
      for (const [name, fn, disabled] of [
        [
          '↑',
          () => {
            [reviewDraft.rows[i - 1], reviewDraft.rows[i]] = [reviewDraft.rows[i], reviewDraft.rows[i - 1]];
            renderReview();
          },
          i === 0,
        ],
        [
          '↓',
          () => {
            [reviewDraft.rows[i + 1], reviewDraft.rows[i]] = [reviewDraft.rows[i], reviewDraft.rows[i + 1]];
            renderReview();
          },
          i === reviewDraft.rows.length - 1,
        ],
        [
          'Excluir',
          () => {
            reviewDraft.rows.splice(i, 1);
            renderReview();
          },
          false,
        ],
      ]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiet';
        btn.textContent = name;
        btn.disabled = disabled;
        btn.onclick = fn;
        actions.append(btn);
      }
      card.append(actions);
      list.append(card);
    });
    $('comic-review-info').textContent =
      (window.HQ14
        ? HQ14.tally(reviewDraft.rows).join(' balões · ') + ' caixas'
        : reviewDraft.rows.length + ' regiões') +
      ' · Arraste na imagem para incluir uma fala. Use ↑ e ↓ para corrigir a ordem.';
  }
  async function openReview() {
    if (!book?.comic || !currentData || !book.pages.has(page)) return;
    stop(false);
    const ticket = ++reviewTicket,
      current = book,
      d = currentData;
    reviewDraft = {
      book: current,
      page: d.page,
      rows: (d.review || []).map((r) => ({
        ...r,
        box: r.box?.slice(),
        alternatives: r.alternatives?.map((a) => ({ ...a })),
      })),
    };
    const dialog = $('comic-review-dialog');
    if (!dialog.open) dialog.showModal();
    renderReview();
    try {
      const image = await pdfImage(current, d.page);
      if (ticket !== reviewTicket || !dialog.open) return;
      if (reviewURL) URL.revokeObjectURL(reviewURL);
      reviewURL = URL.createObjectURL(image);
      $('comic-review-image').src = reviewURL;
    } catch (e) {
      $('comic-review-info').textContent = e.message;
    }
  }
  if ($('comic-review-open')) $('comic-review-open').onclick = openReview;
  if ($('comic-review-dialog')?.addEventListener) {
    const dialog = $('comic-review-dialog'),
      stage = $('comic-review-stage');
    dialog.addEventListener('close', () => {
      reviewTicket++;
      reviewDraft = null;
      reviewDrag = null;
      if (reviewURL) URL.revokeObjectURL(reviewURL);
      reviewURL = null;
      $('comic-review-image').removeAttribute('src');
    });
    $('comic-review-close').onclick = () => dialog.close();
    $('comic-review-save').onclick = async () => {
      if (!reviewDraft || book !== reviewDraft.book) return;
      const n = reviewDraft.page,
        d = book.pages.get(n);
      if (!d) return;
      const rows = reviewDraft.rows.map((r) => ({ ...r, text: String(r.text || '').trim() }));
      for (const r of rows) r.accepted = !!(r.accepted && r.text);
      d.review = rows;
      d.reviewed = true;
      d.uncertain = rows.filter((r) => !r.accepted).length;
      d.text = rows
        .filter((r) => r.accepted)
        .map((r) => r.text)
        .join('\n\n');
      d.note = 'Revisão visual salva · ' + rows.filter((r) => r.accepted).length + ' falas aprovadas';
      d.ocrError = false;
      if (book.shelfId) await Reader15.cachePage(book, n, d);
      dialog.close();
      comicProgress(book);
      await goPage(n);
    };
    function point(e) {
      const b = stage.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
        Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)),
      ];
    }
    const outline = document.createElement('span');
    outline.className = 'vision-draft';
    outline.hidden = true;
    stage.append(outline);
    stage.addEventListener('pointermove', (e) => {
      if (!reviewDrag) return;
      const a = reviewDrag,
        b = point(e);
      outline.hidden = false;
      Object.assign(outline.style, {
        left: 100 * Math.min(a[0], b[0]) + '%',
        top: 100 * Math.min(a[1], b[1]) + '%',
        width: 100 * Math.abs(a[0] - b[0]) + '%',
        height: 100 * Math.abs(a[1] - b[1]) + '%',
      });
    });
    dialog.addEventListener('close', () => (outline.hidden = true));
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || !reviewDraft || !$('comic-review-image').naturalWidth) return;
      reviewDrag = point(e);
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointerup', (e) => {
      if (!reviewDrag || !reviewDraft) return;
      const a = reviewDrag,
        b = point(e);
      reviewDrag = null;
      outline.hidden = true;
      if (Math.abs(a[0] - b[0]) < 0.012 || Math.abs(a[1] - b[1]) < 0.012) return;
      reviewDraft.rows.push({
        box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
        text: '',
        accepted: false,
        type: 'balão',
        panel: reviewDraft.rows.at(-1)?.panel || 1,
        manual: true,
      });
      renderReview();
      $('comic-review-rows').lastElementChild?.querySelector('textarea')?.focus();
    });
    stage.addEventListener('pointercancel', () => {
      reviewDrag = null;
      outline.hidden = true;
    });
  }
  if ($('comic-manual'))
    $('comic-manual').onchange = () => {
      if (book?.comic && currentData) goPage(page);
    };
  if ($('comic-discover')) $('comic-discover').onchange = changeComic;
  if ($('comic-ai')) $('comic-ai').onchange = changeComic;
  for (const id of ['comic-mode', 'comic-direction', 'comic-lang']) $(id).onchange = changeComic;
  $('comic-retry').onclick = () => {
    if (!book?.comic) return;
    if (book.pages.get(page)?.reviewed && !confirm('Repetir o OCR e descartar as correções desta página?'))
      return;
    (book.fresh ??= new Set()).add(page);
    book.pages.delete(page);
    goPage(page);
  };
  const dialogMode=$('dialog-mode');
  const mode25=()=>dialogMode?.value||'manual';
  function holdVoice(){
    return book?.comic&&mode25()==='before'&&book.scanning;
  }
  let dialogLimit=20;
  function scriptPages(){
    if(!book?.comic)return [];
    return [...book.pages.values()].sort((a,b)=>a.page-b.page);
  }
  function showScript(){
    if(!$('dialog-list')?.open)return;
    const list=$('dialog-rows'),q=$('dialog-search').value.toLowerCase().trim();
    const rows=scriptPages().filter(d=>d.text.toLowerCase().includes(q));
    const frag=document.createDocumentFragment();
    for(const d of rows.slice(0,dialogLimit)){
      const btn=document.createElement('button'),line=document.createElement('p');
      btn.type='button';btn.className='quiet';btn.textContent='Página '+(d.page+1)+(d.uncertain?' · revisar':'');
      btn.onclick=()=>jump(d.page);
      line.textContent=d.text||'Sem fala confirmada';
      frag.append(btn,line);
    }
    if(!rows.length)frag.append('Nenhuma fala encontrada nas páginas prontas.');
    list.replaceChildren(frag);
    $('dialog-more').hidden=rows.length<=dialogLimit;
    $('dialog-export').disabled=!book?.comic||!book.pages.size;
  }
  function cancelScan(c){
    c.scanToken=null;c.scanning=false;
    comicProgress(c,'Preparação parada. As páginas em andamento ainda podem terminar.');
    controls();
  }
  async function scanDialogs(c,start){
    if(!c?.comic||book!==c||c.scanning)return;
    const token={};
    c.scanToken=token;c.scanning=true;
    const active=()=>book===c&&c.scanToken===token;
    let cursor=0;
    const failed=[];
    async function lane(){
      while(active()&&cursor<c.count){
        const i=(start+cursor++)%c.count;
        if(c.pages.has(i)&&!c.pages.get(i).ocrError)continue;
        try{
          c.pages.delete(i);
          await comicPage(c,i);
        }catch(e){
          failed.push(i+1);
          c.images.delete(i);
          if(active())comicProgress(c,'Falha na página '+(i+1)+' · '+e.message);
        }
        if(cursor%8===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    comicProgress(c,'Preparando diálogos');controls();
    try{
      const parallel=typeof NexoOCR!=='undefined'&&NexoOCR.capacity()>1;
      await Promise.all(Array.from({length:parallel?2:1},lane));
    }finally{
      if(active()){
        c.scanning=false;c.scanToken=null;
        comicProgress(c,failed.length?'Falha em '+failed.length+' página(s) · '+failed.slice(0,10).join(', ')+'. Prepare novamente.':'Preparação concluída · confira as páginas sinalizadas');
        controls();
      }
    }
  }
  function beginDialogs(c,n){
    if(!c.comic||c.dialogStarted)return;
    dialogLimit=20;
    if($('dialog-search'))$('dialog-search').value='';
    showScript();
    c.dialogStarted=true;
    if(mode25()==='manual')return;
    scanDialogs(c,n);
  }
  $('comic-scan').onclick=()=>{
    if(!book?.comic)return;
    book.dialogStarted=true;
    if(book.scanning)return cancelScan(book);
    return scanDialogs(book,page);
  };
  if(dialogMode&&$('dialog-list')){
    const help=()=>{
      $('dialog-help').textContent=({before:'A narração aguarda a varredura de todas as páginas. Você pode revisar as falas enquanto espera.',live:'Leia a página atual enquanto o restante da HQ é preparado.',manual:'Prepara conforme a leitura avança. Use o botão abaixo para processar tudo.'})[mode25()]+' Falas estrangeiras podem ser enviadas aos serviços de tradução.';
    };
    try{const v=localStorage.getItem('dialog25');if(['live','manual','before'].includes(v))dialogMode.value=v}catch{}
    help();
    dialogMode.onchange=()=>{
      help();
      try{localStorage.setItem('dialog25',mode25())}catch{}
      if(!book?.comic)return;
      if(mode25()==='manual'){cancelScan(book);return}
      if(mode25()==='before'&&playing)stop();
      book.dialogStarted=true;
      scanDialogs(book,page);
    };
    $('dialog-list').ontoggle=showScript;
    $('dialog-search').oninput=()=>{dialogLimit=20;showScript()};
    $('dialog-more').onclick=()=>{dialogLimit+=20;showScript()};
    $('dialog-export').onclick=()=>{
      const rows=scriptPages();if(!rows.length)return;
      const text=rows.map(d=>'Página '+(d.page+1)+'\n'+(d.text||'[Sem fala confirmada]')).join('\n\n');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
      a.download='Dialogos-'+rows.length+'-de-'+book.count+'.txt';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
  }
  function loadReaderFiles(files, forceComic = false) {
    const list = Array.from(files || []);
    if (!list.length) return;
    if (list.length === 1 && ext(list[0].name) === 'cbz') {
      openCBZ(list[0]);
      return;
    }
    const images = list.every((f) => ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'].includes(ext(f.name)));
    if (images) {
      openImages(list).catch((e) => status(e.message));
      return;
    }
    if (list.length !== 1 || !['pdf', 'docx', 'xlsx', 'txt'].includes(ext(list[0].name))) {
      status('Solte um CBZ, PDF, DOCX, XLSX ou TXT por vez, ou uma sequência de imagens.');
      return;
    }
    if (forceComic && ext(list[0].name) === 'pdf' && $('comic-mode').value === 'book')
      $('comic-mode').value = 'ltr';
    if (book?.temporary) call('delete', { id: book.id }, {}).catch(() => {});
    total = 0;
    openBook(list[0]);
  }
  window.Reader15?.init(
    () => ({ book, page, total }),
    async (file, record) => {
      $('comic-mode').value = record.mode;
      $('comic-direction').value = record.reverse ? 'reverse' : 'forward';
      $('comic-lang').value = record.lang || 'por';
      if (ext(file.name) === 'cbz') await openCBZ(file, record);
      else await openBook(file, null, record);
    },
  );
  $('readerfile').onchange = (e) => {
    loadReaderFiles(e.target.files);
    e.target.value = '';
  };
  $('comicpdf').onchange = (e) => {
    loadReaderFiles(e.target.files, true);
    e.target.value = '';
  };
  const dragFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  function dragHighlight(on) {
    $('reader-drop').classList.toggle('over', on);
    $('reader').classList.toggle('reader-drag', on);
  }
  document.addEventListener?.('dragover', (e) => {
    if ($('reader').hidden || !dragFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    dragHighlight(true);
  });
  document.addEventListener?.('dragleave', (e) => {
    if (!e.relatedTarget) dragHighlight(false);
  });
  document.addEventListener?.('drop', (e) => {
    if ($('reader').hidden || !dragFiles(e)) return;
    e.preventDefault();
    dragHighlight(false);
    loadReaderFiles(e.dataTransfer.files);
  });
  $('bookprev').onclick = () => move32(-1);
  $('booknext').onclick = () => move32(1);
  $('bookpage').onchange = () => jump(Number($('bookpage').value) - 1);
  window.LunaReader31={
    go:n=>goPage(n),open:file=>openBook(file),play:requestPlay27,
    async scan(){
      const cur=book,n=page;
      if(cur?.kind!=='pdf'||cur.comic||!currentData)return;
      const image=await pdfImage(cur,n);
      const rows=await ocr(image,$('bookOcr31')?.value||'por',()=>{},true,false,undefined,true);
      if(cur!==book||page!==n)return;
      const bmp=await createImageBitmap(image);
      try{
        const text=NexoReaderBuffer.ocrSpeech(rows,bmp.height);
        if(cur===book&&page===n)return text;
      }finally{bmp.close()}
    },
    async revise(text,playAfter=false){
      if(!book||book.comic||!currentData)return false;
      const n=page,cur=book;
      cur.edits31??=new Map();
      if(text!==null){
        if(!text.trim())return false;
        const d={...currentData,text,raw:currentData.raw??currentData.text,edited31:true,note:'Roteiro desta sessão · arquivo original preservado.'};
        cur.edits31.set(n,d);cur.pages.set(n,d);
      }else{
        cur.edits31.delete(n);cur.pages.delete(n);
      }
      await goPage(n);
      if(playAfter&&cur===book&&n===page&&currentData)requestPlay27();
      return true;
    }
  };
  $('readplay').onclick = requestPlay27;
  $('readpause').onclick = () => {
    if (!playing || paused) return;
    paused = true;
    clearTimeout(watch);
    synth.pause();
    controls();
    status('Pausado.');
  };
  $('readstop').onclick = () => {
    if (book && currentData) goPage(page);
    else stop();
    status('Leitura parada.');
    updateBuffer();
  };
  $('readrate').oninput = () => {
    $('ratelabel').textContent = $('readrate').value + '×';
  };
  $('readrate').onchange = () => {
    if (playing && !sample) {
      stop(false);
      play();
    }
  };
  $('voice-select').onchange = () => {
    const id = $('voice-select').value;
    if (!voiceList.some((v) => v.id === id)) return;
    const resume = playing && !paused && !sample;
    stop(false);
    voiceId = explicitVoice30 = id;
    if(cast){
      session27=null;
      try{const state=JSON.parse(localStorage.getItem('br27')||'{}');localStorage.setItem('br27',JSON.stringify({...state,fixed:id,mode:'fixed',filter:'all'}))}catch{}
    }
    try {
      localStorage.setItem('nexo-edge-voice', id);
    } catch {}
    updateVoice();
    synth?.warm?.(selected);
    status('Voz selecionada · ' + shortVoice());
    updateBuffer();
    if (resume && selected) play();
  };
  if($('voice-lab')){
    for(const id of ['voice-mood','voice-detail']){
      const field=$(id);
      try{const saved=localStorage.getItem(id);if([...field.options].some(o=>o.value===saved))field.value=saved;}catch{}
      field.onchange=()=>{
        const resume=playing&&!paused&&!sample;
        stop(false);
        try{localStorage.setItem(id,field.value);}catch{}
        updateVoice();if(resume)play();
      };
    }
    $('use-mood').onclick=()=>{
      $('voice-select').value='local:br_jeff';$('voice-select').onchange();$('samplevoice').click();
    };
  }
  function sampleVoice(phrase){

    updateVoice();
    if (!selected) {
      status(voiceLabel() + ' não encontrada. ' + browserHint());
      return;
    }
    stop(false);
    sample = true;
    playing = true;
    controls();
    status('Preparando a amostra…');
    arm(generation, 18000, 'A amostra não iniciou.');
    enqueue(phrase || (selected?.expressive ? 'A lua apareceu entre as nuvens. Vamos descobrir o que vem depois?' : 'Olá! Vamos começar a leitura?'), 0, generation);
  }
  $('samplevoice').onclick=()=>sampleVoice();
  window.AtelieVoz?.setup({
    play:sampleVoice,
    stop(){if(sample){stop(false);status('Amostra encerrada.');}},
    changed(){
      const resume=playing&&!sample&&!paused;
      if(playing)stop(false);
      updateVoice();if(resume)play();
    },
  });
  $('native-reader').onclick = () => openNative('edge');
  $('chrome-reader').onclick = () => openNative('chrome');
  function tab(reader) {
    $('reader').hidden = !reader;
    $('translation-studio').hidden = reader;
    $('tab-reader').classList.toggle('selected', reader);
    $('tab-translate').classList.toggle('selected', !reader);
    if (reader) {
      updateVoice();
      synth?.warm?.(selected);
    }
  }
  cast?.setup(() => {
    if (book?.comic) {
      const resume = playing && !paused;
      stop(false);
      for (const d of book.pages.values()) for (const r of d.review || []) delete r.autoVoice;
      if (resume) play();
    }
  });
  $('refresh-voices').onclick = () => {
    updateVoice();
    status('Catálogo de vozes atualizado. ' + browserHint());
  };
  $('copy-reader-url').onclick = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      status('Endereço copiado. Cole-o no Chrome ou Edge.');
    } catch {
      status('Copie o endereço na barra do navegador: ' + window.location.href);
    }
  };
  synth?.addEventListener?.('voiceschanged',()=>{updateVoice();if($('br27')?.open)refreshDialog30?.()});
  updateVoice();
  $('tab-reader').onclick = () => tab(true);
  $('tab-translate').onclick = () => tab(false);
  controls();
  return {
    ocrSource: (code) =>
      Object.keys(ocrLanguages).find((k) => ocrLanguages[k] === code) ||
      (code === 'jpn_vert' ? 'ja' : 'auto'),
    supports: (name) => docs.has(ext(name)),
    translateFile,
    ocr,
    clear: (id) => call('delete', { id }, {}),
    warnings: (id) => call('warnings', { id }, undefined, 'text'),
    readJob: (j) => {
      $('tab-reader').click();
      openBook(new File([j.blob], j.name), ext(j.name)==='pdf' && j.settings?.pdfMode!=='native' ? null : j);
    },
  };
})();
