'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const ctx={Blob,TextDecoder,TextEncoder,Uint8Array,ArrayBuffer,console,Map,Set,DataView,URL};
ctx.self=ctx;ctx.window=ctx;vm.createContext(ctx);
ctx.importScripts=(...paths)=>paths.forEach(p=>vm.runInContext(fs.readFileSync('public/'+p,'utf8'),ctx,{filename:p}));
vm.runInContext(fs.readFileSync('public/plan-worker.js','utf8'),ctx);
async function send(data){return new Promise((resolve,reject)=>{ctx.postMessage=m=>m.error?reject(Error(m.error)):resolve(m.result);ctx.onmessage({data});});}
async function run(name,source,mode,translate,partial=false,overrides={}){
 const file=new Blob([source]);file.name=name;
 const {texts}=await send({op:'open',file,settings:{accent:mode,lang:'auto',tokens:['MÉTODO_FIXO'],jsmode:'safe',...overrides}});

 const out=await send({op:'render',translations:texts.flatMap(t=>{const v=translate(t);return v===undefined?[]:[[t,v]]}),partial});
 return out.blob.text();
}
(async()=>{
 const source='D_TEXT Olá, você está aqui! \\V[1] MÉTODO_FIXO\r\n';
 assert.equal(await run('a.txt',source,'remove',t=>t),'D_TEXT Ola, voce esta aqui! \\V[1] MÉTODO_FIXO\r\n');
 assert.equal(await run('a.txt',source,'keep',t=>t),source);
 assert.equal(await run('a.txt',source,'remove',()=>undefined,true),source);
 const json=JSON.stringify({text:'Olá, você está aqui!',key:'MÉTODO_FIXO'});
 const val=JSON.parse(await run('a.json',json,'remove',t=>t));
 assert.equal(val.text,'Ola, voce esta aqui!');assert.equal(val.key,'MÉTODO_FIXO');
 assert.equal(await run('a.txt','Welcome traveler!','remove',()=> 'Olá, viajante!'),'Ola, viajante!');
 const accents=require('../public/accents.js');
 assert.equal(accents.withoutAccents('áàâãä ÁÀÂÃÄ éèêë ÉÈÊË íìîï ÍÌÎÏ óòôõö ÓÒÔÕÖ úùûü ÚÙÛÜ çÇ'), 'aaaaa AAAAA eeee EEEE iiii IIII ooooo OOOOO uuuu UUUU cC');
 assert.equal(accents.withoutAccents('a\u0301 e\u0302 o\u0303 c\u0327 A\u0300'), 'a e o c A');
 assert.equal(accents.withoutAccents('日本語 が é — ~ ^ `'), '日本語 が e — ~ ^ `');
 assert.equal(await run('a.txt','Olá, coração!\r\n日本語','remove',t=>t,false,{lang:'ja'}),'Ola, coracao!\r\n日本語');
 const escaped='{"descrição":"Voc\\u00ea, a\\u0301gua e cora\\u00e7\\u00e3o","path":"Árvore.png","command":"\\u00c1Ç","value":123}';
 const parsed=JSON.parse(await run('a.json',escaped,'remove',t=>t,false,{mode:'accents',lang:'ja'}));
 assert.deepEqual(parsed,{'descrição':'Voce, agua e coracao',path:'Árvore.png',command:'ÁÇ',value:123});
 assert.equal(await run('a.txt','D_TEXT Você \\V[1] MÉTODO_FIXO\n','remove',t=>t,false,{mode:'accents',lang:'ja'}),'D_TEXT Voce \\V[1] MÉTODO_FIXO\n');
 assert.equal(await run('a.ini','title=Água e coração\n','remove',t=>t,false,{mode:'accents'}),'title=Agua e coracao\n');
 assert.equal(await run('a.js','this.drawText("Água e coração", x, y);','remove',t=>t,false,{mode:'accents'}),'this.drawText("Agua e coracao", x, y);');
 console.log('PASS: actual plan worker TXT/JSON, same-text return, fresh output normalization, protected literal, partial unchanged');
})().catch(e=>{console.error(e);process.exitCode=1});
