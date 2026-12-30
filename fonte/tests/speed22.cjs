const fs=require('fs'),path=require('path'),{Worker:Thread}=require('worker_threads');
const base=path.resolve(process.argv[2]||path.join(__dirname,'..')),mt=path.join(base,'public/mt'),models=path.join(base,'public/models');
const temp=path.join(mt,'bench-node-worker.cjs');fs.writeFileSync(temp,fs.readFileSync(path.join(mt,'translator-worker.js'),'utf8')+'\n'+fs.readFileSync(path.join(mt,'inference.js'),'utf8').replace(/^'use strict';\s*importScripts\('translator-worker.js'\);/,''));
global.window=global;global.DOMMatrix=class{};
global.GuardatextoCore=require('../public/engine.js');
global.GuardatextoTurbo=require('../public/turbo.js');
global.GuardatextoAccents=require('../public/accents.js');
global.location=new URL('http://localhost/');
global.fetch=async u=>new Response(fs.readFileSync(path.join(base,'public',new URL(u,location).pathname)));
global.NexoDB={readMemory:async()=>new Map(),writeMemory:async()=>true};
global.Worker=class{
 constructor(){this.w=new Thread(temp);this.w.on('message',data=>this.onmessage({data}));this.w.on('error',e=>this.onerror(e))}
 postMessage(d){this.w.postMessage(d)}
 terminate(){this.w.terminate()}
};
global.TranslatorEngine=eval(fs.readFileSync(process.env.ENGINE||path.join(base,'public/translator.js'),'utf8')+'\nTranslatorEngine');
(async()=>{
const texts=Array.from({length:12000},(_,i)=>'Please look for the missing key in room '+i+'.');
let reads=0;
NexoDB.readMemory=async keys=>{reads++;await new Promise(r=>setTimeout(r,4));return new Map(keys.map(k=>[k,'Procure a chave perdida.']))};
for(let i=0;i<4;i++){
 const t=performance.now();let out=await TranslatorEngine.translate(texts,'auto',()=>{},{offline:true});
 if(out.size!==texts.length)throw Error();console.log('cache',i,Math.round(performance.now()-t),reads)
}
for(let i=0;i<5;i++){
 const t=performance.now(),out=await TranslatorEngine.translate(texts.slice(i*40,i*40+40),'en',()=>{},{fresh:true,offline:true});
 console.log('model',out.size,Math.round(performance.now()-t))
}
})().finally(()=>fs.unlinkSync(temp)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
