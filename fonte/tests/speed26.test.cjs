'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../public');
function worker(){
 const ctx=vm.createContext({Uint8Array,DataView,Map,Set,TextEncoder,TextDecoder,Blob,console});
 ctx.self=ctx;ctx.importScripts=(...names)=>names.forEach(f=>vm.runInContext(fs.readFileSync(path.join(src,f),'utf8'),ctx));
 ctx.importScripts('plan-worker.js');return ctx;
}
test('TXT com linhas repetidas mantém marcadores, comandos, linhas mistas e reuso do leitor',async()=>{
 const w=worker();
 for(const copies of [600,9000,1]){
  const text='--- 42\r\nOpen the door now.\r\\V[12]\n\r\n'.repeat(copies)+'Open the door now.';
  const file=new File([text],'map.txt'),settings={lang:'en',mode:'local',tokens:[],accent:'keep'};
  const {texts,fragments}=await w.open({file,settings});
  assert.equal(fragments,copies+1);
  assert.equal(texts.length,1);
  assert.throws(()=>w.render([[texts[0],'Nova\nlinha']],false));
  assert.equal(await w.render([],true).blob.text(),text);
  assert.equal(await w.render([[texts[0],'Abra a porta agora.']],false).blob.text(),text.replaceAll('Open the door now.','Abra a porta agora.'));
 }
});
