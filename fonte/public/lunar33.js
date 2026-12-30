/* Ferramentas compartilhadas pelas três áreas da Lunária. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn;
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(text,action,cls='lb31')=>{const e=make('button',text,cls);e.type='button';e.onclick=action;return e};
const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
const set=(id,s)=>{const e=$(id);if(e.textContent!==s)e.textContent=s};
function save(k,v){try{localStorage.setItem('lunaria-33-'+k,JSON.stringify(v));return true}catch{return false}}
function read(k,d){try{return JSON.parse(localStorage.getItem('lunaria-33-'+k))??d}catch{return d}}
function dl(name,body,type='text/plain;charset=utf-8'){
 const u=URL.createObjectURL(new Blob([body],{type})),a=make('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)
}
function jump(id){
 const e=$(id);if(!e)return;
 for(let x=e;x;x=x.parentElement)if(x.tagName==='DETAILS')x.open=true;
 e.scrollIntoView({block:'center',behavior:'instant'});if(e.tabIndex<0)e.tabIndex=-1;e.focus({preventScroll:true})
}
function dialog(id,title,html){
 const d=make('dialog',null,'dial33');d.id=id;d.setAttribute('aria-label',title);
 d.innerHTML='<header><h2>'+title+'</h2><button type="button" class="lb31">Fechar</button></header><div class="inside33">'+html+'</div>';
 d.querySelector('button').onclick=()=>d.close();document.body.append(d);return d
}
const versus=dialog('versus33','Comparar personagens',`<div class="compareGrid33"><article><div id="left33"></div><select aria-label="Primeiro personagem" id="from33"></select></article><article><div id="right33"></div><select aria-label="Segundo personagem" id="to33"></select></article></div>
<div class="btns33"><button class="lb31" id="swap33">Inverter lados</button><label><input type="checkbox" id="different33"> Só diferenças</label><button class="lb31" id="reportChar33">Baixar comparação</button></div><div id="scores33"></div><small>O sinal indica o segundo valor menos o primeiro. Bônus são adicionais salvos, sem equipamentos.</small>`);
function compare(ac,id){
 let output='';
 for(const k of ['from33','to33']){
  const c=$(k);c.replaceChildren();
  for(const h of ac)c.add(new Option(h.name+' · #'+h.id,h.id));
  c.value=k==='from33'?id:ac.find(h=>h.id!==id).id
 }
 const fields=[['Nível','_level'],['Classe','_classId'],['HP','_hp'],['MP','_mp'],['TP','_tp'],['Habilidades','skill'],['EXP da classe','xp'],
 ...['Bônus de HP','Bônus de MP','Ataque','Defesa','Ataque mágico','Defesa mágica','Agilidade','Sorte'].map((t,i)=>[t,i])];
 const array=v=>Array.isArray(v)?v:v?.['@a'];
 function value(h,k){
  const d=h.data;
  return typeof k==='number'?array(d._paramPlus)?.[k]:k==='skill'?array(d._skills)?.length:k==='xp'?d._exp?.[d._classId]:d[k]
 }
 function paint(){
  const [x,y]=['from33','to33'].map(k=>ac.find(h=>h.id===Number($(k).value)));
  $('left33').replaceChildren(Gallery33.portrait(x));$('right33').replaceChildren(Gallery33.portrait(y));
  const box=$('scores33');box.replaceChildren();output=x.name+'   /   '+y.name+'\n\n';
  for(const [label,k] of fields){
   const l=value(x,k),r=value(y,k);
   if(!Number.isFinite(l)&&!Number.isFinite(r)||$('different33').checked&&l===r)continue;
   const delta=k==='_classId'?NaN:r-l,m=Math.max(Math.abs(l||0),Math.abs(r||0),1);
   const line=make('div',null,'score33'),bar=make('div',null,'bars33');
   const signs=[Number.isFinite(l)?fmt(l):'—',label,Number.isFinite(r)?fmt(r):'—',!Number.isFinite(delta)?'':(delta>0?'+':'')+fmt(delta)];
   for(const s of signs)line.append(make('span',s));
   for(const n of [l,r]){const part=make('i');part.style.setProperty('--len',100*Math.abs(n||0)/m+'%');bar.append(part)}
   box.append(line);if(k!=='_classId')box.append(bar);
   output+=label+'   '+signs[0]+'   /   '+signs[2]+'   '+signs[3]+'\n'
  }
  if(!box.childElementCount)box.textContent='Sem diferenças numéricas disponíveis.'
 }
 $('from33').onchange=$('to33').onchange=$('different33').onchange=paint;
 on('swap33',()=>{const a=$('from33').value;$('from33').value=$('to33').value;$('to33').value=a;paint()});
 on('reportChar33',()=>dl('Comparacao-personagens.txt',output));paint();versus.showModal()
}
function fields(form,inputs,actor,original){
 const options=make('div',null,'btns33 changes33'),n=make('small');
 const revert=button('Descartar rascunho',()=>{for(const e of inputs)e.input.value=e.f.old;changed()});
 const originalBtn=button('Voltar ao original',()=>{for(const {f,input} of inputs)input.value=SaveCore.get(original,f.p)??f.old;changed()});
 const changes=make('details',null,'preview33');changes.append(make('summary','Conferir antes de aplicar'));const lines=make('div');changes.append(lines);
 const normalize=v=>String(v).replace(/\r\n?/g,'\n');
 function changed(){
  lines.replaceChildren();
  for(const {f,input} of inputs){
   const dirty=normalize(f.old)!==input.value;
   input.classList.toggle('changed33',dirty);
   if(!dirty)continue;
   const r=make('p');r.append(make('b',f.label+'   '),make('span',String(f.old).slice(0,160)+' → '+input.value.slice(0,160)));lines.append(r)
  }
  const qty=lines.childElementCount;n.textContent=qty+' pendente'+(qty===1?'':'s');revert.disabled=!qty;changes.hidden=!qty;
  const action=form.querySelector('.sl-actor-save');
  if(qty){form.dataset.unsaved='true';action.classList.add('dirty');action.firstChild.textContent='Aplique antes de sair.'}
  else{delete form.dataset.unsaved;action.classList.remove('dirty');action.firstChild.textContent='As mudanças só são gravadas ao exportar.'}
 }
 for(const {input,f} of inputs){
  if(input.type!=='number')continue;
  const box=make('span',null,'bump33');
  for(const [s,d] of [['−',-1],['+',1],['Voltar',0]]){
   const b=button(s,e=>{
    if(d===0)input.value=f.old;else{
     const nv=Number(input.value)+d*(e.shiftKey?10:1);
     if(!Number.isSafeInteger(nv)||nv<Number(input.min))return;
     input.value=nv
    }
    input.dispatchEvent(new Event('input',{bubbles:true}))
   },'step33');b.title=(d?'Shift para ajustar de 10 em 10':'Retomar valor aplicado')+' · '+f.label;
   b.setAttribute('aria-label',(d>0?'Aumentar ':d<0?'Diminuir ':'Repor ')+f.label);box.append(b)
  }
  input.after(box)
 }
 options.append(revert,originalBtn,n);form.querySelector('.sl-actor-save').before(changes,options);
 form.addEventListener('input',()=>queueMicrotask(changed));
 form.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit()}});
 changed()
}
window.LunaStudio33={compare,fields};
const actionTools={set,make,jump,button,on,dialog,fmt,read,save,dl};window.LunaTools33=actionTools;
})();

/* Filtros afetam a visualização, sem reordenar a execução ou modificar a coleção. */
(()=>{
 const {set,make,jump,button,on,dialog,fmt,read,save,dl}=LunaTools33,$=id=>document.getElementById(id),q=LunaQueue32;
 $('queue-visible').insertAdjacentHTML('beforebegin',`<details class="unit33" id="batch33"><summary>Organizar a fila <span id="labelBatch33"></span></summary>
 <div class="form33">
 <label>Ordem visual<select id="sortBatch33"><option value="">Entrada</option><option value="az">Nome A → Z</option><option value="za">Nome Z → A</option><option value="big">Maiores</option><option value="small">Menores</option><option value="new">Mais recentes</option><option value="pct">Menor progresso</option><option value="issue">Pendências primeiro</option></select></label>
 <label>Extensão<select id="extBatch33"><option value="">Todas</option></select></label>
 <label>Tamanho<select id="weight33"><option value="">Qualquer</option><option value="empty">Vazio</option><option value="tiny">Até 100 KB</option><option value="small">100 KB a 1 MB</option><option value="mid">1 a 10 MB</option><option value="big">Acima de 10 MB</option></select></label>
 <label>Mostrar<select id="scope33"><option value="">Todos</option><option value="same">Mesmo nome</option><option value="dup">Conteúdo repetido</option><option value="clean">Primeiro de cada conteúdo</option><option value="pause">A iniciar ou retomar</option><option value="pt">Destino português</option><option value="en">Destino inglês</option><option value="partial">Saída parcial</option></select></label>
 </div>
 <div class="btns33"><input id="path33" type="search" placeholder="Buscar por subpasta…" aria-label="Filtrar por pasta"><button class="lb31" id="resetBatch33">Limpar filtros</button><button class="lb31" id="duplicates33">Conferir duplicados</button></div>
 <p id="dupeState33" role="status"></p>
 <div id="batchNums33" class="tags33"></div><p id="heavy33"></p>
 <div class="btns33"><button class="la31" id="runBatch33">Iniciar filtrados</button><button class="lb31" id="zipBatch33">ZIP dos filtrados</button><button class="lb31" id="reportBatch33">Resumo em JSON</button><button class="lb31" id="listBatch33">Baixar lista TXT</button></div>
 <small>Essas ações usam todos os resultados do filtro. O botão Iniciar tradução continua valendo para a fila inteira. A ordem visual não altera a execução.</small></details>`);
 $('queue-prev').insertAdjacentHTML('beforebegin','<button id="topBatch33" class="quiet" aria-label="Primeira página">«</button>');
 $('queue-next').insertAdjacentHTML('afterend','<button id="endBatch33" class="quiet" aria-label="Última página">»</button><input type="number" min="1" step="1" id="goBatch33" aria-label="Ir à página da fila">');
 let view=[],all=[],extensions='',collator=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'}),stopping=false,checking=false;
 const digests=new WeakMap(),info=new WeakMap(),settings=['sortBatch33','extBatch33','weight33','scope33','path33'];
 function meta(j){
  if(!info.has(j)){
   const x=j.file.name.lastIndexOf('.');
   info.set(j,{ext:x<0?'sem extensão':j.file.name.slice(x+1).toLowerCase(),name:j.file.name.toLowerCase(),path:LunaPerf32.norm((j.relative||'').split('/').slice(0,-1).join('/'))})
  }
  return info.get(j)
 }
 function equalIndex(list){
  const counts=new Map(),duplicate=new Set(),other=new Set(),first=new Map();
  for(const j of list){
   const name=meta(j).name,hash=digests.get(j.file);
   counts.set(name,(counts.get(name)||0)+1);
   if(!hash)continue;
   if(first.has(hash)){other.add(j);duplicate.add(j);duplicate.add(first.get(hash))}
   else first.set(hash,j)
  }
  return {counts,duplicate,other}
 }
 function size(v){return v>=1048576?fmt(v/1048576)+' MB':v>=1024?fmt(v/1024)+' KB':v+' B'}
 const percent=j=>j.status==='done'?100:Math.min(99,Math.floor(100*(j.done||0)/(j.total||1)));
 const destination=j=>j.status==='staged'?$('direction29').value:j.settings?.target;
 $('direction29').addEventListener('change',()=>q.refresh());
 const problem=j=>['error','wait'].includes(j.status);
 function filter(rows,list,zipBusy){
  all=list;
  const open=$('batch33').open;
  const [sort,ext,weight,scope,query]=settings.map(id=>$(id).value),path=LunaPerf32.norm(query.trim());
  if(open||ext){
   const values=[...new Set(list.map(j=>meta(j).ext))].sort(),code=JSON.stringify(values);
   if(extensions!==code){
    const el=$('extBatch33');el.replaceChildren(new Option('Todas',''));for(const v of values)el.add(new Option(v.toUpperCase(),v));el.value=values.includes(ext)?ext:'';extensions=code
   }
  }
  const actualExt=$('extBatch33').value;
  if(!open&&!sort&&!actualExt&&!weight&&!scope&&!path){
   view=rows;set('labelBatch33',rows.length+' / '+list.length);return rows
  }
  const index=['same','clean','dup'].includes(scope)?equalIndex(rows):null;
  if(actualExt||weight||scope||path)rows=rows.filter(j=>{
   if(actualExt&&meta(j).ext!==actualExt||path&&!meta(j).path.includes(path))return false;
   const n=j.file.size;
   if(weight&&!(weight==='empty'?n===0:weight==='tiny'?n<=102400:weight==='small'?n>102400&&n<=1048576:weight==='mid'?n>1048576&&n<=10485760:n>10485760))return false;
   switch(scope){
    case 'same':return index.counts.get(meta(j).name)>1;
    case 'dup':return index.duplicate.has(j);
    case 'clean':return !index.other.has(j);
    case 'pause':return j.status==='staged'||j.status==='paused';
    case 'pt':case 'en':return destination(j)===scope;
    case 'partial':return !!j.partial;
   }
   return true
  });
  const by={az:(a,b)=>collator.compare(a.file.name,b.file.name),za:(a,b)=>collator.compare(b.file.name,a.file.name),big:(a,b)=>b.file.size-a.file.size,small:(a,b)=>a.file.size-b.file.size,new:(a,b)=>b.created-a.created||b.order-a.order,pct:(a,b)=>percent(a)-percent(b),issue:(a,b)=>Number(problem(b))-Number(problem(a))}[sort];
  if(by)rows=rows.slice().sort(by);
  view=rows;set('labelBatch33',(sort||actualExt||scope||weight||path?'Filtros ativos · ':'')+rows.length+' / '+list.length);
  if(open){
   let bytes=0,done=0,ready=0,err=0,heavy=null;const counts={image:0,text:0,doc:0};
   for(const j of rows){bytes+=j.file.size;if(!heavy||heavy.file.size<j.file.size)heavy=j;done+=+(j.status==='done');ready+=+['staged','paused'].includes(j.status);err+=+problem(j);counts[j.kind]++}
   const labels=[size(bytes),counts.text+' textos',counts.image+' imagens',counts.doc+' documentos',err+' pendências'];
   const box=$('batchNums33');if(box.dataset.key!==labels.join('|')){box.replaceChildren(...labels.map(x=>make('span',x)));box.dataset.key=labels.join('|')}
   set('heavy33',heavy?'Maior arquivo · '+heavy.file.name+' · '+size(heavy.file.size):'Nenhum resultado');
   set('runBatch33','Iniciar filtrados ('+ready+')');set('zipBatch33','ZIP dos filtrados ('+done+')');
   $('runBatch33').disabled=!ready||checking;$('zipBatch33').disabled=!done||zipBusy;
   $('listBatch33').disabled=$('reportBatch33').disabled=!rows.length
  }
  return rows
 }
 function pages(pos,n){
  $('topBatch33').disabled=pos===0;$('endBatch33').disabled=pos===n-1;
  const e=$('goBatch33');e.max=n;if(document.activeElement!==e)e.value=pos+1
 }
 on('topBatch33',()=>q.page(0));on('endBatch33',()=>q.page(Number.MAX_SAFE_INTEGER));
 $('goBatch33').onchange=e=>{const n=Math.max(1,Math.min(+e.target.max,Math.floor(+e.target.value||1)));e.target.value=n;q.page(n-1)};
 for(const id of settings)$(id).oninput=q.refresh;
 $('batch33').ontoggle=q.refresh;
 on('runBatch33',()=>q.start([...view]));on('zipBatch33',()=>q.zip([...view]));
 function clear(){
  for(const k of settings)$(k).value='';
  $('queue-kind').value=$('filter').value='all';$('queue-search').value='';q.refresh()
 }
 on('resetBatch33',clear);
 for(const b of document.querySelectorAll('[data-pick32]'))b.addEventListener('click',()=>{for(const k of settings.slice(1))$(k).value='';q.refresh()});
 $('queue-live').addEventListener('click',()=>{for(const k of settings.slice(1))$(k).value='';q.refresh()});
 on('listBatch33',()=>dl('Fila-Lunaria.txt',view.map(j=>j.relative||j.file.name).join('\r\n')));
 on('reportBatch33',()=>dl('Fila-Lunaria.json',JSON.stringify(view.map(j=>({arquivo:j.relative||j.file.name,bytes:j.file.size,tipo:j.kind,estado:j.status,destino:destination(j)||null,progresso:percent(j),pendencia:j.issue||null,concluidos:j.done,total:j.total,saida:j.name||null})),null,2),'application/json'));
 on('duplicates33',async()=>{
  if(checking){stopping=true;return}
  checking=true;stopping=false;set('duplicates33','Parar conferência');q.refresh();
  const candidates=new Map();
  for(const j of all){const n=j.file.size;if(!candidates.has(n))candidates.set(n,[]);candidates.get(n).push(j)}
  const check=[...candidates.values()].filter(a=>a.length>1).flat();let skipped=0,processed=0;
  try{
   for(const j of check){
    if(stopping)break;
    if(j.file.size>64*1024*1024){skipped++;continue}
    if(!digests.has(j.file)){
     try{const raw=await crypto.subtle.digest('SHA-256',await j.file.arrayBuffer());digests.set(j.file,Array.from(new Uint8Array(raw)).join('.'))}catch{skipped++;continue}
    }
    processed++;set('dupeState33','Comparando '+processed+' / '+check.length)
   }
   const reps=equalIndex(all).other;
   set('dupeState33',(stopping?'Interrompida. ':'')+reps.size+(reps.size===1?' cópia idêntica · ':' cópias idênticas · ')+size([...reps].reduce((n,j)=>n+j.file.size,0))+' · '+skipped+' sem verificar. Nenhum arquivo removido.')
  }finally{checking=false;set('duplicates33','Conferir duplicados');q.refresh()}
 });
 window.Batch33={filter,pages,filterKey:()=>JSON.stringify(settings.map(k=>$(k).value))};
 q.refresh()
})();

