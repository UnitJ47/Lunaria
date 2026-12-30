'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const turbo=require('../public/turbo.js'),core=require('../public/engine.js');
let fast=0,slow=0,local=0,fail=false;const memory=new Map();
const context={navigator:{hardwareConcurrency:8,deviceMemory:8},URL,location:{href:'http://localhost/'},window:{},crypto:{subtle:{digest:async()=>new Uint8Array(32).buffer}},AbortSignal,TextDecoderStream,Response,Map,Set,Promise,Date,Uint8Array,GuardatextoCore:core,GuardatextoTurbo:turbo,
setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);if(ms>5000)t.unref();return t;},clearTimeout,
fetch:async(url,opts)=>{if(url==='/models/registry.json')return {json:async()=>({en:{model:{url:'/model',hash:'0'.repeat(64)}}})};if(url==='/api/translate-stream'){const req=JSON.parse(opts.body);req.fast?fast++:slow++;return new Response(req.texts.map((t,index)=>JSON.stringify({type:'result',index,result:fail?{error:'limite simulado'}:{text:'Teste '+t,service:'Online'}})).join('\n')+'\n');}return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};},
NexoDB:{readMemory:async keys=>new Map(keys.filter(k=>memory.has(k)).map(k=>[k,memory.get(k)])),writeMemory:async rows=>{for(const [k,v] of rows)memory.set(k,v);}},Worker:class{postMessage({id,args}){local++;setTimeout(()=>this.onmessage({data:{id,result:args[1].map(t=>'Teste '+t)}}),1);}terminate(){}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('public/translator.js','utf8')+'\nthis.engine=TranslatorEngine;',context);
(async()=>{
 const lines=['Traveler from afar','New Game'];
 const old=await context.engine.translate(lines,'en',()=>{},{turbo:true});
 const n=fast; assert.equal(old.get('New Game'),'Novo jogo');
 const cached=await context.engine.translate(lines,'en',()=>{},{turbo:true});assert.equal(fast,n);
 const fresh=await context.engine.translate(lines,'en',()=>{},{turbo:true,fresh:true});
 assert.equal(fresh.get('New Game'),'Teste New Game');assert.ok(fast>n);
 const after=fast;const original=await context.engine.translate(lines,'en',()=>{},{turbo:true});
 assert.equal(original.get('New Game'),'Novo jogo');assert.equal(fast,after);
 const seed=new Map([['Traveler from afar','Viajante']]);
 const retry=await context.engine.translate(lines,'en',()=>{},{turbo:true,fresh:true,seed});
 assert.equal(retry.get('Traveler from afar'),'Viajante');
 console.log('PASS: restart bypasses RAM, stored translation, dictionary; original cache preserved; new checkpoint retained.');
})().catch(e=>{console.error(e);process.exitCode=1;});
