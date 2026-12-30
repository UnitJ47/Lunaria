/* Ateliê de retratos. A ficha visual fica fora dos dados do jogo. */
(function(root){
'use strict';
const {entries,norm,ids,hash,valid,detect,allocate,parse,choose,usage,take,shuffle}=LunaPortraits33;
const $=id=>document.getElementById(id),on=(id,f)=>$(id).onclick=f;
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function btn(cls,label,action){const e=make('button',cls,label);e.type='button';e.onclick=action;return e}
function set(id,s){if($(id).textContent!==s)$(id).textContent=s}
function read(k,d){try{return JSON.parse(localStorage.getItem('ln33:'+k))??d}catch{return d}}
function store(k,d){try{localStorage.setItem('ln33:'+k,JSON.stringify(d));return true}catch{return false}}
const favorite=new Set([].concat(read('stars',[])).filter(valid));
const preview=entries.map(t=>({key:'demo-'+t.id,name:t.name,data:{}}));
let people=preview,personByKey=new Map(people.map(h=>[h.key,h])),key=people[0].key,book='',back=[],forward=[],memory=true,config={},signature,selected=0,custom=new Map(),mode='todos',statusTimer;
let records=allocate(people,Object.fromEntries(preview.map((p,i)=>[p.key,{art:i}]))),before;
const hero=()=>personByKey.get(key),row=()=>records[key];
const visibleArt=k=>custom.get(k)?.url||(!records[k]?.active&&config.native?.(personByKey.get(k)))||null;
function art(n,k){
 if(!valid(n))n=0;
 const t=entries[n],e=make('i','sl-avatar portrait frame33'),native=k&&visibleArt(k);
 const at=typeof native==='object'&&native?native.n:n;
 e.dataset.art=n;if(k)e.dataset.portrait33=k;
 e.dataset.tone33=records[k]?.color||'mint';
 const img=make('img');
 img.alt=native?'Retrato de '+personByKey.get(k).name:t.name+' · '+t.title;
 if($('save-studio')?.hidden&&!$('atelier33')?.open)img.loading='lazy';
 img.src=(typeof native==='string'?native:native?.url)||t.url;
 img.decoding='async';img.draggable=false;
 if(typeof native==='string')e.classList.add('personal33');
 else{
  img.style.setProperty('--rows',native?2:3);
  img.style.setProperty('--x',at%4);img.style.setProperty('--y',Math.floor((at%12)/4));
 }
 e.append(img);return e
}
const portrait=h=>art(records[h.key]?.art,h.key);
function download(blob,name){const a=make('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),6000)}
$('profile22').insertAdjacentHTML('afterend',`
<section id="album33" aria-label="Retratos do elenco">
 <div class="aHead33"><div><small class="k33">ATELIÊ DE RETRATOS</small><h2 id="albumTitle33"></h2><span id="albumCount33"></span></div>
 <div id="samples33"></div><div class="btns33"><button id="shuffle33" class="lb31">Sortear grupo</button><button id="gallery33" class="la31">Ver 24 retratos</button></div></div>
 <p id="albumNote33" role="status"></p></section>`);
document.body.insertAdjacentHTML('beforeend',`
<dialog id="atelier33" aria-labelledby="galTitle33">
 <header><div><small class="k33">LUNÁRIA   /   PERSONAGENS</small><h2 id="galTitle33">Ateliê de retratos</h2></div>
 <div class="btns33"><button id="undo33" class="lb31">Desfazer</button><button id="redo33" class="lb31">Refazer</button><button id="exit33" class="lb31">Fechar</button></div></header>
 <div class="galBody33">
 <aside id="roster33"><div class="btns33"><button id="before33" class="lb31" aria-label="Personagem anterior">‹</button><select id="char33" aria-label="Personagem"></select><button id="after33" class="lb31" aria-label="Próximo personagem">›</button></div>
 <div class="stage33" id="big33"></div>
 <div class="studioName33"><small class="k33" id="series33"></small><h3 id="artName33"></h3><span id="artTitle33"></span></div>
 <div class="btns33"><button id="use33" class="la31">Usar retrato</button><button id="star33" class="lb31">Favoritar</button></div>
 <div class="btns33" id="charActions33"><button class="lb31" id="dice33">Sortear</button><button class="lb31" id="pin33">Fixar</button><button id="goChar33" class="lb31">Editar dados</button></div>
 <div class="tags33" id="cardStats33"></div>
 <details id="tagDetails33"><summary>Personalizar ficha</summary>
 <label>Apelido no ateliê<input id="alias33" maxlength="44" autocomplete="off"></label>
 <label>Cor da moldura<select id="rim33"><option value="mint">Jade</option><option value="iris">Íris</option><option value="rose">Rosa</option><option value="gold">Ouro</option><option value="ice">Gelo</option></select></label>
 <label>Anotações locais<textarea rows="3" maxlength="480" id="memo33"></textarea></label>
 <div class="btns33"><button class="lb31" id="pic33">Minha foto</button><button class="lb31" id="unpic33">Remover foto</button><button class="lb31" id="native33">Do jogo</button></div>
 <input type="file" accept="image/png,image/jpeg,image/webp" id="personal33" hidden>
 <small>Notas e apelido ficam neste navegador. Fotos pessoais duram até fechar ou trocar o save. Use PNG, JPEG ou WebP de até 5 MB.</small>
 </details>
 </aside>
 <div class="artMain33">
  <div class="filter33"><input id="findArt33" type="search" aria-label="Pesquisar artes" placeholder="Nome, cor, tema…"><select id="type33" aria-label="Estilo de retrato"><option value="">Todos os temas</option></select><select id="orderArt33" aria-label="Ordem da galeria"><option value="normal">Coleção</option><option value="abc">A → Z</option><option value="fav">Favoritos primeiro</option></select></div>
  <div class="btns33" id="artNav33"><button data-art-nav="todos">Todos</button><button data-art-nav="Aurora">Aurora</button><button data-art-nav="Eclipse">Eclipse</button><button data-art-nav="stars">Favoritos</button><button data-art-nav="free">Livres</button><button data-art-nav="used">Em uso</button><button id="clearArt33">Limpar</button><span id="found33"></span></div>
  <div id="artGrid33" aria-label="Escolha um retrato para visualizar"></div>
  <div class="btns33"><button class="lb31" id="suggest33">Surpreenda-me</button><button class="lb31" id="all33">Sortear grupo</button><button class="lb31" id="unlock33">Soltar todos</button><button class="lb31" id="download33">Baixar retrato</button></div>
  <details id="layout33"><summary>Organizar meu elenco</summary>
   <div class="btns33"><button class="la31" id="poster33">Pôster do grupo</button><button class="lb31" id="pinAll33">Fixar todos</button><button class="lb31" id="saveLayout33">Exportar escolhas</button><button class="lb31" id="loadLayout33">Importar escolhas</button><button class="lb31" id="default33">Restaurar ao abrir</button><input id="layoutFile33" type="file" accept=".json" hidden></div>
   <small>O pôster reúne as artes do catálogo e os apelidos ou nomes do grupo em blocos de 24. O arquivo de escolhas guarda as artes, molduras, apelidos e notas desta equipe. As fotos pessoais e os dados do jogo ficam de fora.</small>
  </details>
 </div></div>
 <div class="statusGal33"><span role="status" id="galMsg33"></span><span id="local33"></span></div>
</dialog>`);
const dlg=$('atelier33');
for(const g of new Set(entries.map(t=>t.type)))$('type33').add(new Option(g,g));
function tell(s){set('galMsg33',s);set('albumNote33',s);clearTimeout(statusTimer);statusTimer=setTimeout(()=>set('albumNote33',''),5600)}
function snapshot(){return JSON.stringify(records)}
function update(save=true){
 if(book&&save)memory=store('roster:'+book,records);
 for(const node of document.querySelectorAll('#save-studio [data-portrait33]')){
  const h=personByKey.get(node.dataset.portrait33);if(h)node.replaceWith(portrait(h))
 }
 for(const el of document.querySelectorAll('[data-roll33]'))el.disabled=!!records[el.dataset.roll33]?.lock;
 for(const el of document.querySelectorAll('[data-tag33]'))el.textContent=records[el.dataset.tag33]?.tag||'';
 center();if(dlg.open)paint()
}
function change(fn,msg){
 const old=snapshot();fn();
 if(old!==snapshot()){
  back.push(old);if(back.length>25)back.shift();forward=[];
  selected=row()?.art??0;update()
 }else if(dlg.open)paint();
 if(msg)tell(msg)
}
function history(from,to){if(!from.length)return;to.push(snapshot());records=JSON.parse(from.pop());selected=row().art;update();tell('Escolhas de retrato atualizadas.')}
function center(){
 $('shuffle33').hidden=!book;
 set('albumTitle33',book?(people.length===1?'1 personagem':people.length+' personagens'):'O elenco de Lunária');
 const pinnedCount=Object.values(records).filter(r=>r.lock).length;
 set('albumCount33',book?pinnedCount+(pinnedCount===1?' fixado  ·  ':' fixados  ·  ')+(memory?'Escolhas locais':'Sem espaço para salvar'):'24 ilustrações  ·  Aurora e Eclipse');
 const stack=$('samples33');stack.replaceChildren();
 for(const h of (book?people.slice(0,6):[preview[7],preview[0],preview[13],preview[4],preview[21],preview[22]])){
  const b=btn('','',()=>open(h.key));b.title=book?'Personalizar '+h.name:h.name;
  b.setAttribute('aria-label',b.title);b.append(book?portrait(h):art(+h.key.slice(5)));stack.append(b)
 }
}
function paintGrid(){
 const q=norm($('findArt33').value).trim().split(/\s+/),cat=$('type33').value,order=$('orderArt33').value;
 const users=new Map();
 if(book)for(const h of people){
  const n=records[h.key].art;
  if(!users.has(n))users.set(n,[]);
  users.get(n).push(h)
 }
 const holder=book&&(users.get(selected)?.find(h=>h.key!==key&&!records[h.key].lock)||users.get(selected)?.find(h=>h.key!==key));
 const list=entries.filter(t=>(!cat||t.type===cat)&&
  (mode==='todos'||mode===t.series||mode==='stars'&&favorite.has(t.id)||mode==='free'&&!users.has(t.id)||mode==='used'&&users.has(t.id))&&
  q.every(w=>norm([t.name,t.title,t.series,t.type,t.desc,t.id+1].join(' ')).includes(w)));
 if(order==='abc')list.sort((x,y)=>x.name.localeCompare(y.name,'pt-BR'));
 if(order==='fav')list.sort((x,y)=>Number(favorite.has(y.id))-Number(favorite.has(x.id)));
 const grid=$('artGrid33'),fragment=document.createDocumentFragment();
 for(const t of list){
  const used=users.get(t.id),info=used?.map(x=>x.name).join(', ');
  const b=btn('tile33','',()=>{selected=t.id;paintPreview();paintGrid();grid.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})});
  b.dataset.card=t.id;b.title=t.title+(info?' · '+info:'');
  b.setAttribute('aria-label',t.name+' · '+t.desc+(info?' · '+info:''));
  b.setAttribute('aria-pressed',String(selected===t.id));b.append(art(t.id),make('span','tileName33',t.name));
  if(favorite.has(t.id))b.append(make('b','heart33','♥'));
  if(used)b.append(make('small','tag33',used.length>1?used.length+' usos':used[0].key===key?'Atual':'Em uso'));
  fragment.append(b)
 }
 if(!list.length)fragment.append(make('p','empty33',mode==='stars'?'Favorite uma arte para guardá-la aqui.':'Nenhuma arte encontrada. Tente limpar os filtros.'));
 grid.replaceChildren(fragment);set('found33',list.length+' / 24');$('suggest33').disabled=!list.length;
 for(const b of $('artNav33').querySelectorAll('[data-art-nav]'))b.setAttribute('aria-pressed',String(mode===b.dataset.artNav));
 const pinned=holder&&records[holder.key].lock;
 $('use33').disabled=!!(book&&(row().lock||pinned&&row().art!==selected));
 set('use33',!book?'Ver no exemplo':row().lock?'Fixado':pinned&&row().art!==selected?'Em uso fixo':holder&&row().art!==selected?'Trocar artes':'Usar retrato');
 $('use33').title=holder?'Em uso por '+holder.name:'Usar para '+hero().name;
 set('galMsg33',!book?'Prévia das 24 artes. Abra um save ou experimente o exemplo.':holder&&row().art!==selected?(pinned?'Arte fixada em ':'Troca com ')+holder.name:'Os retratos ficam no editor e preservam os dados do jogo.')
}
function paintPreview(){
 const t=entries[selected],r=row(),h=hero();
 const native=book&&selected===r.art&&visibleArt(key);
 $('big33').replaceChildren(native?portrait(h):art(selected));$('big33').firstChild.dataset.tone33=r.color;
 set('series33',native?'ARTE PERSONALIZADA':t.series.toUpperCase()+'   /   '+String(selected+1).padStart(2,'0'));
 set('artName33',native?h.name:t.name);set('artTitle33',native?'Imagem da sessão':t.title);
 set('star33',favorite.has(selected)?'Favorito ♥':'Favoritar ♡');$('star33').setAttribute('aria-pressed',String(favorite.has(selected)));
 set('pin33',r.lock?'Soltar':'Fixar');$('pin33').setAttribute('aria-pressed',String(r.lock));$('dice33').disabled=r.lock;
 $('download33').disabled=!!native
}
function paint(){
 const h=hero(),r=row();
 for(const id of ['charActions33','tagDetails33','layout33','all33','unlock33','undo33','redo33'])$(id).hidden=!book;
 $('undo33').disabled=!back.length;$('redo33').disabled=!forward.length;
 $('char33').value=key;
 $('alias33').value=r.tag;$('memo33').value=r.note;$('rim33').value=r.color;
 $('native33').hidden=!config.native?.(h);$('unpic33').hidden=!custom.has(key);
 const stats=$('cardStats33');stats.replaceChildren();
 if(book)for(const [prop,label] of [['_level','Nv.'],['_hp','HP'],['_mp','MP'],['_tp','TP'],['_love','Afeto'],['_affection','Afeto'],['_trust','Confiança']]){
  if(typeof h.data?.[prop]==='number')stats.append(make('span','',label+' '+h.data[prop].toLocaleString('pt-BR')))
 }
 set('local33',book?(memory?'Neste navegador':'Salvamento indisponível'):'Galeria de exemplo');
 paintPreview();paintGrid()
}
function focusActor(k){if(!personByKey.has(k))return;key=k;selected=row().art;$('tagDetails33').open=false;paint()}
function open(k){
 if(!people.length)return;
 const c=$('char33');c.replaceChildren();const frag=document.createDocumentFragment();
 for(const h of people)frag.append(new Option(h.name+(h.id!=null?'  ·  #'+h.id:''),h.key));
 c.append(frag);if(!dlg.open)dlg.showModal();
 focusActor(personByKey.has(k)?k:personByKey.has(key)?key:people[0].key);
 $('artGrid33').scrollTop=0
}
function roll(k){
 if(!book||!records[k]||records[k].lock)return;
 const locked=new Set(Object.values(records).filter(r=>r.lock).map(r=>r.art));
 const available=ids.filter(n=>!locked.has(n));
 const target=choose(usage(records),records[k].art,available);
 if(target===records[k].art)return tell('Solte outro retrato para trocar.');
 if(!dlg.open)key=k;
 if(custom.has(k))dropPhoto(k);
 change(()=>take(records,k,target),'Novo retrato para '+personByKey.get(k).name+'.');
}
function everyone(){
 if(!book)return;
 const unlocked=people.filter(h=>!records[h.key].lock&&!custom.has(h.key)).map(h=>h.key);
 if(!unlocked.length)return tell('Todos estão fixados ou usam fotos pessoais.');
 change(()=>shuffle(records,unlocked),'Sorteio concluído. Retratos fixados e fotos pessoais foram preservados.')
}
function dropPhoto(k){if(custom.has(k)){URL.revokeObjectURL(custom.get(k).url);custom.delete(k)}}
on('gallery33',()=>open());
on('shuffle33',everyone);on('all33',everyone);
on('undo33',()=>history(back,forward));on('redo33',()=>history(forward,back));
on('exit33',()=>dlg.close());
on('dice33',()=>roll(key));
on('use33',async()=>{
 if(!book){
   const n=selected;dlg.close();
   const ok=await config.demo?.();if(!ok||!book)return;
   key=people[0].key;selected=n
 }
 if(row().lock)return;
 if(custom.has(key))dropPhoto(key);
 change(()=>take(records,key,selected),'Retrato aplicado a '+hero().name+'.');update(false)
});
on('star33',()=>{
 if(favorite.has(selected))favorite.delete(selected);else favorite.add(selected);
 const saved=store('stars',[...favorite]);paintPreview();paintGrid();
 if(!saved)tell('Favoritos disponíveis somente durante esta sessão.')
});
on('unlock33',()=>change(()=>Object.values(records).forEach(r=>r.lock=false),'Retratos liberados.'));
on('pinAll33',()=>change(()=>Object.values(records).forEach(r=>r.lock=true),'Grupo fixado.'));
on('pin33',()=>change(()=>row().lock=!row().lock,row().lock?'Liberado para sorteio.':'Este retrato fica fora dos sorteios.'));
on('goChar33',()=>{dlg.close();config.go?.(hero())});
function cycle(d){const list=$('char33');focusActor(people[(list.selectedIndex+d+people.length)%people.length].key)}
on('before33',()=>cycle(-1));on('after33',()=>cycle(1));$('char33').onchange=e=>focusActor(e.target.value);
on('suggest33',()=>{
 const a=[...$('artGrid33').querySelectorAll('[data-card]')].map(b=>+b.dataset.card);
 if(!a.length)return;
 const choices=a.length>1?a.filter(x=>x!==selected):a;
 selected=choices[Math.floor(Math.random()*choices.length)];paintPreview();paintGrid();
 $('artGrid33').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
});
for(const b of document.querySelectorAll('[data-art-nav]'))b.onclick=()=>{mode=b.dataset.artNav;paintGrid();$('artGrid33').scrollTop=0};
on('clearArt33',()=>{mode='todos';$('type33').value=$('findArt33').value='';$('orderArt33').value='normal';paintGrid();$('artGrid33').scrollTop=0});
for(const id of ['findArt33','type33','orderArt33'])$(id).oninput=()=>{paintGrid();$('artGrid33').scrollTop=0};
for(const [id,prop] of [['alias33','tag'],['memo33','note'],['rim33','color']])$(id).onchange=e=>{
 const v=e.target.value;change(()=>row()[prop]=v,'Ficha atualizada neste navegador.')
};
on('default33',()=>change(()=>records=JSON.parse(before),'Escolhas restauradas ao estado da abertura.'));
on('native33',()=>{dropPhoto(key);change(()=>row().active=false,'Retrato importado do jogo.');update(false)});
on('pic33',()=>$('personal33').click());
on('unpic33',()=>{dropPhoto(key);update(false);tell('Foto removida da sessão.')});
$('personal33').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const k=key,b=book;
 if(f.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))return tell('Escolha uma imagem PNG, JPEG ou WebP de até 5 MB.');
 const url=URL.createObjectURL(f);
 try{
  const image=new Image();image.src=url;await image.decode();
  if(image.naturalWidth*image.naturalHeight>18000000)throw Error('imagem grande');
  if(b!==book||!records[k]){URL.revokeObjectURL(url);return}
  dropPhoto(k);custom.set(k,{url});selected=records[key].art;update(false);tell('Sua foto está disponível nesta sessão. O arquivo do jogo permanece igual.')
 }catch{URL.revokeObjectURL(url);tell('Escolha uma foto válida com até 18 megapixels.')}
};
on('download33',async()=>{
 const t=entries[selected];try{
 const im=new Image();im.src=t.url;await im.decode();
 const canvas=make('canvas');canvas.width=canvas.height=360;
 canvas.getContext('2d').drawImage(im,(t.id%4)*362+1,(Math.floor((t.id%12)/4))*362+1,360,360,0,0,360,360);
 canvas.toBlob(b=>{if(b)download(b,'Lunaria-'+t.name+'.png')},'image/png')
 }catch{tell('Não foi possível baixar a imagem.')}
});

