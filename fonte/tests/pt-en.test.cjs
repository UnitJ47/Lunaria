'use strict';
const assert=require('node:assert/strict'), {test}=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../public/engine.js'),turbo=require('../public/turbo.js');
const read=f=>fs.readFileSync('public/'+f,'utf8');
function engine() {
 const hist={requests:[],work:[],native:0};
 const ctx=vm.createContext({URL,location:{href:'http://localhost/'},AbortController,AbortSignal,Response,TextDecoderStream,
  crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},navigator:{deviceMemory:4,hardwareConcurrency:4},
  setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>4000)t.unref();return t},clearTimeout,
  GuardatextoCore:core,GuardatextoTurbo:turbo,NexoDB:{readMemory:async()=>new Map(),writeMemory:async()=>{}},
  window:{Translator:{availability:async()=>{hist.native++;return 'unavailable'}}},
  Worker:class {
   postMessage({id,args:[lang,texts,assets,en]}){
    hist.work.push({lang,texts,en});
    setTimeout(()=>this.onmessage({data:{id,result:texts.map(t=>(lang==='pt'?'English ':'Português ')+t)}}),2)
   }
   terminate(){}
  },
  fetch:async u=>{
   hist.requests.push(String(u));
   if(u==='/models/registry.json')return {json:async()=>Object.fromEntries(['en','pt'].map(lang=>[lang,{model:{url:'/model-'+lang,hash:'0'.repeat(64)}}]))};
   if(!String(u).includes('/model-'))throw Error('unexpected request');
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
  }
 });
 vm.runInContext(read('translator.js')+'\nthis.api=TranslatorEngine;',ctx);
 return {hist,run:(texts,lang='pt',opts={target:'en'})=>ctx.api.translate(texts,lang,()=>{},{turbo:true,accelerate:true,...opts})};
}
test('PT→EN uses only the direct local model. No shared keys with PT passthrough or EN→PT',async()=>{
 const {hist,run}=engine(),t='Uma porta aberta.';
 assert.equal((await run([t],'pt',{})).get(t),t);
 const rows=Array.from({length:520},(_,i)=>t+' '+i);
 const v=await run([t,...rows]);
 assert.equal(v.get(t),'English '+t);
 assert.equal(hist.native,0);
 assert.ok(hist.work.every(x=>x.lang==='pt'&&x.en===null));
 assert.ok(hist.requests.every(x=>x==='/models/registry.json'||x==='http://localhost/model-pt'));
 assert.equal((await run([t],'en',{offline:true})).get(t),'Português '+t);
 assert.equal((await run([t],'pt',{})).get(t),t);
 assert.equal((await run([t])).get(t),'English '+t);
});
test('PT→EN preserves numbered menu labels, spacing, uppercase and glossary priority',async()=>{
 const {hist,run}=engine();
 const v=await run(['Novo jogo','MISSÃO 003','Capítulo #42',' Fase 21! ','Dia 3','Sim','Não'],'pt',{target:'en',glossary:[['Dia 3','Third day']]});
 assert.deepEqual([...v.values()],['New Game','MISSION 003','Chapter #42',' Stage 21! ','Third day','Yes','No']);
 assert.equal(hist.work.length,0);
 const sentences=['Nível 1.4','Dia 3 de maio','Tenho 3 moedas','Fase 2/3'];
 for(const [k,v] of await run(sentences))assert.equal(v,'English '+k);
});
test('PT→EN batches repeated concurrent work once, and fresh bypasses saved results',async()=>{
 const {hist,run}=engine(),t='O vento está forte.';
 await Promise.all([run([t,t]),run([t])]);await run([t]);
 assert.equal(hist.work.length,1);
 await run([t],'pt',{target:'en',fresh:true});
 assert.equal(hist.work.length,2);
});
test('Unity adds an English column or fills empty English fields only',async()=>{
 for(const exists of [true,false]){
  const src='Key,Id,Portuguese (Brazil) (pt-BR)'+(exists?',English (en-US)':'')+'\r\na,1,Novo jogo'+(exists?',':'')+'\r\nb,2,Sair'+(exists?',Leave':'')+'\r\n';
  const ctx=vm.createContext({Uint8Array,DataView,Map,Set,TextEncoder,TextDecoder,Blob,console});
  ctx.self=ctx;ctx.importScripts=(...names)=>names.forEach(f=>vm.runInContext(read(f),ctx));
  ctx.importScripts('plan-worker.js');const file=new Blob([src]);file.name='table.csv';
  const plan=await ctx.open({file,settings:{mode:'local',lang:'pt',target:'en',tokens:[],accent:'keep'}});
  assert.deepEqual([...plan.texts],exists?['Novo jogo']:['Novo jogo','Sair']);
  const out=await ctx.render([['Novo jogo','New Game'],['Sair','Exit']],false).blob.text();
  assert.equal(out,'Key,Id,Portuguese (Brazil) (pt-BR),'+(exists?'English (en-US)':'"English (en)"')+'\r\na,1,Novo jogo,"New Game"\r\nb,2,Sair,'+(exists?'Leave':'"Exit"')+'\r\n');
 }
});
