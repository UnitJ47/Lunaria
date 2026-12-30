'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../public');
function worker(){
 const ctx=vm.createContext({Uint8Array,DataView,Map,Set,TextEncoder,TextDecoder,Blob,console});
 ctx.self=ctx;ctx.importScripts=(...names)=>names.forEach(f=>vm.runInContext(fs.readFileSync(path.join(src,f),'utf8'),ctx));
 ctx.importScripts('plan-worker.js');return ctx;
}
(async()=>{
for(const ext of ['txt','json']){
 const rows=Array.from({length:24000},(_,i)=>'Open the door number '+(i%160)+' now.');
 const file=new File([ext==='txt'?rows.join('\r\n'):JSON.stringify(rows.map((line,i)=>({id:i,line})))],'game.'+ext);
 const w=worker();for(let r=0;r<4;r++){
 const t=performance.now(),input=await w.open({file,settings:{lang:'en',mode:'local',tokens:[],accent:'keep'}}),p=performance.now();
 const out=await w.render(input.texts.map(x=>[x,x.replace('Open the door number','Abra a porta número').replace('now.','agora.')]),false);
 const took=performance.now()-t,expected=rows.map(x=>x.replace('Open the door number','Abra a porta número').replace('now.','agora.'));
 assert.equal(await out.blob.text(),ext==='txt'?expected.join('\r\n'):JSON.stringify(expected.map((line,i)=>({id:i,line}))));
 console.log(ext,r,Math.round(p-t),Math.round(took))
 }
}
})()
