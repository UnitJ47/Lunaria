'use strict';
(function (root) {
  const fast = 'Brasil · leitura rápida',
    deep = 'Brasil · narração',
    expressive = 'Português · expressivas',
    young = 'Português · infantis simuladas';
  const profiles = [
    ['br_helena','Helena','Femininas · Brasil'],
    ['exp_F1','Luna','Femininas · português'],['exp_F3','Flora','Femininas · português'],['exp_F4','Clara','Femininas · português'],
    ['br_faber','Faber','Masculinas · Brasil'],['br_cadu','Cadu','Masculinas · Brasil'],
    ['br_jeff','Jeff','Masculinas · Brasil'],['br_edresson','Edresson','Masculinas · Brasil']
  ];
  const list = profiles.map(([style, name, category, pitch = 1]) => {
    const id = 'local:' + (category === young ? name : style==='pm_jeff'?'br_jeff':style);
    return {
      id,
      label: name + ' · ' + category.split(' · ')[1],
      category,
      voice: {
        name,
        style,
        pitch,
        id,
        lang: style.startsWith('exp_')?'pt':'pt-BR',
        localService: true,
        kokoro: true,
        expressive:style.startsWith("exp_"),
        juvenile: category === young,
      },
    };
  });
  const lookup = (id) => list.find((item) => item.id === id)?.voice;
  const $ = (id) => document.getElementById(id);
  function populate(select) {
    let group;
    for (const v of list) {
      if (group?.label !== v.category) {
        group = document.createElement('optgroup');
        group.label = v.category;
        select.append(group);
      }
      group.append(new Option(v.voice.name, v.id));
    }
  }
  let pool = [],
    previous = '';
  function draw(includeYoung, exclude) {
    if (!pool.length || pool.some((v) => v.id === exclude || (v.juvenile && !includeYoung))) {
      pool = list.map((x) => x.voice).filter((v) => v.id !== exclude && (includeYoung || !v.juvenile));
      for (let i = pool.length - 1; i > 0; i--) {
        const k = Math.floor(Math.random() * (i + 1));
        [pool[k], pool[i]] = [pool[i], pool[k]];
      }
    }
    if (pool.at(-1).id === previous && pool.length > 1) pool.unshift(pool.pop());
    const v = pool.pop();
    previous = v.id;
    return v;
  }
  const enabled = () => $('hq-cast')?.getAttribute('aria-pressed') === 'true';
  function select(voice, segment) {
    const row = segment?.row;
    if (!row) return voice;
    const choice = lookup(row.voiceId);
    if (choice) return choice;
    const narrator = lookup($('hq-narrator').value) || lookup('local:br_jeff');
    if (row.type === 'narração') return narrator;
    if (!enabled()) return voice;
    const mode = $('cast-mode').value;
    if (mode !== 'shuffle') {
      const first = voice && voice !== narrator ? voice : list.find((x) => x.voice !== narrator).voice;
      const available=list.filter(x=>x.voice!==first&&x.voice!==narrator);
      const second=(available.find(x=>x.category.split(' · ')[0]!==list.find(v=>v.voice===first)?.category.split(' · ')[0])||available[0]).voice;
      const i = mode === 'page' ? segment.page : (row.panel || 1) - 1;
      return i % 2 ? second : first;
    }
    const allow = $('hq-young').checked;
    if (!row.autoVoice || lookup(row.autoVoice.id)!==row.autoVoice || row.autoVoice === narrator || (row.autoVoice.juvenile && !allow))
      row.autoVoice = draw(allow, narrator.id);
    return row.autoVoice;
  }
  function setup(changed) {
    const narr = $('hq-narrator'),
      btn = $('hq-cast'),
      mode = $('cast-mode');
    if (!narr) return;
    const host = $('booktext');
    host.addEventListener('load', schedule, true);
    host.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(host);
    populate(narr);
    narr.value = 'local:br_jeff';
    const sync = () => {
      btn.textContent = enabled() ? 'Alternância ligada' : 'Alternância desligada';
      mode.disabled = !enabled();
      $('hq-young').parentElement.hidden = true;
      $('cast-hint').textContent = !enabled()
        ? 'A voz principal lê todas as falas. O narrador continua fixo.'
        : mode.value === 'shuffle'
          ? 'Sorteio por balão, sem repetir a voz anterior.'
          : 'Duas vozes se revezam por ' + (mode.value === 'page' ? 'página.' : 'quadro.');
    };
    try {
      btn.setAttribute('aria-pressed', String(localStorage.getItem('cast-enabled15') === 'true'));
    } catch {}
    btn.onclick = () => {
      btn.setAttribute('aria-pressed', String(!enabled()));
      try {
        localStorage.setItem('cast-enabled15', String(enabled()));
      } catch {}
      pool = [];
      sync();
      changed();
    };
    for (const el of [narr, mode, $('hq-young'), $('hq-captions')]) {
      const bool = el.type === 'checkbox';
      try {
        const val = localStorage.getItem(el.id === 'hq-young' ? 'young15' : el.id);
        if (val != null) {
          if (bool) el.checked = val === 'true';
          else if ([...el.options].some((o) => o.value === val)) el.value = val;
        }
      } catch {}
      el.onchange = () => {
        pool = [];
        try {
          localStorage.setItem(el.id === 'hq-young' ? 'young15' : el.id, bool ? el.checked : el.value);
        } catch {}
        sync();
        changed();
      };
    }
    sync();
  }
  function moodFor(style,text){
    if(!style?.kokoro)return 'plain';
    const value=$('voice-mood')?.value||'natural';
    if(value==='theatre'){
      if(/(?:ha[ ,.!]*){2,}|(?:hi[ ,.!]*){2,}|(?:rs){2,}/i.test(text))return 'laugh';
      if(/^(?:ah|ai|ufa|poxa|nossa|oh)\b/i.test(text.trim()) && /…|\.\.\./.test(text))return 'sigh';
      return 'natural';
    }
    return value;
  }
  let box = null,
    tick = 0;
  function focusBalloon() {
    tick = 0;
    const viewer = $('reader-viewer'),
      mark = $('hq-highlight'),
      sub = $('hq-subtitle');
    if (!viewer || !mark) return;
    const host = $('booktext'),
      img = host.querySelector('img');
    mark.hidden = true;
    sub.classList.remove('side', 'above');
    if (!box || !img?.naturalWidth) return;
    const a = img.getBoundingClientRect(),
      v = viewer.getBoundingClientRect(),
      t = host.getBoundingClientRect();
    const fit = getComputedStyle(img).objectFit === 'contain';
    const k = Math.min(a.width / img.naturalWidth, a.height / img.naturalHeight);
    const w = fit ? k * img.naturalWidth : a.width,
      h = fit ? k * img.naturalHeight : a.height;
    const left = a.left + (a.width - w) / 2,
      top = a.top + (a.height - h) / 2;
    const [x, y, r, b] = box;
    const x0 = Math.max(t.left, left + x * w - 6),
      y0 = Math.max(t.top, top + y * h - 5);
    const x1 = Math.min(t.right, left + r * w + 6),
      y1 = Math.min(t.bottom, top + b * h + 5);
    if (x1 > x0 && y1 > y0) {
      mark.hidden = false;
      Object.assign(mark.style, {
        left: x0 - v.left + 'px',
        top: y0 - v.top + 'px',
        width: x1 - x0 + 'px',
        height: y1 - y0 + 'px',
      });
    }
    if (v.right - left - w >= 282) sub.classList.add('side');
    else if ((y + b) / 2 > 0.62) sub.classList.add('above');
  }
  function schedule() {
    if (box && !tick) tick = requestAnimationFrame(focusBalloon);
  }
  function caption(segment, v, text) {
    const el = $('hq-subtitle');
    if (!el) return;
    const row = segment?.row;
    box = row?.box;
    if (!box) $('hq-highlight').hidden = true;
    else schedule();
    el.hidden = !row || !$('hq-captions').checked;
    if (el.hidden) {
      el.replaceChildren();
      return;
    }
    const name = document.createElement('b'),
      line = document.createElement('span');
    name.textContent =
      'Q' + (row.panel || 1) + ' · ' + (row.type === 'narração' ? 'Narrador · ' : '') + v.name;
    line.textContent = text;
    el.replaceChildren(name, line);
  }
  function wrap(native) {
    let jobs = [],
      ctx,
      worker,
      serial = 0,
      epoch = 0,
      paused = false,
      busy = false;
    const cache = new Map(), lastTake=new Map();
    let bytes = 0;
    function audio() {
      if (!ctx || ctx.state === 'closed') ctx = new AudioContext();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function run() {
      const j = jobs[0];
      if (!j || paused || busy) return;
      if(j.u.luna31?.pause&&!j.delayDone){
        if(!j.timer){
          j.started=Date.now();
          j.timer=setTimeout(()=>{j.timer=0;j.delayDone=true;if(j===jobs[0])run()},j.remaining??j.u.luna31.pause);
        }
        return;
      }
      if (j.error) {
        busy = true;
        queueMicrotask(() => {
          if (j === jobs[0]) j.u.onerror({ error: j.error });
        });
        return;
      }
      if (!j.local) {
        busy = true;
        const end = j.u.onend;
        j.u.onend = (e) => {
          if (j !== jobs[0]) return;
          jobs.shift();
          busy = false;
          end?.(e);
          run();
        };
        if(!native?.getVoices().some(v=>v.voiceURI===j.u.voice?.voiceURI&&/^pt[-_]BR$/i.test(v.lang))){
          queueMicrotask(()=>j.u.onerror?.({error:'Voz pt-BR indisponível'}));return;
        }
        try{native.speak(j.u)}
        catch{queueMicrotask(()=>{if(j===jobs[0])j.u.onerror?.({error:'Voz indisponível'})})}
        return;
      }
      if (!j.wave) return;
      busy = true;
      try {
        const ac = audio(),
          src = ac.createBufferSource(),
          buf = ac.createBuffer(1, j.wave.length, j.u.voice.expressive?44100:j.u.voice.style==='br_edresson'?16000:22050);
        buf.copyToChannel(j.wave, 0);
        j.src = src;
        src.buffer = buf;
        // The worker has already adjusted duration independently of pitch.
        src.playbackRate.value=1;
        src.connect(ac.destination);
        src.onended = () => {
          src.disconnect();
          root.AtelieVoz?.idle();
          if (j !== jobs[0]) return;
          jobs.shift();
          busy = false;
          j.u.onend?.();
          run();
        };
        src.start();
        root.AtelieVoz?.waveform(j.wave,buf.duration,ac,ac.currentTime,j.u.voice);
        j.u.onstart?.();
      } catch (e) {
        j.u.onerror({ error: e.message });
      }
    }
    function init() {
      if (worker) return;
      worker = new Worker('/tts/speech.mjs', { type: 'module' });
      worker.onmessage = ({ data }) => {
        const j = jobs.find((job) => job.id === data.id);
        if (!j) return;
        j.wave = data.wave;
        j.error = data.error;
        if (j.wave && !cache.has(j.key)) {
          cache.set(j.key, j.wave);
          bytes += j.wave.byteLength;
          while (bytes > 48 * 1024 * 1024) {
            const key = cache.keys().next().value;
            bytes -= cache.get(key).byteLength;
            cache.delete(key);
          }
        }
        run();
      };
      worker.onerror = (e) => {
        e.preventDefault();
        worker?.terminate();
        worker = null;
        for (const j of jobs) if (j.local && !j.wave) j.error = e.message || 'Falha ao abrir o motor de voz.';
        run();
      };
      if (epoch) worker.postMessage({ cancel: true, epoch });
    }
    return {
      warm(voice) {
        if (!voice?.kokoro || jobs.length) return;
        try {
          init();
          worker.postMessage({ warm: true, epoch, voice: voice.style });
        } catch {}
      },
      getVoices: () => native?.getVoices() || [],
      addEventListener: (...a) => native?.addEventListener?.(...a),
      speak(u) {
        const j = { id: ++serial, u, local: !!u.voice?.kokoro };
        jobs.push(j);
        if (j.local) {
          try {
            audio();
            init();
            const tuning=root.AtelieVoz?.tuning(u.voice.id)||{};
            const text=root.FalaBR?.prepare(u.text,root.AtelieVoz?.dictionary())||u.text;
            const mood=moodFor(u.voice,text),steps=Number($('voice-detail')?.value)||5;
            const request={voice:u.voice.style,rate:u.rate||1,text,mood,steps,...tuning,theatre:$('voice-mood')?.value==='theatre'};
            const live=$('life28')?.value||'natural';
            if(live!=='steady'&&mood!=='plain'){
              const prev=lastTake.get(request.voice)||0;
              request.take=1+(prev+Math.floor(Math.random()*11))%12;
              lastTake.set(request.voice,request.take);
              request.life=live==='dramatic'?1.35:1;
              request.dialogue=!!u.dialogue;
            }
            root.LunaDirecao31?.tune(request,u.luna31);
            request.breaths=$('air28')?.checked!==false;
            j.key=JSON.stringify(request);
            j.wave=cache.get(j.key);
            if(!j.wave)worker.postMessage({epoch,id:j.id,...request});
          } catch (e) {
            j.error = e.message;
          }
        }
        run();
      },
      pause() {
        paused = true;
        const j=jobs[0];
        if(j?.timer){clearTimeout(j.timer);j.timer=0;j.remaining=Math.max(0,(j.remaining??j.u.luna31.pause)-(Date.now()-j.started))}
        if (jobs[0]?.local) ctx?.suspend();
        else native?.pause();
      },
      resume() {
        paused = false;
        ctx?.resume();
        if (!jobs[0]?.local) native?.resume();
        run();
      },
      cancel() {
        root.AtelieVoz?.idle();
        epoch++;
        worker?.postMessage({ cancel: true, epoch });
        const old = jobs[0];
        if(old?.timer)clearTimeout(old.timer);
        jobs = [];
        paused = false;
        busy = false;
        if (old?.src) {
          old.src.onended = null;
          try {
            old.src.stop();
            old.src.disconnect();
          } catch {}
        }
        native?.cancel();
        caption();
      },
    };
  }
  root.MosaicoVoices = { list, populate, enabled, select, setup, caption, wrap, lookup, draw };
})(globalThis);
