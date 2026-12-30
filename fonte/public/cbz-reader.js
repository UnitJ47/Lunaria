/* Read CBZ pages lazily from the ZIP central directory; never write archive paths to disk. */
'use strict';
(function(root){
 const limits={pages:2000,entry:64*1024*1024,total:2*1024*1024*1024,central:32*1024*1024};
 const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',bmp:'image/bmp',avif:'image/avif',gif:'image/gif'};
 const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
 function crc(bytes){let v=0xffffffff;for(const b of bytes)v=(v>>>8)^crcTable[(v^b)&255];return (v^0xffffffff)>>>0;}
 const natural=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
 const view=async (file,start,end)=>new DataView(await file.slice(start,end).arrayBuffer());
 async function open(file,office=false){
  const start=Math.max(0,file.size-65557),tail=await view(file,start,file.size);let e=-1;
  for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){e=i;break;}
  if(e<0)throw Error('CBZ inválido: índice ZIP ausente.');
  const count=tail.getUint16(e+10,true),length=tail.getUint32(e+12,true),offset=tail.getUint32(e+16,true);
  if(tail.getUint16(e+4,true)||tail.getUint16(e+6,true)||tail.getUint16(e+8,true)!==count||count===65535||length===0xffffffff||offset===0xffffffff)throw Error('CBZ multipartes ou ZIP64 não suportado.');
  if(length>limits.central||offset+length>start+e)throw Error('Índice CBZ inválido ou muito grande.');
  const dir=await view(file,offset,offset+length),entries=[];let pos=0,total=0;
  for(let i=0;i<count;i++){
   if(pos+46>length||dir.getUint32(pos,true)!==0x02014b50)throw Error('Índice CBZ corrompido.');
   const flags=dir.getUint16(pos+8,true),method=dir.getUint16(pos+10,true),checksum=dir.getUint32(pos+16,true),compressed=dir.getUint32(pos+20,true),size=dir.getUint32(pos+24,true),nl=dir.getUint16(pos+28,true),xl=dir.getUint16(pos+30,true),cl=dir.getUint16(pos+32,true),disk=dir.getUint16(pos+34,true),local=dir.getUint32(pos+42,true),end=pos+46+nl+xl+cl;
   if(end>length)throw Error('Nome CBZ truncado.');
   const name=new TextDecoder(flags&2048?'utf-8':'windows-1252').decode(new Uint8Array(dir.buffer,dir.byteOffset+pos+46,nl)).replace(/\\/g,'/');pos=end;
   // Office packages also need relationships, styles, metadata and other non-image parts.
   if(name.endsWith('/'))continue;
   if(office&&(!name||/[\0:]/.test(name)||name.split('/').some(p=>!p||p==='.'||p==='..')))
     throw Error('Caminho de documento inválido.');
   const type=office?'application/octet-stream':mime[name.split('.').pop().toLowerCase()];
   if(!type||(!office&&name.split('/').some(p=>p.startsWith('.')||p==='__MACOSX')))continue;
   if(flags&1||disk||![0,8].includes(method)||size>limits.entry||compressed>limits.entry||local+30>offset)throw Error('Página CBZ protegida, incompatível ou grande demais: '+name);
   total+=size;if(total>limits.total||entries.length>=limits.pages)throw Error('CBZ excede o limite de páginas ou tamanho descompactado.');
   entries.push({name,type,size,compressed,method,checksum,local});
  }
  if(!entries.length)throw Error(office?'Documento vazio.':'Nenhuma imagem encontrada no CBZ.');
  if(!office)entries.sort((a,b)=>natural.compare(a.name,b.name)||a.name.localeCompare(b.name));
  async function page(index){const a=entries[index];if(!a)throw Error('Página CBZ inexistente.');const h=await view(file,a.local,a.local+30);if(h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==a.method)throw Error('Cabeçalho de página CBZ inválido.');const s=a.local+30+h.getUint16(26,true)+h.getUint16(28,true);if(s+a.compressed>offset)throw Error('Página CBZ truncada.');let stream=file.slice(s,s+a.compressed).stream();if(a.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader(),parts=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>a.size||n>limits.entry)throw Error('Página CBZ excedeu o tamanho declarado.');parts.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}const out=new Blob(parts,{type:a.type});if(n!==a.size||crc(new Uint8Array(await out.arrayBuffer()))!==a.checksum)throw Error('Integridade da página CBZ inválida: '+a.name);return out;}
  return {entries,count:entries.length,page};
 }
 const api={open,crc};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NexoCBZ=api;
})(globalThis);
