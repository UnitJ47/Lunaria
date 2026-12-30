'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const turbo=require('../public/turbo.js'),core=require('../public/engine.js');
let j={done:100};Object.assign(j,turbo.nextRetry(j,0));assert.equal(j.stagnant,0);
for(let i=1;i<=3;i++){Object.assign(j,turbo.nextRetry(j,0));assert.equal(j.stagnant,i);assert.equal(j.status,i===3?'error':'wait');}
j.done=101;Object.assign(j,turbo.nextRetry(j,0));assert.equal(j.stagnant,0);assert.equal(j.status,'wait');
let received=[],remote=0,reads=0;
const context={navigator:{hardwareConcurrency:4,deviceMemory:4},URL,location:{href:'http://localhost/'},window:{},crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},AbortSignal,TextDecoderStream,Response,Map,Set,Promise,Date,Uint8Array,GuardatextoCore:core,GuardatextoTurbo:turbo,setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>5000)t.unref();return t;},clearTimeout,
fetch:async(url,opts)=>{if(url==='/models/registry.json')return {json:async()=>({en:{model:{url:'/model',hash:'0'.repeat(64)}}})};if(url==='/api/translate-stream'){remote++;return new Response('');}return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};},NexoDB:{readMemory:async keys=>{reads+=keys.length;return new Map();},writeMemory:async()=>{}},Worker:class{postMessage({id,args}){received.push(...args[1]);setTimeout(()=>this.onmessage({data:{id,result:args[1].map(t=>t==='Broken phrase'?'':`Teste ${t}`)}}),1);}terminate(){}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('public/translator.js','utf8')+'\nthis.engine=TranslatorEngine;',context);
(async()=>{const seed=new Map([['Saved phrase','Frase salva']]);let error;try{await context.engine.translate(['Saved phrase','New phrase','Broken phrase'],'en',()=>{},{seed});}catch(e){error=e;}assert.ok(error.retry);assert.equal(error.partial.size,2);assert.equal(error.partial.get('Saved phrase'),'Frase salva');assert.match(error.message,/Resposta vazia/);assert.equal(reads,2);assert.ok(!received.includes('Saved phrase'));assert.equal(remote,1);console.log('Bounded retries, seed checkpoint, failure diagnostics and protected local work passed.');})().catch(e=>{console.error(e);process.exitCode=1;});