/* Metas, mapa de progresso e régua. Páginas abertas e lidas são contadas separadamente. */
(()=>{
 const {set,make,button,on,dialog,fmt,read,save,dl}=LunaTools33,$=id=>document.getElementById(id),view=$('booktext'),viewer=$('reader-viewer');
 const ctx=dialog('reader33','Sessão de leitura',`
 <div class="meter33"><div><small>Páginas lidas</small><strong id="readNums33">—</strong></div><div><small>Tempo de hoje</small><strong id="timeToday33">00:00</strong></div><div><small>Ritmo da sessão</small><strong id="voiceRate33">—</strong></div></div>
 <div class="btns33"><button id="clock33" class="la31">Iniciar tempo</button><button id="finish33" class="lb31">Marcar como lida</button><button id="later33" class="lb31">Revisar depois</button><button id="nextUnread33" class="lb31">Próxima não lida</button></div>
 <label class="goal33">Meta diária de leitura <input id="goal33" type="number" min="1" max="600" step="1" value="20"> min</label>
 <progress id="goalBar33" value="0" max="1"></progress><small id="goalState33"></small>
 <nav class="btns33" id="readMenu33"><button class="lb31" id="map33">Mapa do livro</button><button class="lb31" id="focus33">Concentração</button><button class="lb31" id="stat33">Sessão e semana</button></nav>
 <div id="mapBody33">
 <div class="btns33"><select id="mapFilter33" aria-label="Filtrar páginas"><option value="">Todas as páginas</option><option value="visited">Abertas</option><option value="read">Lidas</option><option value="todo">Não lidas</option><option value="check">Revisar depois</option><option value="never">Nunca abertas</option></select>
 <button class="lb31" id="backMap33">Anterior</button><span id="mapNumber33"></span><button class="lb31" id="nextMap33">Próximo</button><button class="lb31" id="here33">Página atual</button></div>
 <div id="matrix33"></div>
 <small>O contorno indica a página ativa. Azul indica aberta, verde indica lida e dourado indica revisão.</small>
 <div class="btns33"><label>De <input type="number" min="1" id="rangeA33"></label><label>até <input type="number" min="1" id="rangeB33"></label><button id="markRange33" class="lb31">Marcar lidas</button><button id="unmark33" class="lb31">Desmarcar</button><button id="undoRange33" class="lb31">Desfazer</button></div>
 <label><input id="autoRead33" type="checkbox"> Contar como lida após 30 s na página ativa com o livro visível</label>
 </div>
 <div id="focusBody33" hidden>
 <div class="btns33"><button id="guide33" class="la31">Mostrar régua</button><label><input type="checkbox" id="mouse33" checked> Seguir ponteiro</label><button class="lb31" id="resetFocus33">Restaurar</button></div>
 <div class="form33">
 <label>Cor da faixa<select id="guideTone33"><option value="honey">Mel</option><option value="sky">Azul</option><option value="mint">Menta</option><option value="pink">Rosa</option></select></label>
 <label>Altura <output></output><input type="range" id="band33" min="22" max="220" step="2" value="72"></label>
 <label>Escurecer ao redor <output></output><input type="range" id="shade33" min="0" max="86" value="42"></label>
 <label>Tonalidade da página<select id="paper33"><option value="none">Original</option><option value="sepia">Sépia</option><option value="mono">Cinza</option><option value="invert">Negativo</option><option value="warm">Luz quente</option></select></label>
 <label>Brilho <output></output><input id="light33" type="range" min="55" max="140" value="100"></label>
 <label>Contraste <output></output><input id="contrast33" type="range" min="75" max="160" value="100"></label>
 <label>Espaço entre letras <output></output><input type="range" min="0" max="4" step=".25" value="0" id="letter33"></label>
 <label>Espaço entre palavras <output></output><input type="range" min="0" max="12" step="1" value="0" id="word33"></label>
 </div>
 <small>R alterna a régua. Use Alt + ↑ ou Alt + ↓ para mover a faixa manualmente. Os espaços entre letras e palavras valem para texto corrido. Os filtros afetam apenas a tela.</small>
 </div>
 <div id="statBody33" hidden><div id="week33"></div>
 <div class="btns33"><button class="lb31" id="exportWeek33">Baixar semana</button><button id="exportMap33" class="lb31">Baixar progresso</button><button id="resetTimer33" class="lb31">Zerar sessão</button></div>
 <p id="tabTime33"></p><small>O cronômetro conta enquanto esta aba e o leitor estiverem ativos. A meta diária soma sessões em todos os livros neste navegador.</small></div>
 <p id="readNote33" role="status"></p>`);
 $('folio-tools').append(button('Sessão e metas',()=>open('map')));$('folio-tools').lastChild.id='session33';
 const quick=button('Régua',()=>toggleGuide());quick.id='ruler33';quick.title='Faixa de concentração (R)';$('folio-tools').append(quick);
 const label=make('span','', 'chip33');label.id='clockChip33';label.hidden=true;$('folio-tools').append(label);
 const cinema=button('Metas',()=>open('map'),'quiet');cinema.id='cinema33';$('cinema-tools').append(cinema);
 const guide=make('div',null,'mask33');guide.hidden=true;guide.setAttribute('aria-hidden','true');const band=make('div');guide.append(band);viewer.append(guide);
 let data=null,go,key='',settings=read('focus',{}),y=.42,seen=new Set(),finished=new Set(),review=new Set(),pending=[],block=0,visible=false;
 let running=false,elapsed=0,segment=0,daily=read('minutes',{}),then=performance.now(),active=null,autoSeconds=0,frame=0,pagesRead=new Set(),lastPersist=0;
 const defaults={mouse33:true,guideTone33:'honey',band33:'72',shade33:'42',paper33:'none',light33:'100',contrast33:'100',letter33:'0',word33:'0',autoRead33:false};
 const option=id=>typeof defaults[id]==='boolean'?$(id).checked:$(id).value;
 function apply(){
  for(const id of Object.keys(defaults)){
   settings[id]=option(id);
   if($(id).type==='range')$(id).previousElementSibling.value=option(id)+(['band33','letter33','word33'].includes(id)?' px':'%')
  }
  const tone=({none:'',sepia:'sepia(.62)',mono:'grayscale(1)',invert:'invert(1) hue-rotate(180deg)',warm:'sepia(.22) saturate(1.22)'})[settings.paper33]||'';
  view.style.filter=(!tone&&+settings.light33===100&&+settings.contrast33===100)?'':tone+' brightness('+settings.light33+'%) contrast('+settings.contrast33+'%)';
  for(const n of ['letter','word'])view.style.setProperty('--'+n+'33',settings[n+'33']+'px');
  guide.style.setProperty('--guide33',({honey:'#ffd07a',pink:'#ff91b6',mint:'#65e4b9',sky:'#81beff'})[settings.guideTone33]);
  guide.style.setProperty('--shade33',+settings.shade33/100);queue();
  save('focus',settings)
 }
 function init(){
  for(const [id,value] of Object.entries(defaults)){
   const e=$(id);
   if(typeof value==='boolean')e.checked=settings[id]??value;
   else {e.value=settings[id]??value;if(!e.value)e.value=value}
   e.oninput=apply
  }
  apply()
 }
 function locate(){
  frame=0;if(guide.hidden)return;
  const v=view.getBoundingClientRect(),container=viewer.getBoundingClientRect();
  if(!v.width||!v.height)return;
  const size=Math.min(+settings.band33,v.height);
  Object.assign(guide.style,{left:v.left-container.left+viewer.scrollLeft+'px',top:v.top-container.top+viewer.scrollTop+'px',width:v.width+'px',height:v.height+'px'});
  Object.assign(band.style,{top:Math.min(v.height-size,Math.max(0,y*v.height-size/2))+'px',height:size+'px'})
 }
 function queue(){if(!guide.hidden&&!frame)frame=requestAnimationFrame(locate)}
 function toggleGuide(){
  guide.hidden=!guide.hidden;
  for(const id of ['guide33','ruler33'])$(id).setAttribute('aria-pressed',String(!guide.hidden));
  set('guide33',guide.hidden?'Mostrar régua':'Ocultar régua');set('ruler33',guide.hidden?'Régua':'Ocultar régua');
  if(!guide.hidden){if(ctx.open)ctx.close();view.scrollIntoView({block:'center',behavior:'instant'});queue()}
 }
 view.addEventListener('pointermove',e=>{
  if(guide.hidden||!settings.mouse33||e.pointerType!=='mouse')return;
  const r=view.getBoundingClientRect();y=(e.clientY-r.top)/Math.max(1,r.height);queue()
 },{passive:true});
 window.addEventListener('resize',queue,{passive:true});new ResizeObserver(queue).observe(view);
 new IntersectionObserver(list=>{visible=list[0].isIntersecting}).observe(view);
 document.addEventListener('fullscreenchange',queue);
 document.addEventListener('keydown',e=>{
  if(!data||$('reader').hidden||e.repeat&&e.key==='r'||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||e.target.closest('textarea,input,select,[contenteditable]'))return;
  if(!e.altKey&&e.key.toLowerCase()==='r'){e.preventDefault();toggleGuide()}
  else if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();if(guide.hidden)toggleGuide();
   y=Math.max(0,Math.min(1,y+(e.key==='ArrowUp'?-1:1)*24/Math.max(1,view.clientHeight)));queue()
  }
 });
 function day(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 function clock(t){return Math.floor(t/60)+' min '+String(Math.floor(t)%60).padStart(2,'0')+' s'}
 function note(s){set('readNote33',s)}
 function persist(){if(key&&!save(key,{seen:[...seen],read:[...finished],later:[...review]}))note('Sem espaço para guardar o progresso. Exporte uma cópia.')}
 function keep(){
  if(!key)return;const today=day();
  for(const d of Object.keys(daily))if(d<day(-45))delete daily[d];
  save('minutes',daily);lastPersist=performance.now()
 }
 function tick(){
  const now=performance.now(),dt=Math.max(0,Math.min(1.7,(now-then)/1000));then=now;
  if(data&&!document.hidden&&!$('reader').hidden){
   if(running){elapsed+=dt;daily[day()]=(daily[day()]||0)+dt;label.textContent=clock(elapsed);if(now-lastPersist>=5000)keep()}
   if(settings.autoRead33&&visible&&!finished.has(data.page)&&!document.querySelector('dialog[open]')){
    autoSeconds+=dt;
    if(autoSeconds>=30){mark([data.page],true);autoSeconds=0}
   }
  }
  if(ctx.open)stats()
 }
 function week(){
  const box=$('week33');box.replaceChildren();
  for(let n=-6;n<=0;n++){
    const c=day(n),v=daily[c]||0;
    const line=make('div',null,'weekLine33'),fill=make('progress');fill.max=+goal();fill.value=v/60;
    line.append(make('span',c.slice(8)+'/'+c.slice(5,7)),fill,make('span',clock(v)));box.append(line)
  }
 }
 $('goal33').value=read('goal',20);
 const goal=()=>Math.min(600,Math.max(1,Math.round(+$('goal33').value||20)));
 function stats(){
  const t=daily[day()]||0,limit=goal()*60;
  $('goalBar33').value=Math.min(1,t/limit);
  set('goalState33',t>=limit?'Meta alcançada!':clock(limit-t)+' para a meta');
  set('timeToday33',clock(t));set('readNums33',data?finished.size+' / '+data.total:'—');
  set('voiceRate33',elapsed>=60&&pagesRead.size?fmt(pagesRead.size*3600/elapsed)+' pág/h':'—');
  set('tabTime33','Sessão · '+clock(elapsed)+' · '+pagesRead.size+' páginas marcadas durante a contagem');
  if(ctx.open&&!$('statBody33').hidden)week()
 }
 function change(){persist();if(ctx.open){paint();stats()}}
 function mark(numbers,yes){
  const old=[];
  for(const i of numbers)if(finished.has(i)!==yes){old.push([i,finished.has(i),pagesRead.has(i)]);if(yes){finished.add(i);if(running)pagesRead.add(i)}else{finished.delete(i);pagesRead.delete(i)}}
  if(old.length){pending.push(old);if(pending.length>20)pending.shift();change()}
 }
 function paint(){
  const ok=!!data;
  for(const id of ['finish33','later33','clock33','nextUnread33','markRange33','unmark33','exportMap33'])$(id).disabled=!ok;
  $('undoRange33').disabled=!pending.length;
  set('clock33',running?'Pausar tempo':elapsed?'Continuar tempo':'Iniciar tempo');
  const grid=$('matrix33');grid.replaceChildren();
  if(!ok){set('mapNumber33','—');note('Abra um livro para marcar seu progresso.');return}
  const p=data.page;set('finish33',finished.has(p)?'Marcar como não lida':'Marcar como lida');
  set('later33',review.has(p)?'Tirar da revisão':'Revisar depois');
  const filter=$('mapFilter33').value,items=[];
  for(let i=0;i<data.total;i++)if(!filter||({visited:seen.has(i),read:finished.has(i),todo:!finished.has(i),check:review.has(i),never:!seen.has(i)})[filter])items.push(i);
  const max=Math.max(1,Math.ceil(items.length/60));block=Math.max(0,Math.min(block,max-1));
  $('backMap33').disabled=!block;$('nextMap33').disabled=block+1>=max;set('mapNumber33',(block+1)+' / '+max+' · '+items.length+' págs.');
  for(const i of items.slice(block*60,block*60+60)){
   const b=button(i+1,()=>{ctx.close();go(i)},'page33');
   b.classList.toggle('seen33',seen.has(i));b.classList.toggle('readMark33',finished.has(i));b.classList.toggle('revisit33',review.has(i));
   if(i===p)b.setAttribute('aria-current','page');
   b.title='Página '+(i+1)+(finished.has(i)?' · lida':seen.has(i)?' · aberta':' · não aberta')+(review.has(i)?' · revisar':'');b.setAttribute('aria-label',b.title);grid.append(b)
  }
  if(!items.length)grid.append(make('span','Não há páginas neste filtro.','empty33'))
 }
 function open(t){
  const parent=document.fullscreenElement||document.body;
  if(ctx.parentNode!==parent)parent.append(ctx);
  if(!ctx.open){
   ctx.showModal();block=Math.floor((data?.page||0)/60);$('mapFilter33').value='';note('');
   for(const k of ['rangeA33','rangeB33']){$(k).value=(data?.page||0)+1;$(k).max=data?.total||1}
  }
  for(const id of ['map','focus','stat']){$(id+'Body33').hidden=id!==t;$(id+'33').setAttribute('aria-pressed',String(id===t))}
  stats();paint()
 }
 for(const id of ['map','focus','stat'])on(id+'33',()=>open(id));
 on('clock33',()=>{if(!data)return;tick();running=!running;keep();label.hidden=!running;paint()});
 on('resetTimer33',()=>{running=false;keep();elapsed=0;pagesRead.clear();label.hidden=true;stats();paint()});
 on('guide33',toggleGuide);
 on('resetFocus33',()=>{settings={autoRead33:settings.autoRead33};y=.42;if(!guide.hidden)toggleGuide();init()});
 on('finish33',()=>mark([data.page],!finished.has(data.page)));
 on('later33',()=>{if(review.has(data.page))review.delete(data.page);else review.add(data.page);change()});
 on('nextUnread33',()=>{for(let i=1;i<=data.total;i++){const n=(data.page+i)%data.total;if(!finished.has(n)){ctx.close();go(n);return}}note('Você marcou todas as páginas deste livro.')});
 function range(yes){
  const a=+$('rangeA33').value,b=+$('rangeB33').value;
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>data.total)return note('Informe um intervalo válido dentro do livro.');
  mark(Array.from({length:b-a+1},(_,i)=>a+i-1),yes);note('Intervalo atualizado.')
 }
 on('markRange33',()=>range(true));on('unmark33',()=>range(false));
 on('undoRange33',()=>{const old=pending.pop();if(!old)return;for(const [i,v,s] of old){if(v)finished.add(i);else finished.delete(i);if(s)pagesRead.add(i);else pagesRead.delete(i)}change()});
 on('backMap33',()=>{block--;paint()});on('nextMap33',()=>{block++;paint()});
 on('here33',()=>{if(data){$('mapFilter33').value='';block=Math.floor(data.page/60);paint()}});
 $('goal33').onchange=()=>{$('goal33').value=goal();save('goal',goal());stats()};
 $('mapFilter33').onchange=()=>{block=0;paint()};
 on('exportWeek33',()=>dl('Minha-semana.txt',Array.from({length:7},(_,i)=>day(i-6)+'    '+clock(daily[day(i-6)]||0)).join('\r\n')));
 const numbers=s=>[...s].sort((a,b)=>a-b).map(x=>x+1);
 on('exportMap33',()=>dl('Progresso-de-leitura.json',JSON.stringify({livro:$('bookname').textContent,paginas:data.total,abertas:numbers(seen),lidas:numbers(finished),revisar:numbers(review)},null,2),'application/json'));
 function reset(){
  if(data)keep();if(!guide.hidden)toggleGuide();
  elapsed=0;running=false;label.hidden=true;pagesRead.clear();autoSeconds=0;pending=[];data=null;key='';active=null
 }
 function page(book,page,fn,id){
  const next='pages-'+LunaPortraits33.hash(id);
  if(key!==next){
   reset();key=next;
   const v=read(key,{});const group=list=>new Set((Array.isArray(list)?list:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<page.total));
   seen=group(v.seen);finished=group(v.read);review=group(v.later)
  }
  if(active!==page.page){active=page.page;autoSeconds=0}
  data=page;go=fn;if(!seen.has(active)){seen.add(active);persist()}
  if(ctx.open)paint();queue()
 }
 init();window.Read33={page,reset};setInterval(tick,1000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)keep();then=performance.now()});
 window.addEventListener('pagehide',keep)
})();

