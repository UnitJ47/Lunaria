/* Lunária • pares lógicos. A ordem de leitura é independente da ordem visual. */
(function(root){
'use strict';
function pair(page,count,double,cover){
 const lead=+!!cover;
 const first=!double||page<lead?page:page-((page-lead)%2);
 const last=double&&first>=lead?Math.min(first+1,count-1):first;
 const prev=first<=0?null:Math.max(0,first-(double?2:1));
 const next=last+1<count?last+1:null;
 return {first,last,prev,next};
}
if(typeof document==='undefined'){module.exports={pair};return}
const $=id=>document.getElementById(id),view=$('booktext'),viewer=$('reader-viewer');
if(!view||!viewer)return;
const add=(el,html,where='beforeend')=>el.insertAdjacentHTML(where,html);
add(viewer.querySelector('.viewer-actions'),'<button class="quiet" id="dual32" aria-pressed="false" title="Uma ou duas páginas (D)">Duas páginas</button><button class="quiet" id="fx32" aria-label="Opções de virada e som" title="Folhear e som">Folhear</button>','afterbegin');
add($('viewtotal'),'<span id="range32" hidden></span>','afterend');
add(viewer,`<dialog class="lnDialog" id="turn32"><div class="lnRow"><h2>Folhear o livro</h2><button class="lb31" id="closeTurn32">Fechar</button></div>
<div class="sheetGrid32">
<label>Ordem visual<select id="side32"><option value="auto">Conforme o livro</option><option value="ltr">Esquerda para direita</option><option value="rtl">Direita para esquerda</option></select></label>
<label>Transição<select id="motion32"><option value="leaf">Virar folha</option><option value="slide">Deslizar</option><option value="fade">Dissolver</option><option value="none">Sem animação</option></select></label>
<label>Duração <output id="durOut32"></output><input type="range" min="120" max="800" step="20" value="380" id="dur32"></label>
<label>Som da página <output id="volOut32"></output><input type="range" min="0" max="100" value="22" id="paperVol32"></label>
<label>Tipo de papel<select id="paper32"><option value="thin">Folha fina</option><option value="soft">Papel macio</option><option value="thick">Papel grosso</option></select></label>
<label>Espaço entre páginas <output id="gapOut32"></output><input type="range" id="gap32" min="0" max="38" value="10" step="2"></label>
</div><div class="turnChecks32">
<label><input type="checkbox" id="cover32"> Mostrar a capa sozinha</label>
<label><input type="checkbox" checked id="sound32"> Som de virada</label>
<label><input type="checkbox" id="quiet32" checked> Suavizar o som durante a narração</label>
<label><input type="checkbox" id="pre32" checked> Preparar o próximo par</label>
<label><input type="checkbox" id="spine32" checked> Sombra central</label>
<label><input type="checkbox" id="stamp32" checked> Indicar a página ativa</label>
</div><div class="lnRow"><button class="lb31" id="hear32">Testar som</button><button class="lb31" id="resetTurn32">Restaurar padrão</button><button class="la31" id="toggleTurn32">Duas páginas</button></div>
<p>Use D para alternar a visão e as setas para folhear. Selecione uma página do par para narrar a partir dela. A opção de movimento reduzido do sistema tem prioridade.</p></dialog>`);
const prefs=['cover32','side32','motion32','dur32','paperVol32','paper32','sound32','quiet32','pre32','gap32','spine32','stamp32'];
const defaults={}, get=k=>$(k).type==='checkbox'?$(k).checked:$(k).value;
const set=(k,v)=>{if($(k).type==='checkbox')$(k).checked=!!v;else $(k).value=v};
let opts={};try{opts=JSON.parse(localStorage.getItem('lunaria32-turn')||'{}')||{}}catch{}
let double=!!opts.double,previous=null,current,context,paperBuf=null,flipping,timer,voice=false,seq=0;
const pages=new Map();
function persist(){
 try{localStorage.setItem('lunaria32-turn',JSON.stringify({...Object.fromEntries(prefs.map(id=>[id,get(id)])),double}))}catch{}
}
function direction(book=current?.book){return get('side32')==='auto'?(book?.comic?.mode==='rtl'?'rtl':'ltr'):get('side32')}
const group=(page,total)=>pair(page,total,double,get('cover32'));
function sync(){
 $('dual32').textContent=double?'Uma página':'Duas páginas';
 $('dual32').setAttribute('aria-pressed',String(double));$('toggleTurn32').textContent=$('dual32').textContent;
 $('durOut32').value=get('dur32')+' ms';$('volOut32').value=get('paperVol32')+'%';$('gapOut32').value=get('gap32')+' px';
 view.style.setProperty('--gap32',get('gap32')+'px');
 view.classList.toggle('spine32',get('spine32'));view.classList.toggle('stamp32',get('stamp32'));
}
function refresh(){sync();persist();previous=null;window.LunaView32?.refresh()}
for(const id of prefs){defaults[id]=get(id);if(id in opts)set(id,opts[id]);$(id).oninput=()=>{sync();persist()};
 $(id).onchange=()=>{if(['cover32','side32','pre32'].includes(id))refresh();else{sync();persist()}}}
$('resetTurn32').onclick=()=>{for(const k of prefs)set(k,defaults[k]);double=false;refresh()};
$('dual32').onclick=$('toggleTurn32').onclick=()=>{double=!double;refresh()};
$('fx32').onclick=()=>$('turn32').showModal();$('closeTurn32').onclick=()=>$('turn32').close();
sync();
function rustle(test=false){
 const level=(+get('paperVol32')/100)*(voice&&get('quiet32')?.32:1);
 if(!level||!get('sound32')&&!test)return;
 try{
  const ac=context??=new AudioContext(); if(ac.state==='suspended')ac.resume().catch(()=>{});
  if(!paperBuf){
   paperBuf=ac.createBuffer(1,Math.floor(ac.sampleRate*.62),ac.sampleRate);
   const a=paperBuf.getChannelData(0);
   for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(.68+.12*Math.sin(i*.008)+.16*Math.sin(i*.003));
  }
  const [freq,dur]=({thin:[3800,.27],soft:[1650,.33],thick:[920,.43]})[get('paper32')];
  const t=ac.currentTime+.01;
  for(let i=0;i<2;i++){
   const src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),start=t+i*.086;
   src.buffer=paperBuf;src.playbackRate.value=1+Math.random()*.08;
   f.type='bandpass';f.frequency.setValueAtTime(freq*(i?.6:1.3),start);f.frequency.exponentialRampToValueAtTime(freq*.38,start+dur);f.Q.value=1.4;
   g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(level*(i?.18:.52),start+dur*.2);
   g.gain.exponentialRampToValueAtTime(.0001,start+dur);
   src.connect(f).connect(g).connect(ac.destination);src.start(start);src.stop(start+dur+.01);
  }
 }catch{}
}
$('hear32').onclick=()=>rustle(true);
function clearFlip(){flipping?.remove();flipping=null}
function flip(back,book){
 clearFlip();rustle();
 const mode=get('motion32');
 if(mode==='none'||matchMedia('(prefers-reduced-motion: reduce)').matches||!view.offsetWidth||!view.animate)return;
 const left=back!==(direction(book)==='rtl');
 const selected=view.querySelectorAll('.leaf32');
 const source=selected.length?selected[left?0:selected.length-1]:view;
 const rect=source.getBoundingClientRect(),vr=view.getBoundingClientRect(),parent=viewer.getBoundingClientRect();
 const ghost=document.createElement('div');ghost.className='turnGhost32';
 const img=source.querySelector('img');
 // A folha de saída já foi decodificada. Ao reutilizar a imagem original,
 // a transição não tenta buscar novamente uma URL temporária já liberada.
 if(img&&img.complete&&img.naturalWidth){ghost.append(img)}
 else{ghost.textContent=source.textContent.slice(0,6500);ghost.style.font=getComputedStyle(view).font}
 const a=Math.max(rect.left,vr.left),y=Math.max(rect.top,vr.top);
 Object.assign(ghost.style,{left:(a-parent.left+viewer.scrollLeft)+'px',top:(y-parent.top+viewer.scrollTop)+'px',width:Math.max(1,Math.min(rect.right,vr.right)-a)+'px',height:Math.max(1,Math.min(rect.bottom,vr.bottom)-y)+'px',transformOrigin:left?'right center':'left center'});
 ghost.setAttribute('aria-hidden','true');viewer.append(ghost);flipping=ghost;
 const sign=left?1:-1;
 const frames=mode==='leaf'?[{opacity:1,transform:'perspective(1650px) rotateY(0)'},{opacity:.86,transform:'perspective(1650px) rotateY('+sign*70+'deg)',filter:'brightness(.68)'},{opacity:0,transform:'perspective(1650px) rotateY('+sign*151+'deg)'}]:
 [{opacity:1},{opacity:0,transform:mode==='fade'?'none':'translateX('+sign*70+'%)'}];
 ghost.animate(frames,{duration:+get('dur32'),easing:'cubic-bezier(.2,.65,.25,1)',fill:'forwards'}).finished.then(()=>ghost.remove(),()=>ghost.remove());
}
function release(){
 for(const item of pages.values())if(item.url)URL.revokeObjectURL(item.url);
 pages.clear();clearTimeout(timer);seq++;
}
function trim(first,last){
 for(const [n,item] of pages)if(n<first-2||n>last+2){if(item.url)URL.revokeObjectURL(item.url);pages.delete(n)}
}
function controls(page,count,active,speaking){
 voice=speaking;
 const {first,last,prev,next}=group(page,count);
 $('range32').hidden=!active||!double;
 if(active&&double){
  for(const id of ['viewprev','bookprev'])$(id).disabled=prev===null;
  for(const id of ['viewnext','booknext'])$(id).disabled=next===null;
  $('range32').textContent=(first+1)+(last===first?'':'–'+(last+1))+' / '+count;
 }
}
function present(book,data,visual,image,read){
 const n=data.page,{first,last,next}=group(n,data.total);
 if(current?.book!==book){release();previous=null;clearFlip()}
 if(previous!==null&&previous!==first)flip(first<previous,book);
 previous=first;current={book,data};clearTimeout(timer);
 view.classList.toggle('spread32',double);
 if(!double){if(pages.size)release();return false}
 const version=++seq;
 trim(first,last);
 const nums=first===last?[first]:[first,last];
 if(direction(book)==='rtl')nums.reverse();
 const wrap=document.createElement('div');wrap.className='leaves32'+(nums.length===1?' single32':'');
 for(const index of nums){
  const cell=document.createElement('section');cell.className='leaf32';cell.dataset.page=String(index+1);
  cell.classList.toggle('here32',index===n);
  cell.setAttribute('aria-label','Página '+(index+1));cell.tabIndex=0;
  if(index===n)cell.setAttribute('aria-current','page');
  const choose=()=>{if(index!==n&&!getSelection()?.toString())window.LunaView32.jump(index)};
  cell.onclick=e=>{if(e.detail===0)choose()};cell.onkeydown=e=>{if(e.key==='Enter')choose()};
  wrap.append(cell);
  if(visual){
   const show=url=>{
    const img=new Image();img.alt='Página '+(index+1);img.draggable=false;img.className='book-page-image';img.decoding='async';img.src=url;
    img.onerror=()=>{cell.textContent='Falha ao abrir a página '+(index+1)};cell.replaceChildren(img);
   };
   let slot=pages.get(index);
   if(!slot){
    slot={};pages.set(index,slot);
    slot.promise=image(book,index).then(blob=>{
     if(pages.get(index)!==slot)return;
     slot.url=URL.createObjectURL(blob);return slot.url;
    },e=>{if(pages.get(index)===slot)pages.delete(index);throw e});
   }
   if(slot.url)show(slot.url);else{
    cell.textContent='Abrindo página '+(index+1)+'…';
    slot.promise.then(url=>{if(version===seq&&url)show(url)},()=>{if(version===seq)cell.textContent='Página indisponível. Tente novamente.'});
   }
  }else{
   const ready=index===n?data:book.edits31?.get(index)||book.pages.get(index);
   const put=d=>{if(version!==seq)return;cell.textContent=d.text||'Página sem texto.'};
   if(ready)put(ready);
   else if(book.local)put({text:book.local[index]});
   else read(book,index).then(d=>{if(version===seq){book.pages.set(index,d);put(d)}},()=>{cell.textContent='Página indisponível.'});
  }
 }
 view.replaceChildren(wrap);
 if(visual){
  for(const i of book.images.keys())if(i<first-2||i>last+2)book.images.delete(i);
  if(get('pre32')&&next!==null)timer=setTimeout(async()=>{
   for(const i of [next,next+1]){
    if(i>=data.total||seq!==version||document.hidden||$('reader').hidden||root.MosaicoPower?.pressure())break;
    try{await image(book,i)}catch{}
   }
  },240);
 }
 return true;
}
function step(dir,n,count){const g=group(n,count);return (dir>0?g.next:g.prev)??n}
document.addEventListener('keydown',e=>{
 if($('reader').hidden||!current||e.altKey||e.metaKey||e.ctrlKey||document.querySelector('dialog[open]')||e.target.closest('input,select,textarea,[contenteditable=true]'))return;
 if(e.key.toLowerCase()==='d'&&!e.repeat){e.preventDefault();$('dual32').click()}
 if(e.key==='Home'||e.key==='End'){e.preventDefault();root.LunaView32.jump(e.key==='Home'?0:current.data.total-1)}
});
root.LunaSpread32={group,present,step,controls,direction,reset(){release();current=previous=null;clearFlip();view.classList.remove('spread32')}};
})(globalThis);
