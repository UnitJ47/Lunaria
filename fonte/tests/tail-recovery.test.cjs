'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const turbo=require('../public/turbo.js'),core=require('../public/engine.js'),json=require('../public/json-support.js');
let requests=0,remoteRequests=0,tailCalls=0,onlineFail=true;const store=new Map();
const context={navigator:{hardwareConcurrency:8,deviceMemory:8},URL,location:{href:'http://localhost/'},window:{},crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},AbortSignal,TextDecoderStream,Response,Map,Set,Promise,Date,Uint8Array,GuardatextoCore:core,GuardatextoTurbo:turbo,
setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>5000)t.unref();return t;},clearTimeout,
fetch:async(url,opts)=>{if(url==='/models/registry.json')return {json:async()=>({en:{model:{url:'/model',hash:'0'.repeat(64)}}})};if(url==='/api/translate-stream'){remoteRequests++;const {texts}=JSON.parse(opts.body);return new Response(texts.map((t,index)=>JSON.stringify({type:'result',index,result:onlineFail&&t.startsWith('Fail')?{error:'Simulated provider failure'}:{text:'Teste '+t,service:'Teste online'}})).join('\n')+'\n');}return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};},
NexoDB:{readMemory:async keys=>new Map(keys.filter(k=>store.has(k)).map(k=>[k,store.get(k)])),writeMemory:async rows=>{for(const [k,v] of rows)store.set(k,v);}},
Worker:class{postMessage({id,args}){requests++;const result=args[1].map(t=>{if(t==='Last phrase'&&++tailCalls===1)return '';return 'Teste '+t;});setTimeout(()=>this.onmessage({data:{id,result}}),1);}terminate(){}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('public/translator.js','utf8')+'\nthis.engine=TranslatorEngine;',context);
(async()=>{
 const lines=Array.from({length:999},(_,i)=>'Traveler phrase number '+i);lines.push('Last phrase');let n=0;
 const first=await context.engine.translate(lines,'en',(done,total)=>{assert.ok(done>=n);n=done;assert.equal(total,1000);});assert.equal(first.size,1000);assert.equal(n,1000);assert.ok(tailCalls>=2);assert.equal(remoteRequests,0);
 // Simulate a failure of the first remote batch and success of every later batch.
 const online=Array.from({length:48},(_,i)=>'Fail phrase '+i).concat(Array.from({length:60},(_,i)=>'Good phrase '+i));let error;
 try{await context.engine.translate(online,'nl',()=>{});}catch(e){error=e;}
 assert.equal(error.partial.size,60);assert.equal(error.retry,true);onlineFail=false;
 const restored=await context.engine.translate(online,'nl',()=>{},{seed:error.partial,recovery:true});assert.equal(restored.size,108);
 // Persistent failures stop after bounded automatic recovery.
 let job={kind:'text',done:999};for(let i=0;i<12;i++)Object.assign(job,turbo.nextRetry(job,0));assert.equal(job.status,'error');assert.equal(job.bestDone,999);
 const txt='D_TEXT Day\r\n<SG説明: String Pants (Blue)>\r\nHello traveler.\\v[2]\r\n';const p=core.getPlan(txt,true,'en');const result=await context.engine.translate(p.candidates,'en',()=>{});const translated=p.candidates.map(t=>result.get(t));const out=core.reassemble(p,translated);assert.ok(core.audit(p,out,true,translated).ok);assert.ok(out.startsWith('D_TEXT Dia\r\n<SG説明: String Pants (Blue)>'));
 const input='{"key":"Hello traveler.\\\\v[2]", "n":2, "flag":false}';const jp=json.makePlan(input,core,turbo,420,'en',[]);const jr=await context.engine.translate(jp.candidates,'en',()=>{});const jo=json.reassemble(jp,jr);assert.ok(json.audit(jp,jo).ok);assert.equal(JSON.parse(jo).n,2);assert.ok(JSON.parse(jo).key.endsWith('\\v[2]'));
 console.log('1000/1000 recovery, failed first remote batch, resume, TXT/JSON structures passed; simulated only.');
})().catch(e=>{console.error(e);process.exitCode=1;});
