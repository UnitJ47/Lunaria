/* Painéis de andamento, personalização e atalhos da versão 32. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),add=(el,s,at='beforeend')=>el.insertAdjacentHTML(at,s);
const on=(id,fn)=>$(id).addEventListener('click',fn);
const set=(id,s)=>{const el=$(id);if(el.textContent!==String(s))el.textContent=s};
const number=new Intl.NumberFormat('pt-BR');
function focus(id){
 const el=$(id);if(!el)return;
 for(let x=el;x;x=x.parentElement)if(x.tagName==='DETAILS')x.open=true;
 el.scrollIntoView({block:'center',behavior:'instant'});
 if(el.tabIndex<0)el.tabIndex=-1;el.focus({preventScroll:true})
}
const panels=[
 ['translation-studio','translate','Tradutor de fotos',()=>focus('photos32'),[
 ['volumeFiles','Volume do lote','0 B','queue'],['pics','Imagens','0','photos32'],['reuse','Trechos reutilizados','0','live30'],['advance','Concluído','0%','queue']]],
 ['reader','reader','Trilha sonora',()=>LunaMusic32.open(),[
 ['reading','Página ativa','—','reader-viewer'],['words','Palavras na página','—','booktext'],['estimate','Tempo de voz estimado','—','readrate'],['style','Exibição','Individual','reader-viewer']]],
 ['save-studio','save','Testar exemplo',()=>$('demo').click(),[
 ['format','Formato','—','save-metrics'],['heroes','Personagens','—','save-nav'],['changes','Mudanças locais','—','jumpChanges31'],['chapter','Seção','Início','sl-section-title']]]
];
for(const [tab,key,action,fn,items] of panels){
 add($('other-'+key),'<button class="lb31" id="extra32'+key+'">'+action+'</button>','afterend');
 on('extra32'+key,fn);
 add($(tab).querySelector('.intro'),'<section class="metrics32" aria-label="Resumo">'+items.map(([id,name,value])=>'<button type="button" id="goto32'+id+'"><span>'+name+'</span><b id="mx32'+id+'">'+value+'</b></button>').join('')+'</section>','afterend');
 for(const [id,,,dest] of items)on('goto32'+id,()=>dest==='jumpChanges31'&&LunaSave32.stats().loaded?$(dest).click():focus(dest));
}
let words=0;
function estimate(){
 const sec=Math.ceil(words*60/(155*(Number($('readrate').value)||1)));
 set('mx32estimate',sec?Math.floor(sec/60)+' min '+String(sec%60).padStart(2,'0')+' s':'—');
}
function mode(){set('mx32style',$('dual32').getAttribute('aria-pressed')==='true'?'Dupla':'Individual')}
new MutationObserver(mode).observe($('dual32'),{attributes:true,attributeFilter:['aria-pressed']});mode();
$('readrate').addEventListener('input',estimate);
window.LunaPanel32={
 summary(s){
  const i=s.bytes?Math.min(3,Math.floor(Math.log(s.bytes)/Math.log(1024))):0;
  set('mx32volumeFiles',number.format(Math.round(s.bytes/1024**i*10)/10)+' '+['B','KB','MB','GB'][i]);
  set('mx32pics',number.format(s.kinds.image));set('mx32reuse',number.format(s.metrics.cached));set('mx32advance',s.percent+'%');
  for(const b of document.querySelectorAll('[data-pick32]'))b.setAttribute('aria-pressed',String(b.dataset.pick32===$('filter').value));
 },
 reader(data){
  words=(data.text||'').match(/[\p{L}\p{N}]+/gu)?.length||0;
  set('mx32reading',(data.page+1)+' / '+data.total);set('mx32words',number.format(words));estimate()
 },
 saved(s){set('mx32format',s.format.toUpperCase());set('mx32heroes',s.actors);set('mx32changes',s.changes);set('mx32chapter',$('sl-section-title').textContent)}
};
add($('queue-visible'),'<div class="lnRow quick32">'+[['all','Todos'],['staged','A iniciar'],['work','Ativos'],['issues','Pendências'],['done','Concluídos']].map(([key,n])=>'<button class="lb31" data-pick32="'+key+'">'+n+'</button>').join('')+'<button id="copyQueue32" class="lb31">Copiar resumo</button></div>','beforebegin');
for(const b of document.querySelectorAll('[data-pick32]'))b.onclick=()=>{
 $('queue-kind').value='all';$('queue-search').value='';$('filter').value=b.dataset.pick32;$('filter').dispatchEvent(new Event('change'))
};
on('copyQueue32',async()=>{
 const s=LunaQueue32.summary();
 try{await navigator.clipboard.writeText('Lunária · '+s.percent+'% · '+s.done+' de '+(s.done+s.unfinished.length)+' arquivos concluídos · '+s.pending+' pendentes · '+s.working+' em andamento · '+s.metrics.cached+' trechos reutilizados');set('copyQueue32','Copiado!')}
 catch{set('copyQueue32','Cópia indisponível')}
 setTimeout(()=>set('copyQueue32','Copiar resumo'),1800)
});
LunaPanel32.summary(LunaQueue32.summary());
add($('save-diffs'),'<div class="lnRow quick32"><label>Linhas por página <select id="sizeSave32"><option>30</option><option selected>60</option><option>120</option></select></label><button class="lb31" id="firstSave32">Primeira</button><button class="lb31" id="lastSave32">Última</button><button class="lb31" id="cleanSave32">Limpar busca</button></div>','beforebegin');
on('firstSave32',()=>LunaSave32.go(0));on('lastSave32',()=>LunaSave32.go(Number.MAX_SAFE_INTEGER));
on('cleanSave32',()=>{const el=$('save-search');el.value='';el.dispatchEvent(new Event('input'));el.focus()});
document.addEventListener('keydown',e=>{
 if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;
 for(const id of ['save-search','queue-search'])if($(id).offsetWidth){e.preventDefault();focus(id);$(id).select();break}
});
add($('command31'),`<div class="prefs32">
<label>Fonte da interface<select id="fontUI32"><option value="Manrope">Manrope</option><option value="Space">Space Grotesk</option><option value="Lora">Lora</option><option value="Georgia">Georgia</option><option value="Segoe UI">Segoe UI</option></select></label>
<label>Botões<select id="buttons32"><option value="depth">Relevo</option><option value="round">Arredondados</option><option value="flat">Discretos</option></select></label>
<label><input id="spark32" type="checkbox" checked> Brilho ao clicar</label><label><input id="info32" type="checkbox" checked> Mostrar resumos</label>
<button id="resetUI32" class="lb31">Restaurar estilo</button></div>`);
const prefs={
 sizeSave32:v=>LunaSave32.size(+v),
 fontUI32:v=>document.body.style.setProperty('--font32','"'+v+'",Manrope,sans-serif'),
 buttons32:v=>document.body.dataset.keys32=v,info32:v=>document.body.classList.toggle('hideInfo32',!v),spark32:()=>{}
};
for(const [id,apply] of Object.entries(prefs)){
 const e=$(id),flag=e.type==='checkbox';
 try{const v=localStorage.getItem('lunaria32:'+id);if(flag)e.checked=v!=='false';else if([...e.options].some(o=>o.value===v))e.value=v}catch{}
 e.onchange=()=>{const v=flag?e.checked:e.value;apply(v);try{localStorage.setItem('lunaria32:'+id,v)}catch{}};
 e.onchange()
}
on('resetUI32',()=>{for(const id of ['fontUI32','buttons32','spark32','info32']){const e=$(id);if(e.type==='checkbox')e.checked=true;else e.selectedIndex=0;e.onchange()}});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
document.addEventListener('pointerdown',e=>{
 if(reduced.matches||!$('spark32').checked||e.button||!e.target.closest('button:enabled'))return;
 const spark=document.createElement('i');spark.className='spark32';spark.setAttribute('aria-hidden','true');
 spark.style.left=e.clientX+'px';spark.style.top=e.clientY+'px';
 (e.target.closest('dialog')||document.fullscreenElement||document.body).append(spark);
 const a=spark.animate([{opacity:.75,transform:'scale(.15)'},{opacity:0,transform:'scale(2.4)'}],{duration:340,easing:'ease-out'});
 a.onfinish=a.oncancel=()=>spark.remove();
},{passive:true});
})();
