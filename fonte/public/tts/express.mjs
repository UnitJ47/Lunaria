/* Local inference for Supertonic 3. Unpack storage-only half precision weights
   to original float32 tensors, preserving operators and the network interface. */
import * as ort from './ort.wasm.min.mjs';
const base=new URL('./express/',import.meta.url);
async function asset(path) {
  const r=await fetch(new URL(path,base));
  if(!r.ok) throw Error('Recurso expressivo ausente. Abra a edição completa da Lunária.');
  return r;
}
const lookup=new Float32Array(65536);
for(let i=0;i<65536;i++){
 const sign=i&32768?-1:1,e=i>>>10&31,m=i&1023;
 lookup[i]=sign*(e?(1024+m)*2**(e-25):m*2**(-24));
}
function expand(buf){
 const h=new Uint32Array(buf,0,3);
 if(h[0]!==0x3631534d||h[1]>350000000||h[2]>5000)throw Error('Modelo incompleto.');
 const spans=new Uint32Array(buf,12,h[2]*2);
 let cursor=12+spans.byteLength;
 for(let i=1;i<spans.length;i+=2)cursor+=spans[i]*2;
 let offset=0,pos=12+spans.byteLength;
 const dst=new Uint8Array(h[1]);
 for(let i=0;i<spans.length;i+=2){
  const at=spans[i],n=spans[i+1];
  dst.set(new Uint8Array(buf,cursor,at-offset),offset);cursor+=at-offset;
  const packed=new Uint16Array(buf,pos,n),vals=new Float32Array(n);
  for(let j=0;j<n;j++)vals[j]=lookup[packed[j]];
  dst.set(new Uint8Array(vals.buffer),at);pos+=2*n;offset=at+4*n;
 }
 if(buf.byteLength-cursor!==dst.length-offset)throw Error('Dados de voz incompletos.');
 dst.set(new Uint8Array(buf,cursor),offset);
 return dst;
}
let idx;
const models=[],styles=new Map();
async function ready(){
 if(!idx)idx=await (await asset('unicode_indexer.json')).json();
 for(const name of ['duration_predictor','text_encoder','vector_estimator','vocoder'].slice(models.length)){
  const input=expand(await (await asset(name+'.ms16')).arrayBuffer());
  models.push(await ort.InferenceSession.create(input,{executionProviders:['wasm'],graphOptimizationLevel:'all'}));
 }
}
const fl=(data,dims)=>new ort.Tensor('float32',data,dims);
// Voice directions are defined over the original style table. Language
// conditioning is fixed to Portuguese. No recording of a child is used.
const designs={
 F1:[['F1',.91],['F5',.09]], F2:[['F2',.94],['F3',.06]],
 F3:[['F3',.88],['F4',.12]], F4:[['F4',.90],['F2',.10]], F5:[['F5',.91],['F1',.09]],
 M1:[['M1',.90],['M4',.10]], M2:[['M2',.94],['M3',.06]],
 M3:[['M3',.87],['M1',.13]], M4:[['M4',.90],['M5',.10]], M5:[['M5',.94],['M2',.06]],
 J1:[['F2',.55],['F4',.34],['F3',.11]],
 J2:[['F5',.48],['F3',.28],['F4',.24]]
};
const bases=new Map();
async function style(id){
 if(styles.has(id))return styles.get(id);
 if(!Object.hasOwn(designs,id))throw Error('Voz não encontrada.');
 const mixture=['F1','F3','F4'].includes(id)?[[id,1]]:designs[id],result={};
 for(const [key,share] of mixture){
   if(!bases.has(key)){
     const data=await (await asset('voice_styles/'+key+'.json')).json();
     for(const item of [data.style_ttl,data.style_dp])item.data=Float32Array.from(item.data.flat(Infinity));
     bases.set(key,data);
   }
   const data=bases.get(key);
   for(const field of ['ttl','dp']){
     const {data:v,dims}=data['style_'+field];
     const vector=result[field]??=fl(new Float32Array(v.length),dims);
     const w=field==='dp'?share*.74+(key===mixture[0][0]?.26:0):share;
     for(let i=0;i<v.length;i++)vector.data[i]+=v[i]*w;
   }
 }
 styles.set(id,result);return result;
}
function phrase(text){
 let s=text.normalize('NFKD').replace(/[<>]/g,' ').replace(/[–—‑]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/@/g,' arroba ').replace(/[\u{1F000}-\u{1FFFF}_\[\]|#]/gu,' ').replace(/\s+/g,' ').trim();
 if(!/[.!?;:,'"…]$/u.test(s))s+='.';
 // Never send expression markup to the PT voice. It can read it literally.
 return '<pt>'+s+'</pt>';
}
const reactions=new Map();
export async function synthesis(text,id,rate,mood='plain',steps=5,warm=false,cancelled=()=>false){
 await ready();
 const v=await style(id);
 if(warm||cancelled())return;
 const [dp,encoder,est,voc]=models;
 const seq=Array.from(phrase(text),c=>idx[c.codePointAt(0)]??-1);
 const input={text_ids:new ort.Tensor('int64',BigInt64Array.from(seq,BigInt),[1,seq.length]),text_mask:fl(new Float32Array(seq.length).fill(1),[1,1,seq.length])};
 const dur=(await dp.run({...input,style_dp:v.dp})).duration.data[0]/rate;
 if(!Number.isFinite(dur)||dur<.03||dur>80)throw Error('Duração fora do esperado. Divida a frase.');
 const length=Math.floor(dur*44100),frames=Math.ceil(length/3072);
 const count=Math.min(8,Math.max(3,Math.round(steps)||5));
 const text_emb=(await encoder.run({...input,style_ttl:v.ttl})).text_emb;
 const context={text_emb,style_ttl:v.ttl,text_mask:input.text_mask,
  latent_mask:fl(new Float32Array(frames).fill(1),[1,1,frames]),
  total_step:fl(Float32Array.of(count),[1])};
 const noise=new Float32Array(frames*144);
 for(let j=0;j<noise.length;j+=2){
  const r=Math.sqrt(-2*Math.log(Math.max(.0001,Math.random()))),t=Math.random()*2*Math.PI;
  noise[j]=r*Math.cos(t);noise[j+1]=r*Math.sin(t);
 }
 let latent=fl(noise,[1,144,frames]);
 for(let step=0;step<count;step++){
  if(cancelled())return;
  latent=(await est.run({...context,noisy_latent:latent,current_step:fl(Float32Array.of(step),[1])})).denoised_latent;
 }
 if(cancelled())return;
 const wave=(await voc.run({latent})).wav_tts.data.slice(0,length);
 if(!wave.length||!wave.every(Number.isFinite))throw Error('Áudio expressivo inválido.');
 if(mood==='whisper')return whisper(wave);
 let peak=1;
 for(const x of wave)peak=Math.max(peak,Math.abs(x));
 if(peak>.99)for(let i=0;i<wave.length;i++)wave[i]*=.96/peak;
 if(mood==='breath')return breathe(wave,0);
 if(mood==='sigh'||mood==='laugh'){
   if(mood==='sigh' && /^ah\b/i.test(text.trim()))return breathe(wave,0,.86);
   if(mood==='laugh' && /^(?:ha[ ,.!]*){2,}/i.test(text.trim()))return wave;
   // Never merge a direction into the book text. Render a separate, short
   // Portuguese interjection using the same voice and cache only that sound.
   const key=id+'-'+mood;
   let fx=reactions.get(key);
   if(!fx){
     fx=await synthesis(mood==='sigh'?'Ah...':'Ha, ha, ha!',id,mood==='sigh'?.77:1.07,'plain',5,false,cancelled);
     if(!fx||cancelled())return;
     if(fx.length>2.8*44100) return mood==='sigh'?breathe(wave,0,.9):wave;
     if(mood==='sigh')fx=breathe(fx,0,.79);
     reactions.set(key,fx);
   }
   const combined=new Float32Array(fx.length+3600+wave.length);
   for(let i=0;i<fx.length;i++)combined[i]=fx[i]*(mood==='sigh'?.68:.76);
   combined.set(wave,fx.length+3600);
   return combined;
 }
 if(mood==='natural' && text.length>46){
   const pause=text.match(/^(.{18,}?[.!?…])\s+(?=.{14,})/u);
   if(pause)return breathe(wave,pause[0].length/text.length,.78);
 }
 return wave;
}

// Use filtered, nonperiodic air at a quiet phrase boundary. No spoken tag.
// If the predicted pause falls inside a syllable, keep the original instead.
export function breathe(wave,position,scale=1,rate=44100){
 let start=0,n=Math.round(rate*scale*(.31+.045*Math.random()));
 if(position){
   const center=position*wave.length;
   let best=Infinity;
   const span=Math.min(.52*rate,.1*wave.length);
   for(let i=Math.max(4800,Math.floor(center-span));i<Math.min(wave.length-4800,center+span);i+=220){
     let energy=0;
     for(let j=i-1720;j<i+1720;j+=3)energy+=wave[j]*wave[j];
     const score=Math.sqrt(energy/1147)+.003*Math.abs(i-center)/span;
     if(score<best){best=score;start=i;}
   }
   if(best>.008||!start)return wave;
 }
 const out=new Float32Array(wave.length+n);
 out.set(wave.subarray(0,start));out.set(wave.subarray(start),start+n);
 let slow=0,mid=0,air=0,peak=0;
 for(let i=0;i<wave.length;i+=2)peak=Math.max(peak,Math.abs(wave[i]));
 const volume=Math.min(.086,peak*.145),tone=.215+Math.random()*.08;
 for(let j=0;j<n;j++){
   const t=j/n,r=Math.random()*2-1;
   air+=tone*(r-air);mid+=.13*(air-mid);slow+=.055*(mid-slow);
   const env=Math.sin(Math.PI*t)**1.6*(1.1-.4*t);
   out[start+j]=volume*env*(.3*(air-mid)+1.35*(mid-slow));
 }
 for(let j=0;j<120;j++){
   if(start)out[start-1-j]*=j/120;
   out[start+n+j]*=j/120;
 }
 return out;
}

// Noise vocoder. Move time-varying band energies onto filtered aperiodic
// excitation. Keep a little original speech so consonants remain intelligible.
export function whisper(s,rate=44100){
 const n=s.length,out=new Float32Array(n),noise=new Float32Array(n);
 for(let i=0;i<n;i++)noise[i]=Math.random()*2-1;
 const bands=[190,260,345,435,540,670,820,990,1170,1390,1630,1930,2290,2670,3100,3640,4200,4910,5760,6800,8100,9900];
 for(const hz of bands){
  const w=2*Math.PI*hz/rate,k=Math.sin(w)/10;
  const b=k/(1+k),a1=2*Math.cos(w)/(1+k),a2=(k-1)/(1+k);
  const gain=Math.min(1.15,hz/1000)*Math.sqrt(3/b);
  let y=0,z=0,u=0,v=0,en=0;
  for(let i=2;i<n;i++){
   const yy=b*(s[i]-s[i-2])+a1*y+a2*z;
   const uu=b*(noise[i]-noise[i-2])+a1*u+a2*v;
   z=y;y=yy;v=u;u=uu;
   en+=.003*(y*y-en);
   out[i]+=Math.sqrt(Math.max(0,en))*u*gain;
  }
 }
 let peak=.14;
 for(let i=0;i<n;i++){out[i]=out[i]*.325+s[i]*.65;peak=Math.max(peak,Math.abs(out[i]));}
 for(let i=0;i<n;i++)out[i]*=.65/peak;
 return out;
}
