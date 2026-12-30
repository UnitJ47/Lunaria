'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const icons=['overview','money','actors','items','weapons','armor','skills','diff','variables','switches','advanced','export'];
 function decorate(icon,key){
  const i=icons.indexOf(key);if(!icon||i<0)return;
  icon.classList.add('treasure16');
  icon.style.setProperty('--gx',(i%4)*100/3+'%');
  icon.style.setProperty('--gy',Math.floor(i/4)*50+'%');
 }
 function image(key){
  const node=document.createElement('i');node.setAttribute('aria-hidden','true');decorate(node,key);return node;
 }
 document.querySelectorAll('.sl-file .gem').forEach((e,i)=>decorate(e,['overview','diff','skills'][i]));
 document.querySelectorAll('#triptych .gem').forEach((e,i)=>decorate(e,['actors','items','diff'][i]));
 document.querySelectorAll('#save-nav button').forEach(n=>decorate(n.querySelector('.gem'),n.dataset.view));
 $('save-export').prepend(image('export'));
 const crest=image('overview');document.querySelector('.sl-heading').prepend(crest);
 function update(){
  const current=document.querySelector('#save-nav button.selected');
  decorate(crest,current?.dataset.view||'overview');
  for(const el of document.querySelectorAll('#sl-overview-grid .gem'))decorate(el,el.dataset.key16);
 }
 new MutationObserver(update).observe($('sl-section-title'),{childList:true});
 new MutationObserver(update).observe($('sl-overview-grid'),{childList:true});update();
 const paths={
  add:'M12 4v16M4 12h16',zip:'M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5M12 3v12M7 10l5 5 5-5',
  'start-batch':'M6 4l13 8-13 8z',clear:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  'save-backup':'M6 8H3V4M3 8a9 9 0 1 1 0 8M12 7v6l3 1',
  'save-report':'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6',
  'save-reset':'M3 12a9 9 0 1 0 3-7L3 8m0-5v5h5',
  demo:'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01',
  'samplevoice':'M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4'
 };
 for(const [k,d] of Object.entries(paths)){
   const btn=$(k);if(!btn)continue;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('line16');
   const line=document.createElementNS(svg.namespaceURI,'path');line.setAttribute('d',d);svg.append(line);
   if(!btn.querySelector('i,.picto,svg'))btn.prepend(svg);
 }
 const running=$('runstatus');
 const sync=()=>{
   const n=Number($('overallbar').value);
   $('batch-fill16').style.setProperty('--ratio',n+'%');
   $('batch-count16').textContent=$('completedfiles').textContent;
   $('batch-label16').textContent=running.textContent;
 };
 for(const el of [running,$('completedfiles')])new MutationObserver(sync).observe(el,{childList:true});
 sync();
 $('batch-fill16').onclick=()=>$('queue').scrollIntoView({block:'start'});
})();
