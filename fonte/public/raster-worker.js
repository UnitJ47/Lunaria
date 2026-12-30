'use strict';
importScripts('image-translation.js','vision23.js');
const im=GuardatextoImageCore;
let bitmap;
function dimensions(w,h){if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>10000||h>10000||w*h>im.MAX_PIXELS)throw Error('Dimensões inválidas ou superiores a 30 MP / 10.000 px por lado.');}
async function decode(file){
  bitmap?.close();bitmap=null;
  try{bitmap=await createImageBitmap(file);}catch{
    if(!/\.tiff?$/i.test(file.name))throw Error('O navegador não reconheceu este formato de imagem.');
    importScripts('tiff.js');const buf=await file.arrayBuffer(),ifd=NexoTiff.decode(buf)[0];
    if(!ifd)throw Error('TIFF inválido.');dimensions(ifd.t256?.[0],ifd.t257?.[0]);NexoTiff.decodeImage(buf,ifd);
    const a=NexoTiff.toRGBA8(ifd);bitmap=await createImageBitmap(new ImageData(new Uint8ClampedArray(a.buffer,a.byteOffset,a.byteLength),ifd.width,ifd.height));
  }
  dimensions(bitmap.width,bitmap.height);
}
const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const luminance=(d,k=0)=>.299*d[k]+.587*d[k+1]+.114*d[k+2];
// Normalização pela média local em duas passagens de custo linear.
function equalize32(pix,w,h){
 const data=pix.data,n=w*h,r=Math.max(8,Math.min(36,Math.round(Math.min(w,h)/24)));
 const sums=new Uint16Array(n);
 for(let y=0;y<h;y++){
  let sum=0;
  for(let x=0;x<r&&x<w;x++)sum+=data[(y*w+x)*4];
  for(let x=0;x<w;x++){
   if(x+r<w)sum+=data[(y*w+x+r)*4];
   if(x>r)sum-=data[(y*w+x-r-1)*4];
   sums[y*w+x]=sum;
  }
 }
 for(let x=0;x<w;x++){
  let sum=0;const width=Math.min(w-1,x+r)-Math.max(0,x-r)+1;
  for(let y=0;y<r&&y<h;y++)sum+=sums[y*w+x];
  for(let y=0;y<h;y++){
   if(y+r<h)sum+=sums[(y+r)*w+x];
   if(y>r)sum-=sums[(y-r-1)*w+x];
   const mean=sum/(width*(Math.min(h-1,y+r)-Math.max(0,y-r)+1)),i=4*(y*w+x);
   data[i]=data[i+1]=data[i+2]=limit((data[i]-mean+16)*8+124,0,255);
  }
 }
}
async function crop32(box){
 const x=Math.max(0,Math.floor(box.x0)-4),y=Math.max(0,Math.floor(box.y0)-4);
 const w=Math.min(bitmap.width-x,Math.ceil(box.x1-x)+4),h=Math.min(bitmap.height-y,Math.ceil(box.y1-y)+4);
 if(w<2||h<2)throw Error('Selecione uma região maior.');
 const scale=Math.min(3,2400/Math.max(w,h),Math.sqrt(3500000/(w*h)));
 const c=new OffscreenCanvas(Math.max(1,Math.round(w*scale))+20,Math.max(1,Math.round(h*scale))+20);
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,x,y,w,h,10,10,c.width-20,c.height-20);
 return {blob:await c.convertToBlob({type:'image/png'})};
}
async function prepare(detail,skip,alternate,gpu,mode='auto'){
 const w=bitmap.width,h=bitmap.height;if(skip)return {width:w,height:h};
 const side=Math.max(w,h),scale=mode==='speed'&&!detail?Math.min(1.25,1390/side,Math.sqrt(1500000/(w*h))):Math.min(detail?3:1.85,(detail?2850:1840)/side,Math.sqrt((detail?6800000:2500000)/(w*h)),detail?3:Math.max(1,1450/side));
 const c=new OffscreenCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
 if(mode==='speed'&&!detail&&!alternate){
   // Foto nítida: evita ler todos os pixels de volta para a CPU.
   const g=c.getContext('2d',{alpha:false});g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(bitmap,0,0,c.width,c.height);
   const out={blob:await c.convertToBlob({type:'image/png'}),sx:w/c.width,sy:h/c.height,width:w,height:h,shrink:true};
   c.width=c.height=1;return out;
 }
 if(gpu&&!detail&&!alternate&&!['dark','shadows'].includes(mode)){
   try{
     if(!globalThis.MosaicoRaster30)importScripts('gpu30.js');
     const frame=await MosaicoRaster30.apply(bitmap,c.width,c.height);
     if(frame)return frame;
   }catch{}
 }
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,c.width,c.height);
 // Composite transparent lettering onto a contrasting matte for OCR only.
 // The original bitmap and its alpha channel remain available for painting.
 const pix=ctx.getImageData(0,0,c.width,c.height),d=pix.data;
 const hint=Vision23.analyze(d,c.width,c.height);
 let shrink=false;
 if(!detail&&!alternate&&hint&&c.width*c.height>=110000){
   try{shrink=Vision23.scaleHint(pix,hint,Vision23.tree)}catch{}
 }
 let alpha=0,light=0;
 for(let i=0;i<d.length;i+=28)if(d[i+3]>128){alpha++;light+=luminance(d,i)}
 const matte=alpha&&light/alpha>155?0:255,hist=new Uint32Array(256);
 // Em papel e capturas, sequências de pixels idênticos são frequentes.
 // Guardar o valor de cada sequência evita calcular o contraste repetidamente.
 const pixels=new Uint32Array(d.buffer,d.byteOffset,d.length/4);
 const mono=hint&&hint.channel!==3&&!alternate?hint.channel:-1;
 let prev=-1,lum=0;
 for(let n=0,i=0;n<pixels.length;n++,i+=4){
   const rgba=pixels[n];
   if(rgba!==prev){
    const opacity=d[i+3],base=mono===-1?luminance(d,i):d[i+mono];
    lum=Math.round((base*opacity+matte*(255-opacity))/255);
    prev=rgba;
   }
   d[i]=lum;hist[lum]++;
 }
 let lo=0,hi=255;const cut=d.length*.001;
 for(let n=0;lo<254&&n+hist[lo]<cut;lo++)n+=hist[lo];
 for(let n=0;hi>1&&n+hist[hi]<cut;hi--)n+=hist[hi];
 const stretch=Math.min(3.6,255/Math.max(1,hi-lo));
 const flip=mode==='dark'&&!alternate?true:hint&&hint.channel!==3&&!alternate?!hint.light:(light/Math.max(1,alpha)<125)!==!!alternate;
 const tone=new Uint8ClampedArray(256);
 for(let i=0;i<256;i++){
   const v=hi-lo>=20?(i-lo)*stretch:i;tone[i]=flip?255-v:v;
 }
 const table=new Uint32Array(256),bytes=new Uint8Array(table.buffer);
 for(let i=0;i<256;i++){const k=i*4;bytes[k]=bytes[k+1]=bytes[k+2]=tone[i];bytes[k+3]=255}
 for(let i=0;i<pixels.length;i++)pixels[i]=table[d[i*4]];
 if(mode==='shadows')equalize32(pix,c.width,c.height);
 ctx.putImageData(pix,0,0);
 let target=c;
 if(shrink){
  target=new OffscreenCanvas(Math.round(c.width*.80),Math.round(c.height*.80));
  const g=target.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,target.width,target.height);
 }
 const blob=await target.convertToBlob({type:'image/png'}),out={blob,sx:w/target.width,sy:h/target.height,width:w,height:h,shrink};
 c.width=c.height=1;return out;
}
// Reconstruct the local surface by interpolation from opposite edges of a word.
// Capture the original ink color separately and retain texture outside its mask.
function restore(ctx,box,w,h,force){
 const pad=limit(Math.round(Math.min(box.x1-box.x0,box.y1-box.y0)*.055),1,6);
 const r=im.clampRect(box,w,h,pad),x=Math.max(0,r.x-2),y=Math.max(0,r.y-2);
 const a=Math.min(w,r.x+r.w+2)-x,b=Math.min(h,r.y+r.h+2)-y;
 if(a*b>4500000)throw Error('Área de texto grande demais. Selecione uma região menor.');
 const p=ctx.getImageData(x,y,a,b),d=p.data;
 let max=0,ink=[0,0,0],mean=0,noise=0,count=0;
 const left=r.x-x,top=r.y-y,endX=left+r.w,endY=top+r.h;
 const fg=new Float64Array(4),hist=new Uint32Array(256);
 const modes=new Float64Array(1024);
 // Measure contour noise to decide how much of the texture to retain.
 for(let i=1;i<a;i++)noise+=Math.abs(luminance(d,i*4)-luminance(d,(i-1)*4));
 noise/=Math.max(1,a-1);
 const floor=limit(8+noise*1.6,9,68);
 for(let j=top;j<endY;j++){
   const fv=(j+.5)/b,l=j*a*4,rp=(j*a+a-1)*4;
   for(let i=left;i<endX;i++){
     const fh=(i+.5)/a,up=i*4,dn=((b-1)*a+i)*4,k=l+up;
     const v=Math.abs(luminance(d,up)-luminance(d,dn)),u=Math.abs(luminance(d,l)-luminance(d,rp));
     const weight=(a/(v+24))/(a/(v+24)+b/(u+24));
     let dist=0;
     for(let t=0;t<4;t++){
       fg[t]=weight*((1-fv)*d[up+t]+fv*d[dn+t])+(1-weight)*((1-fh)*d[l+t]+fh*d[rp+t]);
       dist=Math.max(dist,Math.abs(fg[t]-d[k+t]));
     }
     const contrast=Math.min(255,Math.round(dist));
     if(contrast>floor&&d[k+3]>150){
       const lum=Math.round(luminance(d,k));hist[lum]+=contrast;
       for(let t=0;t<3;t++)modes[lum*4+t]+=d[k+t]*contrast;
       if(hist[lum]>max){max=hist[lum];ink=lum;}
     }
     const blend=force||noise<4||fg[3]<12?1:limit((dist-floor*.45)/(floor*.72),0,1);
     for(let t=0;t<4;t++)d[k+t]+=blend*(fg[t]-d[k+t]);
     mean+=luminance(fg);count++;
   }
 }
 ctx.putImageData(p,x,y);
 const color=max?[0,1,2].map(i=>Math.round(modes[ink*4+i]/max)):mean/count>128?[20,25,36]:[250,250,255];
 // Don't draw white on white if a noisy contour dominated the ink sample.
 const background=mean/Math.max(1,count);
 if(Math.abs(luminance(color)-background)<48)color.fill(background>128?18:242);
 return {color,noise};
}
// OffscreenCanvas may run on a computer without Arial or Segoe UI.
// Cache the bundled fallback fonts once per raster worker.
const rasterFonts=new Map();
async function ensureFont(name,weight,file){
 if(typeof FontFace==='undefined'||!self.fonts)return;
 if(!rasterFonts.has(file))rasterFonts.set(file,(async()=>{
   const face=new FontFace(name,'url(/fonts/'+file+'.ttf)',{weight:String(weight)});
   self.fonts.add(await face.load());
 })().catch(()=>{rasterFonts.delete(file)}));
 await rasterFonts.get(file);
}
function typeset(ctx,item,ink,box,wrap){
 const {x,y,w,h}=box;
 const label=item.text.trim();if(!label)return false;
 const extra={space:'Space32, sans-serif',fraunces:'Fraunces32, Georgia, serif',mono:'Consolas, monospace',lora:'MosaicoSerif, serif',display:'Impact, Arial Black, sans-serif'};
 const font=extra[item.font]|| (item.font==='serif'?'Georgia, "Times New Roman", MosaicoSerif, serif':item.font==='rounded'?'Mosaico, Arial, sans-serif':'Arial, "Segoe UI", Mosaico, sans-serif');
 const weight=['space','lora','fraunces','display'].includes(item.font)||item.font==='bold'||item.font==='rounded'||(item.font!=='regular'&&item.font!=='serif'&&(/^[^a-z]*[A-Z]{2}/.test(item.source)||(!wrap&&h>42&&label.length<=18)))?700:400;
 const ratio=limit((item.size||100)/100,.6,1.5);
 const maxW=w-1,maxH=h-1;
 let lo=2,hi=Math.min(620,wrap?maxH:maxH*1.32),best;
 for(let i=0;i<10;i++){
   let size=(hi+lo)/2;
   ctx.font=weight+' '+size+'px '+font;
   const lines=wrap?im.wrapText(ctx,label,maxW):[label];
   const measures=lines.map(l=>ctx.measureText(l));
   const ascent=Math.max(...measures.map(m=>m.actualBoundingBoxAscent||size*.75)),descent=Math.max(...measures.map(m=>m.actualBoundingBoxDescent||0));
   const step=Math.max(ascent+descent+size*.09,size*1.1),total=ascent+descent+(lines.length-1)*step;
   if(total<=maxH && measures.every(m=>Math.max(m.width,m.actualBoundingBoxRight+m.actualBoundingBoxLeft)<=maxW*1.12)){
     best={size,step,lines,ascent,total};lo=size;
   }else hi=size;
 }
 if(!best)best={size:2,lines:[label],step:2,total:2,ascent:1.5};
 const fs=best.size*Math.min(1,ratio);
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 ctx.font=weight+' '+fs+'px '+font;const align=item.align||'center';ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.lineJoin='round';
 if(!(ctx.measureText(label).width>0))throw Error('Não foi possível carregar a fonte. A imagem original foi mantida.');
 ctx.fillStyle=/^#[0-9a-f]{6}$/i.test(item.color)?item.color:'rgb('+ink.color.join(',')+')';
 const stroke=item.stroke??ink.noise>12;
 ctx.strokeStyle=luminance(ink.color)>130?'rgba(8,9,18,.82)':'rgba(255,255,255,.9)';
 ctx.lineWidth=Math.max(1,fs*.075);
 const base=y+h/2+(best.ascent-best.total/2)*(fs/best.size);
 best.lines.forEach((l,i)=>{
   const args=[l,align==='left'?x+.5:align==='right'?x+w-.5:x+w/2,base+i*best.step*fs/best.size,Math.max(1,maxW)];
   if(stroke)ctx.strokeText(...args);ctx.fillText(...args);
 });
 ctx.restore();return fs<9;
}
async function paint(file,regions,blocks){
 const w=bitmap.width,h=bitmap.height;
 if(!regions.length&&file.size)return {blob:file,name:file.name,width:w,height:h,small:0};
 if(regions.length)await Promise.all([
    ensureFont('Mosaico',400,'manrope400'),ensureFont('Mosaico',700,'manrope700'),
    regions.some(t=>t.font==='space')?ensureFont('Space32',700,'space-grotesk700'):null,
    regions.some(t=>t.font==='fraunces')?ensureFont('Fraunces32',700,'fraunces700'):null,
    regions.some(t=>t.font==='serif'||t.font==='lora')?ensureFont('MosaicoSerif',700,'lora700'):null
 ]);
 const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(bitmap,0,0);let small=0;
 const placed=[];
 for(const item of regions){
   const b=item.bbox,bw=b.x1-b.x0,bh=b.y1-b.y0;
   if(!(bw>0&&bh>0&&b.x0>=0&&b.x1<=w+.01&&b.y0>=0&&b.y1<=h+.01))throw Error('Posição inválida para redesenhar.');
   const vertical=bh>bw*1.38;
   const boxes=!item.manual&&item.words?.length>1&&!vertical?item.words:[b];
   let ink;
   for(const box of boxes){
     const z=restore(ctx,box,w,h,item.manual);
     if(!ink||box.x1-box.x0>ink.span)ink={...z,span:box.x1-box.x0};
   }
   // Grow into the space around the text until another caption, or a
   // nearby decoration, would be covered. Never erase this extra margin.
   let mx=Math.min(b.x0,w-b.x1,(vertical?bw*.5:Math.min(bw*.16,bh*1.25)));
   let my=Math.min(b.y0,h-b.y1,bh*.16);
   if(item.manual)mx=my=0;
   const extra=limit(((item.size||100)-100)/100,0,.5);
   mx=Math.min(b.x0,w-b.x1,mx+extra*bw*.5);
   my=Math.min(b.y0,h-b.y1,my+extra*bh*.6);
   for(const p of blocks||[]){
     if(p.x0===b.x0&&p.y0===b.y0&&p.x1===b.x1&&p.y1===b.y1)continue;
     const dx=Math.max(p.x0-b.x1,b.x0-p.x1),dy=Math.max(p.y0-b.y1,b.y0-p.y1);
     if(dy<=my*2&&dx>=0)mx=Math.min(mx,dx*.45);
     if(dx<=mx*2&&dy>=0)my=Math.min(my,dy*.45);
   }
   placed.push({item,ink,box:im.clampRect({x0:b.x0-mx,x1:b.x1+mx,y0:b.y0-my,y1:b.y1+my},w,h,0),wrap:vertical||item.manual||item.multi});
 }
 for(const {item,ink,box,wrap} of placed)if(typeset(ctx,item,ink,box,wrap))small++;
 const blob=await c.convertToBlob({type:im.preferredMime(file),quality:.975});c.width=c.height=1;
 return {blob,name:im.outputNameFor(file,blob.type),width:w,height:h,small};
}
self.onmessage=async({data})=>{try{
 if(data.op==='release'){bitmap?.close();bitmap=null;return}
 if(data.op==='crop32'){self.postMessage({result:await crop32(data.bbox)});return}
 if(data.op==='open'){
   if(data.bitmap){bitmap?.close();bitmap=data.bitmap;dimensions(bitmap.width,bitmap.height)}
   else await decode(data.file);
 }
 const result=data.op==='paint'?await paint(data.file,data.regions,data.blocks):await prepare(data.detail,data.skip,data.alternate,data.gpu,data.mode32);self.postMessage({result});
}catch(e){self.postMessage({error:e.message});}};