/* Revisão por região. O original permanece intacto até salvar uma nova saída na fila. */
(()=>{
 'use strict';
 const {make,button,set,dl,on}=LunaTools33,$=id=>document.getElementById(id),normal=LunaPortraits33.norm;
 const panel=make('details');panel.id='fix33';
 panel.innerHTML=`<summary>Revisar e corrigir <small id="artStat33"></small></summary>
 <div class="inner33">
 <input type="search" id="findPhoto33" aria-label="Buscar na foto" placeholder="Original ou tradução">
 <select aria-label="Filtrar áreas" id="areaType33"><option value="all">Todas as áreas</option><option value="low">Confiança abaixo de 60%</option><option value="blank">Sem tradução</option><option value="same">Texto sem mudança</option><option value="on">Ativas</option><option value="off">Mantidas no original</option><option value="manual">Marcadas à mão</option></select>
 <div class="btns33"><button type="button" id="prevBlock33">Anterior</button><output id="matchPhoto33"></output><button type="button" id="nextBlock33">Próxima</button><button type="button" id="clearBlock33">Limpar</button></div>
 <small id="areaMeta33"></small>
 <div id="case33" class="btns33"></div>
 <div id="ink33" class="btns33"></div>
 <label for="match33">Substituir nas traduções filtradas</label>
 <input id="match33" maxlength="250" placeholder="Texto exato"><input aria-label="Novo texto" id="replace33" maxlength="500" placeholder="Substituir por…">
 <small id="previewMatch33"></small>
 <div class="btns33"><button type="button" id="replaceAll33">Aplicar</button><button type="button" id="undoPhoto33">Desfazer</button><button type="button" id="redoPhoto33">Refazer</button></div>
 <small id="fixStatus33" aria-live="polite"></small>
 </div>`;
 $('art-list').after(panel);
 let api,undo=[],redo=[],hits=[],patches=[];
 const tell=msg=>set('fixStatus33',msg);
 function status(art,i){
  if(!api)return;
  const a=art[i],b=a?.bbox,q=normal($('findPhoto33').value.trim()),mode=$('areaType33').value;
  hits=[];patches=[];
  let onCount=0,len=0,n=0;
  const from=$('match33').value,to=$('replace33').value;
  for(const [k,r] of art.entries()){
   if(!r.off)onCount++;
   if(!panel.open)continue;
   const s=r.source||'',t=r.text||'';
   if(q&&!normal(s+' '+t).includes(q))continue;
   if(!({all:true,blank:!t.trim(),same:s&&normal(s.trim())===normal(t.trim()),manual:r.manual,on:!r.off,off:r.off,low:r.confidence!=null&&+r.confidence<60})[mode])continue;
   hits.push(k);
   if(from&&from!==to&&!r.off&&t.includes(from)){
    const splits=t.split(from);n+=splits.length-1;len+=t.length+(to.length-from.length)*(splits.length-1);
    if(len<=500000)patches.push([k,{text:splits.join(to)}]);
   }
  }
  set('artStat33',onCount+' / '+art.length+' ativas');
  if(!panel.open)return;
  if(len>500000)patches=[];
  set('previewMatch33',len>500000?'Reduza o tamanho da troca.':n?`${n} × em ${patches.length} área(s) ativa(s) · ${patches[0][1].text.slice(0,60)||'Texto vazio'}`:'A busca exata diferencia maiúsculas. Regiões desativadas são ignoradas.');
  set('matchPhoto33',(hits.indexOf(i)+1)+' / '+hits.length);
  set('areaMeta33',b?`Área ${i+1} · ${Math.round(b.x1-b.x0)} × ${Math.round(b.y1-b.y0)} px · ${Array.from(a.text||'').length} caracteres`:'Sem área selecionada');
  for(const [id,active] of [['undoPhoto33',undo.length],['redoPhoto33',redo.length],['replaceAll33',patches.length],['prevBlock33',hits.length],['nextBlock33',hits.length]])$(id).disabled=!active||api.busy();
 }
 function check(){if(api)status(api.art,api.index())}
 function move(d){
  if(!hits.length||api.busy())return;
  const i=api.index(),k=d>0?hits.find(v=>v>i)??hits[0]:hits.findLast(v=>v<i)??hits.at(-1);
  api.select(k)
 }
 function apply(list,dest=undo,msg='Correção aplicada. Atualize a prévia.'){
  if(!list.length||api.busy())return;
  const backup=[];
  for(const [i,values] of list){
   const a=api.art[i];if(!a)continue;
   const old={};
   for(const k of Object.keys(values))if(values[k]!==a[k]){old[k]=a[k];a[k]=values[k]}
   if(Object.keys(old).length)backup.push([i,old])
  }
  if(!backup.length){check();return tell('Nenhuma mudança necessária.')}
  dest.push(backup);if(dest.length>15)dest.shift();
  api.refresh(backup[0][0]);tell(msg);set('art-msg','Atualize a prévia para conferir as correções.')
 }
 function edit(pairs){if(!api.busy()&&pairs.length){redo=[];apply(pairs)}}
 function single(fn){const i=api.index(),a=api.art[i];if(a)edit([[i,fn(a,i)]])}
 function text(fn){single(a=>({text:fn(a.text||'')}))}
 const add=(s,fn)=>$('case33').append(button(s,fn));
 add('ABC',()=>text(s=>s.toLocaleUpperCase('pt-BR')));
 add('abc',()=>text(s=>s.toLocaleLowerCase('pt-BR')));
 add('Unir linhas',()=>text(s=>s.trim().replace(/\s+/gu,' ')));
 add('Usar original',()=>single(a=>({text:a.source||''})));
 add('Restaurar área',()=>single((a,i)=>Object.fromEntries(['source','text','color','off','size','font','align','stroke','confidence'].map(k=>[k,api.initial[i]?.[k]??(['source','text'].includes(k)?'':undefined)]))));
 add('Baixar áreas',()=>dl($('art-title').textContent+'.areas.json',JSON.stringify({imagem:$('art-title').textContent,tamanho:$('art-dims').textContent,areas:api.art.map(({words,...r},i)=>({numero:i+1,...r}))},null,2),'application/json'));
 for(const [color,name] of [['#102037','Azul-noite'],['#ffffff','Branco'],['#ab2864','Framboesa'],['#185c4b','Pinheiro'],['#653db5','Ametista'],['#9d4b0e','Cobre']]){
  const btn=button('',()=>single(()=>({color})),'tint33');btn.style.background=color;btn.title=name;btn.setAttribute('aria-label','Cor '+name);$('ink33').append(btn)
 }
 on('undoPhoto33',()=>{if(!api.busy()&&undo.length)apply(undo.pop(),redo,'Correção desfeita.')});
 on('redoPhoto33',()=>{if(!api.busy()&&redo.length)apply(redo.pop(),undo,'Correção refeita.')});
 on('replaceAll33',()=>edit(patches));
 on('prevBlock33',()=>move(-1));on('nextBlock33',()=>move(1));
 on('clearBlock33',()=>{$('findPhoto33').value='';$('areaType33').value='all';check()});
 for(const id of ['areaType33','findPhoto33','match33','replace33'])$(id).oninput=check;
 $('findPhoto33').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();move(e.shiftKey?-1:1)}};
 panel.ontoggle=check;
 window.PhotoEdit33={open(ctx){api=ctx;undo=[];redo=[];panel.open=false;for(const id of ['findPhoto33','match33','replace33'])$(id).value='';$('areaType33').value='all';tell('');check()},status,check,close(){api=null;undo=[];redo=[];patches=[];hits=[]}};
})();

