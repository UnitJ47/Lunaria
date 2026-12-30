'use strict';
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
async function crc32(blob){let c=0xffffffff;const chunk=2*1024*1024;for(let start=0;start<blob.size;start+=chunk){const bytes=new Uint8Array(await blob.slice(start,start+chunk).arrayBuffer());for(let i=0;i<bytes.length;i++)c=(c>>>8)^crcTable[(c^bytes[i])&255];}return (c^0xffffffff)>>>0;}
async function makeZip(items){
 if(items.length>=65535)throw Error('O ZIP comum admite até 65.534 entradas. Baixe por grupos menores.');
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
self.onmessage=async({data})=>{try{self.postMessage({result:await makeZip(data)});}catch(e){self.postMessage({error:e.message});}};