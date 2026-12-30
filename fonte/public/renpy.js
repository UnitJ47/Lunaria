'use strict';
globalThis.RenSave=(()=>{
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
async function crc32(blob){let c=0xffffffff;const chunk=2*1024*1024;for(let start=0;start<blob.size;start+=chunk){const bytes=new Uint8Array(await blob.slice(start,start+chunk).arrayBuffer());for(let i=0;i<bytes.length;i++)c=(c>>>8)^crcTable[(c^bytes[i])&255];}return (c^0xffffffff)>>>0;}
async function makeZip(items){
 if(items.reduce((n,x)=>n+x.blob.size+1024,0)>=0xffffffff)throw Error('O lote supera 4 GB. Baixe os arquivos individualmente.');
 const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;
 const u16=(v)=>[v&255,(v>>>8)&255],u32=(v)=>[v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255];
 for(const item of items){const name=enc.encode(item.name),data=item.blob,crc=await crc32(data);
  const local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.size),...u32(data.size),...u16(name.length),...u16(0),...name]);
  locals.push(local,data);
  const central=new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.size),...u32(data.size),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...name]);
  centrals.push(central);offset+=local.length+data.size;
 }
 const centralSize=centrals.reduce((n,x)=>n+x.length,0),end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(items.length),...u16(items.length),...u32(centralSize),...u32(offset),...u16(0)]);
 return new Blob([...locals,...centrals,end],{type:'application/zip'});
}
const enc=new TextEncoder(),utf=new TextDecoder('utf8',{fatal:true}),MAX=64*1024*1024;
const check=(ok,msg='Save Ren’Py incompleto ou incompatível.')=>{if(!ok)throw Error(msg)};
async function unzip(b){
 const d=new DataView(b.buffer,b.byteOffset,b.length),u=i=>d.getUint32(i,true),s=i=>d.getUint16(i,true);
 let e=b.length-22;
 while(e>=Math.max(0,b.length-65557)&&(u(e)!==0x06054b50||e+22+s(e+20)!==b.length))e--;
 check(e>=0&&u(e)===0x06054b50&&!u(e+4)&&s(e+10)<=128);
 const files=new Map();let p=u(e+16),total=0;
 for(let j=0;j<s(e+10);j++){
  check(u(p)===0x02014b50&&!(s(p+8)&1));
  const name=utf.decode(b.subarray(p+46,p+46+s(p+28))),n=u(p+24),len=u(p+20),a=u(p+42),start=a+30+s(a+26)+s(a+28);
  check(name&&!files.has(name)&&!/[\\/\0]/.test(name)&&u(a)===0x04034b50&&start+len<=u(e+16)&&[0,8].includes(s(p+10)));
  total+=n;check(total<=MAX,'Save acima de 64 MiB descompactado.');
  let data=b.slice(start,start+len);
  if(s(p+10)===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   data=new Uint8Array(n);let k=0;
   for(;;){const {done,value}=await reader.read();if(done)break;check(k+value.length<=n);data.set(value,k);k+=value.length}
   check(k===n)
  }
  check(data.length===n&&await crc32(new Blob([data]))===u(p+16),'Falha na verificação CRC do save.');
  files.set(name,data);p+=46+s(p+28)+s(p+30)+s(p+32);
 }
 check(files.has('log'),'O pacote não contém o log de um save Ren’Py.');return files
}
// Interpret only the shape of the pickle. Never import globals or invoke constructors.
function inspect(b){
 const d=new DataView(b.buffer,b.byteOffset,b.length),stack=[],memo=new Map(),mark=Symbol(),frames=[];
 let i=0,stop=false,count=0,end=0;
 function take(n){let j=i;i+=n;check(n>=0&&i<=b.length&&(!end||i<=end));return j}
 const byte=()=>b[take(1)],int=()=>d.getUint32(take(4),true),wide=()=>Number(d.getBigUint64(take(8),true));
 function bytes(n){return b.subarray(take(n),i)}
 function line(){const n=b.indexOf(10,i);check(n>=0);let v=utf.decode(bytes(n-i));take(1);return v}
 function pop(){check(stack.length);return stack.pop()}
 function group(){const k=stack.lastIndexOf(mark);check(k>=0);let a=stack.splice(k);return a.slice(1)}
 function put(o,a){check(o&&o!==mark&&a.length%2===0);o.keys??=new Map();for(let k=0;k<a.length;k+=2){const v=a[k].v;if(typeof v==='string'||Number.isSafeInteger(v))o.keys.set(v,a[k+1])}}
 function append(o,a){o.list??=[];for(const v of a)o.list.push(v)}
 while(i<b.length&&!stop){
  check(++count<=2000000,'Log muito grande para análise segura.');
  if(i===end)end=0;
  const start=i,op=byte();let obj={},v;
  switch(op){
   case 128:check(byte()<=5);continue;
   case 149:{check(!end);const n=wide();end=i+n;check(end<=b.length);frames.push(start);continue}
   case 46:stop=true;continue;
   case 40:stack.push(mark);continue;
   case 48:pop();continue;
   case 49:group();continue;
   case 50:case 104:case 106:case 103:{
    obj=op===50?stack.at(-1):memo.get(op===104?byte():op===106?int():Number(line()));check(obj&&obj!==mark);obj.shared=true;break}
   case 148:case 113:case 114:case 112:memo.set(op===148?memo.size:op===113?byte():op===114?int():Number(line()),stack.at(-1));continue;
   case 88:case 140:case 141:case 85:case 84:{
    const raw=bytes(op===140||op===85?byte():op===141?wide():int());
    try{v=utf.decode(raw)}catch{}break}
   case 66:case 67:case 142:case 150:take(op===67?byte():op===66?int():wide());break;
   case 75:v=byte();break;
   case 77:v=d.getUint16(take(2),true);break;
   case 74:v=d.getInt32(take(4),true);break;
   case 71:v=d.getFloat64(take(8));break;
   case 136:case 137:v=op===136;break;
   case 138:case 139:{const a=bytes(op===138?byte():int());if(a.length<=7){let n=a.at(-1)&128?-1:0;for(let k=a.length-1;k>=0;k--)n=n*256+a[k];if(Number.isSafeInteger(n))v=n}break}
   case 73:case 70:case 76:{let t=line();v=t==='01'?true:t==='00'?false:Number(t.replace(/L$/,''));break}
   case 78:case 125:case 93:case 41:case 143:break;
   case 99:line();line();break;
   case 130:take(1);break;
   case 131:take(2);break;
   case 132:take(4);break;
   case 147:case 82:case 129:pop();pop();break;
   case 146:pop();pop();pop();break;
   case 98:case 81:pop();if(op===98)continue;break;
   case 80:case 83:case 86:line();break;
   case 100:put(obj,group());break;
   case 115:{let val=pop(),key=pop();put(stack.at(-1),[key,val]);continue}
   case 117:{let a=group();put(stack.at(-1),a);continue}
   case 97:{let a=pop();append(stack.at(-1),[a]);continue}
   case 101:{let a=group();append(stack.at(-1),a);continue}
   case 144:group();continue;
   case 145:case 111:group();break;
   case 105:line();line();group();break;
   case 108:case 116:obj.list=group();break;
   case 133:case 134:case 135:obj.list=stack.splice(-(op-132));break;
   default:throw Error('Operação de serialização incompatível em '+start);
  }
  if(v!==undefined)Object.assign(obj,{v,start,end:i,op});
  stack.push(obj)
 }
 check(stop&&stack.length===1&&(!end||i===end));
 const root=stack[0].list?.[0]||stack[0],slots=new Map(),data=Object.create(null),visited=new Set();
 function walk(x,path,depth){
  if(!x||depth>10||path.length>512||visited.has(x)||x.shared)return;
  visited.add(x);
  if(x.v!==undefined&&![84,85].includes(x.op)&&!(typeof x.v==='number'&&!Number.isFinite(x.v))){
   check(slots.size<80000&&!slots.has(path));slots.set(path,x);data[path]=x.v
  }
  for(const [k,y] of x.keys||[])walk(y,path+'['+JSON.stringify(k)+']',depth+1);
  x.list?.forEach((y,k)=>walk(y,path+'['+k+']',depth+1))
 }
 for(const [k,x] of root.keys||[])if(typeof k==='string'&&/^store\.(?!_)[\p{L}\d_.]+$/u.test(k))walk(x,k,0);
 check(slots.size,'Nenhuma variável simples e independente em store.*. O original foi preservado.');
 return {data,slots,frames}
}
function scalar(x,v){
 check(typeof x.v===typeof v,'Tipo de variável inválido.');
 if(typeof v==='boolean')return Uint8Array.of(v?136:137);
 if(typeof v==='string'){
  const t=enc.encode(v);check(t.length<=1048576);const a=new Uint8Array(t.length+5);a[0]=88;new DataView(a.buffer).setUint32(1,t.length,true);a.set(t,5);return a
 }
 check(Number.isFinite(v));const a=new Uint8Array(9),d=new DataView(a.buffer);
 if([71,70].includes(x.op)){a[0]=71;d.setFloat64(1,v);return a}
 check(Number.isSafeInteger(v),'Use um número inteiro seguro.');
 if(v>=-2147483648&&v<=2147483647){a[0]=74;d.setInt32(1,v,true);return a.slice(0,5)}
 a[0]=138;a[1]=7;let z=BigInt(v);for(let i=2;i<9;i++){a[i]=Number(z&255n);z>>=8n}return a
}
async function decode(raw){
 const files=await unzip(raw),log=files.get('log'),{slots,frames,data}=inspect(log);
 return {codec:'Ren’Py',data,signed:!!files.get('signatures')?.length,async encode(next){
  const edits=[];
  for(const [k,x] of slots)if(!Object.is(next[k],x.v))edits.push([x.start,x.end,scalar(x,next[k])]);
  if(!edits.length)return raw;
  // Frames are optional protocol 4/5 transport boundaries. Strip only parsed FRAME opcodes.
  for(const p of frames)edits.push([p,p+9,new Uint8Array()]);
  let pos=0;const parts=[];
  for(const [a,b,v] of edits.sort((x,y)=>x[0]-y[0])){check(a>=pos);parts.push(log.subarray(pos,a),v);pos=b}
  parts.push(log.subarray(pos));const updated=new Blob(parts);check(updated.size<=MAX);
  const blob=await makeZip(Array.from(files,([name,b])=>({name,blob:name==='log'?updated:new Blob([b])})));
  check(blob.size<=MAX);return new Uint8Array(await blob.arrayBuffer())
 }};
}
return {decode}
})();
