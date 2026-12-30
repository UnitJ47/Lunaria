const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function runtime(){
 const seen=new Set(),hits={local:0,native:0,online:0};let dup=false;
 const result=(route,t)=>{if(seen.has(t))dup=true;seen.add(t);hits[route]++;return 'Traduzido '+t};
 const c=vm.createContext({URL,location:{href:'http://localhost/'},AbortController,AbortSignal,Response,TextDecoderStream,crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},
   navigator:{deviceMemory:4,hardwareConcurrency:4},setTimeout:(fn,ms)=>{let t=setTimeout(fn,ms);if(ms>4000)t.unref();return t},clearTimeout,
   GuardatextoCore:require('../public/engine.js'),GuardatextoTurbo:require('../public/turbo.js'),NexoDB:{readMemory:async()=>new Map(),writeMemory:async()=>{}},
   window:{Translator:{availability:async()=>'available',create:async()=>({destroy(){},async translate(t){return result('native',t)}})}},
   Worker:class{postMessage({id,args}){setTimeout(()=>this.onmessage({data:{id,result:args[1].map(t=>result('local',t))}}),6)}terminate(){}},
   fetch:async(u,o)=>{
     if(u==='/models/registry.json')return {json:async()=>({en:{model:{url:'/m',hash:'0'.repeat(64)}}})};
     if(u==='/api/translate-stream'){
       const a=JSON.parse(o.body).texts;
       return new Response(a.map((t,index)=>JSON.stringify({type:'result',index,result:{text:result('online',t)}})).join('\n')+'\n');
     }
     return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
   }});
 vm.runInContext(fs.readFileSync('public/translator.js','utf8')+'\nthis.api=TranslatorEngine;',c);
 return {api:c.api,hits,dups:()=>dup};
}
test('independent local, browser, online batches with no duplicate work',async()=>{
 const run=runtime(),a=Array.from({length:2000},(_,n)=>'Look for the sign with '+n+' symbols.');
 const out=await run.api.translate(a,'en',()=>{},{turbo:true,accelerate:true});
 assert.equal(out.size,a.length);assert.deepEqual([...out.keys()],a);assert(!run.dups());for(const x of Object.values(run.hits))assert(x>0);
});
test('numbered labels exclude quantities and honor glossary',async()=>{
 const run=runtime(),a=['Chapter 1','Chapter 2','Chapter 3','Day 02','Day 04','You have 2 coins','You have 4 coins','Chapter 2.5','Chapter 2.6','Day 2 of 4'];
 const out=await run.api.translate(a,'en',()=>{},{turbo:true,accelerate:true,offline:true,glossary:[['Chapter 2','Capítulo dois']]});
 assert.equal(run.hits.online,0);assert.equal(run.hits.local,7);
 for(const t of a)assert.equal(out.get(t),t==='Chapter 2'?'Capítulo dois':'Traduzido '+t);
});
