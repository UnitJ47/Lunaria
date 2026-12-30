'use strict';
const TranslatorEngine = (() => {
  let registry,
    serial = 0,
    englishAssets,
    quickPausedUntil = 0;
  const power=globalThis.MosaicoPower;
  const cores = navigator.hardwareConcurrency || 2,
    memory = navigator.deviceMemory || 4;
  const capacity = Math.max(1, Math.min(memory >= 8 ? 8 : memory >= 4 ? 4 : 2, Math.floor(cores / 2) || 1));
  const maxCapacity = memory >= 8 ? Math.min(8, Math.max(capacity, Math.floor(cores * 0.7))) : capacity;
  const slots = Array.from({ length: maxCapacity }, () => ({
      worker: null,
      busy: false,
      english: false,
      pivot: null,
      idle: null,
    })),
    queue = [];
  const disabledUntil = new Map(),
    dictionaries = new Map(),
    inFlight = new Map();
  let diskWrites = Promise.resolve(),
    queuedWrites = 0;
  function persist(rows) {
    if (!rows.length || queuedWrites >= 32) return;
    queuedWrites++;
    diskWrites = diskWrites
      .then(() => NexoDB.writeMemory(rows))
      .catch(() => {})
      .finally(() => {
        queuedWrites--;
      });
  }
  const ramLimit = memory >= 8 ? 64000 : memory >= 4 ? 32000 : 16000;
  const ram = new GuardatextoTurbo.RingMemory(ramLimit);
  let quickInUse = 0,
    missedProbes = 0;
  const languages = new Set(['pt', 'en', 'ja', 'ko', 'zh', 'zh-Hant', 'fr', 'de', 'es', 'it', 'ru']);
  const terms = new Map(
    Object.entries({
      Day: 'Dia',
      Night: 'Noite',
      'New Game': 'Novo jogo',
      Continue: 'Continuar',
      Save: 'Salvar',
      Load: 'Carregar',
      Settings: 'Configurações',
      Options: 'Opções',
      Inventory: 'Inventário',
      Yes: 'Sim',
      No: 'Não',
      Use: 'Usar',
      Attack: 'Atacar',
      Defend: 'Defender',
      Back: 'Voltar',
      Cancel: 'Cancelar',
      'Open the door.': 'Abra a porta.',
    }),
  );
  // Phrase matches are exact. A glossary, resumed entry or personal edit takes priority.
  const menus = new Map(Object.entries({
    'new game':'Novo jogo','load game':'Carregar jogo','save game':'Salvar jogo','save and exit':'Salvar e sair',
    'save changes':'Salvar alterações','continue':'Continuar','retry':'Tentar de novo','try again':'Tentar de novo',
    'game over':'Fim de jogo','start game':'Iniciar jogo','play':'Jogar','exit':'Sair','quit':'Sair','start':'Iniciar',
    'confirm':'Confirmar','cancel':'Cancelar','settings':'Configurações','options':'Opções','controls':'Controles',
    'main menu':'Menu principal','return to title':'Voltar ao título','return to the main menu':'Voltar ao menu principal',
    'return to main menu':'Voltar ao menu principal','return to the map':'Voltar ao mapa','map':'Mapa',
    'pause':'Pausar','resume':'Retomar','inventory':'Inventário','equipment':'Equipamento','items':'Itens',
    'skills':'Habilidades','abilities':'Habilidades','magic':'Magia','shop':'Loja','buy':'Comprar','sell':'Vender',
    'select an item':'Escolha um item','select a character':'Escolha um personagem','level up':'Subiu de nível',
    'empty slot':'Espaço vazio','no data':'Sem dados','overwrite save?':'Substituir o jogo salvo?',
    'language':'Idioma','change the language':'Alterar o idioma','sound effects':'Efeitos sonoros',
    'music volume':'Volume da música','master volume':'Volume geral','full screen':'Tela cheia','fullscreen':'Tela cheia',
    'brightness':'Brilho','graphics':'Gráficos','credits':'Créditos','press any key':'Pressione qualquer tecla',
    'next':'Avançar','previous':'Anterior','skip':'Pular','back':'Voltar','close':'Fechar','yes':'Sim','no':'Não',
    'load':'Carregar','save':'Salvar','help':'Ajuda','apply':'Aplicar','reset':'Redefinir','delete':'Excluir',
    'loading...':'Carregando...','loading…':'Carregando…','please wait':'Aguarde','are you sure?':'Tem certeza?',
    'easy':'Fácil','hard':'Difícil','difficulty':'Dificuldade','new quest':'Nova missão','quest complete':'Missão concluída',
    'quest log':'Diário de missões','world map':'Mapa do mundo','open the door.':'Abra a porta.'
  }));
  const jpMenus=new Map(Object.entries({'ニューゲーム':'Novo jogo','はじめから':'Novo jogo','つづきから':'Continuar','続きから':'Continuar','ロード':'Carregar','セーブ':'Salvar','キャンセル':'Cancelar','決定':'Confirmar','戻る':'Voltar','アイテム':'Itens','設定':'Configurações','はい':'Sim','いいえ':'Não','終了':'Sair','装備':'Equipamento','スキル':'Habilidades'}));
  const patterns=new GuardatextoTurbo.RingMemory(2500);
  function serialLabel(t){
    // A single index at the end of a label. Exclude quantities, dates, decimals and ordinals.
    if (t.length>220 || !/^[^\d\\{}%<>\r\n]+(?:\b(?:number|chapter|level|slot|page|room|floor|day|stage|scene|episode|file|save|quest|mission|area|map|item|round|player|part|wave|rank|step|route|zone|world|act|volume|section|line|entry)\s+|#)\d{1,9}[.?!]?$/i.test(' '+t))return;
    const m=/(\d+)([.?!]?)$/.exec(t);
    return {id:m[1],key:t.slice(0,m.index)+'\0'+m[2]};
  }
  let nativeBusy=false;
  async function installed(code,limit=350){
    if(typeof window.Translator?.availability!=='function')return;
    const opts={sourceLanguage:code==='zh-Hant'?'zh-Hant':code,targetLanguage:code==='pt'?'en':'pt'};
    const ctrl=new AbortController();
    let timer;
    try{
      const job=(async()=>{
        if(await window.Translator.availability(opts)!=='available'||ctrl.signal.aborted)return;
        const engine=await window.Translator.create({...opts,signal:ctrl.signal});
        if(ctrl.signal.aborted){engine.destroy();return;}
        return engine;
      })();
      return await Promise.race([job,new Promise(r=>timer=setTimeout(()=>{ctrl.abort();r()},limit))]);
    }catch{}finally{clearTimeout(timer)}
  }
  function guess(t) {
    if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)) return 'ja';
    if (/\p{Script=Hangul}/u.test(t)) return 'ko';
    if (/\p{Script=Han}/u.test(t)) return 'zh';
    if (/\p{Script=Cyrillic}/u.test(t)) return /[іїєґ]/iu.test(t)?'auto':'ru';
    if (/[¿¡ñ]|\b(?:hola|gracias|ustedes|quiero|buenos|puerta|archivo|juego|aquí)\b/iu.test(t))return 'es';
    if (
      terms.has(t.trim()) || menus.has(t.trim().toLowerCase()) ||
      /\b(the|you|your|open|door|welcome|this|with|where|please|hello|save|while|what|from|is|and)\b/i.test(t)
    )
      return 'en';
    if (/\b(você|obrigado|minha|meu|também|agora)\b/iu.test(t)) return 'pt';
    return 'auto';
  }
  const docWords = Object.entries({
    en: 'the and of to is are was were with from this that have for you your will which not',
    pt: 'você não também então são uma para pelo pela português porque está estão quando meu minha',
    es: 'el los las una del por para que está están como pero muy desde esto este nuestro hola donde cómo buenos días gracias señor puedo casa gato perro usted ustedes tiene tienen quiero hay abrir puerta guardar archivo juego ahora cuando cada también sin con más puede todo aquí todos su sus entre los',
    fr: 'les des une est sont dans avec pour vous nous cette sur aux pas',
    de: 'der die das und ist sind mit auf für nicht von ein eine sich',
    it: 'il gli della delle sono una con per che questo questa non nel',
  }).map(([k, v]) => [k, new Set(v.split(' '))]);
  function guessDocument(t) {
    if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)) return 'ja';
    if (/\p{Script=Hangul}/u.test(t)) return 'ko';
    if (/\p{Script=Han}/u.test(t)) return 'zh';
    if (/\p{Script=Cyrillic}/u.test(t)) return /[іїєґ]/iu.test(t) ? 'auto' : 'ru';
    const words = t.toLowerCase().match(/\p{L}+/gu) || [],
      scores = docWords
        .map(([code, set]) => [code, words.reduce((n, w) => n + Number(set.has(w)), 0)])
        .sort((a, b) => b[1] - a[1]);
    if (scores[0][1] >= 2 && scores[0][1] > scores[1][1]) return scores[0][0];
    const g = guess(t);
    return g;

  }
  async function fetchAsset(s) {
    const url = new URL(s.url, location.href);
    let cache;
    if (url.origin !== location.origin && window.caches) {
      try {
        cache = await caches.open('nexo-modelos-1');
        const hit = await cache.match(url);
        if (hit) return hit.arrayBuffer();
      } catch {}
    }
    const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(85000) });
    if (!res.ok) throw Error('Falha no modelo ' + res.status);
    const data = await res.arrayBuffer(),
      digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    if (Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !== s.hash)
      throw Error('Modelo incompleto');
    if (cache)
      try {
        await cache.put(url, new Response(data));
      } catch {}
    return data;
  }
  async function assets(code) {
    if (dictionaries.has(code)) {
      const hit = dictionaries.get(code);
      dictionaries.delete(code);
      dictionaries.set(code, hit);
      return hit;
    }
    registry ||= fetch('/models/registry.json', { signal: AbortSignal.timeout(15000) })
      .then((r) => {
        if (r.ok === false) throw Error('Registro indisponível');
        return r.json();
      })
      .catch((e) => {
        registry = null;
        throw e;
      });
    const spec = (await registry)[code];
    // Concurrent workers may have awaited the same registry download.
    if(dictionaries.has(code))return dictionaries.get(code);
    const promise = Promise.all(
      Object.entries(spec)
        .filter(([k]) => ['model', 'lex', 'vocab', 'srcvocab', 'trgvocab'].includes(k))
        .map(async ([k, s]) => [k, await fetchAsset(s)]),
    ).then(Object.fromEntries);
    dictionaries.set(code, promise);
    try {
      const v = await promise;
      while (dictionaries.size > 3) {
        const old = [...dictionaries.keys()].find((k) => k !== code && k !== 'en');
        if (!old) break;
        dictionaries.delete(old);
      }
      return v;
    } catch (e) {
      if (dictionaries.get(code) === promise) dictionaries.delete(code);
      throw e;
    }
  }
  // Bundled models can be read ahead. No user text is sent or
  // translated while the user edits their settings.
  function prepareEnglish() {
    return (englishAssets ||= assets('en').catch((e) => {
      englishAssets = null;
      throw e;
    }));
  }
  function stop(slot) {
    clearTimeout(slot.idle);
    slot.worker?.terminate();
    slot.worker = null;
    slot.english = false;
    slot.pivot = null;
  }
  function warmModel(code){
    if(!['pt','en','es','ru'].includes(code)||queue.length||slots.some(s=>s.busy||(code==='en'?s.english:s.pivot===code)))return;
    const s=slots[0];clearTimeout(s.idle);s.busy=true;s.warming=code;
    run(s,{code,lines:[]}).catch(()=>{}).finally(()=>{
      s.busy=false;s.warming=null;s.idle=setTimeout(()=>stop(s),300000);dispatch();
    });
  }
  function dispatch() {
    if(queue.length===1&&slots.some(s=>s.warming===queue[0].code))return;
    let budget=(power?.workers(maxCapacity,maxCapacity)??maxCapacity)-slots.filter(s=>s.busy).length;
    // A warm worker should service short turns before we start a second copy of a model.
    const rank=slot=>queue.some(q=>q.code==='en'?slot.english:slot.pivot===q.code)?0:slot.worker?1:2;
    for (const slot of [...slots].sort((a,b)=>rank(a)-rank(b))) {
      if(budget<=0)break;
      if (slot.busy || !queue.length) continue;
      // Prefer an already loaded model, without jumping ahead of more than 4 requests.
      const match = queue.findIndex(
        (q, i) => i < 4 && (q.code === 'en' ? slot.english : slot.pivot === q.code),
      );
      const q = queue.splice(match < 0 ? 0 : match, 1)[0];
      budget--;slot.busy = true;
      clearTimeout(slot.idle);
      run(slot, q)
        .then(q.resolve, q.reject)
        .finally(() => {
          slot.busy = false;
          slot.idle = setTimeout(() => stop(slot), 300000);
          dispatch();
        });
    }
  }
  async function run(slot, { code, lines, optional, recovery }) {
    const english = code==='pt'||slot.english ? null : await prepareEnglish();
    if (code !== 'en' && slot.pivot !== code && !optional) optional = await assets(code);
    slot.worker ||= new Worker('/mt/inference.js');
    const id = ++serial;
    return new Promise((resolve, reject) => {
      const fail = (e) => {
        clearTimeout(timer);
        stop(slot);
        reject(Error(e));
      };
      // A stalled WebAssembly worker must not hold the last batch for three minutes.
      const timeout=code==='en'?(slot.english?18000:30000):code==='pt'?(slot.pivot==='pt'?20000:35000):recovery?45000:90000;
      const timer = setTimeout(() => fail('Tempo do motor local excedido'), timeout);
      slot.worker.onerror = (e) => fail(e.message || 'Falha no motor');
      slot.worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        clearTimeout(timer);
        if (data.error) return fail(data.error.message);
        if(code!=='pt')slot.english = true;
        if (code !== 'en') slot.pivot = code;
        disabledUntil.delete(code);
        resolve(data.result);
      };
      slot.worker.postMessage({
        id,
        name: 'run',
        args: [code, lines, slot.pivot === code ? null : optional, english],
      });
    });
  }
  async function local(code, lines, recovery = false) {
    if ((disabledUntil.get(code) || 0) > Date.now()) throw Error('Modelo aguardando nova tentativa');
    // Pivot downloads run outside the CPU queue. A warm slot needs no download.
    let optional;
    try {
      if (code !== 'en' && !slots.some((s) => s.pivot === code)) optional = await assets(code);
    } catch (e) {
      disabledUntil.set(code, Date.now() + 60000);
      throw e;
    }
    try {
      return await new Promise((resolve, reject) => {
        queue.push({ code, lines, optional, recovery, resolve, reject });
        dispatch();
      });
    } catch (e) {
      if (!slots.some((s) => (code === 'en' ? s.english : s.pivot === code)))
        disabledUntil.set(code, Date.now() + 30000);
      throw e;
    }
  }
  // Share identical in-flight local work across files and document windows.
  const shortBatches=new Map();
  // Coalesce only compatible small local requests. Every translated unit
  // remains keyed to the original job, including its own validation/stop.
  async function submit(code,batch){
    try{
      const values=await local(code,batch.map(x=>x.text));
      if(!Array.isArray(values)||values.length!==batch.length)throw Error('Resposta local incompleta');
      batch.forEach((x,i)=>x.resolve(values[i]));
    }catch(e){batch.forEach(x=>x.reject(e));}
    finally{for(const x of batch)if(inFlight.get(x.key)===x)inFlight.delete(x.key);}
  }
  async function localShared(code, lines) {
    const fresh = [],
      promises = [];
    for (const text of lines) {
      const key = code + '\0' + text;
      let entry = inFlight.get(key);
      if (!entry) {
        let resolve, reject;
        const promise = new Promise((a, b) => {
          resolve = a;
          reject = b;
        });
        entry = { key, text, promise, resolve, reject };
        inFlight.set(key, entry);
        fresh.push(entry);
      }
      promises.push(entry.promise);
    }
    if (fresh.length) {
      if((code==='en'||code==='pt') && fresh.length<=5 && fresh.every(e=>e.text.length<=256)){
        const spool=shortBatches.get(code)||[];
        if(!spool.length){
          shortBatches.set(code,spool);
          setTimeout(()=>{
            if(shortBatches.get(code)===spool)shortBatches.delete(code);
            const stride=Math.max(6,Math.min(32,Math.ceil(spool.length/Math.min(4,capacity))));
            for(let i=0;i<spool.length;i+=stride)submit(code,spool.slice(i,i+stride));
          },4);
        }
        spool.push(...fresh);
      }else submit(code,fresh);
    }
    return Promise.all(promises);
  }
  async function remote(lang, items, accept, recovery = false, fast = false, controller = null, budget=0) {
    const timeout = AbortSignal.timeout(budget || (fast ? 2400 : recovery ? 25000 : 90000));
    const signal = controller ? AbortSignal.any([controller.signal, timeout]) : timeout;
    const res = await fetch('/api/translate-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ texts: items, fast, targetLanguage:lang==='pt'?'en':'pt',sourceLanguage: lang === 'zh-Hant' ? 'zh' : lang, recovery }),
    });
    if (!res.ok) throw Error('Serviço indisponível (' + res.status + ')');
    const rd = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    const received = new Set();
    let complete = false;
    function consume(row) {
      if (!row.trim()) return false;
      const e = JSON.parse(row);
      if (
        e.type === 'result' &&
        Number.isInteger(e.index) &&
        e.index >= 0 &&
        e.index < items.length &&
        !received.has(e.index)
      ) {
        received.add(e.index);
        accept(e.index, e.result?.text, e.result?.service, e.result?.error);
      }
      return e.type === 'done' || received.size === items.length;
    }
    try {
      for (;;) {
        const p = await rd.read();
        if (p.done) {
          if (buf.trim()) consume(buf);
          break;
        }
        buf += p.value;
        let end;
        while ((end = buf.indexOf('\n')) >= 0) {
          const row = buf.slice(0, end);
          buf = buf.slice(end + 1);
          if (consume(row)) {
            complete = true;
            return;
          }
        }
      }
    } finally {
      if (complete) {
        try {
          rd.cancel().catch(() => {});
        } catch {}
      }
      rd.releaseLock();
    }
  }
  function storeRam(key, value) {
    ram.set(key, value);
  }
  let pendingRead;
  function memoryLookup(keys){
    if(keys.length>80)return NexoDB.readMemory(keys);
    if(!pendingRead){
      const wanted=new Set();
      const promise=new Promise(resolve=>setTimeout(()=>{pendingRead=null;resolve(NexoDB.readMemory([...wanted]))},1));
      pendingRead={wanted,promise};
    }
    for(const k of keys)pendingRead.wanted.add(k);
    return pendingRead.promise;
  }
  // Exact, standalone menu labels. User glossary and resume data take priority.
  const englishMenus=new Map(Object.entries({
    'novo jogo':'New Game','nova partida':'New Game','continuar':'Continue','carregar jogo':'Load Game',
    'salvar jogo':'Save Game','salvar':'Save','carregar':'Load','sair':'Exit','opções':'Options',
    'configurações':'Settings','inventário':'Inventory','equipamento':'Equipment','habilidades':'Skills',
    'missões':'Quests','itens':'Items','voltar':'Back','cancelar':'Cancel','confirmar':'Confirm',
    'sim':'Yes','não':'No','menu principal':'Main Menu','atacar':'Attack','defender':'Defend',
    'fugir':'Escape','comprar':'Buy','vender':'Sell','próximo':'Next','anterior':'Previous',
    'tela cheia':'Full Screen','som':'Sound','música':'Music','efeitos sonoros':'Sound Effects',
    'reiniciar':'Restart','recomeçar':'Start Over','tentar novamente':'Try Again','tentar de novo':'Try Again',
    'iniciar jogo':'Start Game','iniciar partida':'Start Game','pressione qualquer tecla':'Press Any Key',
    'salvar e sair':'Save and Exit','salvar alterações':'Save Changes','espaço vazio':'Empty Slot',
    'sobrescrever arquivo?':'Overwrite File?','sobrescrever o jogo salvo?':'Overwrite Save?',
    'continuar jogo':'Continue Game','carregar partida':'Load Game','pausar':'Pause','retomar':'Resume',
    'retornar ao título':'Return to Title','voltar ao título':'Return to Title','voltar ao menu principal':'Return to Main Menu',
    'voltar ao mapa':'Return to Map','jogar':'Play','jogar de novo':'Play Again','controles':'Controls',
    'idioma':'Language','gráficos':'Graphics','resolução':'Resolution','volume da música':'Music Volume',
    'legendas':'Subtitles','velocidade do texto':'Text Speed','teclado':'Keyboard','atalhos':'Shortcuts',
    'personagens':'Characters','personagem':'Character','escolha um personagem':'Choose a Character',
    'escolha um item':'Choose an Item','trocar equipamento':'Change Equipment','equipar':'Equip',
    'armas':'Weapons','armaduras':'Armor','acessórios':'Accessories','armadura':'Armor','ataque':'Attack',
    'defesa':'Defense','força':'Strength','agilidade':'Agility','sorte':'Luck','magia':'Magic',
    'pontos de vida':'Health Points','pontos de magia':'Magic Points','experiência':'Experience',
    'dano':'Damage','cura':'Healing','veneno':'Poison','batalha':'Battle','vitória':'Victory','derrota':'Defeat',
    'fim da batalha':'End of Battle','recompensas':'Rewards','recompensa':'Reward','inimigos':'Enemies',
    'loja':'Shop','vender itens':'Sell Items','comprar itens':'Buy Items','preço':'Price','ouro':'Gold',
    'moedas':'Coins','mochila':'Backpack','baú':'Chest','mapa':'Map','mapa do mundo':'World Map',
    'missão concluída':'Quest Complete','missão fracassada':'Quest Failed','objetivos':'Objectives',
    'usar':'Use','descartar':'Discard','aceitar':'Accept','recusar':'Decline','fechar':'Close','abrir':'Open',
    'avançar':'Next','pular':'Skip','créditos':'Credits','carregando...':'Loading...','salvando...':'Saving...',
    'jogo salvo':'Game Saved','fim de jogo':'Game Over','jogar novamente':'Play Again'
  }));
  const englishCounters=new Map(Object.entries({
    'capítulo':'Chapter','fase':'Stage','missão':'Mission','dia':'Day','nível':'Level','episódio':'Episode',
    'rodada':'Round','mapa':'Map','página':'Page','jogador':'Player','cena':'Scene','mundo':'World',
    'parte':'Part','item':'Item','ato':'Act','volume':'Volume','sala':'Room','onda':'Wave',
    'área':'Area','andar':'Floor','arquivo':'File','zona':'Zone','etapa':'Step','linha':'Line'
  }));
  function menuEnglish(text){
    const simple=englishMenus.get(text.toLowerCase());
    if(simple||text.length>45)return simple;
    // Only a whole label followed by one integer. Preserve spacing, padding and punctuation.
    const match=/^(\p{L}+)([ \t]+#?\d{1,9}[.!?]?)$/u.exec(text);
    const noun=match&&englishCounters.get(match[1].toLowerCase());
    return noun?noun+match[2]:null;
  }
  async function translate(texts, lang, tell, options = {}) {
    const reverse=options.target==='en';
    if(reverse){
      lang='pt';
      // Stored jobs made before v30 keep their original local-only behaviour.
      if(options.hybrid30!==true)options={...options,offline:true,turbo:false};
    }
    texts = [...new Set(texts)];
    const preferred = new Map(options.glossary || []);
    const found = new Map(),
      groups = new Map(),
      failures = new Set(),
      reasons = new Map(),
      key = (t) => (reverse?'to-en:':'') + (options.pak ? 'pak:' : options.document ? 'doc:' : '') + lang + (options.document&&options.hint?'@'+options.hint:'') + '\u001f' + t;
    let cached = 0,
      localCount = 0,
      remoteCount = 0;
    const stopped = () => !!options.shouldStop?.();
    function checkpoint() {
      if (stopped()) {
        const e = Error('Processamento interrompido pelo usuário');
        e.interrupted = true;
        e.partial = found;
        throw e;
      }
    }
    checkpoint();
    const leaders=new Map(),copies=new Map(),indexed=new Map();
    const report = (phase, src, dst) =>
      tell(found.size, texts.length, phase, src, dst, { cached, local: localCount, online: remoteCount });
    const parseTokens = (x) =>
      GuardatextoCore.protectedCodes
        ? GuardatextoCore.protectedCodes(x)
        : Array.from(x.matchAll(GuardatextoCore.CODE_RE), (m) => m[0]);
    // Reuse adjacent validation results only while their source strings match.
    let recentA,recentB;
    function tokens(x){
      if(recentA&&x===recentA.text)return recentA.codes;
      if(recentB&&x===recentB.text)return recentB.codes;
      recentB=recentA;recentA={text:x,codes:parseTokens(x)};return recentA.codes;
    }
    function sameCodes(x,y){
      const a=tokens(x),b=tokens(y);
      return a.length===b.length&&a.every((v,i)=>v===b[i]);
    }
    const record = (t, reason) => {
      const r = String(reason || 'Sem resposta do motor').slice(0, 220);
      failures.add(r);
      if (!found.has(t)) {
        if (!reasons.has(t)) reasons.set(t, new Set());
        reasons.get(t).add(r);
      }
    };
    const recordAll = (items, reason) => items.forEach((t) => record(t, reason));
    const normalized = (t, v) =>
      typeof v === 'string' && !/[\r\n\u2028\u2029]/u.test(t)
        ? v.replace(/[ \t]*(?:\r?\n|[\u2028\u2029])+[ \t]*/gu, ' ')
        : v;
    const pakValid = (t, v) => !options.pak || t === v || !/[\x00-\x1f\x7f{}$<>#&]/u.test(v);
    const wellFormed = (t, v) =>
      typeof v === 'string' &&
      !!v.trim() &&
      !/[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/u.test(v) &&
      (!v.includes('�') || t.includes('�'));
    const valid = (t, v) =>
      wellFormed(t, v) && pakValid(t, v) && sameCodes(t,v);
    // Avoid language heuristics on warm, fully validated batches.
    if(!options.fresh && !preferred.size && !options.seed?.size && texts.length &&
       texts.every(t=>ram.has(key(t)))){
      for(const t of texts){
        const v=ram.get(key(t));
        // RAM entries have already passed validation in accept or on disk import.
        if(!wellFormed(t,v)||!pakValid(t,v)){found.clear();break}
        if(found.size&&found.size%4096===0){await new Promise(r=>setTimeout(r,0));checkpoint()}
        found.set(t,v);
      }
      if(found.size===texts.length){cached=found.size;report('Memória local');return found}
    }
    const detected = new Map();
    let english=0,otherLatin=0;
    async function detectFile(){
    if(detected.size)return;

    if (lang === 'auto' && !options.document) {
      for (const t of texts) {
        if(detected.size&&detected.size%2048===0){await new Promise(r=>setTimeout(r,0));checkpoint()}
        const g = guess(t),
          d = g === 'auto' ? guessDocument(t) : g;
        detected.set(t, d);
        if (d === 'en') english++;
        else if (['pt', 'es', 'fr', 'de', 'it'].includes(d)) otherLatin++;
      }
    }
    // Use file-level context only for weak English signals. Ambiguous and
    // non-Latin text still goes through normal language detection.
    if (lang === 'auto' && !options.document && english > otherLatin && english > 0) {
      const hints =
        /\b(?:i|i'm|don't|did|find|lost|take|need|want|good|look|follow|just|was|were|here|there|please|all|that|let|meets|buy|give|press|waiting|travel(?:l)?er|found|now|left|right|again|can|could|would|should|my|our|before|go|will|have|has|had|her|his|she|they|we|let's)\b/iu;
      for (const [t, code] of detected)
        if (code === 'auto' && /^[\x20-\x7e’“”…–—]+$/u.test(t) && hints.test(t)) detected.set(t, 'en');
    }
    }
    report(options.fresh ? 'Recomeçando sem cache' : 'Consultando memória');
    // Exact dictionary hits do not need an IndexedDB transaction. Retain glossary,
    // in-progress corrections and cache precedence for every other segment.
    const shortcuts=new Map();
    function readAhead(start){
      if(options.fresh||start>=texts.length)return null;
      const keys=[];
      for(const t of texts.slice(start,start+1024)){
        if(preferred.has(t)||options.seed?.has(t)||ram.has(key(t)))continue;
        if(!options.document&&t.length<=120&&(reverse||lang==='en'||lang==='ja')){
          const clean=t.trim();
          const exact=lang==='en'&&terms.get(clean);
          let v=exact||(reverse?menuEnglish(clean):lang==='ja'?jpMenus.get(clean):menus.get(clean.toLowerCase()));
          if(v){
            if(!exact&&lang!=='ja'&&clean===clean.toUpperCase())v=v.toUpperCase();
            shortcuts.set(t,t.replace(clean,()=>v));continue;
          }
        }
        keys.push(key(t));
      }
      return keys.length?Promise.resolve(memoryLookup(keys)).catch(()=>new Map()):null;
    }
    let nextRead=readAhead(0);
    for (let start = 0; start < texts.length; start += 1024) {
      checkpoint();
      const batch=texts.slice(start,start+1024),current=nextRead;
      nextRead=readAhead(start+1024);
      const saved=current?await current:new Map();
      if(start && start%4096===0){await new Promise(resolve=>setTimeout(resolve,0));checkpoint()}
      for (const t of batch) {
        if(shortcuts.has(t)){
          found.set(t,shortcuts.get(t));shortcuts.delete(t);cached++;continue;
        }
        const k = key(t);
        if (preferred.has(t) && valid(t, preferred.get(t))) {
          found.set(t, preferred.get(t));
          cached++;
          continue;
        }
        const prior = options.seed?.get(t);
        if (prior !== undefined || (!options.fresh && (ram.has(k) || saved.has(k)))) {
          const value = prior ?? ram.get(k) ?? saved.get(k);
          if (valid(t, value)) {
            found.set(t, value);
            reasons.delete(t);
            if (!options.fresh && prior === undefined) storeRam(k, value);
            cached++;
            continue;
          }
        }
        if (!/\p{L}/u.test(t)) {
          found.set(t, t);
          cached++;
          continue;
        }
        if(lang==='auto'&&!options.document&&!detected.size)await detectFile();
        let code = lang === 'auto' ? (options.document ? guessDocument(t) : detected.get(t)) : lang;
        if(code==='auto'&&options.document&&options.hint&&/^[\p{Script=Latin}\p{M}\p{P}\p{N}\s]+$/u.test(t))code=options.hint;
        if (code === 'pt' && !reverse) {
          found.set(t, t);
          cached++;
          continue;
        }
        if (!options.fresh && !options.document && code === 'en' && terms.has(t.trim())) {
          found.set(
            t,
            t.replace(t.trim(), () => terms.get(t.trim())),
          );
          cached++;
          continue;
        }
        if(!options.fresh && !options.document){
          const clean=t.trim(), term=reverse?menuEnglish(clean):code==='ja'?jpMenus.get(clean):code==='en'?menus.get(clean.toLowerCase()):null;
          if(term){
            found.set(t,t.replace(clean,()=>clean===clean.toUpperCase()&&(code==='en'||reverse)?term.toUpperCase():term));
            cached++;continue;
          }
          if(options.accelerate && code==='en'&&!options.pak&&!options.recovery){
            const k=serialLabel(t);
            if(k){
              const pattern=patterns.get(k.key);
              if(pattern){
                const out=pattern[0]+k.id+pattern[1];
                if(valid(t,out)){found.set(t,out);cached++;continue;}
              }
              indexed.set(t,k);
              const ref=leaders.get(k.key);
              if(ref){if(!copies.has(ref))copies.set(ref,[]);copies.get(ref).push(t);continue;}
              leaders.set(k.key,t);
            }
          }
        }
        if (!groups.has(code)) groups.set(code, []);
        groups.get(code).push({ text: t });
      }
      report('Memória e termos de jogo');
    }
    checkpoint();
    function accept(t, v, service, saved) {
      if (found.has(t)) return;
      v = normalized(t, v);
      if(options.accelerate&&service==='Tradução local'&&typeof v==='string'&&lang==='en'&&!tokens(t).length){
        const dictionary=[[/\btrains?\b/i,/\bcomboios?\b/gi,'trem','trens'],[/\bbus(?:es)?\b/i,/\bautocarros?\b/gi,'ônibus','ônibus'],
          [/\bfiles?\b/i,/\bficheiros?\b/gi,'arquivo','arquivos'],
          [/\bcells? phones?\b/i,/\btelemóveis(?!\p{L})|\btelemóvel(?!\p{L})/giu,'celular','celulares']];
        for(const [trigger,loc,one,many] of dictionary)if(trigger.test(t))v=v.replace(loc,w=>{
          const r=/s$/.test(w.toLowerCase())?many:one;
          return w===w.toUpperCase()?r.toUpperCase():w[0]===w[0].toUpperCase()?r[0].toUpperCase()+r.slice(1):r;
        });
      }
      // A solitary numeric identifier in a sentence must survive decoding.
      // Never remap repeated, signed, decimal or technical tokens by position.
      if(typeof v==='string' && !tokens(t).length && !tokens(v).length && /[0-9]/.test(t)){
        const before=t.match(/\p{Nd}+/gu)||[],after=v.match(/\p{Nd}+/gu)||[];
        if(before.length===1 && after.length===1 && before[0]!==after[0] &&
           /(?:^|[\s#])\d+(?=[\s.,!?;:]|$)/u.test(t) && /(?:^|[\s#])\d+(?=[\s.,!?;:]|$)/u.test(v))
          v=v.replace(/\d+/u,before[0]);
      }
      if (!wellFormed(t, v)) {
        record(t, 'Resposta vazia, caractere inválido ou quebra de linha inesperada');
        return;
      }
      if (!pakValid(t, v) || !sameCodes(t,v)) {
        record(t, 'Resposta alterou um código protegido');
        return;
      }
      const value = t.match(/^\s*/u)[0] + v.trim() + t.match(/\s*$/u)[0];
      found.set(t, value);
      reasons.delete(t);
      if (!options.fresh) {
        storeRam(key(t), value);
        saved.push([key(t), value]);
      }
      const idx=indexed.get(t);
      if(idx && t!==value && !tokens(value).length && !/[\u0000-\u001f]/.test(value)){
        const target=/^([^\d]*?)(\d+)([.?!]?)$/.exec(value);
        if(target && target[2]===idx.id && /[\s#]$/u.test(target[1]) && /\p{L}/u.test(target[1])){
          patterns.set(idx.key,[target[1],target[3]]);
          for(const copy of copies.get(t)||[]){
            const next=target[1]+indexed.get(copy).id+target[3];
            if(!found.has(copy)&&valid(copy,next)){found.set(copy,next);cached++;}
          }
        }
      }
      if (service === 'Tradução local' || service==='Motor do navegador') localCount++;
      else remoteCount++;
      report(service, t, value);
    }
    // Each batch belongs to exactly one consumer. The network takes the longest
    // tasks first; CPU workers rotate between size classes to avoid a heavy tail.
    const connected=typeof navigator==='undefined'||navigator.onLine!==false;
    const hybrid = !!options.turbo && !options.offline && connected;
    const boost=hybrid&&power?.profile()==='max';
    const normal=(groups.get(reverse?'pt':'en')?.length||0)>=600?maxCapacity:capacity;
    const workers=power?.workers(normal,maxCapacity)??normal;
    const handedBack=new Set();
    const coldImages=new Set();
    if(options.image&&hybrid){
      // Start cold pivot downloads in the background. If not ready quickly,
      // allow the short network path to process the untranslated blocks.
      await Promise.all([...groups.keys()].filter(code=>languages.has(code)&&code!=='en'&&!slots.some(x=>x.pivot===code)).map(async code=>{
        let timer;
        try{await Promise.race([assets(code),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('modelo em preparação')),3500))]);}
        catch{coldImages.add(code)}
        finally{clearTimeout(timer)}
      }));
    }
    const canRun=code=>languages.has(code)&&!coldImages.has(code);
    const tasks = [],
      rescue = [];
    for (const [code, jobs] of [...groups].sort(([a], [b]) => Number(b === 'en') - Number(a === 'en')))
      if (canRun(code)) {
        const ordered = jobs.slice().sort((a, b) => a.text.length - b.text.length);
        const size = options.recovery ? 8 : options.accelerate && hybrid && ordered.length>=(boost?4:8) && ordered.length<=32 ? Math.ceil(ordered.length/2) : Math.min(48, Math.max(16, Math.ceil(ordered.length / workers)));
        const batches = GuardatextoTurbo.batchUnits(ordered, size, hybrid ? 5500 : 12000);
        for (const batch of GuardatextoTurbo.distribute(batches)) tasks.push({ code, batch, claimed: false });
      }
    // In multilingual files, use free network slots for languages without
    // an installed model while CPU workers translate the supported ones.
    const external = [];
    if (hybrid && tasks.length)
      for (const [code, jobs] of groups)
        if (!canRun(code)) {
          for (const batch of GuardatextoTurbo.batchUnits(jobs, options.recovery ? 8 : 48, 5500))
            external.push({ code, batch });
        }
    let externalCursor = 0;
    const netWeight=t=>t.batch[0].text.length*(boost?Math.min(16,t.batch.length):1);
    const byCost = hybrid ? tasks.slice().sort((a,b)=>netWeight(b)-netWeight(a)):[];
    let cursor = 0,
      netCursor = 0,
      remaining = tasks.length;
    function take(useNet) {
      while (remaining) {
        const task = useNet ? byCost[netCursor++] : tasks[cursor++];
        if (task.claimed) continue;
        task.claimed = true;
        remaining--;
        const src = [];
        for (const { text: t } of task.batch) {
          if (found.has(t)) continue;
          const v = options.fresh ? undefined : ram.get(key(t));
          if (v !== undefined && valid(t, v)) {
            found.set(t, v);
            cached++;
          } else src.push(t);
        }
        if (src.length) return { code: task.code, src };
        report('Memória e termos de jogo');
      }
    }
    // Keep free service rate limits global across all files. A failed HTTP
    // request yields only its missing strings to the local queue, immediately.
    const requests = new Set();
    const reserve = tasks.length > workers * 2 ? workers : 0;
    const hasNetworkWork = () => (externalCursor < external.length || remaining > reserve) && (!power||power.ready());
    async function netLoop() {
      while (!stopped() && hasNetworkWork() && Date.now() >= quickPausedUntil && quickInUse < (power?.lanes()??2)) {
        const other = external[externalCursor];
        let task;
        if (other) {
          externalCursor++;
          task = { code: other.code, src: other.batch.map((x) => x.text) };
        } else task = take(true);
        if (!task) return;
        const { code, src } = task,
          saved = [];
        // Give the network a small head start. Keep the rest on CPU without
        // duplicating remote work, even if a service accepts large payloads.
        const ceiling=power?.state.rtt>700?8:16;
        if(boost&&!other&&src.length>ceiling)rescue.push({code,src:src.splice(ceiling)});
        const ctrl =
          typeof AbortController === 'function' && typeof AbortSignal.any === 'function'
            ? new AbortController()
            : null;
        if (ctrl && !other) requests.add(ctrl);
        const sent=power?.begin();
        const cancellation=ctrl&&power?setInterval(()=>{if(stopped()||navigator.onLine===false)ctrl.abort()},100):null;
        quickInUse++;
        report('Hiper · lote online');
        try {
          await remote(
            code,
            src,
            (i, v, p, err) => {
              if (stopped() || ctrl?.signal.aborted) return;
              if (err) {
                record(src[i], err);
                return;
              }
              accept(src[i], v, p || 'Google gratuito', saved);
            },
            false,
            true,
            ctrl, power?.budget(tasks.length===1&&!other),
          );
        } catch (e) {
          if (!ctrl?.signal.aborted) recordAll(src, 'Online: ' + String(e.message || e));
        } finally {
          if(cancellation)clearInterval(cancellation);
          quickInUse--;
          requests.delete(ctrl);
          persist(saved);
        }
        const missing = src.filter((t) => !found.has(t));
        power?.settle(sent,src.length-missing.length,stopped()?0:missing.length,ctrl?.signal.aborted);
        if (stopped()) return;
        if (!other && missing.length){
          for(const text of missing)handedBack.add(text);
          rescue.push({code,src:missing});
        }
        if (ctrl?.signal.aborted) return;
        if (missing.length === src.length) {
          if (Date.now() >= quickPausedUntil) {
            quickPausedUntil = Date.now() + Math.min(180000, 30000 * 2 ** missedProbes);
            missedProbes = Math.min(missedProbes + 1, 3);
          }
          return;
        }
        missedProbes = 0;
      }
    }
    const single=tasks.length===1&&!external.length;
    const hasWarm=single&&slots.some(s=>tasks[0].code==='en'?s.english:s.pivot===tasks[0].code);
    // Small warm requests stay local if a round trip would dominate the work.
    const preferLocal=single&&options.accelerate&&(!boost||hasWarm&&power?.state.rtt>550)&&['pt','en'].includes(tasks[0].code);
    const lanes=hybrid&&!preferLocal?Math.min(power?.lanes()??2,tasks.length<6?1:2):0;
    const network = [];
    function fillNetwork() {
      if (!lanes || quickInUse >= lanes || !hasNetworkWork() || Date.now() < quickPausedUntil || stopped())
        return;
      // Called on startup and on local completions, so the service can come
      // back during a long job without a polling timer or a gap in CPU work.
      for (let i = quickInUse; i < lanes && hasNetworkWork(); i++) network.push(netLoop());
    }
    async function cpuLoop() {
      while (!stopped()) {
        const task = rescue.pop() || take(false);
        if (!task) return;
        const { code, src } = task,
          saved = [];
        report(reverse?'Local · português → inglês':code === 'en' ? 'Motor local · inglês' : 'Motor local · ' + code.toUpperCase());
        try {
          const values = await (options.recovery || options.fresh
            ? local(code, src, !!options.recovery)
            : localShared(code, src));
          for (let i = 0; i < src.length && !stopped(); i++) accept(src[i], values[i], 'Tradução local', saved);
        } catch (e) {
          recordAll(src, 'Motor local ' + code + ': ' + String(e.message || e));
        }
        persist(saved);
        if (remaining > workers || externalCursor < external.length) fillNetwork();
      }
    }
    const drain = () =>
      Promise.all(Array.from({ length: Math.min(workers, remaining + rescue.length) }, cpuLoop));
    // Only use a browser model already installed on this device. Each unit
    // belongs to one lane. Unfinished units go back to the normal rescue path.
    async function nativeLane(){
      if((reverse&&!options.hybrid30)||nativeBusy||!options.accelerate||options.recovery||options.fresh||groups.size!==1||
         tasks.length<=workers+2||!window.Translator)return;
      nativeBusy=true;
      let native;
      try{
        const code=tasks[0].code;
        native=await installed(code);
        if(!native)return;
        while(!stopped()&&remaining>workers){
          const work=take(false);if(!work)return;
          const saved=[];
          let failed=false;
          try{
            for(const t of work.src){
              if(stopped()||!remaining)break;
              let timer;
              const c=new AbortController();
              try{
                const v=await Promise.race([native.translate(t,{signal:c.signal}),new Promise((_,reject)=>timer=setTimeout(()=>{c.abort();reject(Error('tempo'))},850))]);
                if(!stopped())accept(t,v,'Motor do navegador',saved);
              }finally{clearTimeout(timer)}
            }
          }catch{failed=true}
          persist(saved);
          const missing=work.src.filter(t=>!found.has(t));
          if(missing.length)rescue.push({code,src:missing});
          if(failed||missing.length)return;
        }
      }catch{}finally{nativeBusy=false;try{native?.destroy()}catch{}}
    }
    fillNetwork();
    const nativeWork=nativeLane();
    await drain();
    // Bound the tail when the network stalls. Small single-batch jobs still
    // get the full response budget. No item is raced against a live request.
    let deadline;
    if (requests.size && tasks.length > 1)
      deadline = setTimeout(() => {
        for (const ctrl of requests) ctrl.abort();
      }, power?.tail()??320);
    try {
      await Promise.all([...network,nativeWork]);
    } finally {
      clearTimeout(deadline);
    }
    checkpoint();
    if (rescue.length) await drain();
    if(handedBack.size)power?.recover([...handedBack].filter(t=>found.has(t)).length);
    checkpoint();
    // Repair isolated model failures locally before contacting a rate-limited service.
    // Do not let one defective sentence poison the rest of a batch.
    // If a model changed the shape of an index, translate the other rows individually.
    const missed=[];
    for(const list of copies.values())for(const text of list)if(!found.has(text))missed.push({text});
    if(missed.length){
      for(const item of missed)groups.get('en').push(item);
      for(const batch of GuardatextoTurbo.batchUnits(missed,40,9000))rescue.push({code:'en',src:batch.map(x=>x.text)});
      await drain();checkpoint();
    }
    const repairs = [];
    for (const [code, jobs] of groups)
      if (canRun(code) && !(disabledUntil.get(code) > Date.now())) {
        for (const batch of GuardatextoTurbo.batchUnits(
          jobs.filter((x) => !found.has(x.text)),
          8,
          4000,
        ))
          repairs.push({ code, batch });
      }
    let repairCursor = 0;
    async function repair() {
      for (;;) {
        if (stopped()) return;
        const task = repairs[repairCursor++];
        if (!task) return;
        const { code, batch } = task;
        const src = batch.map((x) => x.text).filter((t) => !found.has(t)),
          saved = [];
        if (!src.length) continue;
        report('Recuperando trechos locais');
        try {
          const values = await local(code, src, true);
          values.forEach((v, i) => accept(src[i], v, 'Tradução local', saved));
        } catch (e) {
          recordAll(src, 'Recuperação local ' + code + ': ' + String(e.message || e));
        }
        for (const t of src.filter((t) => !found.has(t))) {
          if (stopped() || (disabledUntil.get(code) || 0) > Date.now()) break;
          // A smaller context sometimes avoids an empty or malformed model response.
          const parts = GuardatextoTurbo.splitUtf8(
            t,
            Math.max(24, Math.min(180, Math.ceil(GuardatextoTurbo.encodedLength(t) / 2))),
          );
          try {
            const vals = await local(
              code,
              parts.filter((x) => /\p{L}/u.test(x)),
              true,
            );
            let i = 0;
            const out = parts
              .map((x) => {
                if (!/\p{L}/u.test(x)) return x;
                const v = normalized(x, vals[i++]);
                if (!valid(x, v)) throw Error('Trecho inválido');
                return x.match(/^\s*/u)[0] + v.trim() + x.match(/\s*$/u)[0];
              })
              .join('');
            accept(t, out, 'Tradução local', saved);
          } catch (e) {
            record(t, 'Recuperação individual ' + code + ': ' + String(e.message || e));
          }
        }
        persist(saved);
      }
    }
    await Promise.all(Array.from({ length: Math.min(capacity, repairs.length) }, repair));
    checkpoint();
    // Finish ALL queued batches, even when one has no valid results. Keep remote
    // requests bounded and small so a slow provider cannot consume a whole file.
    const online = [];
    if (!options.offline && connected && navigator.onLine!==false)
      for (const [code, jobs] of groups)
        for (const batch of GuardatextoTurbo.batchUnits(
          jobs.filter((x) => !found.has(x.text)),
          options.recovery ? 8 : 48,
          5500,
        ))
          online.push({ code, batch });
    let onlineCursor = 0;
    async function onlineLane() {
      for (;;) {
        if (stopped()) return;
        const task = online[onlineCursor++];
        if (!task) return;
        const { code, batch } = task,
          saved = [];
        const src = batch
          .map((x) => x.text)
          .filter((t) => {
            if (found.has(t)) return false;
            const v = ram.get(key(t));
            if (!options.fresh && valid(t, v)) {
              found.set(t, v);
              cached++;
              return false;
            }
            return true;
          });
        if (!src.length) {
          report('Memória e termos de jogo');
          continue;
        }
        report('Consultando serviço gratuito');
        const ctrl=power&&typeof AbortSignal.any==='function'?new AbortController():null;
        const monitor=ctrl?setInterval(()=>{if(stopped()||navigator.onLine===false)ctrl.abort()},160):null;
        try {
          await remote(
            code,
            src,
            (i, v, p, err) => {
              if (err) {
                record(src[i], err);
                return;
              }
              accept(src[i], v, p || 'Serviço online', saved);
            },
            !!(options.recovery || options.fresh),false,ctrl,options.image?10500:0,
          );
        } catch (e) {
          recordAll(src, 'Serviço online ' + code + ': ' + String(e.message || e));
        } finally { if(monitor)clearInterval(monitor) }
        persist(saved);
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, online.length) }, onlineLane));
    checkpoint();
    // Unknown Latin fragments in an English-dominant file can use the bundled
    // English model after automatic detection/online translation failed.
    if (lang === 'auto' && !options.document && english > otherLatin && english > 0) {
      const unknown = (groups.get('auto') || []).filter(
        (x) =>
          !found.has(x.text) &&
          /\p{Script=Latin}/u.test(x.text) &&
          !/[\p{Script=Arabic}\p{Script=Thai}\p{Script=Devanagari}\p{Script=Greek}\p{Script=Hebrew}]/u.test(
            x.text,
          ),
      );
      for (const batch of GuardatextoTurbo.batchUnits(unknown, 16, 4000)) {
        checkpoint();
        const src = batch.map((x) => x.text),
          saved = [];
        report('Recuperando inglês não detectado');
        try {
          const vals = await local('en', src, true);
          vals.forEach((v, i) => accept(src[i], v, 'Tradução local', saved));
        } catch (e) {
          recordAll(src, 'Inglês de recuperação: ' + String(e.message || e));
          break;
        }
        persist(saved);
      }
    }
    // No fake 100%: keep the original checkpoint and report exactly what is missing.
    // Disk cache writes are best-effort and must not delay the completed export.
    checkpoint();
    if (found.size < texts.length) {
      if (options.offline) failures.add('Modo local: idioma ou trecho sem modelo disponível');
      const e = Error(
        texts.length - found.size + ' trecho(s) pendentes. ' + [...failures].slice(0, 3).join(' · '),
      );
      e.retry = true;
      e.partial = found;
      const codes = new Map();
      for (const [code, rows] of groups)
        for (const { text } of rows) if (!found.has(text)) codes.set(text, code);
      e.pending = texts
        .filter((t) => !found.has(t))
        .map((text) => ({
          text,
          language: codes.get(text) || lang,
          reasons: [...(reasons.get(text) || ['Nenhum motor devolveu uma tradução válida'])],
        }));
      throw e;
    }
    // A work scheduler may finish batches out of order. Expose input order to
    // every downstream consumer, including review, cache hits and export.
    const result = new Map();
    for (const text of texts) result.set(text, found.get(text));
    return result;
  }
  return {
    translate,
    guess,guessDocument,
    capacity,
    maxCapacity,
    cores,
    warmModel,prepareEnglish,
    preload:code=>code==='pt'?assets('pt'):Promise.all([prepareEnglish(),...(['es','ru'].includes(code)?[assets(code)]:[])]),
    get activity() {
      return {
        local: slots.filter((s) => s.busy).length,
        online: quickInUse,
        waiting:queue.length,
        retryAt:quickPausedUntil,
        backoff: Date.now() < quickPausedUntil||!!(power&&Date.now()<power.state.limitedUntil),
      };
    },
  };
})();

if(globalThis.MosaicoPower)globalThis.MosaicoEngine30=TranslatorEngine;
