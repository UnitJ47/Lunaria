import {direct,perform} from './melody17.mjs';
import * as ort from './ort.wasm.min.mjs';
import esp from './espeak-ng.js';
ort.env.wasm.numThreads = self.crossOriginIsolated
  ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
  : 1;
ort.env.wasm.wasmPaths = new URL('.', import.meta.url).href;
const styles = new Map(),
  dec = new TextDecoder();
let phon, vocab, es, ready;
const piperTone={br_helena:[.94,.91],br_faber:[.86,.86],br_cadu:[.92,.82],br_jeff:[1,1],br_edresson:[.87,.84]};
const models = new Map();
async function bytes(name) {
  const r = await fetch(new URL(name, import.meta.url));
  if (!r.ok) throw Error('Recurso de voz ausente · ' + name);
  return r.arrayBuffer();
}
async function initialize() {
  const data = await bytes('espeak-ng.data');
  es = await esp({ getPreloadedPackage: () => data, printErr: () => {} });
  phon = new es.eSpeakNGWorker();
  if (phon.set_voice('pt-br', null) !== 0) throw Error('Pronúncia pt-BR indisponível');
  vocab = JSON.parse(dec.decode(await bytes('tokenizer.json'))).model.vocab;
}
async function model(voice) {
  const key = Object.hasOwn(piperTone,voice)
    ? 'pt_BR-' + voice.slice(3) + (voice==='br_edresson'?'-low.onnx':'-medium.onnx')
    : 'model_quantized.onnx';
  if (models.has(key)) {
    const m = models.get(key);
    models.delete(key);
    models.set(key, m);
    return m;
  }
  if (models.size >= (navigator.deviceMemory >= 8 ? 3 : 2)) {
    const [k, m] = models.entries().next().value;
    await m.session.release();
    models.delete(k);
  }
  const config = key.startsWith('pt_BR') ? JSON.parse(dec.decode(await bytes(key + '.json'))) : null;
  const session = await ort.InferenceSession.create(await bytes(key), {
    executionProviders: ['wasm'],
    enableCpuMemArena: true,
    graphOptimizationLevel: 'all',
  });
  const m = { session, config };
  models.set(key, m);
  return m;
}
function portuguese(s, piper) {
  const ipa = (t) => {
    const ret = phon.text_to_phonemes(t, 1),
      p = ret.ptr;
    const str = dec.decode(es.HEAPU8.subarray(p, es.HEAPU8.indexOf(0, p)));
    if (es.getCache && es.VoidPtr) delete es.getCache(es.VoidPtr)[p];
    const base = str.replace(/_/g, '').replace(/\|/g, ',').replace(/g/g, 'ɡ');
    return piper ? base.normalize('NFD') : base.replace(/tʃ/g, 'ʧ').replace(/dʒ/g, 'ʤ');
  };
  return s
    .normalize('NFC')
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (full, d, m, y) => {
      const month =
        'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ')[
          Number(m) - 1
        ];
      return month && +d > 0 && +d <= 31 ? Number(d) + ' de ' + month + ' de ' + y : full;
    })
    .replace(/(\d),(?=\d)/g, '$1 vírgula ')
    .replace(/\.{3,}/g, '…')
    .split(/([,.!?…:;]+)/)
    .map((t, i) => (i % 2 ? t + ' ' : t.trim() ? ipa(t.trim()) : ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}
async function render(text, voice, rate) {
  if (!Object.hasOwn(piperTone,voice))
    throw Error('Perfil inválido');
  const { session, config } = await model(voice);
  if (!config && !styles.has(voice)) styles.set(voice, new Float32Array(await bytes(voice + '.bin')));
  const companion={pm_alex:'pm_santa',pm_santa:'pm_alex'}[voice];
  if(companion&&!styles.has(companion))styles.set(companion,new Float32Array(await bytes(companion+'.bin')));
  const all = styles.get(voice),
    waves = [];
  async function part(s) {
    const ipa = portuguese(s, config),
      ids = Array.from(ipa, (c) => vocab[c]).filter((x) => x !== undefined);
    if (!ids.length || !/[\p{L}]/u.test(ipa)) return;
    if (ids.length > 470 || s.length > 260) {
      const mid = s.length >> 1,
        space = s.lastIndexOf(' ', mid + 15),
        cut = space > mid * 0.5 ? space : mid;
      await part(s.slice(0, cut));
      await part(s.slice(cut));
      return;
    }
    if (config) {
      const map = config.phoneme_id_map,
        seq = [...map['^'], ...map['_']];
      const chars = Array.from(ipa.replaceAll('…', '.'));
      for (let i = 0; i < chars.length; i++) {
        let sym = chars[i];
        if (i + 1 < chars.length && map[sym + chars[i + 1]]) sym += chars[++i];
        if (map[sym]) seq.push(...map[sym], ...map['_']);
      }
      seq.push(...map['$']);
      const { noise_scale, length_scale, noise_w } = config.inference;
      const out = await session.run({
        input: new ort.Tensor('int64', BigInt64Array.from(seq, BigInt), [1, seq.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(seq.length)), [1]),
        scales: new ort.Tensor('float32', Float32Array.of(noise_scale*piperTone[voice][0], length_scale / rate, noise_w*piperTone[voice][1]), [3]),
      });
      const wave = out[session.outputNames[0]].data;
      if (!wave?.length || !wave.every(Number.isFinite)) throw Error('Falha no áudio em português');
      waves.push(wave);
      return;
    }
    const row = ids.length - 1,
      style = all.slice(row * 256, (row + 1) * 256);
    // Smooth adjacent length embeddings, keeping a distinct Brazilian voice.
    for(let i=0;i<256;i++){
      const a=all[Math.max(0,row-2)*256+i],b=all[Math.min(509,row+2)*256+i];
      style[i]=.82*style[i]+.09*(a+b);
      if(companion)style[i]=style[i]*.93+.07*styles.get(companion)[row*256+i];
    }
    const out = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]),
      style: new ort.Tensor('float32', style, [1, 256]),
      speed: new ort.Tensor('float32', Float32Array.of(Math.max(0.68, Math.min(1.55, rate))), [1]),
    });
    const wave = out[session.outputNames[0]].data;
    if (!wave?.length || !wave.every(Number.isFinite)) throw Error('Áudio inválido');
    waves.push(wave);
  }
  await part(text);
  if (!waves.length) return new Float32Array(2400);
  const result = new Float32Array(waves.reduce((a, w) => a + w.length, 0));
  let n = 0;
  for (const w of waves) {
    result.set(w, n);
    n += w.length;
  }
  return result;
}
const gestures=new Map();
async function color(wave,text,voice,mood,rate,sr){
  if(!mood||mood==='plain')return wave;
  const {breathe,whisper}=await import('./express.mjs');
  if(mood==='whisper')return whisper(wave,sr);
  if(mood==='breath')return breathe(wave,0,1,sr);
  if(mood==='natural' && text.length>46){
    const pause=text.match(/^(.{18,}?[.!?…])\s+(?=.{14,})/u);
    if(pause)return breathe(wave,pause[0].length/text.length,.78,sr);
  }
  if(mood==='sigh'||mood==='laugh'){
    if(mood==='sigh'&&/^ah\b/i.test(text.trim()))return breathe(wave,0,.86,sr);
    if(mood==='laugh'&&/^(?:ha[ ,.!]*){2,}/i.test(text.trim()))return wave;
    const key=voice+'|'+mood;
    if(!gestures.has(key)){
      const fx=await render(mood==='sigh'?'Ah...':'Ha, ha, ha!',voice,mood==='sigh'?.8:1.07);
      gestures.set(key,mood==='sigh'?breathe(fx,0,.79,sr):fx);
    }
    const fx=gestures.get(key);
    const out=new Float32Array(fx.length+Math.floor(sr*.075)+wave.length);
    for(let i=0;i<fx.length;i++)out[i]=fx[i]*.7;
    out.set(wave,out.length-wave.length);return out;
  }
  return wave;
}
let chain = Promise.resolve(),
  epoch = 0;
