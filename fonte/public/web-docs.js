'use strict';
globalThis.WebDocs=(()=>{
 function work(w,message){
  return new Promise((ok,fail)=>{
   const timer=setTimeout(()=>{w.terminate();fail(Error('Tempo de processamento da página excedido. Tente o modo PDF rápido.'))},120000);
   w.onerror=e=>{clearTimeout(timer);fail(Error(e.message||'Falha no processamento do documento.'))};
   w.onmessage=({data})=>{clearTimeout(timer);data.error?fail(Error(data.error)):ok(data.result)};
   try{w.postMessage(message,message.bitmap?[message.bitmap]:[])}
   catch(e){clearTimeout(timer);fail(e)}
  });
 }
 function part(xml,word){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Declaração XML não permitida.');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const nodes=name=>Array.from(doc.getElementsByTagNameNS('*',name));
  if(nodes('parsererror').length)throw Error('XML inválido neste documento.');
  const rows=[];
  for(const block of word?nodes('p'):[...nodes('si'),...nodes('is')]){
   let spans=[];
   function flush(){
    const list=spans;
    spans=[];
    const text=list.map(t=>t.textContent).join('');
    if(!text.trim()||!/\p{L}/u.test(text))return;
    rows.push({text,set(value){
     if(value===text)return;
     let pos=0,used=0;
     const chars=Array.from(value);
     for(const t of list){
      used+=t.textContent.length;
      const next=Math.round(chars.length*used/text.length);
      t.textContent=chars.slice(pos,next).join('');
      if(/^\s|\s$/.test(t.textContent))t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      pos=next;
     }
    }});
   }
   function scan(node){
    for(const child of node.children){
     const key=child.localName;
     if(['p','del','instrText','rPh','fldSimple'].includes(key))continue;
     if(['br','cr','tab','fldChar'].includes(key)){flush();continue}
     if(key==='t'&&child.namespaceURI===block.namespaceURI)spans.push(child);
     else scan(child);
    }
   }
   scan(block);flush();
  }
  return {rows,save:()=>new XMLSerializer().serializeToString(doc)};
 }
 async function office(file,kind,ctx){
  const zip=await NexoCBZ.open(file,true),items=[],text=[],word=kind==='docx';
  const names=new Set(zip.entries.map(e=>e.name));
  if(names.size!==zip.entries.length||!names.has('[Content_Types].xml')||!names.has(word?'word/document.xml':'xl/workbook.xml'))throw Error('Estrutura de documento incompatível.');
  const target=word?/^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/:/^xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml$/;
  if(ctx)ctx.job.total=zip.entries.filter(e=>target.test(e.name)).length;
  for(const [i,{name}] of zip.entries.entries()){
   ctx?.check();
   if(!ctx&&!target.test(name))continue;
   let blob=await zip.page(i);
   if(target.test(name)){
    const xml=part(await blob.text(),word);
    if(!ctx){for(const r of xml.rows)text.push(r.text)}
    else{
     await ctx.apply(xml.rows);
     if(xml.rows.length)blob=new Blob([xml.save()]);
     ctx.job.done++;ctx.notify();
    }
   }
   if(ctx)items.push({name,blob});
  }
  if(!ctx)return text.join('\n\n');
  const w=new Worker('/zip-worker.js');
  try{
   const blob=await work(w,items);
   return blob.slice(0,blob.size,file.type||'application/vnd.openxmlformats-officedocument.'+(word?'wordprocessingml.document':'spreadsheetml.sheet'));
  }finally{w.terminate()}
 }
 function pdfWriter(target='pt'){
  const data=[],offsets=[0],kids=[],encoder=new TextEncoder();
  let offset=0;
  function write(x){const d=typeof x==='string'?encoder.encode(x):x;data.push(d);offset+=d.size??d.byteLength}
  function obj(n,...parts){offsets[n]=offset;write(n+' 0 obj\n');parts.forEach(write);write('\nendobj\n')}
  function stream(n,attrs,bytes){obj(n,'<< '+attrs+' /Length '+(bytes.size??bytes.byteLength)+' >>\nstream\n',bytes,'\nendstream')}
  write('%PDF-1.7\n%âãÏÓ\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R /Lang ('+(target==='en'?'en':'pt-BR')+') >>');
  obj(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const num=x=>Number(x.toFixed(3));
  const win=new Map(Array.from(new TextDecoder('windows-1252').decode(Uint8Array.from({length:256},(_,i)=>i)),(c,i)=>[c,i]));
  function add(jpeg,width,height,info,lines){
   const n=4+kids.length*3,w=num(info.width),h=num(info.height);
   kids.push(n+' 0 R');
   obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << '+(jpeg?'/XObject << /I '+(n+1)+' 0 R >>':'')+' /Font << /F 3 0 R >> >> /Contents '+(n+2)+' 0 R >>');
   if(!jpeg)obj(n+1,'null');else stream(n+1,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',jpeg);
   let text=!jpeg?'BT\n0 Tr\n':'q '+w+' 0 0 '+h+' 0 0 cm /I Do Q\nBT\n3 Tr\n';
   for(const line of lines){
    const b=line.bbox,chars=Array.from(line.value||line.text);
    if(!chars.length||!b||chars.some(c=>!win.has(c)))continue;
    const size=Math.max(.5,(b.y1-b.y0)*h/height*.88);
    const scale=Math.max(5,Math.min(500,200*(b.x1-b.x0)*w/(width*size*chars.length)));
    const hex=chars.map(c=>win.get(c).toString(16).padStart(2,'0')).join('');
    text+='/F '+num(size)+' Tf '+num(scale)+' Tz 1 0 0 1 '+num(b.x0*w/width)+' '+num(h-b.y1*h/height+size*.15)+' Tm <'+hex+'> Tj\n';
   }
   stream(n+2,'',encoder.encode(text+'ET'));
  }
  function finish(){
   obj(2,'<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>');
   const x=offset;
   write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
   for(let i=1;i<offsets.length;i++)write(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
   write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');
   return new Blob(data,{type:'application/pdf'});
  }
  return {add,finish,supports:t=>Array.from(t).every(c=>win.has(c))};
 }
 async function layout(pg,lib,side){
  const dim=pg.getViewport({scale:1}),v=pg.getViewport({scale:side/Math.max(dim.width,dim.height)});
  const {items}=await pg.getTextContent(),rows=[];
  for(const item of items){
   if(!item.str?.trim())continue;
   const [a,b,c,d,x,y]=lib.Util.transform(v.transform,item.transform),h=Math.hypot(c,d);
   if(!h||Math.abs(b)>Math.abs(a)*.12||a<0)continue;
   const box={x0:Math.max(0,Math.floor(x)),y0:Math.max(0,Math.floor(y-.86*h)),x1:Math.min(Math.ceil(v.width),Math.ceil(x+item.width*v.scale)),y1:Math.min(Math.ceil(v.height),Math.ceil(y+.22*h))};
   if(box.x1<=box.x0||box.y1<=box.y0)continue;
   const prev=rows.at(-1);
   if(prev&&!prev.eol&&Math.abs(prev.y-y)<.22*h&&x>=prev.bbox.x1-2&&x-prev.bbox.x1<.75*h){
    prev.text+=(x-prev.bbox.x1>.1*h?' ':'')+item.str;
    prev.bbox.x1=box.x1;prev.bbox.y0=Math.min(prev.bbox.y0,box.y0);prev.bbox.y1=Math.max(prev.bbox.y1,box.y1);prev.eol=item.hasEOL;
   }else rows.push({text:item.str,bbox:box,eol:item.hasEOL,y});
  }
  if(globalThis.LunaLivro31){
   const pt=LunaLivro31.portuguese(rows.map(l=>l.text).join(' '));
   const seen=new Set();
   for(let i=rows.length-1;i>=0;i--){
    const r=rows[i],key=[r.bbox.x0,r.bbox.y0,r.text].join('|');
    if(seen.has(key))rows.splice(i,1);
    else{seen.add(key);r.text=LunaLivro31.repair(r.text,pt)}
   }
  }
  const blank=!rows.length&&pg.getOperatorList&&(await pg.getOperatorList()).fnArray.length===0;
  return {width:dim.width,height:dim.height,rows,blank};
 }
 async function pdf(file,ctx,ocr,codes){
  const {job,notify,check,issues}=ctx,s=job.settings;
  const doc=await Reader15.openPDF(file,phase=>{job.phase=phase;notify()});
  try{
   job.total=doc.numPages;
   if(job.total>2000)throw Error('Escolha um PDF com até 2.000 páginas.');
   const writer=pdfWriter(s.target),side=s.detail?2400:1840;

   let w,preview;
   const prepaint=item=>{
     if(parallel&&!s.fastPDF&&item&&!item.page&&!item.scan&&!preview)
       preview=doc.render(item.i,side,true).then(image=>({image}),error=>({error}));
   };
   const pending=new Map();
   const parallel=typeof NexoOCR!=='undefined'&&NexoOCR.capacity()>1;
   async function pageAt(i){
     check();const info=await doc.layout(i,side);
     const scan=!info.blank&&(info.rows.every(l=>!/[\p{L}]{2}/u.test(l.text))||globalThis.LunaLivro31?.quality(info.rows.map(l=>l.text).join(' ')));
     let page,lines=info.rows;
     if(scan){
       check();page=await doc.render(i,side);check();
       const lang=s.ocr==='auto'?codes[s.doclang]||'eng+jpn+chi_sim':s.ocr;
       lines=await ocr(page,lang,t=>{if(job.done===i){job.phase='Página '+(i+1)+' · '+t;notify()}},s.detail,false,undefined,!!job.fresh);
     }
     lines=lines.filter(l=>l.bbox&&l.text.trim()).map(l=>({...l,set(value){this.value=value}}));
     return {i,info,lines,page,scan}
   }
   function queue(i){
    if(i<job.total&&!pending.has(i))pending.set(i,pageAt(i).catch(error=>({error})));
   }
   try{
   for(let start=0;start<job.total;){
    check();job.phase='Extraindo texto · página '+(start+1)+' de '+job.total;notify();
    const batch=[];
    const power=globalThis.MosaicoPower;
    const batchSize=power?.pressure()?2:power?.profile()==='max'?(s.fastPDF?24:6):s.fastPDF?16:5;
    for(let j=start;j<Math.min(job.total,start+(start?batchSize:1));j++){
     check();
     queue(j);if(parallel)queue(j+1);
     if(parallel&&globalThis.MosaicoPower?.ocr()===3)queue(j+2);
     const item=await pending.get(j);if(item.error)throw item.error;
     check();
     if(item.scan&&batch.length)break;
     pending.delete(j);batch.push(item);
     if(item.scan){
       issues.push('Página '+(j+1)+' · '+(item.lines.length?'Confira o texto reconhecido.':'Nenhum texto localizado. Página mantida.'));
       break;
     }
     queue(j+1);
    }
    prepaint(batch[0]);
    await ctx.apply(batch.flatMap(x=>!x.scan&&globalThis.LunaLivro31&&s.paragraph31?LunaLivro31.paragraphs(x.lines):x.lines));check();
    for(const {i,info,lines,page:source,scan} of batch){
     check();job.phase='Gerando página '+(i+1)+' de '+job.total;notify();
     if(s.fastPDF&&!scan&&lines.every(l=>writer.supports(l.value||l.text))){
      const k=side/Math.max(info.width,info.height);
      writer.add(null,info.width*k,info.height*k,info,lines);await doc.release?.(i);
      job.done=i+1;notify();continue;
     }
     const ready=preview&&await preview;
     preview=null;
     if(ready?.error)throw ready.error;
     const page=source||ready?.image||await doc.render(i,side,true);
     prepaint(batch[i-start+1]);
    const regions=lines.filter(l=>l.value&&l.text!==l.value).map(l=>({source:l.text,text:l.value,bbox:l.bbox,size:100}));
     w??=new Worker('/raster-worker.js');
     if(typeof ImageBitmap!=='undefined'&&page instanceof ImageBitmap){
       try{await work(w,{op:'open',bitmap:page,skip:true})}
       catch(e){
         page.close();check();
         const retry=await doc.render(i,side);
         await work(w,{op:'open',file:retry,skip:true});
       }
     }else await work(w,{op:'open',file:page,skip:true});
     const result=await work(w,{op:'paint',file:new File([],'pagina.jpg',{type:'image/jpeg'}),regions,blocks:lines.map(l=>l.bbox)});
     if(result.blob.type!=='image/jpeg'||!result.blob.size)throw Error('Falha ao exportar a página '+(i+1));
     if(result.small)issues.push('Página '+(i+1)+' · Confira '+result.small+' trechos pequenos.');
     writer.add(result.blob,result.width,result.height,info,lines);
    job.done=i+1;notify();
   }
    start+=batch.length;
   }
   return writer.finish();
   }finally{w?.terminate();pending.clear();preview?.then(r=>r.image?.close?.())}
  }finally{await doc.close()}
 }
 async function translateFile(job,notify,shouldStop,ocr,codes,fix){
  const s=job.settings,kind=job.file.name.split('.').pop().toLowerCase(),issues=[];
  job.done=0;job.total=1;job.metrics={};job.phase='Abrindo documento neste aparelho';notify();
  const check=()=>{if(shouldStop())throw Object.assign(Error('Pausado'),{interrupted:true})};
  let seen=0;const memo=new Map(),segments=new Map();
  async function apply(rows){
   const detected=(!s.doclang||s.doclang==='auto')&&rows.length>1&&typeof TranslatorEngine!=='undefined'?TranslatorEngine.guessDocument?.(rows.slice(0,40).map(r=>r.text).join(' ').slice(0,3000)):null;
   const hint=['es','en','fr','it','de'].includes(detected)?detected:null;
   for(let start=0;start<rows.length;start+=300){
    check();
    const slice=rows.slice(start,start+300);
    const parts=slice.map(r=>{if(segments.has(r.text))return segments.get(r.text);const parts=GuardatextoCore.splitProtected(r.text,false,'auto',s.tokens||[]).map(x=>x.type==='text'?GuardatextoTurbo.splitUtf8(x.text,420):x.text);if(segments.size<8192&&r.text.length<1024)segments.set(r.text,parts);return parts});
    const all=[...new Set(parts.flatMap(row=>row.filter(Array.isArray).flat()).filter(t=>t.trim()))];
    seen+=all.length;
    const units=all.filter(t=>!memo.has(t));
    const reused=new Map(all.filter(t=>memo.has(t)).map(t=>[t,memo.get(t)]));
    job.metrics.cached=(job.metrics.cached||0)+reused.size;
    const base={...job.metrics};
    const map=s.mode==='accents'?GuardatextoAccents.identityMap(units):!units.length?new Map():await TranslatorEngine.translate(units,s.doclang||'auto',(n,total,phase,src,dst,m)=>{
     job.phase=phase+' · '+n+'/'+total;
     for(const k of ['local','online','cached'])job.metrics[k]=(base[k]||0)+(m?.[k]||0);
     notify(src,dst);
    },{target:s.target,hybrid30:s.hybrid30,document:true,hint,accelerate:true,shouldStop,glossary:s.glossary,fresh:!!job.fresh,turbo:s.mode==='turbo',offline:s.mode!=='turbo'});
    check();
    for(const [k,v] of map){if(memo.size>=10000)memo.delete(memo.keys().next().value);memo.set(k,v)}
    for(const [k,v] of reused)map.set(k,v);
    if(all.some(t=>!map.has(t)))throw Error('Há trechos sem tradução. Confira o idioma e tente de novo.');
    slice.forEach((r,i)=>r.set(parts[i].map(p=>!Array.isArray(p)?p:p.map(t=>{
     if(!map.has(t))return t;
     const v=map.get(t);
     return GuardatextoAccents.convert(v!==t&&s.target!=='en'&&s.docproof!==false?fix(v):v,s.accent);
    }).join('')).join('')));
   }
  }
  const ctx={apply,check,notify,job,issues};
  const blob=kind==='pdf'?await pdf(job.file,ctx,ocr,codes):await office(job.file,kind,ctx);
  if(!seen)throw Error('Nenhum trecho de texto para processar neste arquivo.');
  return {blob,name:job.file.name,docWarnings:issues.length,docReport:issues.join('\n'),summary:seen+(seen===1?' trecho processado':' trechos processados')+(issues.length?' · '+issues.length+(issues.length===1?' aviso de revisão':' avisos de revisão'):'')};
 }
 return {read:(file,kind)=>office(file,kind),layout,translateFile,pdfWriter,part};
})();