/* O pôster usa apenas as artes da coleção e o nome que o usuário vê. */
const poster=$('poster33');
poster.onclick=async()=>{
 const start=Math.floor(people.indexOf(hero())/24)*24;
 const list=people.slice(start,start+24).map(h=>({...records[h.key],name:h.name}));
 const id=book;
 poster.disabled=true;
 try{
  const sources=await Promise.all([0,12].map(async n=>{const im=new Image();im.src=entries[n].url;await im.decode();return im}));
  if(book!==id)return;
  const cols=Math.min(4,list.length),w=cols*300+80,h=Math.ceil(list.length/cols)*335+205;
  const out=make('canvas');out.width=w;out.height=h;
  const c=out.getContext('2d'),bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#0e303a');bg.addColorStop(.42,'#101a33');bg.addColorStop(1,'#302554');c.fillStyle=bg;c.fillRect(0,0,w,h);
  const tones={gold:'#ffd983',rose:'#ffa3b9',mint:'#7ee7d1',ice:'#a8dfff',iris:'#c4a8fd'};
  c.fillStyle=tones.mint;c.font='600 17px sans-serif';c.fillText('L U N Á R I A     /     3 3',58,56);
  c.font='bold 46px Georgia,serif';c.fillStyle='#fcf8e7';c.fillText('Meu elenco',55,114);
  c.fillStyle='#cfcbf6';c.font='16px sans-serif';c.fillText('Aurora   +   Eclipse      •      '+(start+1)+' – '+(start+list.length),55,h-37,w-90);
  for(const [i,p] of list.entries()){
   const n=p.art,x=i%cols*300+56,y=Math.floor(i/cols)*335+154;
   c.save();c.beginPath();c.roundRect(x,y,268,268,26);c.strokeStyle=tones[p.color];c.lineWidth=6;c.stroke();c.clip();
   c.drawImage(sources[n<12?0:1],(n%4)*362+1,Math.floor(n%12/4)*362+1,360,360,x,y,268,268);
   c.restore();c.textAlign='center';c.font='bold 24px Georgia,serif';c.fillStyle='#faf9ff';
   c.fillText(p.tag||p.name,x+134,y+305,263)
  }
  out.toBlob(b=>{if(b)download(b,'Lunaria-Elenco-'+(start+1)+'.png')},'image/png');
 }catch{tell('Não foi possível criar o pôster.')}finally{poster.disabled=false}
};


