'use strict';
(()=>{
 const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
 const add=(e,html,where='beforeend')=>e.insertAdjacentHTML(where,html);
 const action=(id,f)=>$(id).addEventListener('click',f);
 const remember=(name,fallback='')=>{try{return localStorage.getItem('lunaria31:'+name)??fallback}catch{return fallback}};
 const keep=(name,value)=>{try{localStorage.setItem('lunaria31:'+name,value)}catch{}};
 const jump=id=>{const e=$(id);if(!e)return;for(let a=e;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true;
  e.scrollIntoView({block:'center',behavior:'instant'});if(e.tabIndex===-1)e.tabIndex=-1;e.focus({preventScroll:true})};
 const icons={
  translate:'M2 5h12M8 2v3m4 0c-1 5-4 9-10 12m2-9c1 3 3 5 6 7m2 6 5-13 5 13m-8-4h6',
  reader:'M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2v15M6 9l2 1m8 0 2-1',
  save:'M4 4h13l4 4v12H3V4h1m3 0v6h9V4M7 20v-6h10v6M13 6v2',
  search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  open:'M2 8V5a1 1 0 0 1 1-1h6l3 3h8v4M2 8v12h17l3-9H5l-3 9',
  play:'M6 3v18l15-9z',back:'M5 14l7-7 7 7M12 7v13'
 };
 const icon=name=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
 const heroes=[
 ['translate','translation-studio','Escolher arquivos','files','Perfil de PDF','pdfPanel31'],
 ['reader','reader','Abrir livro','readerfile','Criar roteiro','write31'],
 ['save','save-studio','Abrir save','save-a','Comparar arquivos','save-b']];
 for(const [key,section,a,input,b,dest] of heroes){
  const tab=$('tab-'+key),e=tab.querySelector('.tab-icon');
  e.className='lnIcon';e.innerHTML=icon(key);tab.setAttribute('aria-keyshortcuts','Alt+'+(heroes.findIndex(h=>h[0]===key)+1));
  const hero=$(section).querySelector('.intro>div');
  add(hero,'<div class="lnActions"><button class="la31" id="load-'+key+'">'+icon('open')+a+'</button><button class="lb31" id="other-'+key+'">'+b+'</button></div>');
  action('load-'+key,()=>$(input).click());action('other-'+key,()=>key==='translate'?jump(dest):$(dest).click());
 }
 add($('open-sky'),'<button id="finder31" class="lb31" title="Buscar comandos (Ctrl+K)">'+icon('search')+'<span>Atalhos</span><kbd>Ctrl K</kbd></button>','beforebegin');
 add(document.body,`<dialog id="command31" class="lnDialog"><div class="lnRow"><h2>Atalhos</h2><button class="lb31" id="close31">Fechar</button></div>
 <input id="commandQuery31" placeholder="Buscar ação, ferramenta ou seção…" type="search" aria-label="Pesquisar comandos">
 <div id="commands31"></div><div class="lnRow lnPrefs"><label><input type="checkbox" id="dense31"> Compactar</label><label><input type="checkbox" id="more31"> Alto contraste</label>
 <label>Texto <select id="size31"><option value="100">100%</option><option value="110">110%</option><option value="120">120%</option></select></label></div></dialog>
 <dialog id="script31" class="lnDialog"><div class="lnRow"><h2>Roteiro de voz</h2><button id="back31" class="lb31">Fechar</button></div><p>Escreva ou cole um texto. Um efeito de voz continua até [normal]. Respirações e pausas acontecem antes da próxima fala.</p><div id="insert31" class="lnChips"></div><textarea id="scriptText31" rows="8" aria-label="Texto do roteiro" placeholder="Digite seu texto…"></textarea>
 <p>Ao abrir o roteiro, ele substitui a leitura atual. Guarde suas edições antes de trocar de livro.</p><div class="lnRow"><button id="example31" class="lb31">Usar exemplo</button><button class="lb31" id="saveScript31">Baixar TXT</button><button id="go31" class="la31">${icon('play')} Escolher vozes</button></div></dialog>
 <button id="toTop31" class="lb31" title="Voltar ao início" aria-label="Voltar ao início" hidden>${icon('back')}</button>`);
 for(const id of ['more31','dense31','size31']){
  const e=$(id),size=id==='size31';
  if(size)e.value=remember(id,'100');else e.checked=remember(id)==='1';
  const change=()=>{if(size)document.documentElement.style.setProperty('--lnScale',Number(e.value)/100);
   else document.body.classList.toggle(id,e.checked);keep(id,size?e.value:+e.checked)};
  e.onchange=change;change();
 }
 action('toTop31',()=>scrollTo(0,0));addEventListener('scroll',()=>{$('toTop31').hidden=scrollY<640},{passive:true});
 add($('power30'),`<details id="pdfPanel31" class="lnPanel"><summary>Livros em PDF <span id="pdfSummary31"></span></summary><div class="lnRow"><button id="visual31" class="lb31">Manter imagens</button><button id="fast31" class="lb31">Só texto</button><button id="scan31" class="lb31">Analisar PDF</button><input type="file" accept=".pdf" id="checkPDF31" hidden></div>
 <label class="lnCheck"><input type="checkbox" checked id="paragraph31"> Traduzir parágrafos completos</label>
 <small>Usa o contexto das linhas vizinhas. Desative em tabelas, poesia e listas. O perfil só texto omite as imagens.</small>
 <output id="analysis31" role="status"></output></details>`,'afterend');
 const pdfMode=$('pdf-mode');
 const refreshPDF=()=>{
   $('pdfSummary31').textContent=(pdfMode.value==='fast'?'Só texto':pdfMode.value==='visual'?'Com imagens':'Clássico');
   for(const m of ['fast','visual'])$(m+'31').setAttribute('aria-pressed',pdfMode.value===m);
   $('paragraph31').disabled=pdfMode.value==='native';
 };
 for(const m of ['fast','visual'])action(m+'31',()=>{pdfMode.value=m;pdfMode.dispatchEvent(new Event('change',{bubbles:true}));refreshPDF()});
 pdfMode.addEventListener('change',refreshPDF);$('direction29').addEventListener('change',()=>queueMicrotask(refreshPDF));
 $('paragraph31').checked=remember('paragraphs','1')==='1';$('paragraph31').onchange=e=>keep('paragraphs',+e.target.checked);
 refreshPDF();setTimeout(refreshPDF,750);
 action('scan31',()=>$('checkPDF31').click());
 $('checkPDF31').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  const o=$('analysis31');let doc;
  $('scan31').disabled=true;e.target.value='';
  try{
   doc=await Reader15.openPDF(file,t=>o.textContent=t);
   const count=Math.min(doc.numPages,12);let ocr=0,fix=0,hidden=0;
   for(let k=0;k<count;k++){
    o.textContent='Analisando amostra… '+(k+1)+' / '+count;
    const i=Math.round((doc.numPages-1)*k/Math.max(1,count-1)),r=await doc.inspect(i);
    ocr+=+r.needsOCR;fix+=r.stats.fix;hidden+=r.removed.length;await doc.release(i);
   }
   o.textContent=file.name+' · '+doc.numPages+' páginas. Amostra de '+count+' páginas · '+ocr+' para conferir com OCR · '+fix+' ajustes de texto · '+hidden+' linhas de margem filtradas para a voz. '+(ocr>0?'Prefira manter imagens.':'Só texto pode ser mais rápido.')+' Use Escolher arquivos para traduzir.';
  }catch(err){o.textContent=err.message}finally{doc?.close();$('scan31').disabled=false}
 };
 add(q('#reader .viewer-pagination'),`<div class="lnRow lnChapter"><select hidden id="toc31" aria-label="Ir para um capítulo"></select><button id="transcript31" class="lb31">Texto da narração</button><button class="lb31" id="write31">Criar roteiro</button><button class="lb31" id="listen31">${icon('play')} Ler</button></div>
 <section id="proof31" class="lnPanel" hidden><div class="lnRow"><strong id="pageInfo31">Abra um livro</strong><button class="lb31" id="closeProof31">Fechar</button></div>
 <div id="commandsPage31" class="lnChips"></div><textarea id="draft31" aria-label="Texto da narração desta página" rows="7" spellcheck="true"></textarea>
 <div class="lnRow"><button class="la31" id="readDraft31">Aplicar e ler</button><button class="lb31" id="apply31">Aplicar à página</button><button class="lb31" id="repeat31">Refazer com OCR</button><button class="lb31" id="undo31">Restaurar</button><button class="lb31" id="download31">Baixar TXT</button></div>
 <small id="draftNotice31">A edição vale nesta sessão. Baixe o TXT para guardar o roteiro.</small>
 <details><summary>Conferir extração e margens</summary><pre id="raw31"></pre></details></section>
 <div class="live31" id="liveLine31" hidden><b id="role31"></b><span id="line31"></span></div>`,'beforebegin');
 add($('reader-drop'),`<details id="opts31" class="lnPanel"><summary>Leitura de PDF</summary><label>Idioma do OCR<select id="bookOcr31"></select></label><small>A leitura usa OCR se faltar texto ou houver muitos símbolos inválidos. Escolha o idioma antes de abrir o livro.</small><label class="lnCheck"><input type="checkbox" id="sub31" checked> Exibir fala atual</label></details>`,'afterend');
 for(const option of $('ocr').options)if(option.value!=='auto')$('bookOcr31').add(new Option(option.text,option.value));
 $('bookOcr31').value=remember('ocr','por');$('bookOcr31').onchange=e=>keep('ocr',e.target.value);
 $('sub31').checked=remember('sub','1')==='1';$('sub31').onchange=e=>{keep('sub',+e.target.checked);$('liveLine31').hidden=true};
 $('listen31').disabled=$('transcript31').disabled=true;
 const sync=()=>{$('listen31').disabled=$('readplay').disabled};
 new MutationObserver(sync).observe($('readplay'),{attributes:true,attributeFilter:['disabled']});sync();
 action('listen31',()=>$('readplay').click());
 action('write31',()=>{$('script31').showModal();$('scriptText31').focus()});
 action('back31',()=>$('script31').close());
 action('example31',()=>{const area=$('scriptText31');area.setRangeText('[respirar] Você ouviu isso? [sussurrar] Há alguém lá fora. [pausa 700ms] [voz dramática] A porta se abriu! [normal] Era só o vento.',area.selectionStart,area.selectionEnd,'end');area.focus()});
 action('go31',async()=>{
  const t=$('scriptText31').value;if(!t.trim())return $('scriptText31').focus();
  $('script31').close();
  const f=new File([t],'Roteiro '+Date.now()+'.txt',{type:'text/plain'});
  await LunaReader31.open(f);if($('bookname').textContent===f.name){jump('reader-viewer');LunaReader31.play()}
 });
 function download(id,name){
  const text=$(id).value;if(!text.trim())return;
  const a=document.createElement('a');a.download=name+'.txt';a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 }
 action('saveScript31',()=>download('scriptText31','Roteiro'));action('download31',()=>download('draft31','Narracao_pagina_'+(currentPage+1)));
 for(const [box,id] of [['commandsPage31','draft31'],['insert31','scriptText31']]){
  for(const tag of ['respirar','voz dramática','sussurrar','pausa 500ms','suspirar','rir','alegre','triste','calma','ênfase','rápido','devagar','normal']){
   const b=document.createElement('button');b.className='lb31';b.textContent=tag;b.title='Inserir ['+tag+']';b.onclick=()=>{
    const area=$(id),sel=area.value.slice(area.selectionStart,area.selectionEnd);
    const once=/^(respirar|pausa|rir|suspirar)/.test(tag);
    area.setRangeText('['+tag+'] '+sel+(sel&&!once?' [normal] ':''),area.selectionStart,area.selectionEnd,'end');
    area.focus();area.dispatchEvent(new Event('input',{bubbles:true}));
   };$(box).append(b);
  }
 }
 let activeBook,currentPage=-1;
 const drafts=new Map();
 $('draft31').oninput=()=>{drafts.set(currentPage,$('draft31').value);$('draftNotice31').textContent='Rascunho desta página. Clique em Aplicar para usá-lo na narração.'};
 for(const [id,play,reset] of [['readDraft31',true,false],['apply31',false,false],['undo31',false,true]]){
  action(id,async()=>{
   const text=$('draft31').value;if(!reset&&!text.trim())return;
   drafts.delete(currentPage);await LunaReader31.revise(reset?null:text,play);
  })
 }
 action('transcript31',()=>{$('proof31').hidden=!$('proof31').hidden;if(!$('proof31').hidden)jump('proof31')});
 action('closeProof31',()=>{$('proof31').hidden=true});
 $('toc31').onchange=e=>{if(e.target.value!=='')LunaReader31.go(+e.target.value)};
 action('repeat31',async()=>{
  const b=$('repeat31'),cur=activeBook,n=currentPage,before=$('draft31').value;
  b.disabled=true;b.textContent='Reconhecendo…';
  try{
   const text=await LunaReader31.scan();
   if(cur!==activeBook||n!==currentPage)return;
   if(!text?.trim())$('draftNotice31').textContent='Não encontrei texto na imagem. Confira o idioma do OCR.';
   else if(before!==$('draft31').value)$('draftNotice31').textContent='O rascunho mudou durante o reconhecimento. Seu texto foi mantido.';
   else{
    $('draft31').value=text;drafts.set(n,text);
    $('draftNotice31').textContent='Prévia do OCR. Confira o resultado e aplique ou restaure a página.';
   }
  }catch(e){if(cur===activeBook&&n===currentPage)$('draftNotice31').textContent=e.message}
  finally{b.textContent='Refazer com OCR';b.disabled=false}
 });
 const stopCaption=()=>{$('liveLine31').hidden=true};
 action('readstop',stopCaption);
 window.LunaUI31={
  page(d,book){
   if(activeBook!==book){
    activeBook=book;currentPage=-1;drafts.clear();stopCaption();
    const toc=$('toc31');toc.hidden=true;toc.replaceChildren(new Option('Sumário do livro',''));
    if(!book.comic&&book.pdf?.chapters)book.pdf.chapters().then(list=>{
     if(activeBook!==book)return;
     for(const {n,title,depth} of list)toc.add(new Option((n+1)+' · '+'› '.repeat(depth)+title,n));
     toc.hidden=!list.length;
     for(const o of toc.options)if(o.value!==''&&+o.value<=currentPage)toc.value=o.value;
    }).catch(()=>{});
   }
   currentPage=d.page;
   const blocked=!!book.comic||(!d.text&&!d.raw&&!d.stats);
   $('transcript31').disabled=blocked;
   if(book.comic)$('proof31').hidden=true;
   $('repeat31').hidden=blocked||book.kind!=='pdf';
   $('draft31').value=drafts.get(d.page)??d.text??'';
   for(const id of ['draft31','readDraft31','apply31','undo31','download31'])$(id).disabled=blocked;
   $('draftNotice31').textContent=d.edited31?'Aplicado nesta sessão. Baixe o TXT para guardar o roteiro.':'Edições valem nesta sessão. Para ouvir efeitos de áudio use uma voz incluída.';
   $('pageInfo31').textContent='Página '+(d.page+1)+' · '+(d.ocr31?'OCR':d.stats?d.stats.fix+' ajustes · '+d.removed.length+' linhas de margem · '+(d.stats.outside+d.stats.duplicate)+' fragmentos ignorados':'Texto')+' · '+(d.text?.length||0)+' caracteres';
   $('raw31').textContent=(d.removed?.length?'Margens omitidas\n'+d.removed.join('\n')+'\n\n':'')+'Texto extraído\n'+(d.raw??d.text??'');
   const relevant=Array.from($('toc31').options).filter(o=>o.value!==''&&+o.value<=d.page).at(-1);
   $('toc31').value=relevant?.value??'';
  },
  caption(text,name,fx){
   if(!text||!$('sub31').checked||activeBook?.comic)return stopCaption();
   $('liveLine31').hidden=false;$('role31').textContent=name||'Narração';$('line31').textContent=text;
  }
 };
 const norm=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 add($('save-nav'),'<input type="search" id="navFilter31" placeholder="Encontrar seção…" aria-label="Filtrar seções"><small id="navNote31" role="status"></small>','beforebegin');
 const nav=Array.from(document.querySelectorAll('#save-nav button'));
 $('navFilter31').oninput=e=>{
  const query=norm(e.target.value);let count=0;
  for(const item of nav){
   const match=norm(item.textContent).includes(query);item.classList.toggle('no31',!match);
   if(match&&!item.hidden)count++;
  }
  $('navNote31').textContent=query&&!count?'Nenhuma seção encontrada.':'';
 };
 add($('profile22'),'<div class="lnRow" id="saveQuick31"><button class="lb31" id="jumpEdit31">Ir à edição</button><button class="lb31" id="jumpChanges31">Ver alterações</button><button class="lb31" id="copySave31">Backup</button></div>');
 for(const [alias,id] of [['copySave31','save-backup'],['jumpChanges31','mine']]){
  const reflect=()=>{$(alias).disabled=$(id).disabled};
  reflect();new MutationObserver(reflect).observe($(id),{attributes:true,attributeFilter:['disabled']});
  action(alias,()=>{$(id).click();if(id==='mine')jump('sl-section-title')});
 }
 action('jumpEdit31',()=>jump('sl-section-title'));
 const commands=[
 ['Saves','Ateliê de retratos','gallery33'],['Saves','Comparar personagens','compareActor33'],['Tradutor','Organizar a fila','batch33',1],['Leitor','Concentração e metas','focus33'],['Leitor','Régua de leitura','guide33'],['Leitor','Cronômetro de leitura','clock33'],['Leitor','Mapa de páginas','map33'],
 ['Tradutor','Tradutor de fotos','photos32',1],['Leitor','Música de fundo','listen32'],['Leitor','Duas páginas','dual32'],['Leitor','Folhear e som de papel','fx32'],['Saves','Save de exemplo','demo'],
 ['Tradutor','Abrir arquivos','files'],['Tradutor','Português e inglês','direction29',1],['Tradutor','Perfis de PDF','pdfPanel31',1],['Tradutor','Analisar PDF','checkPDF31'],['Tradutor','Monitor de desempenho','live30',1],['Tradutor','Rever fila','queue',1],['Tradutor','Glossário','gloss',1],['Tradutor','Baixar ZIP','zip'],['Tradutor','Colar texto','in29',1],
 ['Leitor','Abrir livro','readerfile'],['Leitor','HQ ou mangá','comicpdf'],['Leitor','Biblioteca','shelf-title',1],['Leitor','Criar roteiro de voz','write31'],['Leitor','Texto da narração','transcript31'],['Leitor','Vozes','voice-select',1],['Leitor','Sumário','toc31',1],['Leitor','Meu caderno','folio-journal'],['Leitor','Leitura de PDF','opts31',1],['Leitor','Tela cheia','bookfullscreen'],
 ['Saves','Escolher save','save-a'],['Saves','Comparar','save-b'],['Saves','Importar ícones','graphics'],['Saves','Backup','save-backup'],['Saves','Alterações','jumpChanges31'],['Saves','Busca','save-search',1],['Saves','Edição','sl-section-title',1]];
 const tabNames=['Tradutor','Leitor','Saves'],keys=heroes.map(h=>h[0]);
 function search(){
  const rows=$('commands31'),query=norm($('commandQuery31').value);rows.replaceChildren();
  for(const [group,name,id,scroll] of commands){
   const el=$(id);
   if(!el||!norm(group+' '+name).includes(query))continue;
   const b=document.createElement('button');b.className='lnCommand';
   const key=keys[tabNames.indexOf(group)];
   b.innerHTML=icon(key)+'<span>'+name+'</span><small>'+group+'</small>';
   b.disabled=!!el.disabled||id==='toc31'&&el.hidden;
   b.onclick=()=>{
    $('command31').close();$('tab-'+key).click();
    if(scroll)jump(id);else{if(id==='checkPDF31')jump('pdfPanel31');el.click()}
   };
   rows.append(b);
  }
  if(!rows.childElementCount)rows.textContent='Nenhuma ação encontrada.';
 }
 action('finder31',()=>{$('command31').showModal();$('commandQuery31').value='';search();$('commandQuery31').focus()});
 action('close31',()=>$('command31').close());
 $('commandQuery31').oninput=search;
 $('commandQuery31').onkeydown=e=>{if(e.key==='Enter')q('#commands31 button:not(:disabled)')?.click()};
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!q('dialog[open]')){e.preventDefault();$('finder31').click()}});
})();