self.onmessage = ({ data }) => {
  if (data.cancel) {
    epoch = data.epoch;
    return;
  }
  chain = chain.then(async () => {
    if (data.epoch !== epoch) return;
    try {
      const vivid=/^exp_F[134]$/.test(data.voice);
      if(!vivid&&!Object.hasOwn(piperTone,data.voice))throw Error('Escolha uma voz em português.');
      const sr=vivid?44100:data.voice==='br_edresson'?16000:22050;
      const synthesizer=vivid?(await import('./express.mjs')).synthesis:null;
      if(!vivid)await (ready??=initialize());
      const stale=()=>data.epoch!==epoch;
      if(stale())return;
      if(data.warm){
        if(vivid)await synthesizer('',data.voice.slice(4),1,'plain',3,true,stale);
        else await model(data.voice);
        return;
      }
      // Separate natural breaks after number and abbreviation expansion.
      const phrases=[];
      let rest=data.text.trim();
      while(rest.length>238){
        let cut=0;
        for(const m of rest.slice(0,235).matchAll(/[,.:;?!…]\s+/gu))if(m.index>72)cut=m.index+m[0].length;
        if(!cut)cut=rest.lastIndexOf(' ',222);
        if(cut<10)cut=220;
        phrases.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();
      }
      if(rest)phrases.push(rest);
      if(data.take){
        const groups=[];
        for(const s of phrases){
          let start=0;
          for(const m of s.matchAll(/[!?…]+[”"»]?\s+(?=\S)|\.\s+(?=[A-ZÁÉÍÓÚÇ—])/gu)){
            const end=m.index+m[0].length;
            const part=s.slice(start,end);
            if(part.trim().length<8||s.length-end<6||/\b(?:dr|dra|sr|sra|prof|etc)\.\s*$/iu.test(part))continue;
            groups.push(part.trim());start=end;
          }
          if(s.slice(start).trim())groups.push(s.slice(start).trim());
        }
        phrases.splice(0,phrases.length,...groups);
      }
      const parts=[];let length=0,letters=0,airDone=false;
      for(const text of phrases){
        if(stale())return;
        const plan=direct({...data,text,take:data.take?1+(data.take-1+parts.length*5)%12:0});
        const mood=data.mood==='natural'?'plain':parts.length&&['sigh','laugh','breath'].includes(data.mood)?'plain':data.mood;
        const raw=vivid?await synthesizer(text,data.voice.slice(4),plan.engine,mood,data.steps,false,stale)
          :await color(await render(text,data.voice,plan.engine),text,data.voice,mood,plan.engine,sr);
        if(stale())return;
        let wave=perform(raw,sr,plan);
        if(!parts.length&&data.gesture31){
          const {breathe}=await import('./express.mjs');
          if(data.gesture31==='breath'||data.gesture31==='sigh'){
            wave=breathe(wave,0,data.gesture31==='sigh'?1.6:1,sr);
          }else if(data.gesture31==='laugh'){
            if(vivid){
              const prefix=await synthesizer('Ha, ha!',data.voice.slice(4),1.06,'plain',data.steps,false,stale);
              if(stale())return;
              const both=new Float32Array(prefix.length+wave.length);
              both.set(prefix);both.set(wave,prefix.length);wave=both;
            }else wave=await color(wave,text,data.voice,'laugh',plan.engine,sr);
          }
          airDone=true;
        }
        if(data.breaths!==false&&data.mood==='natural'&&!airDone&&data.take){
          const threshold=40+(data.take*13)%38;
          if((letters>=threshold&&text.length>9)||(!parts.length&&data.take%5===0&&text.length>32)){
            const {breathe}=await import('./express.mjs');
            wave=breathe(wave,0,.56+.025*data.take,sr);airDone=true;
          }else if(text.length>95){
            const pause=text.match(/^(.{35,}?[,:;])\s+(?=.{16,})/u);
            if(pause){
              const {breathe}=await import('./express.mjs');
              const airy=breathe(wave,pause[0].length/text.length,.68,sr);
              airDone=airy!==wave;wave=airy;
            }
          }
        }
        letters+=text.length;
        if(!wave?.length||!wave.every(Number.isFinite))throw Error('Não foi possível preparar o som.');
        parts.push(wave);length+=wave.length;
      }
      if(!length)throw Error('Trecho vazio.');
      let wave=parts[0];
      if(parts.length>1){
        wave=new Float32Array(length);let offset=0;
        for(const part of parts){wave.set(part,offset);offset+=part.length}
      }
      if(!stale())self.postMessage({id:data.id,wave},[wave.buffer]);
    } catch (e) {
      if (!vocab) ready = null;
      self.postMessage({ id: data.id, error: String(e?.message || e).slice(0, 220) });
    }
  });
};
