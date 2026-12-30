'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const turbo=require('../public/turbo.js'),core=require('../public/engine.js');
let simultaneous=0,peak=0,requests=0,remoteRequests=0,reads=0;const store=new Map();
const context={navigator:{hardwareConcurrency:8,deviceMemory:8},URL,location:{href:'http://localhost/'},window:{},crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},AbortSignal,TextDecoderStream,Response,Map,Set,Promise,Date,Uint8Array,GuardatextoCore:core,GuardatextoTurbo:turbo,
  setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>5000)t.unref();return t;},clearTimeout,
  fetch:async(url,opts)=>{if(url==='/models/registry.json')return {json:async()=>({en:{model:{url:'/model',hash:'0'.repeat(64)}}})};if(url==='/api/translate-stream'){remoteRequests++;const req=JSON.parse(opts.body);return new Response(req.texts.map((t,index)=>JSON.stringify({type:'result',index,result:{text:'Traduzido '+t,service:'Teste online'}})).join('\n')+'\n');}return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};},
  NexoDB:{readMemory:async keys=>{reads++;return new Map(keys.filter(k=>store.has(k)).map(k=>[k,store.get(k)]));},writeMemory:async rows=>{for(const [k,v] of rows)store.set(k,v);}},
  Worker:class{postMessage({id,args}){requests++;simultaneous++;peak=Math.max(peak,simultaneous);setTimeout(()=>{simultaneous--;this.onmessage({data:{id,result:args[1].map(t=>'Traduzido '+t)}});},15);}terminate(){}}
};
vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../public/translator.js'),'utf8')+'\nthis.engine=TranslatorEngine;',context);
(async()=>{const texts=Array.from({length:144},(_,i)=>'Hello traveler number '+i+' today.');let previous=0;
 const first=await context.engine.translate(texts,'en',(done,total)=>{assert.ok(done>=previous);assert.equal(total,144);previous=done;});assert.equal(first.size,144);assert.equal(peak,4);assert.equal(remoteRequests,0);assert.equal(previous,144);
 const before=requests,readBefore=reads;const second=await context.engine.translate(texts,'en',()=>{});assert.deepEqual([...second],[...first]);assert.equal(requests,before);assert.equal(reads,readBefore);
 const shared=Array.from({length:64},(_,i)=>'Concurrent new sentence '+i); const countBefore=requests;
 const [a,b]=await Promise.all([context.engine.translate(shared,'en',()=>{}),context.engine.translate(shared,'en',()=>{})]);assert.equal(a.size,64);assert.deepEqual([...a],[...b]);assert.equal(requests-countBefore,4,'shared text must only be inferred once');
 const online=await context.engine.translate(['Some words for fallback.'],'nl',()=>{});assert.equal(online.size,1);assert.equal(remoteRequests,1);
 console.log('Parallel workers, cache fast path, progress and online fallback passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
