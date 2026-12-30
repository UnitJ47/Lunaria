'use strict';
(function(root){
 const $=id=>document.getElementById(id),dialog=$('v17'),panel=$('v17-canvas'),pen=panel.getContext('2d');
 const settings={conto:[100,0,100],fala:[115,.25,65],calma:[60,-.5,155],cena:[150,.5,120]};
 const bios={
 Edresson:'Leitura pausada',Faber:'Ágil e claro',Cadu:'Conversa animada',Jeff:'Leitura tranquila',
 Dora:'Narração envolvente',Alex:'Pausas de contador de histórias',Santa:'Ritmo contemplativo',
 Clara:'Histórias ao anoitecer',Cecília:'Falas cheias de energia',Luna:'Suave e reservada',Flora:'Voz de conversa',Bia:'Narração serena',
 Caio:'Leitura próxima e expressiva',Davi:'Voz grave e pausada',Tomás:'Diálogos vivos',Ravi:'Ritmo equilibrado',Vicente:'Histórias de mistério',
 Lia:'Curiosa, com finais mais leves',Leo:'Aventureiro, com ritmo ágil'
 };
 let active,api,frame=0,map={},custom='',saved=true;
 const fields=['depth','tone','pause'];
 const bind=k=>$('v17-'+k);
 function load(key,def){try{return localStorage.getItem('mosaico17-'+key)??def}catch{return def}}
 function persist(key,value){try{localStorage.setItem('mosaico17-'+key,value);return true}catch{return false}}
 try{
   const data=JSON.parse(load('tuning','{}'));
   if(data&&typeof data==='object'&&!Array.isArray(data))map=data
 }catch{}
 custom=load('diction','').slice(0,3500);
 const at=id=>Array.isArray(map[id])&&map[id].length===3&&map[id].every(Number.isFinite)?map[id]:settings.conto;
 function tuning(id){const [d,t,p]=at(id);return {depth:d/100,tone:t,pause:p/100}}
 function preview(){
   const example=bind('text').value.trim();
   bind('listen').disabled=!/[\p{L}\p{N}]/u.test(example);
   bind('result').textContent=FalaBR.prepare(NexoReaderBuffer.normalizeSpeech(example),custom)||'Escreva uma frase para testar.';
 }
 function status(t){if(dialog.open)bind('status').textContent=t}
 function redraw(samples,part){
   const w=panel.width,h=panel.height,n=74;
   pen.clearRect(0,0,w,h);
   for(let i=0;i<n;i++){
     const v=samples?samples[i]:.045+.08*Math.abs(Math.sin(5*i/n*Math.PI))*Math.abs(Math.cos(i*1.23));
     const a=Math.max(4,Math.min(110,v*110));
     pen.fillStyle=samples?(i/n<=part?'#ffdf9f':'#9286a8'):'#dfc6e180';
     pen.beginPath();pen.roundRect(i*w/n+2,(h-a)/2,5,a,3);pen.fill();
   }
 }
 function idle(){cancelAnimationFrame(frame);frame=0;bind('stop').disabled=true;redraw(null,0)}
 function waveform(wave,duration,ac,start,voice){
   if(!dialog.open)return;
   cancelAnimationFrame(frame);
   const values=[];
   let max=0;
   for(let k=0;k<74;k++){
     let v=0;
     for(let i=Math.floor(wave.length*k/74);i<wave.length*(k+1)/74;i+=3)v+=wave[i]*wave[i];
     values.push(Math.sqrt(v));max=Math.max(max,values[k]);
   }
   const sound=values.map(v=>v/Math.max(.0001,max));
   function draw(){
     if(!dialog.open)return;
     const p=Math.min(1,(ac.currentTime-start)/duration);
     redraw(sound,p);
     if(p<1)frame=requestAnimationFrame(draw);
   }
   draw();
 }
 function show(values){
   let i=0;
   for(const k of fields){
     const x=values[i++];bind(k).value=x;
     bind(k+'-value').textContent=k==='tone'?(x>0?'+':'')+x.toLocaleString('pt-BR')+(Math.abs(x)===1?' semitom':' semitons'):x+'%';
   }
   for(const el of bind('presets').children)el.setAttribute('aria-pressed',String(settings[el.dataset.style].every((x,i)=>x===values[i])));
   bind('saved').textContent=saved?'Ajustes individuais de '+active.name+' neste navegador.':'Ajustes válidos só nesta sessão.';
 }
 function sync(v){
   active=v;
   bind('select').value=v.id;bind('name').textContent=v.name;
   bind('role').textContent=v.juvenile?'INFANTIL SIMULADA':v.expressive?'EXPRESSIVA EM PORTUGUÊS':v.style.startsWith('br_')?'LEITURA RÁPIDA':'NARRAÇÃO';
   bind('tag').textContent=bios[v.name]||'Português';
   dialog.dataset.kind=v.juvenile?'young':v.expressive?'expressive':'classic';
   show(at(v.id));preview();
 }
 function apply(values){
   map[active.id]=values;saved=persist('tuning',JSON.stringify(map));show(values);
   api.changed();status('Ajustes aplicados a '+active.name+'.');
 }
 function setup(a){
   api=a;MosaicoVoices.populate(bind('select'));idle();
   $('open-voice17').onclick=()=>{
     sync(MosaicoVoices.lookup($('voice-select').value));
     dialog.showModal();dialog.scrollTop=0;
     status('A voz é gerada neste computador.');
   };
   $('voice17-close').onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>{api.stop();idle()});
   dialog.addEventListener('keydown',ev=>ev.stopPropagation());
   bind('select').onchange=()=>{const menu=$('voice-select');menu.value=bind('select').value;menu.dispatchEvent(new Event('change'))};
   for(const k of fields){
     const read=()=>fields.map(x=>Number(bind(x).value));
     bind(k).oninput=()=>show(read());
     bind(k).onchange=()=>apply(read());
   }
   for(const el of bind('presets').children)el.onclick=()=>apply(settings[el.dataset.style].slice());
   bind('reset').onclick=()=>apply(settings.conto.slice());
   bind('dict').value=custom;
   function count(){
     const val=bind('dict').value;
     const n=FalaBR.dictionary(val).size;
     const invalid=val.split(/\r?\n/).filter(x=>x.trim()).length-n;
     bind('dict-status').textContent=n+' pronúncia(s)'+(invalid?' · '+invalid+' linha(s) inválida(s) ou repetida(s)':'')+(val!==custom?' · Alterações por salvar':'');
     bind('apply').disabled=invalid>0||val===custom;
   }
   bind('dict').oninput=count;count();
   bind('apply').onclick=()=>{
     custom=bind('dict').value;const ok=persist('diction',custom);
     api.changed();preview();count();
     status(ok?'Pronúncias salvas para todas as vozes.':'Pronúncias aplicadas só nesta sessão.');
   };
   bind('text').oninput=preview;
   bind('listen').onclick=()=>{api.play(NexoReaderBuffer.normalizeSpeech(bind('text').value));bind('stop').disabled=false};
   bind('stop').onclick=()=>api.stop();
 }
 root.AtelieVoz={setup,sync,waveform,idle,tell:status,tuning,dictionary:()=>custom};
})(window);
