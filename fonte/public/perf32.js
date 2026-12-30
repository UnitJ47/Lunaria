/* Estatísticas em uma única passagem, sem ordenar a fila de execução. */
(function(root){
'use strict';
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const names=new WeakMap();
function fileName(file){
 if(!names.has(file))names.set(file,norm(file.name));return names.get(file);
}
function measure(jobs,now=Date.now()){
 const out={done:0,working:0,queued:0,pending:0,waiting:0,staged:0,total:0,finishedUnits:0,progress:0,hybridActive:false,unknown:false,wait:false,activeTime:false,bytes:0,first:Infinity,last:0,unfinished:[],metrics:{cached:0,local:0,online:0},kinds:{image:0,doc:0,text:0}};
 for(const j of jobs){
  const t=j.total||0,n=j.done||0;
  if(j.status==='done'){out.done++;out.progress++}
  else{
   if(t)out.progress+=Math.min(.99,n/t);else out.unknown=true;
   out.unfinished.push(j);
   switch(j.status){
    case 'work':if(j.settings?.mode==='turbo')out.hybridActive=true;out.activeTime=true;out.working++;break;
    case 'pausing':out.working++;break;
    case 'ready':out.queued++;out.activeTime=true;break;
    case 'wait':out.wait=true;out.activeTime=true;out.pending++;break;
    case 'error':out.pending++;break;
    case 'staged':out.staged++;out.waiting++;break;
    case 'paused':out.waiting++;break;
   }
  }
  if(j.started){out.first=Math.min(out.first,j.started);out.last=Math.max(out.last,j.ended||now)}
  out.bytes+=j.file?.size||0;out.total+=t;out.finishedUnits+=Math.min(t,n);
  if(j.metrics){out.metrics.cached+=j.metrics.cached||0;out.metrics.local+=j.metrics.local||0;out.metrics.online+=j.metrics.online||0}
  if(j.kind in out.kinds)out.kinds[j.kind]++;
 }
 out.percent=jobs.length?Math.floor(100*out.progress/jobs.length):0;
 if(out.activeTime)out.last=now;
 return out;
}
const api={measure,fileName,norm};root.LunaPerf32=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
