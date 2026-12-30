// Mosaico — voice direction & signal processing. Runs off the UI thread.
import model from './intonation17.mjs';
import {features} from './features17.mjs';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
/* pace, register (semitones), dynamic range, brightness, ending pause,
   centre of simulated register in Hz, synthesis compensation */
const roles={
 br_helena:[.99,.02,1.03,.035,106],br_jeff:[1,0,.88,.025,110],br_edresson:[.985,0,.86,.02,103],br_faber:[.995,-.08,.84,.06,92], br_cadu:[1.01,.26,1.02,.04,80], pm_jeff:[1.01,.55,.94,.09,95],
 pf_dora:[.99,.12,1.08,.055,108],pm_alex:[.969,-.22,.89,.09,130],pm_santa:[.954,-.12,.80,.085,150],
 exp_F1:[.978,-.18,.92,.035,124],exp_F2:[1.014,.21,1.13,.062,76],exp_F3:[.992,.06,.98,.015,96],
 exp_F4:[.969,.14,1.04,.074,108],exp_F5:[.964,-.13,.86,.09,135],exp_M1:[.988,.08,1.05,.057,109],
 exp_M2:[.967,-.12,.83,.096,144],exp_M3:[1.025,.22,1.14,.074,82],exp_M4:[.98,-.05,.90,.066,122],
 exp_M5:[.959,-.24,.82,.082,146],exp_J1:[1.03,.1,1.24,.112,72,258,1.19],exp_J2:[1.015,-.05,1.16,.098,87,233,1.235]
};
function neuralContour(text){
 const raw=features(text).map(row=>{
   let a=row.map((x,i)=>clamp((x-model.mu[i])/model.sd[i],-3,3));
   for(const [k,l] of model.layers.entries()){
     a=l.w.map((weights,i)=>{
       let z=l.b[i];
       for(let j=0;j<weights.length;j++)z+=weights[j]*a[j];
       return k===model.layers.length-1?z*model.std[i]+model.mean[i]:Math.tanh(z);
     });
   }
   return a;
 });
 const mean=[0,0];
 for(const a of raw){mean[0]+=a[0]/10;mean[1]+=a[1]/10}
 return raw.map(v=>v.map((x,i)=>clamp(x-mean[i],-3,3)));
}
function endings(text){
 const sections=[];let start=0;
 for(const m of text.matchAll(/[!?…]+|[.]+(?=\s|$)|[,;:](?=\s)/gu)){
   const end=m.index+m[0].length;
   const intro=text.slice(start,end).trim().replace(/^[“"—\s]+/u,'');
   const tag=m[0].includes('?')?(/^(?:o que|quem|quando|onde|aonde|qual|quais|por que|como|quant[oa]s?)\b/iu.test(intro)?'open':'ask'):m[0].includes('!')?'exclaim':/[,…:;]/.test(m[0])?(m[0]==='…'?'wait':'comma'):'stop';
   sections.push({begin:start/text.length,end:end/text.length,tag});start=end;
 }
 if(start<text.length&&text.slice(start).trim())sections.push({begin:start/text.length,end:1,tag:'plain'});
 return sections;
}
export function direct(data){
 const {text,voice}=data;
 const [speed,tone,range,air,gap,child=0,comp=1]=roles[voice]||roles.br_faber;
 const depth=clamp(Number.isFinite(data.depth)?data.depth:1,0,1.6);
 const take=data.take||0,life=take?(data.life||1)*depth:0;
 const line=data.dialogue||/^[—–“"«]/u.test(text.trim());
 const expressive=depth*range*(data.theatre?1.19:1)*(1+life*((line?.13:.045)+.08*Math.sin(take*2.5)));
 const cadence=1+life*(.025*Math.cos(take*2.1)+(line?.012:0)-(/…/u.test(text)?.024:0));
 const rate=clamp(+data.rate||1,.6,2.2);
 const pauses=clamp(Number.isFinite(data.pause)?data.pause:1,0,2.1);
 const pace=rate*speed*cadence*(text.endsWith('…')?1-.055*depth:1);
 const engine=clamp(pace/comp,.72,1.44);
 const base=tone+.21*life*Math.sin(take*1.7)+clamp(Number(data.tone)||0,-3,3);
 return {engine,pace,base,air,child,comp,expressive,contour:neuralContour(text),parts:endings(text).map((p,i)=>({...p,lift:1+life*(.14*Math.cos(take+2*i)+(line?.09:0))})),gap:gap*pauses*(1+.19*life*Math.sin(take*3.7)),whisper:data.mood==='whisper'};
}
// Estimate voicing from the waveform itself. Ignore silence and fricatives.
// Compare a short lag range at a reduced sample rate using normalized differences.
export function fundamental(wave,sr){
 const step=Math.max(1,Math.round(sr/4800)),fs=sr/step;
 const min=Math.floor(fs/430),max=Math.ceil(fs/121),span=Math.round(fs*.032);
 const a=new Float32Array(max+span),d=new Float32Array(max+1),hz=[];
 const stride=Math.max(Math.floor(sr*.052),Math.floor(wave.length/92));
 for(let off=0;off+a.length*step<wave.length;off+=stride){
   let power=0;
   for(let i=0,pos=off;i<a.length;i++){
     let sum=0;for(let j=0;j<step;j++)sum+=wave[pos++];
     a[i]=sum/step;power+=a[i]*a[i];
   }
   if(power<a.length*.00013)continue;
   let accum=0;
   for(let tau=1;tau<=max;tau++){
     let e=0;for(let j=0;j<span;j++)e+=(a[j]-a[j+tau])**2;
     accum+=e;d[tau]=e*tau/(accum+1e-10);
   }
   for(let k=min;k<max;k++)if(d[k]<.205 && d[k]<=d[k+1]&&d[k]<d[k-1]){
     const q=k+clamp(.5*(d[k-1]-d[k+1])/(d[k-1]+d[k+1]-2*d[k]+1e-10),-.5,.5);
     hz.push(fs/q);break;
   }
 }
 return hz.length>=4?hz.sort((a,b)=>a-b)[hz.length>>1]:0;
}
function modulation(plan,x){
 const {contour:c,parts,expressive:e}=plan;
 const k=clamp(x*10-.5,0,9),i=Math.floor(k),j=Math.min(i+1,9),mix=(1-Math.cos((k-i)*Math.PI))/2;
 let pitch=.32*(c[i][0]*(1-mix)+c[j][0]*mix),db=.36*(c[i][1]*(1-mix)+c[j][1]*mix);
 for(const p of parts){
   if(x<p.begin||x>p.end)continue;
   const z=(x-p.begin)/(p.end-p.begin);
   const crest=Math.sin(Math.PI*z),end=.5-.5*Math.cos(Math.PI*clamp((z-.64)/.35,0,1));
   switch(p.tag){
     case 'ask':pitch+=1.32*p.lift*end+.18*crest;break;
     case 'open':pitch+=.68*p.lift*Math.sin(2*Math.PI*z)-.27*end;break;
     case 'exclaim':pitch+=.93*p.lift*crest-.28*end;db+=1.15*crest;break;
     case 'wait':pitch-=.51*end;db-=1.35*end;break;
     case 'comma':pitch+=.29*end;break;
     case 'stop':pitch+=.13*crest-.38*end;break;
   }
   break;
 }
 return [clamp(pitch*e,-2.4,2.65),clamp(db*e,-3.3,2.25)];
}
// Waveform similarity overlap-add. The analysis frame moves with the desired
// tempo, while each overlap follows the phase of the previous sound.
function stretch(x,len,sr){
 const hop=Math.round(.021*sr),rad=Math.floor(.0077*sr);
 if(x.length<hop*4||len<hop*4||Math.abs(len/x.length-1)<.037)return x;
 const y=new Float32Array(len),win=Float32Array.from({length:hop},(_,i)=>.5-.5*Math.cos(Math.PI*i/hop));
 y.set(x.subarray(0,hop*2));
 function score(dst,src,step){
   let xy=0,yy=1e-9,xx=1e-9;
   for(let j=0;j<hop;j+=step){const a=y[dst+j],b=x[src+j];xy+=a*b;xx+=a*a;yy+=b*b;}
   return xy/Math.sqrt(xx*yy);
 }
 const dec=Math.max(3,Math.round(sr/6200));
 for(let dst=hop;dst<len;dst+=hop){
   const anchor=Math.min(x.length-2*hop,Math.round(dst*(x.length-hop)/(len-hop)));
   const start=Math.max(0,anchor-rad),end=Math.min(anchor+rad,x.length-2*hop);
   let best=anchor,quality=score(dst,anchor,dec);
   if(dst+2*hop>len){
     const count=len-dst,src=x.length-count;
     for(let i=0;i<count;i++){const k=i<hop?win[i]:1;y[dst+i]=y[dst+i]*(1-k)+x[src+i]*k}
     break;
   }
   for(let s=start;s<=end;s+=dec){
     const q=score(dst,s,dec)-Math.abs(s-anchor)*.04/rad;
     if(q>quality){quality=q;best=s}
   }
   const c=best;
   for(let s=Math.max(start,c-dec);s<=Math.min(end,c+dec);s++){
     const q=score(dst,s,dec)-Math.abs(s-anchor)*.04/rad;
     if(q>quality){quality=q;best=s}
   }
   for(let j=0;j<hop;j++)y[dst+j]+=win[j]*(x[best+j]-y[dst+j]);
   y.set(x.subarray(best+hop,best+hop*2),dst+hop);
 }
 return y;
}
export function perform(wave,sr,plan){
 if(!wave?.length||wave.length<96)return wave;
 const f0=plan.child&&!plan.whisper?fundamental(wave,sr):0;
 // Blend the measured correction with the designed register. Keep each actor's
 // original melody instead of forcing each vowel to a constant pitch.
 const transport=f0?clamp((plan.child/f0)*.60+plan.comp*.40,1.08,1.325):plan.comp;
 const tune=transport*2**(plan.base/12);
 const buffer=new Float32Array(Math.ceil(wave.length/tune*1.20)+16);
 const hop=Math.round(sr*.009);
 let pos=1,n=0,lp=0,sum=0,active=0,peak=0;
 const anchors=Array.from({length:101},(_,i)=>modulation(plan,i/100));
 function controls(p){
   const k=clamp(p*100/wave.length,0,99.999),i=k|0,t=k-i;
   return [tune*2**(((1-t)*anchors[i][0]+t*anchors[i+1][0])/12),10**(((1-t)*anchors[i][1]+t*anchors[i+1][1])/20)];
 }
 let [step,amp]=controls(0);
 while(pos+2<wave.length){
   const [next,level]=controls(pos+step*hop),d=(next-step)/hop,g=(level-amp)/hop;
   for(let k=0;k<hop&&pos+2<wave.length;k++){
     const i=pos|0,t=pos-i,a=wave[i-1],b=wave[i],c=wave[i+1],z=wave[i+2];
     const x=b+.5*t*(c-a+t*(2*a-5*b+4*c-z+t*(3*(b-c)+z-a)));
     lp+=.48*(x-lp);
     const s=(x+(x-lp)*plan.air)*amp;
     if(Math.abs(s)>.004){sum+=s*s;active++}
     peak=Math.max(peak,Math.abs(s));buffer[n++]=s;
     pos+=step;step+=d;amp+=g;
   }
 }
 if(!Number.isFinite(sum+peak)||n<16||n>buffer.length)throw Error('A geração produziu um áudio inválido.');
 const gain=Math.min(.93/Math.max(.001,peak),clamp((plan.whisper?.059:.083)/Math.sqrt(sum/Math.max(1,active)+1e-8),.48,2));
 const real=stretch(buffer.subarray(0,n),Math.round(wave.length*plan.engine/plan.pace),sr);
 const fade=Math.floor(.003*sr);
 let quiet=0;
 for(let i=real.length-1;i>0&&Math.abs(real[i])<.002;i--)quiet++;
 const ending=plan.parts.at(-1)?.tag;
 const pad=Math.max(0,Math.round(sr*plan.gap*.001*(ending==='wait'?1.55:ending==='plain'?.12:ending==='comma'?.48:1)/plan.pace)-quiet);
 const out=new Float32Array(real.length+pad);
 for(let i=0;i<real.length;i++)out[i]=real[i]*gain*Math.min(1,i/fade,(real.length-i-1)/fade);
 return out;
}
