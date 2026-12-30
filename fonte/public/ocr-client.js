'use strict';
function makeOCRReader(){
  let current,language,logger,rejectActive,expiry,mode;
  async function release(){clearTimeout(expiry);const w=current;mode=null;current=null;language=null;if(w)await w.terminate().catch(()=>{});}
  return {async read(blob,lang,tell,dense,raw=false,psm){
    clearTimeout(expiry);logger=tell;let timer,expired=false;
    const timeout=new Promise((_,rej)=>{rejectActive=rej;timer=setTimeout(()=>rej(Error('O OCR excedeu o tempo desta tentativa.')),150000);});
    async function work(){
      if(!current||language!==lang){
        await release();
        const base=new URL('/ocr/',location.origin).href;
        const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
        const w=await Tesseract.createWorker(lang,1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-'+(simd?'simd-':'')+'lstm.js',langPath:base,cacheMethod:'write',
          logger:m=>{if(m.status==='recognizing text')logger?.('Lendo imagem · '+Math.round(100*m.progress)+'%');},errorHandler:e=>rejectActive?.(Error(String(e)))});
        if(expired){await w.terminate();throw Error('OCR encerrado');}current=w;language=lang;
      }
      const next=String(psm??(lang==='jpn_vert'?5:dense?6:11));
      if(mode!==next){await current.setParameters({tessedit_pageseg_mode:next,preserve_interword_spaces:'1'});mode=next}
      const r=await current.recognize(blob,{}, {blocks:true,text:true});
      const lines=GuardatextoImageCore.extractLines(r.data);return raw?lines:GuardatextoImageCore.groupVerticalColumns(lines);
    }
    try{return await Promise.race([work(),timeout]);}
    catch(e){expired=true;await release();throw e;}
    finally{clearTimeout(timer);logger=null;rejectActive=null;expiry=setTimeout(release,50000);}
  }};
}
const NexoOCR=(()=>{
 const lanes=Array.from({length:3},()=>({reader:makeOCRReader(),busy:false,lang:null}));
 const digests32=new WeakMap();
 async function digest32(blob){
  let result=digests32.get(blob);
  if(!result){
   result=blob.arrayBuffer().then(b=>crypto.subtle.digest('SHA-256',b)).then(buf=>Array.from(new Uint8Array(buf)).join('.'));
   digests32.set(blob,result);
   result.catch(()=>digests32.delete(blob));
  }
  return result;
 }
 const pool=new Map(),running=new Map(),q=[];let bytes=0,hits=0,runs=0;
 const capacity=()=>globalThis.MosaicoPower?.ocr()??(document.getElementById('pace16')?.value==='light'||(navigator.deviceMemory||4)<4||(navigator.hardwareConcurrency||2)<4?1:2);
 function status(){
  const el=document.getElementById('perf23');
  if(el)el.textContent=lanes.filter(l=>l.busy).length+' em execução · '+runs+' leituras · '+hits+' reutilizadas';
 }
 function drain(){
  while(q.length&&lanes.filter(l=>l.busy).length<capacity()){
   const job=q.shift(),lang=job.args[1];
   const slot=lanes.find(l=>!l.busy&&l.lang===lang)||lanes.find(l=>!l.busy);
   slot.busy=true;slot.lang=lang;runs++;status();
   slot.reader.read(...job.args).then(job.ok,job.fail).finally(()=>{slot.busy=false;status();drain()})
  }
 }
 function schedule(args){return new Promise((ok,fail)=>{q.push({args,ok,fail});drain()})}
 async function read(blob,lang,tell,dense,raw=false,psm,fresh=false){
  const args=[blob,lang,tell,dense,raw,psm];let key;
  if(fresh)return schedule(args);
  try{
   if(blob.size>0&&blob.size<=12*1024**2){
    const digest=await digest32(blob);
    key=[lang,!!dense,raw,psm,digest].join('.');
   }
  }catch{}
  if(!key)return schedule(args);
  if(pool.has(key)||running.has(key)){
    hits++;status();tell?.('Reutilizando leitura idêntica');
    if(running.has(key))return structuredClone(await running.get(key));
    const hit=pool.get(key);pool.delete(key);pool.set(key,hit);return JSON.parse(hit)
  }
  const work=schedule(args);running.set(key,work);
  try{
   const result=await work;
   try{
    if(result.length&&result.length<500){
     const str=JSON.stringify(result);
     if(str.length<=900000){
      while(pool.size&&(pool.size>=96||bytes+str.length>6000000)){
       const first=pool.keys().next().value;bytes-=pool.get(first).length;pool.delete(first)
      }
      pool.set(key,str);bytes+=str.length;
     }
    }
   }catch{}
   return result;
  }finally{running.delete(key)}
 }
 return {read,capacity,stats:()=>({runs,hits,entries:pool.size,active:lanes.filter(x=>x.busy).length,waiting:q.length})};
})();
function pictureOCR(...args){return NexoOCR.read(...args)}
if(typeof document!=='undefined')document.getElementById('glyph23')?.addEventListener('change',async e=>{
 const file=e.target.files[0],out=document.getElementById('guess23');if(!file)return;
 e.target.disabled=true;out.textContent='Analisando…';let bmp;
 try{
  if(file.size>8388608)throw Error('Recorte até 8 MiB.');
  bmp=await createImageBitmap(file);
  const c=document.createElement('canvas'),s=Math.min(1,480/Math.max(bmp.width,bmp.height));
  c.width=Math.max(1,Math.round(bmp.width*s));c.height=Math.max(1,Math.round(bmp.height*s));
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
  out.textContent=Vision23.glyph(ctx.getImageData(0,0,c.width,c.height),await Vision23.load()).join('  ·  ');
 }catch(err){out.textContent=err.message}
 finally{bmp?.close();e.target.value='';e.target.disabled=false}
});
