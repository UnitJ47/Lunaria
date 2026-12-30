'use strict';
// Runtime telemetry only. No file contents or identifiers go into this monitor.
globalThis.MosaicoPower=(()=>{
 const $=id=>document.getElementById(id);
 const state={rtt:0,ok:0,recovered:0,slow:0,gpu:0,cpu:0,limitedUntil:0,active:0,probes:0};
 const now=()=>Date.now(),profile=()=>$('pace16')?.value||'auto';
 let pressureUntil=0,delay=0,lastProbe=0,probing=null,nextSlot=0;
 const coreCount=navigator.hardwareConcurrency||2,mem=navigator.deviceMemory||4;
 function pressure(){
   const h=performance.memory;
   if(h?.jsHeapSizeLimit&&h.usedJSHeapSize>h.jsHeapSizeLimit*.79)pressureUntil=now()+6000;
   return now()<pressureUntil;
 }
 // Lower concurrency only for new jobs. Never evict work already in flight.
 function workers(base,top){
   if(pressure()||profile()==='light')return Math.min(2,base);
   return profile()==='max'?top:base;
 }
 function ocr(){return profile()==='light'||mem<4||coreCount<4||pressure()?1:profile()==='max'&&mem>=8&&coreCount>=8?3:2}
 function ready(){return navigator.onLine!==false&&now()>=state.limitedUntil&&now()>=nextSlot}
 function lanes(){return profile()==='light'||state.rtt>780||pressure()?1:2}
 function budget(single){
   const estimate=state.rtt||460;
   return single?Math.round(Math.min(950,Math.max(350,estimate*1.55))):Math.round(Math.max(1850,Math.min(3000,estimate*2.4+430)));
 }
 function tail(){return Math.round(Math.min(320,Math.max(105,(state.rtt||360)*.52)))}
 function begin(){state.active++;nextSlot=now()+495;return now()}
 function settle(start,good,lost,aborted){
   state.active=Math.max(0,state.active-1);
   if(good){
     const t=now()-start;
     state.rtt=Math.round(state.rtt?state.rtt*.7+t*.3:t)||1;state.ok+=good;
     state.slow=0;
   }else if(lost){
     state.slow++;
     if(aborted)nextSlot=now()+Math.min(12000,950*state.slow);
     if(!aborted)probe();
   }
 }
 function probe(){
   if(probing||now()-lastProbe<2000)return;
   lastProbe=now();state.probes++;
   probing=fetch('/api/capacity',{cache:'no-store',signal:AbortSignal.timeout(2500)})
    .then(r=>r.ok?r.json():null).then(data=>{
      if(data?.googleMs>0)state.limitedUntil=now()+data.googleMs;
    }).catch(()=>{}).finally(()=>probing=null);
 }
 function display(){
   if(!$('network30'))return;
   const engine=globalThis.MosaicoEngine30?.activity;
   const use=$('textmode').value==='turbo',high=profile()==='max';
   const rest=Math.max(state.limitedUntil,engine?.retryAt||0);
   const seconds=Math.ceil((rest-now())/1000);
   $('network30').textContent=!use?'Só no aparelho':navigator.onLine===false?'Sem conexão':seconds>0?'Pausa de rede · '+seconds+' s':state.active?'Recebendo tradução':state.rtt?'Média recente · '+state.rtt+' ms':'Aguardando lote';
   $('profile30').textContent=high?'Potência máxima':profile()==='light'?'Uso leve':'Equilibrado';
   $('local30').textContent=(engine?.local||0)+(engine?.local===1?' ativo · ':' ativos · ')+(engine?.waiting||0)+' na fila';
   $('raster30').textContent=state.gpu?'WebGL 2 · '+state.gpu+' imagens':state.cpu?'CPU · '+state.cpu+' imagens':high?'GPU automática':'CPU automática';
   $('relief30').textContent=pressure()?'Reduzindo tarefas para liberar memória':state.recovered===1?'1 trecho recuperado no aparelho':state.recovered.toLocaleString('pt-BR')+' trechos recuperados no aparelho';
   $('boost30').setAttribute('aria-pressed',String(high&&use));
   $('boost30').textContent=high&&use?'✓ Potência máxima':'Ativar potência máxima';
   $('private30').setAttribute('aria-pressed',String(!use));
   $('privacy30').textContent=use?'O modo híbrido pode enviar texto ao Google e ao MyMemory, inclusive o texto extraído de imagens. Os arquivos ficam no aparelho.':'A tradução usa modelos do aparelho. Alguns idiomas podem exigir download do modelo.';
   $('summary30').textContent=(use?'Híbrido':'No aparelho')+' · '+$('profile30').textContent.toLowerCase();
 }
 function gpu(used){if(used)state.gpu++;else state.cpu++}
 const recover=n=>state.recovered+=n;
 const init=()=>{
   const trigger=(id,val)=>{const el=$(id);el.value=val;el.dispatchEvent(new Event('change',{bubbles:true}))};
   $('boost30').onclick=()=>{trigger('textmode','turbo');trigger('pace16','max');display()};
   $('private30').onclick=()=>{trigger('textmode','local');display()};
   $('balanced30').onclick=()=>{trigger('pace16','auto');display()};
   for(const id of ['textmode','pace16','direction29'])$(id).addEventListener('change',()=>queueMicrotask(display));
   $('live30').addEventListener('toggle',display);
   window.addEventListener('online',()=>{probe();display()});
   window.addEventListener('offline',display);
   setInterval(()=>{
     const t=performance.now();
     if(!document.hidden&&delay&&t-delay>1450&&t-delay<4500)pressureUntil=now()+4200;
     delay=document.hidden?0:t;
     if(!document.hidden&&$('live30').open)display();
   },1000);
   display()
 };
 document.addEventListener('DOMContentLoaded',init,{once:true});
 return {profile,pressure,workers,ocr,ready,lanes,budget,tail,begin,settle,recover,gpu,display,probe,state};
})();
