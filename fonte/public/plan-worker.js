'use strict';
self.window=self;
importScripts('tables.js','engine.js','turbo.js','json-support.js','encoding-browser.js','accents.js','formats.js','pak-support.js','game-support.js');
let file,settings,kind,decoded,unique,plan,large,splitCache;
// Repeated physical lines use one validated plan per string. Store EOLs separately.
let repeated;
function repeatedPlan(source){
  if(source.length>16000000||source.length<16384)return;
  const dict=new Map(),rows=[],order=[],eols=[];
  const re=/\r\n|\n|\r/g;
  let pos=0;
  for(;;){
    const m=re.exec(source),line=source.slice(pos,m?m.index:source.length);
    if(line.length>4096||order.length>=300000)return;
    let id=dict.get(line);
    if(id===undefined){
      if(dict.size>=4096)return;
      dict.set(line,id=rows.length);rows.push(line);
    }
    order.push(id);eols.push(m?m[0]:'');
    if(order.length===512&&rows.length>384)return;
    if(!m)break;
    pos=re.lastIndex;
  }
  if(rows.length*3>order.length)return;
  const plans=rows.map(build);
  return {plans,order,eols};
}
const prepared=new Map();
function reset(){repeated=null;prepared.clear();file=settings=kind=decoded=unique=plan=large=splitCache=undefined;lineCache.clear();}
const jsKinds=['js','mjs','cjs'];
const core=GuardatextoCore,json=GuardatextoJSON,turbo=GuardatextoTurbo;
function* blocks(source){
  for(let start=0;start<source.length;){let end=Math.min(source.length,start+65536);
    if(end<source.length){while(end<source.length && source[end]!=='\n'&&source[end]!=='\r')end++;if(source[end]==='\r')end++;if(source[end]==='\n')end++;}
    yield source.slice(start,end);start=end;
  }
}
const lineCache=new Map();
function build(source){
  if(kind==='csv'||kind==='tsv')return MosaicoTables.plan(source,kind,core,settings);
  if(['html','htm','rpy'].includes(kind))return NexoGames[kind==='rpy'?'rpy':'html'](source,core,settings.lang,settings.tokens);
  if(jsKinds.includes(kind))return NexoJS.build(source,core,settings.lang,settings.tokens,settings.jsmode);
  if(kind==='json')return json.makePlan(source,core,turbo,420,settings.lang,settings.tokens);
  if(['jsonl','ndjson'].includes(kind)){
    const rows=core.splitLinesKeepingEol(source).map(({text,eol},i)=>{
      try{return {text,eol,plan:text.trim()?json.makePlan(text,core,turbo,420,settings.lang,settings.tokens):null};}
      catch(e){throw Error('JSON inválido na linha '+(i+1)+'. '+e.message);}
    });return {rows,candidates:rows.flatMap(r=>r.plan?.candidates||[])};
  }
  return NexoFormats.plan(source,kind,core,settings.lang,settings.tokens,lineCache);
}
function MosaicoGames18Needed(k){return ['wolf','dat','mps','asset','unity','assets','prefab'].includes(k)}
async function open(d){
  reset();file=d.file;kind=NexoFormats.ext(file.name);settings={...d.settings};if(settings.mode==='accents')settings.lang='auto';
  if(jsKinds.includes(kind) && typeof NexoJS==='undefined')importScripts('vendor/acorn.js','js-support.js');
  if((MosaicoGames18Needed(kind)||kind==='csv'||kind==='tsv')&&typeof MosaicoGames18==='undefined')importScripts('games18.js');
  if(MosaicoGames18Needed(kind)&&file.size>256*1024*1024)throw Error('O limite para jogos é de 256 MiB por arquivo. Extraia os textos ou mapas separadamente.');
  if(!MosaicoGames18Needed(kind)&&NexoGames.diagnostic.includes(kind)){const header=new Uint8Array(await file.slice(0,64).arrayBuffer());throw Error(NexoGames.inspect(header,file.size,kind));}
  const raw=new Uint8Array(await file.arrayBuffer());
  if(kind==='pak.info'){NexoPak.info(new TextDecoder('utf-8',{fatal:true}).decode(raw));plan={candidates:[]};unique=[];splitCache=new Map();large=false;return {fragments:0,texts:[]};}
  if(MosaicoGames18Needed(kind)){plan=MosaicoGames18.build(raw,kind,settings);large=false;}
  else if(kind==='pak'){const metadata=d.companion?NexoPak.info(await d.companion.text()):null;plan=NexoPak.build(raw,core,settings.lang,settings.tokens,metadata);large=false;}
  else if(kind==='rvdata2'){if(/^Scripts\.rvdata2$/i.test(file.name))throw Error('Scripts.rvdata2 contém código Ruby comprimido; preservado.');plan=NexoGames.rvdata(raw,core,settings.lang,settings.tokens);large=false;}
  else{decoded=GuardatextoEncoding.decode(raw,'auto');if(decoded.text.includes('\u0000'))throw Error('Conteúdo binário ou codificação sem suporte.');large=['txt','log','text'].includes(kind)&&decoded.text.length>262144;}
  const texts=new Set();let fragments=0;
  if(['txt','text','log'].includes(kind))repeated=repeatedPlan(decoded.text);
  if(repeated){
    for(const p of repeated.plans)for(const t of p.candidates)texts.add(t);
    for(const id of repeated.order)fragments+=repeated.plans[id].candidates.length;
  }else if(large){for(const block of blocks(decoded.text)){const p=build(block);if(prepared.size<24&&block.length<=70000&&p.pieces?.length<12000)prepared.set(block,p);fragments+=p.candidates.length;for(const t of p.candidates)texts.add(t);}}
  else{if(!plan){
    if((kind==='csv'||kind==='tsv')&&settings.mode!=='accents'){
      const csv=MosaicoGames18.localeCSV(decoded.text,settings);
      if(csv)plan={...csv,render:m=>GuardatextoEncoding.encode(csv.render(m),decoded.encoding,decoded.bom)};
    }
    if(!plan)plan=build(decoded.text);
  }fragments=plan.candidates.length;for(const t of plan.candidates)texts.add(t);}
  unique=[...texts];splitCache=large?null:new Map();const units=new Set();for(const t of unique){const parts=turbo.splitUtf8(t,420);if(splitCache)splitCache.set(t,parts);for(const part of parts)if(part.trim())units.add(part);}return {fragments,distinct:unique.length,texts:[...units]};
}
function render(entries,partial){
  if(kind==='pak.info')return {blob:file,note:'Índice de recursos preservado sem alterações'};
  const byPart=new Map(entries),mapped=new Map();
  for(const t of unique){
    const parts=splitCache?.get(t)||turbo.splitUtf8(t,420);
    mapped.set(t,parts.map(p=>{
    if(!p.trim())return p;if(!byPart.has(p)){if(partial)return p;throw Error('Falta um trecho para exportar.');}
    const v=byPart.get(p);return GuardatextoAccents.convert(v,settings.accent);
  }).join(''));}
  if(plan?.render){const data=plan.render(mapped);return {blob:new Blob([data],{type:file.type||'application/octet-stream'}),note:plan.note};}
  if(kind==='pak'){const rejected=new Set(),out=NexoPak.reassemble(plan,mapped,rejected);return {blob:new Blob([out],{type:'application/octet-stream'}),rejected:[...rejected],note:`DataPack v${plan.pak.v} · ${plan.pak.n} recursos · ${plan.pak.a} aliases · ${plan.binary} binários e ${plan.complex} mensagens ICU complexas preservados · ${plan.skipped} técnicos/inelegíveis preservados`};}
  if(kind==='rvdata2'){const out=NexoGames.assembleRuby(plan,mapped);return {blob:new Blob([out],{type:'application/octet-stream'}),note:'Ruby Marshal 4.8 · textos UTF-8 selecionados · estrutura revalidada'};}
  function asJSON(p){const out=json.reassemble(p,mapped),test=json.audit(p,out);if(!test.ok)throw Error(test.message);return out;}
  function assemble(p){
    if(kind==='csv'||kind==='tsv')return MosaicoTables.render(p,mapped);
    if(['html','htm','rpy'].includes(kind))return NexoGames.assemble(p,mapped);
    if(jsKinds.includes(kind))return NexoJS.reassemble(p,mapped);
    if(kind==='json')return asJSON(p);
    if(p.rows)return p.rows.map(r=>(r.plan?asJSON(r.plan):r.text)+r.eol).join('');
    const ordered=p.candidates.map(t=>mapped.get(t)),out=core.reassemble(p,ordered);
    if(!core.audit(p,out,true,ordered).ok)throw Error('Falha na conferência das linhas e variáveis.');
    return out;
  }
  let out;
  if(repeated){
    const {plans,order,eols}=repeated,lines=plans.map(assemble);
    const pieces=new Array(order.length);
    for(let i=0;i<order.length;i++)pieces[i]=lines[order[i]]+eols[i];
    out=pieces.join('');
  }else if(large){const pieces=[];for(const b of blocks(decoded.text))pieces.push(assemble(prepared.get(b)||build(b)));out=pieces.join('');}else out=assemble(plan);
  // Acentuação é uma regra da saída, independente do idioma selecionado
  // para a tradução. Reanalise apenas campos de texto editáveis; nunca
  // altere chaves, comandos, caminhos e termos protegidos.
  let normalized=0;
  if(!partial&&settings.accent==='remove'){
    lineCache.clear();const previousLanguage=settings.lang;settings.lang='auto';
    try{
      function normalizeBlock(source){
        const p=build(source),m=new Map();
        for(const t of p.candidates){const v=GuardatextoAccents.withoutAccents(t);if(v!==t)normalized++;m.set(t,v);}
        if(kind==='csv'||kind==='tsv')return MosaicoTables.render(p,m);
        if(['html','htm','rpy'].includes(kind))return NexoGames.assemble(p,m);
        if(jsKinds.includes(kind))return NexoJS.reassemble(p,m);
        const jsonOut=q=>{const v=json.reassemble(q,m),check=json.audit(q,v);if(!check.ok)throw Error(check.message);return v;};
        if(kind==='json')return jsonOut(p);
        if(p.rows)return p.rows.map(r=>(r.plan?jsonOut(r.plan):r.text)+r.eol).join('');
        const replacements=p.candidates.map(t=>m.get(t)),v=core.reassemble(p,replacements);
        if(!core.audit(p,v,true,replacements).ok)throw Error('Falha ao verificar a saída sem acentos.');
        return v;
      }
      out=large?[...blocks(out)].map(normalizeBlock).join(''):normalizeBlock(out);
    }finally{lineCache.clear();settings.lang=previousLanguage;}
  }
  if(out===decoded.text)return {blob:file,note:settings.accent==='remove'?'Saída conferida · nenhum acento em texto elegível':undefined};
  try{return {blob:new Blob([GuardatextoEncoding.encode(out,decoded.encoding,decoded.bom)]),note:settings.accent==='remove'?'Saída sem acentos · '+normalized+' trecho(s) adicionais normalizados':undefined};}
  catch{if(['html','htm','rpy'].includes(kind))throw Error('A tradução não cabe na codificação original; salve o projeto como UTF-8 antes de traduzir.');return {blob:new Blob([new TextEncoder().encode(out)]),note:'Saída em UTF-8'};}
}
self.onmessage=async({data})=>{if(data.op==="release"){reset();return;}try{self.postMessage({result:data.op==='open'?await open(data):render(data.translations,data.partial)});}catch(e){self.postMessage({error:e.message});}};
