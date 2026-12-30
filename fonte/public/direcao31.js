(function(root){
'use strict';
const styles={
 'voz dramatica':'drama',dramatico:'drama',dramatica:'drama',drama:'drama',sussurrar:'whisper',susurrar:'whisper',sussurro:'whisper','voz baixa':'whisper',calma:'calm',calmo:'calm',triste:'sad',alegre:'happy',enfase:'emphasis',rapido:'fast',devagar:'slow',normal:'',natural:'','fim':'','/sussurrar':'','/voz dramatica':''
};
const gestures={respirar:'breath',respira:'breath',respiracao:'breath',suspirar:'sigh',suspiro:'sigh',rir:'laugh',risada:'laugh'};
const tones={drama:[.9,-.75,1.56,1.6],whisper:[.91,-.5,.63,1.1],calm:[.88,-.25,.64,1.3],sad:[.84,-1.25,.75,1.55],happy:[1.08,1.2,1.25,.82],emphasis:[.95,.93,1.55,1.3],fast:[1.22,0,1,.77],slow:[.8,0,1,1.45]};
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
function parse(chunk,state){
 const s=chunk.text,parts=[];
 function push(start,end){
  const raw=s.slice(start,end),text=raw.trim();if(!text)return;
  start+=raw.search(/\S/u);end=start+text.length;
  let page=chunk.page;
  const boundaries=[];
  for(const b of chunk.boundaries||[]){
   if(b.offset<=start)page=b.page;
   else if(b.offset<end)boundaries.push({offset:b.offset-start,page:b.page});
  }
  const fx={style:state.style||'',gesture:state.gesture||'',pause:state.pause||0};
  state.gesture='';state.pause=0;
  parts.push({...chunk,text,page,boundaries,endPage:boundaries.at(-1)?.page??page,fx});
 }
 let last=0;
 for(const match of s.matchAll(/\[([^\[\]\n]{1,40})\]/gu)){
  const key=norm(match[1]),pause=key.match(/^pausa(?:\s+(\d{1,4})(?:\s*(ms|s))?)?$/);
  if(!pause&&!Object.hasOwn(styles,key)&&!Object.hasOwn(gestures,key))continue;
  push(last,match.index);
  if(pause)state.pause=Math.min(5000,(state.pause||0)+(pause[1]?Number(pause[1])*(pause[2]==='s'?1000:1):550));
  else if(Object.hasOwn(styles,key))state.style=styles[key];
  else state.gesture=gestures[key];
  last=match.index+match[0].length;
 }
 push(last,s.length);return parts;
}
function apply(u,fx){
 if(!fx)return;
 const [speed,tone,depth,pause]=tones[fx.style]||[1,0,1,1];
 u.luna31={...fx,tone,depth,rest:pause};
 u.rate=Math.max(.6,Math.min(2.2,u.rate*speed));
 if(!u.voice?.kokoro){
  u.pitch=Math.max(.5,Math.min(1.7,u.pitch*2**(tone/12)));
  if(fx.style==='whisper')u.volume=.37;
  if(fx.gesture)u.luna31.pause=Math.min(5000,fx.pause+350);
 }
}
function tune(request,fx){
 if(!fx)return;
 if(fx.style){
  request.tone=(Number(request.tone)||0)+fx.tone;
  request.depth=fx.depth;request.pause=fx.rest;
  request.theatre=fx.style==='drama'||fx.style==='emphasis';
  request.mood=fx.style==='whisper'?'whisper':'plain';
 }
 if(fx.gesture)request.gesture31=fx.gesture;
}
root.LunaDirecao31={parse,apply,tune};
})(globalThis);
