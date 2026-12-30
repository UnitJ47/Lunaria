"use strict";
const origin=location.origin, source=window.opener;
const hint=document.getElementById('hint');
if(!source){hint.textContent='Abra esta página pelo leitor da Lunária.';}else{
 function receive(e){if(e.source!==source||e.origin!==origin||e.data?.type!=='nexo-reading-content'||!Array.isArray(e.data.texts)||!e.data.texts.every(t=>typeof t==='string'))return;
 const title=String(e.data.title||'Leitura');document.title=title;document.getElementById('title').textContent=title;
 const content=document.getElementById('text'),fragment=document.createDocumentFragment();
 for(const text of e.data.texts){for(const paragraph of text.split(/\n\s*\n/u)){if(!paragraph.trim())continue;const p=document.createElement('p');p.textContent=paragraph;fragment.append(p);}}
 content.replaceChildren(fragment);hint.textContent=e.data.mode==='chrome'?'No Chrome: clique com o botão direito e escolha Abrir no modo de leitura; no painel, clique em reproduzir e selecione uma voz natural.':'No Edge: pressione Ctrl+Shift+U para Ler em voz alta e escolha uma voz natural.';
 window.removeEventListener('message',receive);
 }window.addEventListener('message',receive);source.postMessage({type:'nexo-reading-ready'},origin);
}
