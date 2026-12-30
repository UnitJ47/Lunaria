/* A lista é incluída no aplicativo. Cada transmissão só começa por solicitação. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const add=(el,h,where='beforeend')=>el.insertAdjacentHTML(where,h);
const mark='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/></svg>';
add($('finder31'),'<button type="button" id="listen32" class="lb31" title="Trilha sonora (Alt+M)" aria-label="Trilha sonora">'+mark+'<span>Música</span><i class="levels32"><i></i><i></i><i></i></i></button>','beforebegin');
add($('cinema-tools'),'<button id="radioCinema32" class="quiet" title="Trilha sonora" aria-label="Trilha sonora">'+mark+'</button>');
add(document.body,`<aside id="mini32" hidden aria-label="Música atual"><button id="miniName32" title="Abrir player"></button><button id="miniPlay32" aria-label="Pausar ou tocar">Ⅱ</button><button id="miniNext32" aria-label="Próxima faixa">▶|</button><button id="miniX32" aria-label="Recolher player">×</button></aside>
<dialog id="radio32" class="lnDialog" aria-labelledby="musicTitle32">
<header class="lnRow"><div><small>RÁDIO LUNÁRIA</small><h2 id="musicTitle32">Trilha sonora</h2></div><button class="lb31" id="closeRadio32">Minimizar</button></header>
<div class="now32"><div class="record32" aria-hidden="true"><i></i></div><div class="nowCopy32">
<small id="musicMeta32">Carregando catálogo…</small><h3 id="song32">Escolha uma música</h3>
<div class="credit32">Kevin MacLeod · <a target="_blank" rel="noopener noreferrer" href="https://incompetech.com/music/royalty-free/music.html">Incompetech</a> · <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
<div class="lnRow transport32"><button id="mix32" aria-label="Embaralhar" title="Embaralhar">⤨</button><button id="prevSong32" aria-label="Faixa anterior" title="Faixa anterior">|◀</button><button id="play32" aria-label="Reproduzir">▶</button><button id="nextSong32" aria-label="Próxima faixa" title="Próxima faixa">▶|</button><button id="loop32" title="Repetir" aria-label="Repetição">↻</button><button id="heart32" aria-label="Adicionar aos favoritos" title="Favoritar">♡</button><button id="stopSong32" aria-label="Parar música" title="Parar">■</button></div>
<div class="timeline32"><time id="pos32">0:00</time><input type="range" min="0" max="100" step=".1" id="time32" aria-label="Posição da faixa" value="0"><time id="durSong32">0:00</time></div></div></div>
<div class="soundOpts32">
<button id="mute32" class="lb31" title="Silenciar ou restaurar volume">Som</button><input id="songVol32" type="range" min="0" max="100" aria-label="Volume da música"><output id="soundLevel32"></output>
<label><input type="checkbox" id="duck32"> Baixar durante a fala</label><select id="sleep32" aria-label="Temporizador da música"><option value="0">Sem temporizador</option><option value="5">5 minutos</option><option value="15">15 minutos</option><option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option><option value="90">1 h 30 min</option></select></div>
<div class="lnRow status32"><span id="songStatus32" role="status">O áudio usa internet quando você aperta play.</span><span id="timer32"></span></div>
<nav class="lnRow tabsMusic32" aria-label="Coleções de música"><button data-group="all">Catálogo</button><button data-group="stars">Favoritas</button><button data-group="queue">Fila</button><button data-group="past">Recentes</button><button id="clearMusic32" hidden>Limpar</button></nav>
<div id="filtersMusic32"><input type="search" id="songSearch32" placeholder="Buscar faixa…" aria-label="Buscar música"><select aria-label="Clima" id="mood32"><option value="">Todos os climas</option></select><select id="genre32" aria-label="Gênero"><option value="">Todos os gêneros</option></select>
<select aria-label="Ordenar músicas" id="sortSong32"><option value="">Seleção</option><option value="title">A – Z</option><option value="long">Mais longas</option><option value="short">Mais curtas</option><option value="slow">Mais lentas</option><option value="quick">Mais rápidas</option></select></div>
<div class="lnRow"><small id="musicCount32"></small><button class="tiny32" id="resetMusic32">Limpar filtros</button><button class="tiny32" id="random32">Surpreenda-me</button></div>
<div id="songRows32" role="list" aria-label="Faixas"></div><div class="lnRow pagesMusic32"><button class="lb31" id="listBack32">Anterior</button><span id="listNum32"></span><button class="lb31" id="listNext32">Próxima</button></div>
</dialog>`);
const dlg=$('radio32'),sound=new Audio();
sound.preload='none';const tidy=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
const status=text=>$('songStatus32').textContent=text;
let state={};try{state=JSON.parse(localStorage.getItem('lunaria-songs32'))||{}}catch{}
const starred=new Set(state.stars||[]),tracks=new Map();
let queue=state.queue||[],history=state.past||[],all=[],visible=[],order=[],bag=[],trail=[],anchor=null,mixed=false,tab='all',page=0,current,request=0,fails=0,recovering=false,speaking=false,minimized=false,fade,sleep=0,tick,loading=null,timer=null,desired=false;
const PAGE=32,bookmarks=()=>({stars:[...starred],queue,past:history,active:current?.id,volume:+$('songVol32').value,duck:$('duck32').checked,loop:state.loop,mix:!!state.mix,muted:sound.muted});
function save(){try{localStorage.setItem('lunaria-songs32',JSON.stringify(bookmarks()))}catch{}}
$('songVol32').value=state.volume??18;$('duck32').checked=state.duck!==false;sound.muted=!!state.muted;
const pressed=(id,on)=>$(id).setAttribute('aria-pressed',!!on);
function volume(smooth=false){
 const v=+$('songVol32').value,soft=$('duck32').checked&&speaking,target=v/100*(soft?.21:1);
 $('soundLevel32').value=Math.round(target*100)+'%';$('mute32').textContent=sound.muted?'Mudo':'Som';pressed('mute32',sound.muted);
 clearInterval(fade);
 const start=sound.volume,t0=performance.now();
 if(!smooth||sound.paused)sound.volume=target;
 else fade=setInterval(()=>{const f=Math.min(1,(performance.now()-t0)/220);sound.volume=Math.min(1,Math.max(0,start+(target-start)*f));if(f===1)clearInterval(fade)},25);
}
volume();
window.LunaMusic32={speaking(active){if(active!==speaking){speaking=active;volume(true)}},open};
function controls(){
 const live=!sound.paused&&!sound.ended;
 document.body.classList.toggle('playing32',live);
 $('mini32').hidden=dlg.open||minimized||!current||!sound.getAttribute('src');
 $('play32').textContent=$('miniPlay32').textContent=live?'Ⅱ':'▶';
 $('play32').setAttribute('aria-label',live?'Pausar':'Reproduzir');
 pressed('mix32',state.mix);pressed('loop32',state.loop);$('loop32').textContent=['↻','↻ ∞','↻ 1'][state.loop||0];
 $('loop32').title=['Repetição desligada','Repetir lista','Repetir faixa'][state.loop||0];$('loop32').setAttribute('aria-label',$('loop32').title);
 if(!current)return;
 $('miniName32').textContent=$('song32').textContent=current.title;
 $('musicMeta32').textContent=[current.genre,current.tags[0],current.bpm?current.bpm+' bpm':''].filter(Boolean).join('  ·  ');
 $('heart32').textContent=starred.has(current.id)?'♥':'♡';pressed('heart32',starred.has(current.id));
 $('heart32').setAttribute('aria-label',starred.has(current.id)?'Remover dos favoritos':'Adicionar aos favoritos');
}
function timeline(){
 const total=Number.isFinite(sound.duration)?sound.duration:current?.sec||1;
 $('time32').max=total;$('time32').value=sound.currentTime||0;
 $('pos32').textContent=clock(sound.currentTime||0);$('durSong32').textContent=clock(total);
}
function favorite(t){if(!t)return;if(starred.has(t.id))starred.delete(t.id);else starred.add(t.id);save();controls();render()}

add($('filtersMusic32'),`<details id="playlist33"><summary>Montar playlist <small id="totalList33"></small></summary>
 <div class="btns33" id="mixFilter33">
 <select id="speedSong33" aria-label="Andamento"><option value="">Todos os andamentos</option><option value="slow">Calmo · até 80 bpm</option><option value="med">Moderado · 81 a 119</option><option value="fast">Vivo · 120 ou mais</option></select>
 <select id="lenSong33" aria-label="Duração"><option value="">Qualquer duração</option><option value="brief">Menos de 2 min</option><option value="mid">2 a 4 min</option><option value="big">Mais de 4 min</option></select>
 <label><input type="checkbox" id="recentSong33"> Ocultar últimas 50</label>
 <label><input type="checkbox" id="queuedSong33"> Ocultar as da fila</label></div>
 <div class="btns33"><button id="queuePage33">Enfileirar página</button><button id="queueMix33">Sortear 10</button><button id="queueUndo33">Desfazer fila</button><button id="showSong33">Localizar atual</button>
 <button id="saveList33">Exportar playlist</button><button id="openList33">Importar playlist</button><input type="file" id="listFile33" accept=".json" hidden></div>
 <div class="btns33"><span>Volume</span><button data-vol33="8">8%</button><button data-vol33="20">20%</button><button data-vol33="40">40%</button><span>Alt + ↑ ou ↓</span></div></details>`,'afterend');
let lastQueue=null;
function makeSongFilter(){
 const a=$('speedSong33').value,b=$('lenSong33').value;
 const recent=$('recentSong33').checked?new Set(history):null,upcoming=$('queuedSong33').checked?new Set(queue):null;
 return t=>(!a||t.bpm>0&&(a==='slow'?t.bpm<=80:a==='med'?t.bpm>80&&t.bpm<120:t.bpm>=120))&&
  (!b||(b==='brief'?t.sec<120:b==='mid'?t.sec>=120&&t.sec<=240:t.sec>240))&&
  !recent?.has(t.id)&&!upcoming?.has(t.id)
}
function replaceQueue(ids,txt){
 lastQueue=queue.slice();queue=[...new Set(ids)].filter(k=>tracks.has(k));save();render();status(txt+' · '+queue.length+' na fila')
}
function enqueue33(roll){
 let pool=(roll?visible:visible.slice(page*PAGE,page*PAGE+PAGE)).filter(t=>!queue.includes(t.id)&&t!==current);
 if(roll){
  for(let n=pool.length-1;n>0;n--){let i=Math.floor(Math.random()*(n+1));[pool[n],pool[i]]=[pool[i],pool[n]]}
  pool=pool.slice(0,10)
 }
 if(!pool.length)return status('Nenhuma faixa nova na seleção.');
 replaceQueue([...queue,...pool.map(t=>t.id)],'Adicionadas '+pool.length)
}
$('queuePage33').onclick=()=>enqueue33(false);
$('queueMix33').onclick=()=>enqueue33(true);
$('queueUndo33').onclick=()=>{if(lastQueue){const before=lastQueue;lastQueue=null;queue=before;save();render();status('Fila restaurada.')}};
$('saveList33').onclick=()=>LunaTools33.dl('Playlist_Lunaria.json',JSON.stringify({lunaria:33,fila:queue,favoritas:[...starred]},null,2),'application/json');
$('openList33').onclick=()=>$('listFile33').click();
$('listFile33').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>200000)throw Error();
  await load();const x=JSON.parse(await file.text());
  if(x?.lunaria!==33||![x.fila,x.favoritas].every(list=>Array.isArray(list)&&list.length<=all.length&&list.every(k=>tracks.has(k))))throw Error();
  for(const k of x.favoritas)starred.add(k);
  replaceQueue([...queue,...x.fila],'Playlist adicionada');controls();
 }catch{status('Use um arquivo de playlist da Lunária com músicas do catálogo.')}
};
$('showSong33').onclick=()=>{
 if(!current)return;
 tab='all';$('resetMusic32').click();page=Math.floor(visible.indexOf(current)/PAGE);render();
 dlg.querySelector('.current32')?.scrollIntoView({block:'nearest'})
};
const vol33=n=>{$('songVol32').value=n;$('songVol32').oninput()};
for(const btn of dlg.querySelectorAll('[data-vol33]'))btn.onclick=()=>vol33(btn.dataset.vol33);
dlg.addEventListener('keydown',e=>{if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();vol33(+$('songVol32').value+(e.key==='ArrowUp'?5:-5))}});
for(const id of ['recentSong33','queuedSong33'])$(id).onchange=()=>render(true);
$('sleep32').add(new Option('Fim da faixa','end'));


function render(reset=false){
 if(reset)page=0;
 const search=tidy($('songSearch32').value.trim()),mood=$('mood32').value,genre=$('genre32').value;
 const manual=tab==='queue'||tab==='past',songPass=makeSongFilter();
 visible=(tab==='all'?all:(tab==='stars'?[...starred]:tab==='queue'?queue:history).map(id=>tracks.get(id)).filter(Boolean)).filter(t=>manual||songPass(t)&&(!search||t.match.includes(search))&&(!mood||t.tags.includes(mood))&&(!genre||t.genre===genre));
 const cmp={title:(a,b)=>a.title.localeCompare(b.title,'pt-BR'),long:(a,b)=>b.sec-a.sec,short:(a,b)=>a.sec-b.sec,slow:(a,b)=>(a.bpm||999)-(b.bpm||999),quick:(a,b)=>b.bpm-a.bpm}[$('sortSong32').value];
 if(cmp&&!manual)visible.sort(cmp);
 $('mixFilter33').hidden=manual;
 $('queueUndo33').disabled=!lastQueue;
 $('totalList33').textContent=' · '+queue.length+' na fila · '+clock(queue.reduce((s,k)=>s+(tracks.get(k)?.sec||0),0));
 const max=Math.max(1,Math.ceil(visible.length/PAGE));page=Math.min(page,max-1);
 for(const el of dlg.querySelectorAll('[data-group]'))el.setAttribute('aria-pressed',el.dataset.group===tab);
 $('filtersMusic32').hidden=$('resetMusic32').hidden=manual;$('clearMusic32').hidden=!manual||!visible.length;
 $('listNum32').textContent=(page+1)+' de '+max;$('listBack32').disabled=page===0;$('listNext32').disabled=page+1===max;
 $('random32').disabled=!visible.length;
 const mins=Math.round(visible.reduce((n,t)=>n+t.sec,0)/60);
 $('musicCount32').textContent=visible.length.toLocaleString('pt-BR')+(visible.length===1?' faixa · ':' faixas · ')+Math.floor(mins/60)+' h '+mins%60+' min';
 const box=$('songRows32'),pos=box.scrollTop;box.replaceChildren();
 if(!visible.length)box.textContent=tab==='queue'?'Use + para escolher as próximas músicas.':tab==='stars'?'Marque o coração de uma música para guardá-la.':'Nenhuma faixa encontrada.';
 for(const t of visible.slice(page*PAGE,page*PAGE+PAGE)){
  const row=document.createElement('div');row.className='songRow32';row.setAttribute('role','listitem');
  row.classList.toggle('current32',t===current);
  box.append(row);
  function button(label,name,handler){const b=document.createElement('button');b.textContent=label;b.title=name;b.setAttribute('aria-label',name+' · '+t.title);b.onclick=handler;row.append(b);return b}
  const play=button(t.title,'Tocar',()=>{if(tab==='queue'){lastQueue=null;}if(tab==='queue')queue=queue.filter(x=>x!==t.id);startList(t)});
  const meta=document.createElement('small');meta.textContent=t.genre+' · '+t.tags.slice(0,2).join(', ');play.append(meta);
  if(t.bpm)meta.textContent+=' · '+t.bpm+' bpm';
  if(tab==='queue'){
   row.classList.add('queueRow33');
   const i=queue.indexOf(t.id);
   for(const d of [-1,1])button(d<0?'↑':'↓',d<0?'Subir':'Descer',()=>{
    const ids=queue.slice();[ids[i],ids[i+d]]=[ids[i+d],ids[i]];page=Math.floor((i+d)/PAGE);replaceQueue(ids,'Nova posição '+(i+d+1))
   }).disabled=i+d<0||i+d>=queue.length
  }
  const time=document.createElement('time');time.textContent=clock(t.sec);row.append(time);
  button(starred.has(t.id)?'♥':'♡','Favoritar',()=>favorite(t)).setAttribute('aria-pressed',starred.has(t.id));
  const queued=queue.includes(t.id);
  button(queued?'−':'+',queued?'Tirar da fila':'Tocar depois',()=>{
   lastQueue=queue.slice();if(queued)queue=queue.filter(x=>x!==t.id);else queue.push(t.id);status(queue.length+' na fila');save();render();
  });
 }
 box.scrollTop=reset?0:pos;
}
async function load(){
 if(all.length)return;
 if(loading)return loading;
 loading=(async()=>{
  const res=await fetch('/api/music32/catalog');if(!res.ok)throw Error('O catálogo não abriu. Reabra o executável da versão 33.');
  const list=await res.json();
  for(const t of list){t.match=tidy([t.title,t.genre,t.id,...t.tags].join(' '));tracks.set(t.id,t)}
  all=list;order=list;
  for(const [id,src] of [['genre32',list.map(t=>t.genre)],['mood32',list.flatMap(t=>t.tags)]])
   for(const v of [...new Set(src)].sort((a,b)=>a.localeCompare(b,'pt-BR')))$(id).add(new Option(v,v));
  queue=queue.filter(id=>tracks.has(id));history=history.filter(id=>tracks.has(id));
  current=tracks.get(state.active)||all[0];controls();timeline();render();
 })().finally(()=>loading=null);return loading;
}
function open(){
 const parent=document.fullscreenElement||document.body;
 if(dlg.parentElement!==parent)parent.append(dlg);
 if(!dlg.open)dlg.showModal();minimized=false;controls();load().catch(e=>status(e.message));
}
function startList(t){if(!t)return;order=tab==='queue'?all:visible.length?visible.slice():[t];anchor=null;mixed=false;bag=[];play(t)}
function stop(message='Música parada.'){
 request++;desired=false;clearTimeout(timer);sound.pause();sound.removeAttribute('src');sound.load();timeline();status(message);controls();
}
async function play(t,retry=false,fromTrail=false){
 if(!t)return;
 if(!retry)fails=0;recovering=false;
 const id=++request;
 if(!fromTrail&&current&&t!==current&&sound.src){trail.push(current);if(trail.length>80)trail.shift()}
 current=t;desired=true;clearTimeout(timer);status('Conectando a '+t.title+'…');
 sound.src='/api/music32/'+encodeURIComponent(t.id);volume();controls();timeline();render();save();
 timer=setTimeout(()=>{if(id===request&&desired&&sound.readyState<2)failed()},20000);
 try{await sound.play()}catch(e){
  if(request!==id||!desired||e.name==='AbortError')return;
  if(e.name==='NotAllowedError'){clearTimeout(timer);desired=false;status('Clique em tocar para ativar o som.');controls()}else failed();
 }
}
function failed(){
 if(!desired||recovering)return;recovering=true;
 const token=++request;clearTimeout(timer);sound.pause();
 if(++fails>=3)return stop('Sem conexão ou músicas indisponíveis. Tente novamente mais tarde.');
 status('Faixa indisponível. Tentando a próxima…');
 timer=setTimeout(()=>{if(token===request&&desired)next(false,true)},900);
}
function next(auto=false,retry=false){
 if(!order.length)return;
 if(auto&&state.loop===2)return play(current);
 if(queue.length){lastQueue=null;anchor=anchor||current;const t=tracks.get(queue.shift());bag=bag.filter(x=>x!==t);return play(t,retry)}
 const prior=anchor||current;anchor=null;
 if(state.mix){
  if(!bag.length){
   if(auto&&state.loop!==1&&(mixed||order.length===1))return stop('Lista concluída.');
   bag=order.filter(t=>mixed||t!==prior);mixed=true;
   for(let i=bag.length-1;i>0;i--){const n=Math.floor(Math.random()*(i+1));[bag[i],bag[n]]=[bag[n],bag[i]]}
  }
  return play(bag.pop()||order[0],retry)
 }
 const i=order.indexOf(prior)+1;
 if(i===order.length&&auto&&state.loop!==1)return stop('Lista concluída.');
 play(order[i%order.length],retry);
}
function toggle(){
 if(!current)return;
 if(!sound.getAttribute('src')){startList(visible.includes(current)?current:visible[0]||current);return}
 if(!sound.paused){desired=false;clearTimeout(timer);sound.pause();status('Pausada.')}
 else{desired=true;recovering=false;fails=0;const id=++request;clearTimeout(timer);sound.play().catch(()=>{if(desired&&request===id)failed()})}
}
sound.onplaying=()=>{
 if(!desired||!current)return;clearTimeout(timer);fails=0;
 history=[current.id,...history.filter(x=>x!==current.id)].slice(0,50);save();status('Tocando · '+current.title);controls();if(tab==='past'||$('recentSong33').checked)render()
};
sound.onpause=controls;sound.onended=()=>{if(desired&&$('sleep32').value==='end'){$('sleep32').value='0';$('timer32').textContent='';stop('Fim da faixa.')}else if(desired)next(true)};sound.ontimeupdate=timeline;sound.onloadedmetadata=timeline;
sound.onerror=()=>{if(desired&&sound.getAttribute('src'))failed()};
$('listen32').onclick=$('radioCinema32').onclick=$('miniName32').onclick=open;
$('closeRadio32').onclick=()=>dlg.close();dlg.onclose=controls;
$('miniX32').onclick=()=>{minimized=true;controls()};
$('nextSong32').onclick=$('miniNext32').onclick=()=>next();
$('play32').onclick=$('miniPlay32').onclick=toggle;
$('stopSong32').onclick=()=>stop();
$('prevSong32').onclick=()=>{if(!current)return;play(trail.pop()||order[(order.indexOf(current)-1+order.length)%order.length],false,true)};
$('time32').oninput=e=>{if(Number.isFinite(sound.duration))sound.currentTime=Number(e.target.value)};
$('songVol32').oninput=()=>{sound.muted=false;volume();save()};$('mute32').onclick=()=>{sound.muted=!sound.muted;volume();save()};
$('duck32').onchange=()=>{volume(true);save()};
$('heart32').onclick=()=>favorite(current);
$('mix32').onclick=()=>{state.mix=!state.mix;mixed=false;bag=[];controls();save();status(state.mix?'Ordem aleatória.':'Ordem da lista.')};
$('loop32').onclick=()=>{state.loop=((state.loop||0)+1)%3;controls();save();status($('loop32').title)};
$('sleep32').onchange=e=>{
 clearInterval(tick);const mins=Number(e.target.value);$('timer32').textContent='';if(e.target.value==='end'){$('timer32').textContent='Parar ao terminar';return}if(!mins)return;
 sleep=Date.now()+mins*60000;
 function update(){
  const left=Math.ceil((sleep-Date.now())/1000);$('timer32').textContent='Parar em '+clock(left);
  if(left<=0){clearInterval(tick);$('timer32').textContent='';$('sleep32').value='0';stop('Temporizador encerrado.')}
 }
 tick=setInterval(update,1000);update();
};
$('listBack32').onclick=()=>{page--;render();$('songRows32').scrollTop=0};
$('listNext32').onclick=()=>{page++;render();$('songRows32').scrollTop=0};
$('clearMusic32').onclick=()=>{if(tab==='past')history=[];if(tab==='queue'){lastQueue=queue.slice();queue=[];}save();render(true)};
$('random32').onclick=()=>{let pool=visible.filter(t=>t!==current);startList(pool[Math.floor(Math.random()*pool.length)]||visible[0])};
for(const e of dlg.querySelectorAll('[data-group]'))e.onclick=()=>{tab=e.dataset.group;render(true)};
const filters=['songSearch32','mood32','genre32','sortSong32','speedSong33','lenSong33'];
for(const id of filters)$(id).oninput=()=>render(true);
$('resetMusic32').onclick=()=>{$('recentSong33').checked=$('queuedSong33').checked=false;for(const id of filters)$(id).value='';render(true)};
document.addEventListener('keydown',e=>{if(e.altKey&&e.key.toLowerCase()==='m'&&!document.querySelector('dialog[open]')){e.preventDefault();open()}});
})();
