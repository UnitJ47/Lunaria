'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync('public/'+f,'utf8');
function runtime(mode='net',speed='max',online=true){
 const state={calls:[],work:[],saved:0,reads:0,peak:0,active:0};
 const c=vm.createContext({URL,location:{href:'http://localhost/'},AbortController,AbortSignal,Response,TextDecoderStream,
    navigator:{onLine:online,hardwareConcurrency:10,deviceMemory:8},window:{},performance,document:{addEventListener(){},getElementById:k=>k==='pace16'?{value:speed}:null},
    GuardatextoCore:require('../public/engine.js'),GuardatextoTurbo:require('../public/turbo.js'),
    crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},
    setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>4000)t.unref();return t},clearTimeout,setInterval,clearInterval,
    NexoDB:{readMemory:async rows=>{state.reads+=rows.length;return new Map()},writeMemory:async rows=>{state.saved+=rows.length}},
    Worker:class{
      postMessage({id,args:[lang,texts]}) {
        state.work.push(...texts);state.peak=Math.max(state.peak,++state.active);
        setTimeout(()=>{state.active--;this.onmessage({data:{id,result:texts.map(t=>'Local '+t)}})},3)
      }
      terminate(){}
    },
    fetch:async (u,opts)=>{
      if(u==='/models/registry.json')return {json:async()=>Object.fromEntries(['en','pt'].map(k=>[k,{model:{url:'/model',hash:'0'.repeat(64)}}]))};
      if(u==='/api/capacity')return {ok:true,json:async()=>({googleMs:120000})};
      if(u==='/api/translate-stream'){
        const q=JSON.parse(opts.body);state.calls.push(q);
        if(mode==='limited')return new Response('',{status:429});
        if(mode==='slow')return new Promise((_,fail)=>opts.signal.addEventListener('abort',()=>fail(Error('aborted'))));
        return new Response(q.texts.map((t,index)=>JSON.stringify({type:'result',index,result:mode==='partial'&&index%2?{error:'retry'}:{text:'Online '+t,service:'Google'}})).join('\n')+'\n');
      }
      return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
    }
 });
 for(const f of ['power30.js','translator.js','voice30.js'])vm.runInContext(read(f),c);
 const run=(input,extra={})=>c.MosaicoEngine30.translate(input,'pt',()=>{},{target:'en',hybrid30:true,turbo:true,accelerate:true,...extra});
 return {state,c,run,power:c.MosaicoPower}
}
const inputs=Array.from({length:85},(_,i)=>'Casa número '+i);
test('explicit English request splits online and CPU once with original order',async()=>{
 const {run,state}=runtime();const v=await run(inputs);
 assert.deepEqual([...v.keys()],inputs);
 assert.equal(state.calls.length,1);
 const req=state.calls[0];assert.equal(req.sourceLanguage,'pt');assert.equal(req.targetLanguage,'en');
 assert.equal(req.texts.length,16);assert.equal(state.work.length,69);
 assert.equal(new Set([...req.texts,...state.work]).size,inputs.length);
});
test('only missing results of partial stream return to CPU',async()=>{
 const {run,state,power}=runtime('partial');
 const v=await run(inputs);assert.equal(v.size,85);assert.equal(power.state.recovered,8);
 assert.equal(state.work.length,77);
 for(const [i,t] of state.calls[0].texts.entries())assert.equal(v.get(t),(i%2?'Local ':'Online ')+t);
});
test('rate limit yields immediately, next file skips unavailable service',async()=>{
 const {run,power,state}=runtime('limited');
 const v=await run(inputs);assert.equal(v.size,85);assert.equal(power.state.recovered,16);
 await run(['Próximo arquivo.']);assert.equal(state.calls.length,1);assert.ok(power.state.limitedUntil>Date.now());
});
test('private mode, no connection and restored v29 job never submit a text',async()=>{
 for(const [extra,online] of [[{offline:true},true],[{},false],[{hybrid30:undefined},true]]){
  const {run,state}=runtime('net','max',online);assert.equal((await run(inputs,extra)).size,85);
  assert.equal(state.work.length,85);assert.equal(state.calls.length,0);
 }
});
test('slow stream is cancelled and CPU takes over without losing results',async()=>{
 const {run,state,power}=runtime('slow');
 assert.equal((await run(inputs)).size,85);assert.equal(state.work.length,85);assert.equal(power.state.active,0);
});
test('dictionary short circuit honors overrides without database queries',async()=>{
 const {run,state}=runtime();const terms=['Salvar alterações','Capítulo 0048','Mapa do mundo','Mochila','Fase 9'];
 const out=await run(terms,{glossary:[['Mochila','Satchel']],seed:new Map([['Fase 9','Level 9']])});
 assert.deepEqual([...out.values()],['Save Changes','Chapter 0048','World Map','Satchel','Level 9']);
 assert.equal(state.reads,0);assert.equal(state.calls.length,0);
});
test('PT-BR voice ranking filters other accents and duplicate URIs',()=>{
 const {c}=runtime(),api=c.MosaicoVoz30;
 const voices=['en-US','pt-PT','pt_BR','pt-BR'].map((lang,i)=>({lang,localService:i===2,name:'Voice '+i,voiceURI:'id'+i}));
 const subset=api.catalog({list:[]},[...voices,...voices]);
 assert.equal(subset.length,2);assert.equal(subset[0].id,'system:id3');assert.equal(api.filter(subset,'net').length,1);
 const u={pitch:1,rate:1};api.inflect(u,'Por quê?','dramatic',true);assert(u.pitch>1&&u.rate<1);
 const steady={pitch:1,rate:1};api.inflect(steady,'Por quê?','steady',true);assert.equal(steady.pitch,1);
});
test('low power mode bounds OCR and concurrent model execution',async()=>{
 const {run,power,state}=runtime('net','light');
 assert.equal(power.ocr(),1);await run(inputs,{offline:true});assert.ok(state.peak<=2);
 assert.equal(runtime().power.ocr(),3);
});
