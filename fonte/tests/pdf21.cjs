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
global.TranslatorEngine=eval(fs.readFileSync(path.join(base,'public/translator.js'),'utf8')+'\nTranslatorEngine');
require('../public/web-docs.js');
(async()=>{
const lib=await import('../public/pdfjs/pdf.min.mjs');
lib.GlobalWorkerOptions.workerSrc=path.join(base,'public/pdfjs/pdf.worker.min.mjs');
global.Reader15={async openPDF(f){
 const d=await lib.getDocument({data:new Uint8Array(await f.arrayBuffer()),standardFontDataUrl:path.join(base,'public/pdfjs/standard_fonts/')+'/'}).promise;
 return {numPages:d.numPages,layout:async(i,s)=>WebDocs.layout(await d.getPage(i+1),lib,s),close:()=>d.destroy(),release:async i=>(await d.getPage(i+1)).cleanup()}
}};
const job={file:new File([fs.readFileSync('in.pdf')],'book.pdf'),settings:{fastPDF:true,doclang:'en',mode:'local',tokens:[],accent:'keep'}};
const t=performance.now();
const result=await WebDocs.translateFile(job,()=>{},()=>false,null,null,x=>x);
console.log(job.done,job.metrics,performance.now()-t);
fs.writeFileSync('out.pdf',new Uint8Array(await result.blob.arrayBuffer()));
})().finally(()=>fs.unlinkSync(temp)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
