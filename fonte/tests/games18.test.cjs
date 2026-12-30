'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../public');
function worker(){
 const ctx=vm.createContext({Uint8Array,DataView,Map,Set,TextEncoder,TextDecoder,Blob,console});
 ctx.self=ctx;ctx.importScripts=(...names)=>names.forEach(f=>vm.runInContext(fs.readFileSync(path.join(src,f),'utf8'),ctx));
 ctx.importScripts('plan-worker.js');return ctx;
}
const buf=(...chunks)=>Buffer.concat(chunks.map(x=>Buffer.isBuffer(x)?x:typeof x==='number'?Buffer.from([x]):Buffer.from(x)));
const le=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
const q=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
const string=t=>buf(le(Buffer.byteLength(t)+1),t,0);
const cmd=(op,...strings)=>buf(1,le(op),0,strings.length,...strings.map(string),0);
const list=t=>buf(le(4),cmd(101,t),cmd(102,'Yes','No'),cmd(103,'Never touch this comment'),cmd(0));
const mps=(t,encoding=85)=>buf(Buffer.alloc(10),'WOLFM',0,le(encoding),le(100),102,string('Original Map'),le(3),le(2),le(2),le(1),Buffer.alloc(48),111,le(12345),le(8),string('Event name'),le(1),le(0),le(1),le(0),121,le(0),string('Sprite.png'),Buffer.alloc(41+6),le(0),list(t),le(3),0,0,0,122,112,102);
const dat=t=>buf(0,87,0,0,79,76,85,70,67,0,194,le(1),142,Buffer.alloc(15),string('Internal name'),list(t),string(''),string('Memo'),143,le(0),le(0),le(0),le(0),le(0),144,le(1),...Array(100).fill(string('')),145,string(''),146,string('Return'),le(1),146,143);
function wolf(t){
 const map=mps(t),title=buf(3,0,0,0,'MAP0001.MPS',0,'Map0001.mps',0);
 const h=buf('DX',8,0,le(28+144+32),q(64),q(64+map.length),q(28),q(172),le(65001),le(3),Buffer.alloc(16));
 const file=buf(q(0),q(32),Buffer.alloc(24),q(0),q(map.length),Buffer.alloc(16,255));
 return buf(h,map,title,q(0),q(16),Buffer.alloc(56),file,q(0),Buffer.alloc(8,255),q(1),q(72));
}
function unity(v,t,tree=0){
 const full=v===22,header=Buffer.alloc(full?48:20),data=512;
 const aligned=a=>buf(a,Buffer.alloc((4-a.length%4)%4));
 const txt=a=>aligned(buf(le(Buffer.byteLength(a)),a));
 const obj=buf(txt('Dialogs'),txt(JSON.stringify({id:'Never translate',text:t})));
 const typ=id=>buf(le(id),0,255,255,Buffer.alloc(16),tree?Buffer.alloc(v>=21?12:8):[]);
 const metadata=buf(aligned(buf('2021.3.0f1',0,le(19),tree,le(2),typ(49),typ(28),le(2))),
 q(777),full?q(0):le(0),le(8),le(1),q(999),full?q(8):le(8),le(obj.length),le(0),Buffer.alloc(v>=20?13:9));
 const b=buf(header,metadata,Buffer.alloc(data-header.length-metadata.length),'binary00',obj);
 b.writeUInt32BE(v,8);b.writeUInt32BE(metadata.length,full?20:0);
 if(full){b.writeBigUInt64BE(BigInt(b.length),24);b.writeBigUInt64BE(BigInt(data),32)}else{b.writeUInt32BE(b.length,4);b.writeUInt32BE(data,12)}
 return b;
}
const message='Open the door. \\V[1]';
const fixtures={'Map001.mps':mps(message),'CommonEvent.dat':dat(message),'Data.wolf':wolf(message),'resources.assets':unity(22,'Open the door.',1),'Menu.prefab':buf('%YAML 1.1\n--- !u!114 &1\nMonoBehaviour:\n  m_Name: Internal\n  m_text: "Open the door."\n'),'Locales.csv':buf('Key,Id,English (en),Portuguese (Brazil) (pt-BR)\r\nM1,123,Open the door.,\r\nM2,124,Close the door.,Já existe\r\n')};
async function read(name,bytes){
 const w=worker(),file=new Blob([bytes]);file.name=name;
 const x=await w.open({file,settings:{mode:'local',lang:'en',tokens:[],accent:'keep'}});
 return {texts:[...x.texts],write:async fn=>Buffer.from(await w.render([...x.texts].map(t=>[t,fn(t)]),false).blob.arrayBuffer())};
}
for(const [name,b] of Object.entries(fixtures))test('read, translate, reopen '+name,async()=>{
 const x=await read(name,b);assert(x.texts.includes('Open the door.'),x.texts.join(' / '));assert(!x.texts.some(t=>/Internal|Never|Sprite|Close|Original|Event/.test(t)));
 const out=await x.write(t=>t==='Open the door.'?'A porta está aberta.':t==='Yes'?'Sim':'Não');
 assert(out.includes('A porta está aberta.'));
 if(name.endsWith('csv')){assert.equal(out.toString(),'Key,Id,English (en),Portuguese (Brazil) (pt-BR)\r\nM1,123,Open the door.,"A porta está aberta."\r\nM2,124,Close the door.,Já existe\r\n');return}
 assert.deepEqual(await x.write(t=>t),b);
 const again=await read(name,out);assert(again.texts.includes('A porta está aberta.'),again.texts.join(','));
 if(name.endsWith('mps')||name.endsWith('dat'))assert(out.includes('A porta está aberta. \\V[1]')&&out.includes('Never touch this comment'));
 if(name.endsWith('assets'))assert(out.subarray(512,520).equals(Buffer.from('binary00')));
});
test('Unity serialized file versions',async()=>{
 for(const v of [17,18,19,20,21,22])for(const tree of [0,1]){
  const x=await read('sharedassets0.assets',unity(v,'Press any key',tree));
  const y=await read('sharedassets0.assets',await x.write(t=>'Pressione qualquer tecla'));assert.deepEqual(y.texts,['Pressione qualquer tecla']);
 }
});
test('WOLF legacy and invalid inputs',async()=>{
 const x=await read('test.mps',mps('Continue',0));assert((await x.write(t=>'Confirmação')).includes('Confirmacao'));
 for(const [name,b] of Object.entries(fixtures).slice(0,4))await assert.rejects(()=>read(name,b.slice(0,-1)));
 const enc=Buffer.from(fixtures['Data.wolf']);enc.writeUInt32LE(0,44);await assert.rejects(()=>read('Data.wolf',enc));
});
test('Unity CSV adds new locale with quoting',async()=>{
 const x=await read('table.csv',buf('Key,Id,English (en)\nX,2,"Hey, friend"\n'));
 assert.equal((await x.write(t=>'Oi, amigo')).toString(),'Key,Id,English (en),"Portuguese (Brazil) (pt-BR)"\nX,2,"Hey, friend","Oi, amigo"\n');
});
if(process.env.SAMPLE_DIR){fs.mkdirSync(process.env.SAMPLE_DIR,{recursive:true});for(const [name,b] of Object.entries(fixtures))fs.writeFileSync(path.join(process.env.SAMPLE_DIR,name),b)}
test('DXA LZ with overlapping back-reference and open index',async()=>{
 const raw=wolf(message),end=Number(raw.readBigUInt64LE(16)),map=raw.subarray(64,end);
 const key=253;
 const payload=buf(0,key,40,0,...map.subarray(10).flatMap?.(x=>x===key?[key,key]:[x])||Array.from(map.subarray(10)).flatMap(x=>x===key?[key,key]:[x]));
 const block=buf(le(map.length),le(payload.length+9),key,payload);
 const packed=buf(raw.subarray(0,64),block,raw.subarray(end));
 packed.writeBigUInt64LE(BigInt(64+block.length),16);
 packed.writeBigUInt64LE(BigInt(block.length),64+block.length+28+72+56);
 const x=await read('Game.wolf',packed);
 assert.deepEqual(await x.write(t=>t),packed);
 const out=await x.write(t=>t==='Open the door.'?'Abra a porta.':t);
 assert((await read('Game.wolf',out)).texts.includes('Abra a porta.'));
});