on('saveLayout33',()=>download(new Blob([JSON.stringify({lunaria:33,roster:records},null,2)],{type:'application/json'}),'Lunaria-Retratos.json'));
on('loadLayout33',()=>$('layoutFile33').click());
$('layoutFile33').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const target=book;
 try{
  if(f.size>4000000)throw Error();
  const data=JSON.parse(await f.text());
  if(target!==book||data.lunaria!==33||!data.roster)throw Error();
  const selectedKeys=Object.keys(records).filter(k=>Object.hasOwn(data.roster,k)&&valid(data.roster[k]?.art)),included=new Set(selectedKeys);
  if(!selectedKeys.length)throw Error();
  if(!confirm('Aplicar as escolhas de '+selectedKeys.length+' personagens com os mesmos identificadores?'))return;
  change(()=>{
   const recovered=Object.create(null),taken=new Set();
   for(const k of selectedKeys.concat(Object.keys(records).filter(k=>!included.has(k)))){
    const item=parse(included.has(k)?data.roster[k]:records[k]);
    if(people.length<=24&&taken.has(item.art)){item.art=-1;item.lock=false}
    taken.add(item.art);recovered[k]=item
   }
   records=allocate(people,recovered)
  },'Escolhas importadas. Você pode desfazer.')
 }catch{tell('Escolha um JSON exportado pelo ateliê com personagens em comum.')}
};
dlg.addEventListener('keydown',e=>{
 if(e.target.closest('textarea,input,select'))return;
 if(e.ctrlKey||e.metaKey){const k=e.key.toLowerCase();if(!['z','y'].includes(k))return;e.preventDefault();e.stopPropagation();$(k==='z'&&!e.shiftKey?'undo33':'redo33').click();return}
 if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();cycle(e.key==='PageUp'?-1:1)}
 if(e.target.closest('#artGrid33')&&e.key.startsWith('Arrow')){
  const items=[...$('artGrid33').querySelectorAll('[data-card]')],pos=items.findIndex(x=>x===e.target.closest('button'));
  const cols=getComputedStyle($('artGrid33')).gridTemplateColumns.split(' ').length;
  const next=pos+({ArrowRight:1,ArrowLeft:-1,ArrowDown:cols,ArrowUp:-cols}[e.key]||0);
  if(items[next]){e.preventDefault();items[next].focus()}
 }
});
document.addEventListener('keydown',e=>{
 if(e.altKey&&e.key.toLowerCase()==='g'&&!$('save-studio').hidden&&!document.querySelector('dialog[open]')){e.preventDefault();open()}
});
function bind(opts){
 config=opts;
 const fresh=signature!==opts.file;
 if(fresh){
  for(const k of [...custom.keys()])dropPhoto(k);
  signature=opts.file;back=[];forward=[];mode='todos';$('findArt33').value=$('type33').value='';
  key=null
 }
 const real=opts.people;
 people=real.length?real:preview;
 personByKey=new Map(people.map(h=>[h.key,h]));
 if(fresh){
   const game=opts.file.data.system?._gameTitle||opts.file.data.gameTitle||'';
   const fileName=String(opts.file.name).replace(/(?:[-_. ](?:editado|edited|copia|cópia))(?=\.)/i,'');
   book=real.length?hash(JSON.stringify([opts.file.codec,fileName,game,opts.file.data.system?._versionId??'',real[0]?.data?._faceName||''])):'';
   records=book?allocate(people,read('roster:'+book,{})):allocate(people,Object.fromEntries(preview.map((h,i)=>[h.key,{art:i}])));
   before=snapshot();memory=!book||store('roster:'+book,records)
 }
 if(!fresh&&book&&(Object.keys(records).length!==people.length||people.some(h=>!records[h.key]))){
  records=allocate(people,records);before=snapshot();back=[];forward=[];memory=store('roster:'+book,records)
 }
 if(!personByKey.has(key))key=people[0].key;
 center()
}
function controls(h){
 const bar=make('div','btns33 faceTools33');
 const rollBtn=btn('lb31','Sortear outro',()=>roll(h.key));rollBtn.dataset.roll33=h.key;rollBtn.disabled=!!records[h.key]?.lock;
 bar.append(btn('la31','Escolher retrato',()=>open(h.key)),rollBtn);
 return bar
}
center();
root.Gallery33={bind,art,open,portrait,controls,detect,configure(fn){config.demo=fn},record:k=>records[k],roll,custom};
})(globalThis);
