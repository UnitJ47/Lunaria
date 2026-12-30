'use strict';
(()=>{
const $=id=>document.getElementById(id),jobs=[],active={text:0,image:0,doc:0},views=new Map(),previews=new Map();

function safePath(f){
  const rel=f.webkitRelativePath||f.name;
  const parts=rel.replaceAll('\\','/').split('/');
  if(parts.some(x=>!x||/^\.+$|[\x00-\x1f:]|[ .]$/.test(x)))return f.name.replace(/[\\/\x00-\x1f:]/g,'_');
  return parts.join('/');
}
const running=new Set();
const stopping=j=>['pausing','removing'].includes(j.status);
function checkpoint(j){if(stopping(j)){const e=Error('Processamento interrompido');e.interrupted=true;throw e;}}
function forgetView(j){views.get(j.id)?.row.remove();views.delete(j.id);etaSamples.delete(j.id);
  for(const url of previews.get(j.id)||[])URL.revokeObjectURL(url);previews.delete(j.id);
  if(detailId===j.id)detailId=null;
}
async function finishRemoval(j){
  if(j.kind==='doc')try{await NexoStudio.clear(j.id);}catch{}
  if(!await NexoDB.clear([j.id])){j.status=['done','error','staged','paused'].includes(j.removalPrevious)?j.removalPrevious:'paused';delete j.removalPrevious;j.phase='Não foi possível excluir do armazenamento';$('notice').textContent=j.phase;draw();return;}
  const i=jobs.indexOf(j);if(i>=0)jobs.splice(i,1);forgetView(j);
  for(let i=recent.length-1;i>=0;i--)if(recent[i][0]===j.file.name)recent.splice(i,1);
  dirty=true;$('notice').textContent='Removido da fila: '+j.file.name;draw();
}
async function removeFile(j){
  if(!enabled||zipBusy||['removing','reset','pausing'].includes(j.status))return;
  if(!confirm('Excluir '+j.file.name+' da fila? O progresso e resultado deste arquivo serão removidos. O arquivo original e os arquivos já baixados não serão apagados.'))return;
  j.removalPrevious=j.status;j.status='removing';j.phase='Encerrando e removendo';draw();
  if(!running.has(j.id))await finishRemoval(j);
}
async function pauseFile(j){
  if(!enabled||zipBusy||!['ready','work','wait'].includes(j.status))return;
  const busy=running.has(j.id);j.status=busy?'pausing':'paused';
  j.phase=busy?'Concluindo a etapa atual para pausar':'Pausado · retome quando quiser';if(!busy)j.pausedAt=Date.now();draw();
  if(!busy)await NexoDB.put(j);
}

const recent=[],samples=[],speedHistory=[],etaSamples=new Map();const autoCapacity=Math.max(1,Math.min(6,TranslatorEngine.maxCapacity||TranslatorEngine.capacity||1, (navigator.deviceMemory||4)>=8?6:4));
let textCapacity=autoCapacity,pageIndex=0,filterKey='';
const idlePlans=[];
function getPlan(){
 const item=idlePlans.pop();
 if(!item)return new Worker('/plan-worker.js');
 clearTimeout(item.timeout);return item.w;
}
function releasePlan(w){
 w.onmessage=w.onerror=null;
 if(idlePlans.length>=textCapacity){w.terminate();return;}
 w.postMessage({op:'release'});
 const slot={w};idlePlans.push(slot);
 slot.timeout=setTimeout(()=>{const index=idlePlans.indexOf(slot);if(index>=0){idlePlans.splice(index,1);w.terminate();}},45000);
}
function storeBatch(list){
 return NexoDB.putMany?NexoDB.putMany(list):Promise.all(list.map(j=>NexoDB.put(j)));
}
let enabled=false,frame=0,detailId=null,zipBusy=false,dirty=false;
const statusLabels={staged:'Aguardando início',paused:'Aguardando retomada',ready:'Na fila',work:'Em andamento',wait:'Nova tentativa',done:'Concluído',error:'Revisar',reset:'Reiniciando',pausing:'Pausando…',removing:'Excluindo…'};
const el=(tag,cls='',v)=>{const n=document.createElement(tag);n.className=cls;if(v!==undefined)n.textContent=v;return n;};
function drawSoon(){if(!frame)frame=setTimeout(()=>{frame=0;draw();},120);}
function prefs(){const only=$('accent').value==='only';return {photo32:globalThis.LunaPhoto32?.settings(),hybrid30:$('textmode').value==='turbo',target:$('direction29').value,pdfMode:$('pdf-mode').value,paragraph31:!!$('paragraph31')?.checked,fastPDF:$('pdf-mode').value==='fast',column:Number($('sheet-column').value),head:$('sheet-head').checked,sep:$('sheet-sep').value,glossary:only?[]:parseGloss(),mode:only?'accents':$('textmode').value,jsmode:$('jsmode').value,lang:only?'auto':$('lang').value,doclang:$('doclang').value,docproof:$('docproof').checked,ocr:$('ocr').value,detail:$('detailed').checked,accent:only?'remove':$('accent').value,tokens:[...new Set($('tokens').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]};}
function tell(j,done,total,phase,src,dst,metrics){
  if(j.status==='removing')return;
  const before=j.done||0;
  Object.assign(j,{done:Math.min(total,Math.max(before,done)),total,phase,metrics:metrics||j.metrics});
  if(j.done>before){const now=Date.now(),list=etaSamples.get(j.id)||[[now,before]];
    if(now-list.at(-1)[0]<500&&list.length>1)list[list.length-1]=[now,j.done];else list.push([now,j.done]);
    while(list.length>2&&list[0][0]<now-60000)list.shift();etaSamples.set(j.id,list);
  }
  if(src){const second=Math.floor(Date.now()/100)*100,words=src.trim().split(/\s+/u).length,last=samples[samples.length-1];if(last?.[0]===second){last[1]+=words;last[2]++;}else samples.push([second,words,1]);}
  if(src){j.last=[src.slice(0,600),dst.slice(0,600)];recent.push([j.file.name,src.slice(0,600),dst.slice(0,600)]);if(recent.length>40)recent.shift();dirty=true;}
  drawSoon();
}
function workerCall(worker,data,limit=120000,signal){
  if(worker.small)return worker.small(data);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{worker.terminate();reject(Error('O processamento deste arquivo excedeu o tempo limite.'));},limit);
    signal?.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();reject(Error('Cancelado'));},{once:true});
    worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'Falha de processamento'));};
    worker.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data.result);};
    worker.postMessage(data);
  });
}
const tiny=j=>j.kind==='text'&&j.file.size<=6144&&/\.(txt|text|log)$/i.test(j.file.name)&&typeof smallTextPlan==='function';
async function textFile(j){
  const w=tiny(j)?{small:smallTextPlan(),terminate(){}}:getPlan();let reusable=false;
  try{
    const {texts,fragments}=await workerCall(w,{op:'open',file:j.file,settings:j.settings,companion:j.companion},Math.max(120000,Math.min(900000,j.file.size*40)));
    checkpoint(j);j.phase='Traduzindo trechos';j.done=Math.min(j.resumeEntries?.length||0,texts.length);j.total=texts.length;j.fragments=fragments;drawSoon();
    let result;
    try{result=j.settings.mode==='accents'?GuardatextoAccents.identityMap(texts):texts.length?await TranslatorEngine.translate(texts,j.settings.lang,(...a)=>tell(j,...a),{target:j.settings.target,hybrid30:j.settings.hybrid30,shouldStop:()=>stopping(j),fresh:!!j.fresh,accelerate:true,pak:NexoFormats.ext(j.file.name)==='pak',glossary:j.settings.glossary,seed:new Map(j.resumeEntries||[]),recovery:!!j.tries,turbo:j.settings.mode!=='local',offline:j.settings.mode==='local'}):new Map();}
    catch(e){if(e.interrupted){if(e.partial instanceof Map){j.resumeEntries=[...new Map([...(j.resumeEntries||[]),...e.partial])];j.done=j.resumeEntries.length;}throw e;}if(e.retry && e.partial instanceof Map){
      j.pendingDetails=e.pending||[];j.done=e.partial.size;
      if(typeof MosaicoSentinel!=='undefined'){
        j.audit={...MosaicoSentinel.inspect(texts,e.partial,j.settings,GuardatextoCore),structural:'Exportação parcial pendente'};
        for(const item of j.audit.items)if(item.kind==='invalid')e.partial.delete(item.text);
        j.done=e.partial.size;
        const known=new Set(j.pendingDetails.map(x=>x.text));j.pendingDetails.push(...j.audit.items.filter(x=>!known.has(x.text)));
      }
      const advanced=e.partial.size!==(j.resumeEntries?.length||0)||!j.partial;
      j.resumeEntries=[...e.partial];
      try{if(advanced){const part=await workerCall(w,{op:'render',partial:true,translations:j.resumeEntries},Math.max(120000,Math.min(900000,j.file.size*40)));j.partial=part.blob;j.partialName=j.file.name;if(j.audit)j.audit.structural='Exportação parcial conferida';}}catch(renderError){e.message+=' · Prévia: '+renderError.message;}
    }throw e;}
    j.pendingDetails=[];
    if(typeof MosaicoSentinel!=='undefined'){
      j.phase='Sentinel · auditando traduções';drawSoon();
      try{
        const preferred=new Map(j.settings.glossary||[]);
        j.audit=await MosaicoSentinel.review(texts,result,j.settings,GuardatextoCore,async subset=>{
          j.phase='Sentinel · corrigindo '+subset.length+' trecho(s)';drawSoon();
          return TranslatorEngine.translate(subset.filter(t=>!preferred.has(t)),j.settings.lang,()=>{},{
            target:j.settings.target,hybrid30:j.settings.hybrid30,shouldStop:()=>stopping(j),fresh:true,recovery:true,pak:NexoFormats.ext(j.file.name)==='pak',
            turbo:false,offline:j.settings.mode==='local'});
        },()=>stopping(j));
      }catch(e){if(e.interrupted&&e.partial instanceof Map)j.resumeEntries=[...e.partial];throw e;}
      j.resumeEntries=[...result];checkpoint(j);
      j.pendingDetails=j.audit.items;
      if(j.audit.invalid||j.audit.missing){
        const part=await workerCall(w,{op:'render',partial:true,translations:j.resumeEntries},Math.max(120000,Math.min(900000,j.file.size*40)));
        j.partial=part.blob;j.partialName=j.file.name;j.done=result.size;
        j.audit.structural='Exportação parcial conferida';throw Error('Sentinel: há trechos inválidos ou ausentes. Confira o relatório.');
      }
    }
    j.phase='Conferindo estrutura e exportando';drawSoon();
    j.resumeEntries=[...result];checkpoint(j);
    const out=await workerCall(w,{op:'render',translations:j.resumeEntries},Math.max(120000,Math.min(900000,j.file.size*40)));
    if(out.rejected?.length){if(j.audit)j.audit.structural='PAK com regiões rejeitadas';j.partial=out.blob;j.partialName=j.file.name;j.pendingDetails=out.rejected.map(text=>({text,language:j.settings.lang,reasons:['A tradução introduziu um marcador ou caractere de controle incompatível com PAK. Original preservado.']}));j.done=Math.max(0,texts.length-new Set(out.rejected.flatMap(t=>GuardatextoTurbo.splitUtf8(t,420))).size);throw Error('PAK exportado parcialmente: '+out.rejected.length+' trecho(s) rejeitados na validação. Baixe a versão parcial e o relatório.');}
    reusable=true;
    if(j.audit)j.audit.structural='Reconstrução validada pelo exportador';
    return {blob:out.blob,name:j.file.name,summary:[j.audit?'Sentinel: '+j.audit.passed+'/'+j.audit.total+' sem alertas'+(j.audit.suspect?' · '+j.audit.suspect+' para revisar':''):'',fragments?fragments===1?'1 trecho conferido':fragments.toLocaleString('pt-BR')+' trechos conferidos':'Nenhum texto elegível',out.note].filter(Boolean).join(' · ')};
  }finally{if(!w.small && reusable && j.file.size<8388608)releasePlan(w);else w.terminate();}
}
async function editPicture(j){
 const modal=$('art18'),img=$('art-photo'),overlay=$('art-outlines'),list=$('art-list'),msg=$('art-msg');
 const w=new Worker('/raster-worker.js'),art=structuredClone(j.art||[]);
 const firstArt33=structuredClone(art);
 const url=URL.createObjectURL(j.thumb||j.file);
 let current=0,object='',original=false,marking=false,busy=false,point,rect;
 const control=key=>$('art-'+key);
 function show(source){
   original=source;img.src=original?url:object||url;overlay.classList.toggle('translated',!source);
   control('original').setAttribute('aria-pressed',String(original));
   control('original').textContent=original?'Ver tradução':'Ver original';
 }
 function area(el,b){
   el.style.left=b.x0/j.imgW*100+'%';el.style.top=b.y0/j.imgH*100+'%';
   el.style.width=(b.x1-b.x0)/j.imgW*100+'%';el.style.height=(b.y1-b.y0)/j.imgH*100+'%';
 }
 function select(i){
   current=i;list.value=i;window.PhotoEdit33?.status(art,i);const a=art[i];control('fields').hidden=!a;
   for(const [n,item] of [...overlay.children].entries())item.classList.toggle('selected',n===i);
   if(!a)return;
   control('source').value=a.source;control('target').value=a.text;
   control('conf').textContent=a.manual?'Área manual':'OCR · '+a.confidence+'%';
   control('off').checked=!!a.off;control('font').value=a.font||'';
   control('align').value=a.align||'center';control('stroke').value=a.stroke==null?'auto':a.stroke?'on':'off';
   control('size').value=a.size||100;control('val').textContent=(a.size||100)+'%';
   control('color-on').checked=!!a.color;control('color').value=a.color||'#152342';
 }
 function refresh(){
   list.replaceChildren();overlay.replaceChildren();
   art.forEach((a,i)=>{
     list.append(new Option((i+1)+' · '+(a.source||a.text||'Área manual').slice(0,45),String(i)));
     const btn=action('',()=>select(i));btn.className='mark18';btn.setAttribute('aria-label','Área '+(i+1));
     btn.title=a.source||a.text;area(btn,a.bbox);overlay.append(btn);
   });
   select(current);
 }
 function update(){
   const a=art[current];if(!a)return;
   Object.assign(a,{source:control('source').value,text:control('target').value,off:control('off').checked,
     font:control('font').value,align:control('align').value,stroke:control('stroke').value==='auto'?undefined:control('stroke').value==='on',size:Number(control('size').value),color:control('color-on').checked?control('color').value:''});
   if(list.options[current])list.options[current].text=(current+1)+' · '+(a.source||a.text||'Área manual').slice(0,45);
   window.PhotoEdit33?.status(art,current);
   control('val').textContent=a.size+'%';
   msg.textContent='Atualize a prévia para conferir as alterações.';
 }
 function lock(on){
   busy=on;for(const n of modal.querySelectorAll('button,input,select,textarea'))n.disabled=on;
   overlay.style.pointerEvents=on?'none':'';
   if(!on)window.PhotoEdit33?.check();
 }
 function addMode(enable){
   marking=enable;overlay.classList.toggle('add',enable);
   control('new').setAttribute('aria-pressed',String(enable));
   control('new').textContent=enable?'Cancelar marcação':'+ Marcar área';
   if(enable){show(true);msg.textContent='Arraste sobre o texto original para delimitar a nova área.'}
 }
 const coord=e=>{const r=overlay.getBoundingClientRect();return [Math.max(0,Math.min(j.imgW,(e.clientX-r.left)*j.imgW/r.width)),Math.max(0,Math.min(j.imgH,(e.clientY-r.top)*j.imgH/r.height))]};
 function bounds(e){
   const [x,y]=coord(e);return {x0:Math.min(point[0],x),y0:Math.min(point[1],y),x1:Math.max(point[0],x),y1:Math.max(point[1],y)};
 }
 overlay.onpointerdown=e=>{
   if(!marking||busy||e.button!==0)return;
   point=coord(e);overlay.setPointerCapture(e.pointerId);rect=el('div','mark18 selected');overlay.append(rect);area(rect,bounds(e));
 };
 overlay.onpointermove=e=>{if(point)area(rect,bounds(e))};
 overlay.onpointercancel=()=>{point=null;rect?.remove()};
 overlay.onpointerup=e=>{
   if(!point)return;
   const bbox=bounds(e);point=null;rect.remove();
   if(bbox.x1-bbox.x0<5||bbox.y1-bbox.y0<5)return;
   art.push({bbox,source:'',text:'',manual:true});current=art.length-1;
   addMode(false);refresh();control('target').focus();msg.textContent='Digite a tradução ou transcreva o original e clique em Traduzir trecho.';
 };
 const cancel=()=>{if(!busy)modal.close()};
 modal.oncancel=e=>{if(busy)e.preventDefault()};
 modal.onclose=()=>{window.PhotoEdit33?.close();w.terminate();URL.revokeObjectURL(url);if(object)URL.revokeObjectURL(object);img.removeAttribute('src');overlay.replaceChildren();list.replaceChildren();};
 list.onchange=()=>select(Number(list.value));
 control('close').onclick=cancel;
 control('new').onclick=()=>addMode(!marking);
 control('original').onclick=()=>show(!original);
 control('zoom').value=100;
 control('zoom').oninput=()=>control('frame').style.width=control('zoom').value+'%';control('zoom').oninput();
 control('read').onclick=async()=>{
   const a=art[current];if(!a||busy)return;
   lock(true);msg.textContent='Lendo só a área selecionada…';
   try{
    const {blob}=await workerCall(w,{op:'crop32',bbox:a.bbox});
    const lang=j.ocrUsed||(j.settings.ocr==='auto'?'eng+jpn+chi_sim':j.settings.ocr);
    const lines=await NexoOCR.read(blob,lang,s=>msg.textContent=s,true,false,lang==='jpn_vert'?5:6,true);
    if(!lines.length)throw Error('Não encontrei letras. Aumente a área ou digite o texto.');
    a.source=lines.map(x=>x.text).join(' ');a.confidence=LunaPhoto32.summary(lines).avg;
    refresh();msg.textContent='Confira o original e clique em Traduzir trecho.';
   }catch(e){msg.textContent=e.message}finally{lock(false)}
 };
 control('style').onclick=()=>{
  const a=art[current];if(!a)return;
  for(const b of art)for(const key of ['font','color','size','align','stroke'])b[key]=a[key];
  msg.textContent='Estilo aplicado a '+art.length+' regiões. Confira a prévia antes de salvar.';
 };
 control('weak').onclick=()=>{
   for(let d=1;d<=art.length;d++){const i=(current+d)%art.length;if(art[i].off||art[i].confidence<60){select(i);msg.textContent='Confira esta região.';return}}
   msg.textContent='Sem regiões desativadas ou abaixo de 60%.';
 };
 control('text').onclick=()=>download(new Blob([art.map((a,i)=>(i+1)+' · '+(a.source||'')+'\n'+(a.text||'')).join('\n\n')],{type:'text/plain;charset=utf-8'}),j.file.name+'.txt');
 for(const key of ['source','target','off','font','size','color','color-on','stroke','align'])control(key).oninput=()=>{
   if(key==='color')control('color-on').checked=true;if(key==='target')control('off').checked=false;update();
 };
 control('translate').onclick=async()=>{
   const a=art[current],s=j.settings;
   if(!a?.source.trim()){msg.textContent='Digite o texto original primeiro.';return}
   lock(true);msg.textContent='Traduzindo a região…';
   try{
     const source=NexoStudio.ocrSource(j.ocrUsed||s.ocr);
     const parts=GuardatextoCore.splitProtected(a.source.replace(/[\r\n]+/gu,' '),false,'auto',s.tokens);
     const rows=parts.flatMap(p=>p.type==='text'?GuardatextoTurbo.splitUtf8(p.text,420):[]);
     const m=await TranslatorEngine.translate(rows,source,()=>{},{target:s.target,hybrid30:s.hybrid30,glossary:s.glossary,offline:s.mode==='local',turbo:s.mode!=='local',image:true,accelerate:true});
     control('target').value=parts.map(p=>p.type==='text'?GuardatextoTurbo.splitUtf8(p.text,420).map(t=>GuardatextoAccents.convert(m.get(t),s.accent)).join(''):p.text).join('');
     control('off').checked=false;update();
   }catch(e){msg.textContent=e.message}finally{lock(false)}
 };
 async function paint(save){
   if(busy)return;
   if(save&&!paintedRegions(art).length&&!j.blob){msg.textContent='Primeiro inclua uma tradução.';return}
   lock(true);msg.textContent='Aplicando ajustes no original…';
   try{
     const out=await renderArt(w,j,art);
     if(object)URL.revokeObjectURL(object);
     object=URL.createObjectURL(out.blob);show(false);
     msg.textContent=imageSummary(out,art);
     if(save){
       const next={...j,blob:out.blob,name:out.name,art,summary:msg.textContent+' · edição manual',ended:Date.now(),status:'done',issue:'',done:j.total};
       delete next.lines;delete next.partial;delete next.resumeEntries;
       if(!await NexoDB.put(next))throw Error('Não foi possível salvar a edição. Verifique o espaço disponível.');
       Object.assign(j,next);delete j.lines;delete j.partial;delete j.resumeEntries;
       forgetView(j);modal.close();draw();
     }
   }catch(e){msg.textContent=e.message}finally{lock(false)}
 }
 control('preview').onclick=()=>paint(false);control('save').onclick=()=>paint(true);
 control('title').textContent=j.file.name;control('dims').textContent=j.imgW+' × '+j.imgH+' px';
 const existing=j.blob||j.partial;if(existing)object=URL.createObjectURL(existing);
 window.PhotoEdit33?.open({art,initial:firstArt33,select,index:()=>current,refresh:i=>{current=i;refresh()},busy:()=>busy,source:()=>show(true)});
 addMode(false);show(!existing);refresh();modal.showModal();lock(true);
 document.querySelector('label[for="art-target"]').textContent=j.settings.target==='en'?'Inglês':'Português';
 msg.textContent=art.length?'Selecione uma área na imagem e revise a tradução.':'Marque a área do texto para começar.';
 try{await workerCall(w,{op:'open',file:j.file,skip:true})}catch(e){msg.textContent=e.message}finally{lock(false)}
}

function paintedRegions(art){return art.filter(a=>!a.off&&a.text.trim()&&(a.manual||a.text!==a.source||a.font||a.color||a.stroke!=null||a.align&&a.align!=='center'||a.size&&a.size!==100))}
function imageSummary(out,art){
 const low=art.filter(a=>!a.manual&&a.confidence<58).length;
 return out.width+' × '+out.height+' px · '+paintedRegions(art).length+'/'+art.length+' regiões redesenhadas'+(low?' · '+low+' para conferir':'')+(out.small?' · '+out.small+' com letra pequena':'');
}
async function renderArt(w,j,art){
 return workerCall(w,{op:'paint',file:j.file,regions:paintedRegions(art),blocks:art.map(x=>x.bbox)});
}
const pictureCache=new GuardatextoTurbo.RingMemory(24);
function paragraphs(lines){
 const result=[];
 for(const row of lines){
   const last=result.at(-1),b=row.bbox,c=last?.bbox;
   const h=b.y1-b.y0;
   if(c && row.confidence>60 && last.confidence>60 &&
      !/[.?!:;…]$/.test(last.text)&&/^[a-z]/.test(row.text)&&last.text.length>16&&last.text.length+row.text.length<=310&&
      b.y0>=c.y1&&b.y0-c.y1<h*1.3&&Math.abs(b.x0-c.x0)<h*.85&&
      Math.abs((last.rowHeight||c.y1-c.y0)-h)<h*.25&&b.x1-b.x0>=h*2){
     last.words=[...(last.words?.length?last.words:[c]),...(row.words?.length?row.words:[b])];
     last.bbox={x0:Math.min(c.x0,b.x0),x1:Math.max(c.x1,b.x1),y0:c.y0,y1:b.y1};
     last.multi=true;last.rowHeight=h;last.text+=' '+row.text;
     last.confidence=Math.min(last.confidence,row.confidence);
   }else result.push({...row});
 }
 return result;
}
const idleRaster=[];
function recycleRaster(w){
  w.onmessage=w.onerror=null;
  if(idleRaster.length>=imageCapacity()){w.terminate();return}
  w.postMessage({op:'release'});
  const item={w};idleRaster.push(item);
  item.timer=setTimeout(()=>{const i=idleRaster.indexOf(item);if(i>=0){idleRaster.splice(i,1);w.terminate()}},30000);
}
async function imageFile(j){
  const start32=performance.now();let cache32=false;
  const slot=idleRaster.pop();
  if(slot)clearTimeout(slot.timer);
  let success=false;
  const w=slot?.w||new Worker('/raster-worker.js'),s=j.settings;
  const notify=msg=>{j.phase=msg;drawSoon();};
  const photo=s.photo32||{},mode32=photo.mode||'auto',detail32=s.detail||['small','shadows','thorough'].includes(mode32);
  const automatic=s.ocr==='auto';
  const langMap={pt:'por',en:'eng',ja:'jpn',zh:'chi_sim',ko:'kor',fr:'fra',de:'deu',es:'spa',it:'ita',ru:'rus'};
  let ocr=j.ocrUsed||(automatic?(langMap[s.lang]||'eng+jpn+chi_sim'):s.ocr);
  if(s.mode!=='accents'&&ocr.includes('eng'))TranslatorEngine.prepareEnglish().catch(()=>{});
  try{
    let cacheKey;
    if(!j.lines&&!j.fresh&&j.file.size<=8388608&&!/\.tiff?$/i.test(j.file.name)){
      const hash=await crypto.subtle.digest('SHA-256',await j.file.arrayBuffer());
      cacheKey=[ocr,automatic,detail32,mode32,photo.retry,photo.prose,...new Uint8Array(hash)].join(':');
      const cached=pictureCache.get(cacheKey);
      if(cached){cache32=true;j.lines=structuredClone(cached.lines);j.ocrUsed=ocr=cached.ocr;notify('OCR reutilizado para imagem idêntica');}
    }
    let prepared=await workerCall(w,{op:'open',file:j.file,gpu:globalThis.MosaicoPower?.profile()==='max'&&!globalThis.MosaicoPower.pressure(),detail:detail32,mode32,skip:!!j.lines});
    if(!j.lines)globalThis.MosaicoPower?.gpu(prepared.gpu);
    j.imgW=prepared.width;j.imgH=prepared.height;
    checkpoint(j);
    if(!j.lines){
      if(/\.tiff?$/iu.test(j.file.name))j.thumb=prepared.blob;
      async function read(data,language,dense){
        const lines=await pictureOCR(data.blob,language,notify,dense,false,language==='jpn_vert'?5:mode32==='caption'?7:mode32==='page'||dense?6:11,!!j.fresh);
        checkpoint(j);
        const scale=b=>({x0:b.x0*data.sx,x1:b.x1*data.sx,y0:b.y0*data.sy,y1:b.y1*data.sy});
        return lines.filter(l=>l.bbox.x1>l.bbox.x0&&l.bbox.y1>l.bbox.y0&&/\p{L}/u.test(l.text)).map(l=>{
          const bbox=scale(l.bbox),words=(l.words||[]).filter(w=>w.bbox&&w.bbox.x1>w.bbox.x0&&w.bbox.y1>w.bbox.y0).map(w=>scale(w.bbox));
          return {text:l.text,bbox,words,confidence:Math.round(l.confidence||0)};
        });
      }
      const score=rows=>rows.reduce((v,x)=>v+Math.max(0,x.confidence-24)*Math.sqrt(Math.min(80,x.text.length)),0);
      let found=await read(prepared,ocr,false);
      if(photo.retry!==false&&prepared.shrink&&(!found.length||found.some(x=>x.confidence<(prepared.gpu?84:75)))){
        notify('Revisando na resolução detalhada');
        const full=await workerCall(w,{op:'ocr',detail:true});
        const high=await read(full,ocr,false);if(score(high)>score(found))found=high;
      }
      if(mode32==='thorough'||(photo.retry!==false&&(!found.length||found.every(x=>x.confidence<51)||mode32==='auto'&&found.some(x=>x.confidence<43)&&found.length<80))){
        notify('Conferindo contraste e letras pequenas');
        const second=await workerCall(w,{op:'ocr',detail:true,alternate:mode32!=='thorough'&&mode32!=='dark',mode32:mode32==='thorough'?'shadows':'auto'});
        const other=automatic&&ocr==='eng'?'eng+jpn+chi_sim':ocr;
        const again=await read(second,other,true);
        if(globalThis.LunaPhoto32&&other===ocr&&found.length&&again.length&&found.length*again.length<75000){
          found=score(again)>score(found)?LunaPhoto32.merge(again,found):LunaPhoto32.merge(found,again);
        }else if(score(again)>score(found)||(!found.length&&again.length)){found=again;ocr=other}
      }
      if(!found.length)throw Error('Nenhum texto reconhecido. Marque a área em Editar imagem ou confira o idioma do OCR.');
      j.ocrUsed=ocr;j.lines=photo.prose!==false&&['eng','por','spa'].includes(ocr)?paragraphs(found):found;
      if(cacheKey&&j.lines.length<600)pictureCache.set(cacheKey,{lines:j.lines,ocr});
      await NexoDB.put(j);
    }
    checkpoint(j);
    globalThis.LunaPhoto32?.report(j.file,j.lines,performance.now()-start32,cache32);
    const source=NexoStudio.ocrSource(ocr);
    const parts=j.lines.map(l=>GuardatextoCore.splitProtected(l.text,false,'auto',s.tokens));
    const chunks=new Map();
    const split=t=>{if(!chunks.has(t))chunks.set(t,GuardatextoTurbo.splitUtf8(t,420));return chunks.get(t)};
    const texts=[...new Set(parts.flatMap(row=>row.flatMap(p=>p.type==='text'?split(p.text).filter(t=>t.trim()):[])))];
    let byText,pending;
    try{byText=s.mode==='accents'?GuardatextoAccents.identityMap(texts):await TranslatorEngine.translate(texts,source,(...a)=>tell(j,...a),{target:s.target,hybrid30:s.hybrid30,shouldStop:()=>stopping(j),seed:new Map(j.resumeEntries||[]),glossary:s.glossary,fresh:!!j.fresh,turbo:s.mode!=='local',offline:s.mode==='local',image:true,accelerate:true});}
    catch(e){if(e.interrupted){if(e.partial instanceof Map){j.resumeEntries=[...new Map([...(j.resumeEntries||[]),...e.partial])];j.done=j.resumeEntries.length;}throw e;}if(!e.retry)throw e;byText=e.partial||new Map();pending=e;}
    j.resumeEntries=[...byText];checkpoint(j);
    const art=j.lines.map((l,i)=>{
      const text=parts[i].map(p=>p.type==='text'?split(p.text).map(t=>{const v=byText.get(t);return v===undefined?t:GuardatextoAccents.convert(v,s.accent);}).join(''):p.text).join('');
      const absent=parts[i].some(p=>p.type==='text'&&split(p.text).some(t=>t.trim()&&!byText.has(t)));
      return {...l,source:l.text,text:absent?l.text:text,font:photo.font||'',off:absent||l.confidence<(photo.cut??27)};
    });
    j.art=art;
    notify('Restaurando o fundo e ajustando a tipografia');
    const out=await renderArt(w,j,art);checkpoint(j);
    if(pending){if(paintedRegions(art).length){j.partial=out.blob;j.partialName=out.name;}pending.retry=false;throw pending;}
    if(!paintedRegions(art).length&&s.mode!=='accents'&&source!==(s.target||'pt'))throw Error('Nenhuma região foi alterada. Confira o OCR e a tradução em Editar imagem.');
    success=true;
    return {blob:out.blob,name:out.name,summary:imageSummary(out,art)};
  }finally{if(success)recycleRaster(w);else w.terminate();}
}
function miniCapacity(){
  return $('pace16')?.value==='light'||globalThis.MosaicoPower?.pressure()?0:Math.max(0,Math.min(32,textCapacity*4)-textCapacity);
}
function imageCapacity(){
  return globalThis.MosaicoPower?.ocr()??1;
}
active.mini=0;
async function lane(kind){
  if(active[kind]>=(kind==='text'?textCapacity:kind==='mini'?miniCapacity():kind==='image'?imageCapacity():1)||!enabled)return;
  active[kind]++;
  try{for(;;){
    if(kind==='text' && active.text>(globalThis.MosaicoPower?.pressure()?Math.min(2,textCapacity):textCapacity))break;
    if(kind==='image'&&active.image>imageCapacity())break;
    if(kind==='mini'&&active.mini>miniCapacity())break;
    const due=j=>(kind==='mini'?tiny(j):j.kind===kind)&&(j.status==='ready'||(j.status==='wait'&&j.retryAt<=Date.now()));
    const largeRunning=kind==='text' && jobs.some(x=>x.kind==='text'&&running.has(x.id)&&x.file.size>=8388608);
    const j=jobs.find(j=>due(j)&&(!largeRunning||j.file.size<8388608));
    if(!j)break;
    if(!running.size&&!jobs.some(x=>x.status==='wait')&&Date.now()-(samples.at(-1)?.[0]||0)>30000){samples.length=0;speedHistory.length=0;}
    running.add(j.id);Object.assign(j,{status:'work',phase:'Lendo arquivo',issue:'',started:j.started||Date.now()});etaSamples.delete(j.id);drawSoon();
    try{
      const output=await(kind==='image'?imageFile(j):kind==='doc'?NexoStudio.translateFile(j,(src,dst)=>{if(src)tell(j,j.done,j.total,j.phase,src,dst,j.metrics);else drawSoon();},NexoDB.put,()=>stopping(j)):textFile(j));
      if(j.status!=='removing'){Object.assign(j,output);j.status='done';j.done=j.total;j.ended=Date.now();delete j.lines;delete j.partial;delete j.partialName;if(j.kind==='text'&&j.resumeEntries?.length)j.reviewData=new Blob([JSON.stringify(j.resumeEntries)]);
      if(!j.audit?.suspect)delete j.resumeEntries;delete j.docResume;delete j.stagnant;delete j.bestDone;delete j.pendingDetails;}
    }catch(e){
      if(j.status==='pausing'||(e.interrupted&&j.status!=='removing')){j.status='paused';j.phase='Pausado · progresso salvo';j.issue='';j.pausedAt=Date.now();}
      else if(j.status!=='removing'){j.issue=String(e.message||e).slice(0,400);
        if(e.retry||/excedeu o tempo|excedeu 120 segundos/i.test(j.issue)){Object.assign(j,GuardatextoTurbo.nextRetry(j));if(j.status==='error'){j.ended=Date.now();j.issue=(j.kind==='text'?'Recuperação encerrada; baixe a versão parcial e o relatório ou tente novamente. ':'Sem progresso em 3 tentativas. ')+j.issue;}}
        else j.status='error';}
    }
    if(j.status!=='removing')await NexoDB.put(j);
    running.delete(j.id);
    if(j.status==='removing')await finishRemoval(j);
    drawSoon();
  }}finally{active[kind]--;}
}
function kick(){
  lane('doc');
  for(let i=0;i<imageCapacity();i++)lane('image');
  for(let i=0;i<textCapacity;i++)lane('text');
  if(jobs.some(j=>tiny(j)&&['ready','wait'].includes(j.status)))for(let i=0;i<miniCapacity();i++)lane('mini');
  drawSoon();
}
async function add(files){
  if(!enabled)return;
  const added=[],warnings=[];
  const companions=new Map([...jobs.map(j=>j.file),...files].map(f=>[f.name.toLowerCase(),f]));
  for(const file of files){
    const kind=NexoStudio.supports(file.name)?'doc':NexoFormats.supports(file.name)?'text':GuardatextoImageCore.isSupportedImage(file)?'image':null;
    if(!kind||file.size>(kind==='doc'?512:kind==='image'?40:/\.(?:wolf|dat|mps|assets|prefab|unity|asset)$/i.test(file.name)?256:/\.(?:rpa|rpyc)$/i.test(file.name)?1024:64)*1024**2){warnings.push(file.name+' · '+(!kind?'formato sem suporte':'arquivo grande demais'));continue;}
    const companion=NexoFormats.ext(file.name)==='pak'?companions.get(file.name.toLowerCase()+'.info'):undefined;
    const j={id:crypto.randomUUID(),order:jobs.length,created:Date.now(),relative:safePath(file),file,companion,kind,status:'staged',done:0,total:0};jobs.push(j);added.push(j);
  }
  if(added.length&&$('accent').value!=='only'&&$('pace16')?.value!=='light'){
    const first=added[0].kind;
    const src=first==='doc'?$('doclang').value:first==='image'?({por:'pt',eng:'en',spa:'es',rus:'ru'})[$('ocr').value]:$('lang').value;
    if(src!=='pt'||$('direction29').value==='en')TranslatorEngine.warmModel?.(src||'en');
  }
  if(['es','ru'].includes($('lang').value)&&added.some(j=>j.kind==='text'))TranslatorEngine.preload?.($('lang').value).catch(()=>{});
  if($('lang').value==='en'&&$('accent').value!=='only'&&(added.length>8||added.some(j=>j.kind==='text'&&j.file.size>=65536))){
    TranslatorEngine.prepareEnglish?.().catch(()=>{});
  }
  if(added.some(j=>j.kind==='doc'&&/\.pdf$/i.test(j.file.name))){
    const code=$('doclang').value;
    if(code!=='pt'||$('direction29').value==='en')TranslatorEngine.preload?.(code).catch(()=>{});
    Reader15.warmPDF?.().catch(()=>{});
  }
  $('notice').textContent=warnings.slice(0,12).join(' • ')+(warnings.length>12?' e outros '+(warnings.length-12)+' arquivos.':'');drawSoon();await storeBatch(added);drawSoon();
}
globalThis.LunaQueue32={add,refresh:draw,zip,start:startJobs,page(n){pageIndex=Math.max(0,n);draw()},summary:()=>LunaPerf32.measure(jobs)};
async function startJobs(selected){
  if(!enabled||zipBusy)return;
  const list=selected.filter(j=>!running.has(j.id)&&['staged','paused'].includes(j.status));
  if(!list.length)return;
  let settings;
  try{settings=prefs();}catch(e){$('notice').textContent=e.message;$('lex').open=true;$('gloss').focus();return;}
  for(const j of list){
    if(j.status==='staged')j.settings={...settings};
    if(j.pausedAt&&j.started)j.started+=Math.max(0,Date.now()-j.pausedAt);delete j.pausedAt;
    j.status='ready';j.phase='Aguardando motor';
  }
  $('notice').textContent=list.length+' arquivo(s) autorizado(s) para tradução.';
  draw();
  const saved=storeBatch(list);
  kick();
  await saved;
}
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function action(name,fn){const b=el('button','quiet',name);b.onclick=fn;return b;}
function pendingReport(j){return ['Arquivo: '+j.file.name,j.audit&&typeof MosaicoSentinel!=='undefined'?MosaicoSentinel.report(j.audit):'','Unidades resolvidas: '+j.done+'/'+j.total,'Trechos pendentes ou suspeitos abaixo; suspeitas não comprovam erro.','',...((j.pendingDetails?.length?j.pendingDetails:j.audit?.items)||[]).map((p,i)=>`${i+1}. [${p.language}] ${p.text}\nMotivos: ${p.reasons.join(' | ')}\n`)].join('\n');}
async function restartFile(j){
  if(!enabled||zipBusy||running.has(j.id)||!['done','error','wait','paused'].includes(j.status))return;
  if(!confirm('Refazer do zero '+j.file.name+'? O resultado anterior desta fila será substituído. Arquivos já baixados e os outros trabalhos não serão alterados. O arquivo ficará aguardando início. Escolha os parâmetros e clique em Iniciar tradução para refazê-lo sem cache.'))return;
  const index=jobs.indexOf(j);if(index<0)return;
  const oldStatus=j.status;j.status='reset';draw();
  const next={id:crypto.randomUUID(),order:j.order,created:j.created,file:j.file,companion:j.companion,kind:j.kind,status:'staged',done:0,total:0,fresh:true};
  if(!await NexoDB.replace(j.id,next)){j.status=oldStatus;$('notice').textContent='Não foi possível salvar o reinício. A tradução anterior foi mantida.';draw();return;}
  jobs[index]=next;
  views.get(j.id)?.row.remove();views.delete(j.id);etaSamples.delete(j.id);
  for(const url of previews.get(j.id)||[])URL.revokeObjectURL(url);previews.delete(j.id);
  if(detailId===j.id)detailId=null;
  if(j.kind==='doc')NexoStudio.clear(j.id).catch(()=>{});
  $('notice').textContent='Pronto para refazer sem cache: '+j.file.name+'. Ajuste os parâmetros e clique em Iniciar tradução.';
  $('settings-panel').scrollIntoView({block:'nearest'});$('accent').focus({preventScroll:true});draw();
}
function rowFor(j){
  const row=el('li','job'),title=el('div','name'),sub=el('small','sub'),state=el('span','state'),actions=el('div','actions'),bar=el('progress'),panel=el('div','jobdetail');
  title.append(el('span','filetype',j.file.name.split('.').pop().toUpperCase()),el('strong','',j.relative||j.file.name),sub);bar.max=1;bar.value=0;bar.setAttribute('aria-label','Progresso de '+j.file.name);
  const detail=action('Detalhes',()=>{detailId=detailId===j.id?null:j.id;draw();}),save=action('Baixar',()=>download(j.blob,j.name));
  const auditRetry=action('Revisar pendências',async()=>{
    if(!enabled||zipBusy||running.has(j.id)||j.status!=='done'||!j.audit?.suspect||!j.resumeEntries?.length)return;
    if(!confirm('Revisar apenas as unidades suspeitas de '+j.file.name+'? Os demais trechos serão mantidos.'))return;
    j.partial=j.blob;j.partialName=j.name;j.status='ready';j.phase='Sentinel · revisão solicitada';j.tries=0;j.stagnant=0;delete j.ended;
    draw();await NexoDB.put(j);kick();
  });
  const start=action('Iniciar tradução',()=>startJobs([j]));start.classList.add('start-file');
  const retry=action('Tentar agora',()=>{if(running.has(j.id)||!['wait','error'].includes(j.status))return;j.status='ready';j.tries=0;j.stagnant=0;delete j.ended;kick();});
  const partial=action('Baixar parcial',()=>{if(j.partial)download(j.partial,j.partialName);});const read=action('Ler',()=>NexoStudio.readJob(j)),warnings=action('Relatório',async()=>{try{const report=j.kind==='text'?pendingReport(j):await NexoStudio.warnings(j.id);download(new Blob([report],{type:'text/plain;charset=utf-8'}),j.file.name+'.revisao.txt');}catch(e){$('notice').textContent=e.message;}});const restart=action('Refazer do zero',()=>restartFile(j));restart.classList.add('restart-file');const pause=action('Pausar',()=>pauseFile(j));pause.classList.add('pause-file');const remove=action('Excluir',()=>removeFile(j));remove.classList.add('remove-file');const editText=action("Revisar texto",()=>openEditor(j));const editArt=action('Editar imagem',()=>editPicture(j));const inspect=action('Analisar',()=>inspectJob(j));actions.append(inspect,start,pause,detail,editArt,editText,save,partial,retry,auditRetry,read,warnings,restart,remove);const percent=el('span','jobpercent');row.append(title,state,percent,actions,bar,panel);$('jobs').append(row);
  const view={inspect,editArt,editText,row,sub,state,save,partial,retry,bar,panel,percent,read,warnings,restart,start,pause,remove,auditRetry};views.set(j.id,view);return view;
}
function draw(){
  const summary32=LunaPerf32.measure(jobs);
  const {done,working,queued,pending,waiting,staged,total,finishedUnits,percent,hybridActive,first,last,unfinished}=summary32;
  globalThis.LunaPanel32?.summary(summary32);
  const fmt=n=>n.toLocaleString('pt-BR');$('overall').textContent=working&&total>0&&finishedUnits===total?'Exportando':!working&&!queued&&pending&&!summary32.wait?'Revisão':percent+'%';$('overallbar').value=percent;$('completedfiles').textContent=done+' de '+jobs.length+' arquivos';$('segmenttotal').textContent=fmt(finishedUnits)+' / '+fmt(total)+' unidades conhecidas (páginas/trechos)';
  $('runstatus').textContent=working?'Traduzindo':queued?'Na fila':summary32.wait?'Recuperando':waiting?(staged?'Aguardando início':'Pausado'):pending?'Encerrado com revisão':done?'Concluído':'Pronto';$('runstatus').dataset.mode=working?'work':pending?'wait':done?'done':'ready';$('remainingfiles').textContent=jobs.length?(jobs.length-done)+((jobs.length-done)===1?' arquivo restante':' arquivos restantes'):'Nenhum arquivo na fila';$('unknown').textContent=summary32.unknown?'Há arquivos não analisados':'Média do progresso por arquivo';$('queued').textContent=queued+waiting;$('waiting-start').textContent=waiting;$('start-batch').disabled=!enabled||zipBusy||!staged;$('start-batch').textContent=staged?'Iniciar tradução ('+staged+')':'Iniciar tradução';
  for(const [id,key] of [['cached','cached'],['localcount','local'],['onlinecount','online']])$(id).textContent=fmt(summary32.metrics[key]);
  const state=TranslatorEngine.activity;

  const busy=state&&(state.local||state.online||hybridActive);
  $('motor').textContent=busy?(state.local+' + '+state.online):('Até '+(TranslatorEngine.maxCapacity||TranslatorEngine.capacity)+' locais');
  $('motorinfo').textContent=busy?(state.backoff&&hybridActive?'Rede em espera · motor local ativo':state.online?'Lotes em curso · online e aparelho':'Processando no aparelho'):TranslatorEngine.cores+' núcleos detectados · OCR separado';
  const now=Date.now(),clock=GuardatextoTurbo.clockText;
  $('elapsed').textContent=Number.isFinite(first)?clock(last-first):'00:00:00';
  let estimates=unfinished.map(j=>j.status==='work'&&j.total&&j.done<j.total?GuardatextoTurbo.eta(etaSamples.get(j.id)||[],j.total-j.done,now):null);
  // Parallel jobs share CPU, so the sum is a conservative approximate workload;
  // unknown/queued/retrying jobs make a global prediction unreliable.
  $('eta').textContent=!unfinished.length&&done?'00:00:00':estimates.length&&estimates.every(x=>x!==null)?'~ '+clock(estimates.reduce((n,x)=>n+x,0)):'—';
  $('etainfo').textContent=!unfinished.length&&done?'Lote concluído':unfinished.some(j=>j.status==='wait'||j.status==='error')?'Há pendências ou tentativas':unfinished.some(j=>j.status==='ready')?'Há arquivos ainda na fila':estimates.length&&estimates.every(x=>x!==null)?'Estimativa dos arquivos ativos':'Calculando / aguardando avanço';
  const filter=$('filter').value,query=LunaPerf32.norm($('queue-search').value.trim()),kindFilter=$('queue-kind').value;
  let visible=0;

  $('count').textContent=jobs.length.toLocaleString('pt-BR')+(jobs.length===1?' arquivo':' arquivos');$('finished').textContent=done;$('active').textContent=working;
  $('pending').textContent=pending;$('empty').hidden=!!jobs.length;
  $('add').disabled=!enabled;$('zip').disabled=zipBusy||!done;$('clear').disabled=!enabled||!jobs.length||running.size>0||jobs.some(j=>['ready','work','reset','pausing','removing'].includes(j.status));
  const pageLimit=Number($('queue-limit')?.value)||30;
  const key=[filter,kindFilter,query,pageLimit,globalThis.Batch33?.filterKey()].join('::');
  if(key!==filterKey){pageIndex=0;filterKey=key;}
  let matches=filter==='all'&&kindFilter==='all'&&!query?jobs:jobs.filter(j=>(filter==='all'||(filter==='issues'?['wait','error'].includes(j.status):j.status===filter))&&
    (kindFilter==='all'||j.kind===kindFilter)&&(!query||LunaPerf32.fileName(j.file).includes(query)));
  if(globalThis.Batch33)matches=Batch33.filter(matches,jobs,zipBusy);
  visible=matches.length;
  const pages=Math.max(1,Math.ceil(visible/pageLimit));
  pageIndex=Math.min(pageIndex,pages-1);
  globalThis.Batch33?.pages(pageIndex,pages);
  const windowRows=matches.slice(pageIndex*pageLimit,(pageIndex+1)*pageLimit);
  const displayed=new Set(windowRows.map(j=>j.id));
  for(const [id,v] of views)if(!displayed.has(id)){
    v.row.remove();views.delete(id);
    for(const url of previews.get(id)||[])URL.revokeObjectURL(url);
    previews.delete(id);
  }
  if($('queue-pages')){
    $('queue-pages').hidden=jobs.length<=20;
    $('queue-page').textContent=(pageIndex+1)+' / '+pages;
    $('queue-prev').disabled=pageIndex===0;
    $('queue-next').disabled=pageIndex>=pages-1;
    $('queue-live').disabled=!working;
  }
  if($('rate-note'))$('rate-note').textContent='Até '+textCapacity+' arquivos em paralelo ou '+(textCapacity+miniCapacity())+' TXT pequenos · '+(state?.backoff?'rede em espera':'ajuste automático de memória');
  let index=0;
  for(const j of windowRows){
    const v=views.get(j.id)||rowFor(j);
    const place=$('jobs').children[index++];
    if(place!==v.row)$('jobs').insertBefore(v.row,place||null);
    // Finished rows are immutable between actions. Their clock stops when the
    // file ends, so repainting the entire queue on each progress tick is wasted.
    const signature=!['work','wait','pausing','removing'].includes(j.status)?[j.status,j.phase,j.done,j.total,j.issue,j.ended,j.summary,j.audit?.checkedAt,j.audit?.structural,detailId===j.id,zipBusy,running.has(j.id),!!j.reviewData,!!j.blob,enabled].join('|'):null;
    if(signature&&signature===v.frozen)continue;
    v.frozen=signature;
    v.row.dataset.kind=j.kind;v.row.dataset.status=j.status;v.percent.textContent=j.status==='done'?'100%':j.status==='error'&&j.kind==='text'?'Revisão':j.status==='work'&&j.phase==='Conferindo estrutura e exportando'?'Exportando':j.total?Math.min(99,Math.floor(100*j.done/j.total))+'%':'—';v.state.textContent=j.status==='work'&&j.phase==='Conferindo estrutura e exportando'?'Exportando':statusLabels[j.status];
    v.sub.textContent=j.status==='done'?j.summary:j.status==='error'?j.done+'/'+j.total+' resolvidos · '+j.issue:j.status==='wait'?'Retomada automática ('+(j.stagnant||0)+' sem progresso) em '+Math.max(0,Math.ceil((j.retryAt-Date.now())/1000))+' s · '+j.done+'/'+j.total+' '+(j.unit||'trechos'):
      (j.phase||(j.status==='staged'?'Selecione os parâmetros antes de iniciar':j.status==='paused'?'Retome com os parâmetros anteriores ou refaça do zero':'Aguardando'))+(j.total?' · '+j.done+'/'+j.total+' · '+Math.max(0,j.total-j.done)+' '+(j.unit||'trechos')+' restantes':'');
    if(j.settings?.target==='en')v.sub.textContent='PT → EN · '+v.sub.textContent;
    if(j.settings?.accent==='remove')v.sub.textContent+=' · Sem acentos'+(j.settings.mode==='accents'?' (sem traduzir)':'');
    if(j.started){const duration=clock((j.ended||j.pausedAt||now)-j.started),estimate=j.status==='work'&&j.total>j.done?GuardatextoTurbo.eta(etaSamples.get(j.id)||[],j.total-j.done,now):null;
      v.sub.textContent+=' · Decorrido '+duration+(['done','error'].includes(j.status)?'':estimate!==null?' · Falta ~ '+clock(estimate):' · Falta —');}
    const repair=j.status==='error'&&j.kind==='text'&&!!j.partial&&!!j.resumeEntries;
    v.editArt.hidden=j.kind!=='image'||!j.imgW||!['done','error'].includes(j.status);v.editArt.disabled=zipBusy||running.has(j.id);
    v.inspect.hidden=j.kind!=='text'||j.status!=='staged';
    v.editText.textContent=repair?'Completar manualmente':'Revisar texto';
    v.editText.hidden=(!repair&&(j.status!=='done'||!j.reviewData))||j.settings?.mode==='accents';v.editText.disabled=zipBusy||running.has(j.id);
    v.start.hidden=!['staged','paused'].includes(j.status);v.start.disabled=!enabled||zipBusy||running.has(j.id);v.pause.hidden=!['ready','work','wait'].includes(j.status);v.pause.disabled=!enabled||zipBusy;v.remove.disabled=!enabled||zipBusy||['reset','pausing','removing'].includes(j.status);v.start.textContent=j.status==='paused'?'Retomar tradução':'Iniciar tradução';v.restart.hidden=!['done','wait','error','paused'].includes(j.status);v.restart.disabled=zipBusy||!enabled||running.has(j.id);v.save.hidden=j.status!=='done';v.read.hidden=j.status!=='done'||!(j.kind==='doc'||/\.txt$/i.test(j.name||''));v.auditRetry.hidden=j.status!=='done'||!j.audit?.suspect||!j.resumeEntries?.length;v.auditRetry.disabled=zipBusy||!enabled||running.has(j.id);v.warnings.hidden=!j.docWarnings&&!j.audit&&!(j.pendingDetails?.length);v.partial.hidden=!j.partial;v.retry.hidden=!['wait','error'].includes(j.status);if(j.status==='work'&&!j.total)v.bar.removeAttribute('value');else v.bar.value=j.status==='done'?1:j.total?Math.min(.99,j.done/j.total):0;
    v.panel.hidden=detailId!==j.id;
    if(!v.panel.hidden){
      const sig=JSON.stringify([j.status,j.issue,j.last,j.summary,j.audit?.checkedAt,j.audit?.structural]);if(v.panel.dataset.sig===sig)continue;v.panel.dataset.sig=sig;v.panel.replaceChildren();
      if(j.audit){v.panel.append(el('strong','','Lunária Sentinel'),el('p','',j.audit.passed+'/'+j.audit.total+' unidades sem alertas · '+j.audit.suspect+' suspeitas · '+(j.audit.missing+j.audit.invalid)+' pendentes/inválidas'),el('small','',j.audit.structural+' · '+(j.audit.repaired||0)+' recuperadas nesta revisão'));for(const a of j.audit.items.slice(0,5))v.panel.append(el('p','',a.text),el('small','',a.reasons.join(' · ')));}
      if(j.issue)v.panel.append(el('p','',j.issue));
      if(j.pendingDetails?.length){v.panel.append(el('small','',j.pendingDetails.length+' trecho(s) não resolvidos · relatório completo disponível'));for(const p of j.pendingDetails.slice(0,5)){v.panel.append(el('p','',p.text),el('small','',p.reasons.join(' · ')));}}
      if(j.last)v.panel.append(el('small','','Original'),el('p','',j.last[0]),el('small','','Português'),el('p','',j.last[1]));
      if(j.kind==='image'&&j.blob){const urls=previews.get(j.id)||[URL.createObjectURL(j.thumb||j.file),URL.createObjectURL(j.blob)];previews.set(j.id,urls);
        const pair=el('div','preview');urls.forEach((u,i)=>{const f=el('figure'),img=el('img');img.src=u;img.alt=i?'Tradução':'Original';f.append(img,el('figcaption','',img.alt));pair.append(f);});v.panel.append(pair);}
      if(!v.panel.childNodes.length)v.panel.append(el('p','',j.summary||j.phase||(j.status==='staged'?'Selecione os parâmetros antes de iniciar':j.status==='paused'?'Retome com os parâmetros anteriores ou refaça do zero':'Aguardando')));
    }
  }
  $('queue-visible').textContent=visible+' de '+jobs.length+' arquivos'+(visible>pageLimit?' · Exibindo '+(pageIndex*pageLimit+1)+' a '+(pageIndex*pageLimit+windowRows.length):'');$('queue-no-match').hidden=!jobs.length||visible>0;
  if(dirty&&$('history').open&&!$('translation-studio').hidden){$('feed').replaceChildren(...recent.slice().reverse().map(([name,s,t])=>{const line=el('div','record');line.append(el('small','',name),el('span','',s),el('strong','',t));return line;}));dirty=false;}
}
async function zip(chosen){
  if(zipBusy)return;const complete=(Array.isArray(chosen)?chosen:jobs).filter(j=>j.status==='done');if(!complete.length)return;
  const names=new Set(),counters=new Map(),items=complete.map(j=>{const name=j.relative?.includes('/')?j.relative.slice(0,j.relative.lastIndexOf('/')+1)+j.name:j.name;const k=name.toLowerCase();let path=name,n=counters.get(k)||1;while(names.has(path.toLowerCase()))path=(++n)+'/'+name;counters.set(k,n);names.add(path.toLowerCase());return {blob:j.blob,name:path};});
  const w=new Worker('/zip-worker.js');zipBusy=true;draw();try{download(await workerCall(w,items,Math.max(120000,Math.min(1800000,items.reduce((n,x)=>n+x.blob.size,0)/1000))),Array.isArray(chosen)?'Lunaria_selecao.zip':'Lunaria_traduzidos.zip');}
  catch(e){$('notice').textContent=e.message;}finally{w.terminate();zipBusy=false;draw();}
}
$('game-folder').onclick=()=>$('folder18').click();
$('folder18').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';
 const pick=files.filter(f=>{
   const path=safePath(f);
   if(/(?:^|\/)(?:library|temp|logs|obj|packages|projectsettings|plugins|managed|il2cpp_data|saves?|userdata|node_modules)\//i.test(path))return false;
   if(/(?:^|\/)(?:commonevent\.dat|[^/]+\.(?:mps|wolf|prefab|unity|asset|assets))$/i.test(path))return true;
   return /(?:dialog|subs?title|locale|locali[sz]|language|\/lang\/|story|message|translation|texts?|stringtable|\.lang$)/i.test(path)&&
     /\.(?:csv|tsv|txt|json|lang|srt|vtt|jsonl)$/i.test(f.name)&&!/(?:manifest|config|settings|catalog|metadata|package)\.json$/i.test(f.name);
 });
 const before=jobs.length;await add(pick);
 const n=jobs.length-before;
 $('notice').textContent=n+' arquivo(s) de jogo na fila · '+(files.length-n)+' fora do filtro ou do limite. '+(n?'O ZIP conserva as subpastas. ':'Use Escolher arquivos para selecionar textos e imagens manualmente. ')+$('notice').textContent.slice(0,160);
};
$('files').onchange=e=>{add([...e.target.files]);e.target.value='';};$('add').onclick=()=>$('files').click();$('zip').onclick=zip;$('start-batch').onclick=()=>startJobs(jobs.filter(j=>j.status==='staged'));
$('clear').onclick=async()=>{
  if(running.size||jobs.some(j=>['work','ready','reset','pausing','removing'].includes(j.status)))return;
  if(jobs.some(j=>j.status==='wait')&&!confirm('Limpar o lote e encerrar as tentativas pendentes?'))return;
  const ids=jobs.map(j=>j.id);await Promise.allSettled(jobs.filter(j=>j.kind==='doc').map(j=>NexoStudio.clear(j.id)));jobs.length=0;views.clear();etaSamples.clear();$('jobs').replaceChildren();recent.length=0;samples.length=0;speedHistory.length=0;dirty=true;
  for(const urls of previews.values())urls.forEach(u=>URL.revokeObjectURL(u));previews.clear();await NexoDB.clear(ids);draw();
};
$('history').ontoggle=drawSoon;$('filter').onchange=draw;$('queue-kind').onchange=draw;$('queue-search').oninput=drawSoon;
setInterval(()=>{const now=Date.now();if(document.hidden||!samples.length&&!running.size&&!speedHistory.some(Boolean))return;while(samples.length&&samples[0][0]<now-30000)samples.shift();const velocity=samples.reduce((n,s)=>s[0]>=now-5000?n+s[2]:n,0)/5;
 const meter=$('segments-rate');if(meter)meter.textContent=velocity||running.size?velocity.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—';
 const span=samples.length?Math.max(5000,Math.min(30000,now-samples[0][0])):30000;const rate=Math.round(samples.reduce((n,s)=>n+s[1],0)*60000/span);$('speed').textContent=rate?rate.toLocaleString('pt-BR'):'—';speedHistory.push(rate);if(speedHistory.length>30)speedHistory.shift();const max=Math.max(1,...speedHistory);$('spark').setAttribute('points',speedHistory.map((n,i)=>[180*i/Math.max(1,speedHistory.length-1),40-38*n/max].join(',')).join(' '));if(enabled&&jobs.some(j=>['work','wait','pausing','removing'].includes(j.status)))drawSoon();},1000);
$('origem24')?.addEventListener('click',e=>{
 const code=e.target.dataset.code;if(!code||$('direction29').value==='en')return;
 for(const [id,value] of [['lang',code],['doclang',code],['ocr',({es:'spa',ru:'rus',en:'eng'})[code]]]){
   $(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));
 }
 if($('pdf-mode').value==='native')$('pdf-mode').value='visual';
 $('origem-nota').textContent=e.target.textContent+' selecionado para documentos, texto e OCR.';
 TranslatorEngine.preload?.(code).catch(()=>{});
});
// Keep each direction's glossary and engine options independent, including after a reload.
const settingIds=['pdf-mode','sheet-column','sheet-head','sheet-sep','gloss','textmode','jsmode','lang','doclang','docproof','ocr','detailed','accent','tokens'];
const direction29=$('direction29');
const forced29={lang:'pt',doclang:'pt',ocr:'por',docproof:false,accent:'keep'};
const presets29={},defaults29=readFields29(),glossHint29=$('gloss').placeholder;
const storageKey29=target=>target==='en'?'mosaico-pt-en-v29':'nexo-preferences';
let active29='pt',generation29=0;
function readFields29(){
 return Object.fromEntries(settingIds.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));
}
function saveFields29(){
 presets29[active29]=readFields29();
 try{localStorage.setItem(storageKey29(active29),JSON.stringify(presets29[active29]))}catch{}
}
function clearQuick29(){
 generation29++;$('out29').value='';$('copy29').disabled=true;
 $('status29').textContent='Ctrl + Enter para traduzir';
}
function useDirection29(target){
 const en=target==='en';
 active29=direction29.value=en?'en':'pt';
 let preset=presets29[active29];
 if(!preset)try{preset=JSON.parse(localStorage.getItem(storageKey29(active29))||'{}')}catch{}
 const fields={...defaults29,...preset,...(en?forced29:{})};
 if(!en&&fields.lang==='pt')fields.lang='en';
 for(const id of settingIds){
   const n=$(id);
   if(n.type==='checkbox')n.checked=!!fields[id];else n.value=fields[id];
   if(Object.hasOwn(forced29,id))n.disabled=en;
 }
 $('doclang').querySelector('option[value="pt"]').textContent=en?'Português':'Português (manter)';
 $('shortcuts29').hidden=en;
 $('origem-nota').textContent='';
 $('gloss').placeholder=en?'Novo jogo = New Game\nMochila = Backpack':glossHint29;
 $('hint29').textContent=en?'A origem do texto, dos documentos e do OCR muda para português. A saída será em inglês.':'Escolha os idiomas de origem nas configurações. Para traduzir do português, selecione Português → inglês.';
 $('inLang29').textContent=en?'Português':'Inglês';
 $('outLang29').textContent=en?'Inglês':'Português';
 $('in29').lang=en?'pt-BR':'en';$('out29').lang=en?'en':'pt-BR';
 clearQuick29();
 if(en&&$('pace16')?.value!=='light')TranslatorEngine.warmModel?.('pt');
}
try{if(localStorage.getItem('mosaico-direction29')==='en')active29='en'}catch{}
useDirection29(active29);
for(const id of settingIds)$(id).addEventListener('change',saveFields29);
direction29.onchange=()=>{
 const private31=$('textmode').value==='local';
 saveFields29();
 useDirection29(direction29.value);
 if(private31){$('textmode').value='local';saveFields29();}
 try{localStorage.setItem('mosaico-direction29',active29)}catch{}
 glossStatus();drawSoon();
};
$('in29').oninput=clearQuick29;
$('in29').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('go29').click()}};
$('copy29').onclick=async()=>{
 try{await navigator.clipboard.writeText($('out29').value);$('status29').textContent='Texto copiado.'}
 catch{$('out29').select();$('status29').textContent='Pressione Ctrl + C para copiar.'}
};
$('go29').onclick=async()=>{
 const input=$('in29').value,button=$('go29'),status=$('status29');
 clearQuick29();
 if(!input.trim()){status.textContent='Digite um texto para traduzir.';$('in29').focus();return}
 const generation=generation29,stop=()=>generation!==generation29;
 button.disabled=true;status.textContent='Preparando tradução…';
 try{
   const source=active29==='en'?'pt':'en',settings=prefs();
   const plan=GuardatextoCore.getPlan(input,true,source,settings.tokens);
   const rows=plan.candidates.map(t=>GuardatextoTurbo.splitUtf8(t,420));
   const texts=[...new Set(rows.flat().filter(t=>t.trim()))];
   const map=texts.length?await TranslatorEngine.translate(texts,source,(n,m)=>{
     if(!stop())status.textContent=n+' de '+m+' trechos';
   },{target:active29,glossary:settings.glossary,offline:!settings.hybrid30,turbo:settings.hybrid30,hybrid30:settings.hybrid30,accelerate:true,shouldStop:stop}):new Map();
   if(stop())return;
   if(texts.some(t=>!map.has(t)))throw Error('Há trechos sem tradução. Tente novamente.');
   const values=rows.map(parts=>parts.map(t=>t.trim()?map.get(t):t).join(''));
   const output=GuardatextoCore.reassemble(plan,values);
   if(!GuardatextoCore.audit(plan,output,true,values).ok)throw Error('Confira a estrutura do texto e as variáveis.');
   $('out29').value=output;$('copy29').disabled=false;
   status.textContent=texts.length?'Tradução concluída.':'Sem texto traduzível. Confira o idioma.';
 }catch(e){if(!stop())status.textContent=e.message}
 finally{button.disabled=false}
};
document.addEventListener('dragover',e=>{if(!$('reader').hidden||!$('save-studio').hidden)return;e.preventDefault();$('drop').classList.add('over');});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').classList.remove('over');});
document.addEventListener('drop',e=>{if(!$('save-studio').hidden){if(!e.target.matches?.('input[type=file]'))e.preventDefault();return;}e.preventDefault();if(!$('reader').hidden)return;$('drop').classList.remove('over');add([...e.dataTransfer.files]);});
document.addEventListener('storage-warning',()=>{$('disk').textContent='Armazenamento indisponível. Mantenha a janela aberta e baixe os resultados.';});
function parseGloss(){
  const glossary=new Map();
  let n=0;
  for(const line of $('gloss').value.split(/\r?\n/)){
    n++;if(!line.trim())continue;
    const i=line.indexOf('='),a=line.slice(0,i).trim(),b=line.slice(i+1).trim();
    const error=msg=>{throw Error('Glossário · linha '+n+' · '+msg);};
    if(i<1||!a||!b)error('Use original = tradução');
    if(glossary.has(a))error('Original repetido');
    const issue=MosaicoSentinel.issue(a,b,{},GuardatextoCore);
    if(issue?.kind==='invalid')error(issue.reason);
    glossary.set(a,b);
  }
  return [...glossary];
}
function glossStatus(){
  try{$('lex-status').textContent=parseGloss().length+' traduções definidas';}
  catch(e){$('lex-status').textContent=e.message;}
}
if($('gloss')){$('gloss').oninput=glossStatus;glossStatus();}
async function openEditor(j){
  const dlg=$('editor'),msg=$('edmsg'),rows=$('edrows');
  let busy=false,page=0,list=[],entries=[],changed=new Set();
  const warnings=new Map((j.audit?.items||[]).map(x=>[x.text,x.reasons.join(' · ')]));
  $('edit-title').textContent=j.file.name;
  $('edfind').value='';$('edfilter').value='all';rows.replaceChildren();
  function lock(v){
    busy=v;
    for(const control of dlg.querySelectorAll('button,input,select,textarea'))control.disabled=v;
  }
  function close(){if(!busy&&(!changed.size||confirm('Descartar as alterações não salvas?')))dlg.close();}
  dlg.oncancel=e=>{e.preventDefault();close();};$('edclose').onclick=close;
  dlg.onclose=()=>{
    entries=[];list=[];rows.replaceChildren();
    for(const id of ['edapply','ednext','edprev','edclose','edfind','edfilter']){
      const b=$(id);b.onclick=b.oninput=b.onchange=null;
    }
    dlg.oncancel=dlg.onclose=null;
  };
  function render(){
    rows.replaceChildren();
    for(const pair of list.slice(page*30,page*30+30)){
      const [t,v]=pair,box=el('label','edpair'),left=el('span','',t),field=el('textarea');
      field.rows=2;field.value=v;field.setAttribute('aria-label','Tradução de '+t);
      if(warnings.has(t))left.append(el('small','',warnings.get(t)));
      field.oninput=()=>{pair[1]=field.value;changed.add(pair);msg.textContent=changed.size+' trecho(s) editado(s)';};
      box.append(left,field);rows.append(box);
    }
    rows.scrollTop=0;
    $('edpage').textContent=list.length+' trechos · '+(page+1)+' / '+Math.max(1,Math.ceil(list.length/30));
    $('edprev').disabled=!page;$('ednext').disabled=(page+1)*30>=list.length;
  }
  function search(){
    const q=$('edfind').value.toLowerCase(),f=$('edfilter').value;
    list=entries.filter(([a,b])=>(f==='all'||(f==='missing'?!b.trim():f==='warn'?warnings.has(a):a===b))&&(!q||a.toLowerCase().includes(q)||b.toLowerCase().includes(q)));
    page=0;render();
  }
  dlg.showModal();lock(true);msg.textContent='Abrindo…';
  try{
    if(j.status==='error'){
      const worker=new Worker('/plan-worker.js');
      try{
        const {texts}=await workerCall(worker,{op:'open',file:j.file,settings:j.settings,companion:j.companion},900000);
        const prior=new Map(j.resumeEntries);
        entries=texts.map(t=>{
          if(!prior.has(t))warnings.set(t,'Tradução pendente');
          return [t,prior.get(t)||''];
        });
        if(entries.some(x=>!x[1]))$('edfilter').value='missing';
      }finally{worker.terminate();}
    }else entries=JSON.parse(await j.reviewData.text());
  }
  catch{dlg.close();$('notice').textContent='Não foi possível abrir a revisão.';return;}
  msg.textContent='';lock(false);search();$('edfind').focus();
  $('edfind').oninput=$('edfilter').onchange=search;
  $('edprev').onclick=()=>{page--;render();};$('ednext').onclick=()=>{page++;render();};
  $('edapply').onclick=async()=>{
    if(!changed.size&&j.status!=='error'){msg.textContent='Nenhuma alteração.';return;}
    lock(true);msg.textContent='Conferindo estrutura…';
    let w;
    try{
      const map=new Map(entries);
      for(const [t,v] of changed){
        const problem=MosaicoSentinel.issue(t,v,j.settings,GuardatextoCore);
        if(problem&&problem.kind!=='suspect')throw Error(t.slice(0,50)+' · '+problem.reason);
        map.set(t,t.match(/^\s*/u)[0]+v.trim()+t.match(/\s*$/u)[0]);
      }
      w=new Worker('/plan-worker.js');
      const {texts}=await workerCall(w,{op:'open',file:j.file,settings:j.settings,companion:j.companion},900000);
      const audit=MosaicoSentinel.inspect(texts,map,j.settings,GuardatextoCore);
      if(audit.invalid||audit.missing)throw Error('Há trechos ausentes ou inválidos.');
      const translations=[...map],out=await workerCall(w,{op:'render',translations},900000);
      if(out.rejected?.length)throw Error('O formato rejeitou uma das alterações.');
      audit.structural='Reconstrução validada pelo exportador';audit.checkedAt=new Date().toISOString();
      const next={...j,status:'done',done:texts.length,total:texts.length,name:j.file.name,ended:j.ended||Date.now(),issue:'',partial:undefined,partialName:undefined,pendingDetails:undefined,blob:out.blob,reviewData:new Blob([JSON.stringify(translations)]),audit,
        resumeEntries:audit.suspect?translations:undefined,summary:'Revisado · '+audit.total+' trechos · '+audit.suspect+' alerta(s)'+(out.note?' · '+out.note:'')};
      if(!await NexoDB.put(next))throw Error('Sem espaço para salvar. Resultado anterior mantido.');
      Object.assign(j,next);draw();dlg.close();$('notice').textContent='Revisão salva. Baixe novamente '+j.name+'.';
    }catch(e){msg.textContent=e.message;lock(false);render();}
    finally{w?.terminate();}
  };
}

$('dictionary-out').onclick=()=>{
  try{parseGloss();download(new Blob([$('gloss').value],{type:'text/plain;charset=utf-8'}),'Glossario_Lunaria.txt');}
  catch(e){$('lex-status').textContent=e.message;}
};
$('dictionary-in').onclick=()=>$('dict-file').click();
$('dict-file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>2*1024*1024)throw Error('O glossário deve ter até 2 MB.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  const original=$('gloss').value;
  $('gloss').value=text;
  try{parseGloss();}catch(error){$('gloss').value=original;throw error;}
  if(original.trim()&&!confirm('Substituir o glossário atual pelo arquivo escolhido?')){$('gloss').value=original;return;}
  $('gloss').dispatchEvent(new Event('change'));glossStatus();
 }catch(error){$('lex-status').textContent=error.message;}
};
async function inspectJob(j){
 const dialog=$('inspect'),stats=$('inspect-stats'),list=$('inspect-rows'),query=$('inspect-q');
 let all=[],shown=[],page=0;
 const worker=new Worker('/plan-worker.js');
 const controller=new AbortController();
 function paint(){
   list.replaceChildren();list.start=page*40+1;
   for(const t of shown.slice(page*40,page*40+40))list.append(el('li','',t));
   $('inspect-count').textContent=shown.length+' resultado(s) · página '+(page+1)+' de '+Math.max(1,Math.ceil(shown.length/40));
   $('inspect-prev').disabled=page===0;$('inspect-next').disabled=(page+1)*40>=shown.length;
   list.scrollTop=0;
 }
 function filter(){
   const q=query.value.trim().toLowerCase();page=0;shown=q?all.filter(t=>t.toLowerCase().includes(q)):all;paint();
 }
 $('inspect-name').textContent=j.file.name;query.value='';query.disabled=true;paint();
 $('inspect-close').onclick=()=>dialog.close();
 dialog.onclose=()=>{controller.abort();worker.terminate();list.replaceChildren();all=[];shown=[];query.oninput=null;};
 dialog.showModal();stats.textContent='Analisando o arquivo neste computador…';
 try{
   const settings=prefs();
   const {texts,fragments,distinct}=await workerCall(worker,{op:'open',file:j.file,settings,companion:j.companion},900000,controller.signal);
   const dict=new Map(settings.glossary);
   all=texts;query.disabled=false;
   stats.textContent=[fragments+' trechos',Math.max(0,fragments-(distinct??fragments))+' repetições',texts.length+' unidades únicas',texts.filter(t=>dict.has(t)).length+' no glossário'].join(' · ');
   if(!texts.length)stats.textContent+=' · Nenhum texto elegível. Confira o idioma e as opções.';
   $('inspect-prev').onclick=()=>{page--;paint();};$('inspect-next').onclick=()=>{page++;paint();};query.oninput=filter;filter();
 }catch(error){if(!controller.signal.aborted)stats.textContent=error.message;}
 finally{worker.terminate();}
}

if($('queue-pages')){
 $('queue-prev').onclick=()=>{pageIndex=Math.max(0,pageIndex-1);draw();$('jobs').scrollTop=0;};
 $('queue-next').onclick=()=>{pageIndex++;draw();$('jobs').scrollTop=0;};
 $('queue-limit').onchange=draw;
 $('queue-live').onclick=()=>{$('filter').value='work';$('queue-kind').value='all';$('queue-search').value='';pageIndex=0;draw();};
}
if($('pace16')){
 const speed=$('pace16');
 const change=()=>{textCapacity=speed.value==='light'?Math.min(2,autoCapacity):speed.value==='max'?Math.min(8,(navigator.deviceMemory||4)>=8?8:4, Math.max(autoCapacity,(Number(TranslatorEngine.capacity)||1)+1)):autoCapacity;
 if(enabled){kick();draw();}
 try{localStorage.setItem('pace16',speed.value)}catch{}};
 try{const saved=localStorage.getItem('pace16');speed.value=['auto','max','light'].includes(saved)?saved:'max';}catch{}
 speed.onchange=change;change();
}
async function boot(){
  for(const j of (await NexoDB.jobs()).sort((a,b)=>a.created-b.created||a.order-b.order)){
    if(j.status==='removing'){if(await NexoDB.clear([j.id])){if(j.kind==='doc')NexoStudio.clear(j.id).catch(()=>{});continue;}j.status='paused';}
    if(['ready','work','wait','pausing','removing'].includes(j.status)){j.status=j.started?'paused':'staged';if(j.status==='paused')j.pausedAt=Date.now();j.phase=j.status==='paused'?'Retomada manual · parâmetros anteriores':'Aguardando parâmetros';}jobs.push(j);
  }
  enabled=true;draw();setInterval(()=>{if(jobs.some(j=>j.status==='ready'||j.status==='wait'))kick();},1000);
}
if(navigator.locks)navigator.locks.request('nexo-fila-41',{ifAvailable:true},async lock=>{
  if(!lock){$('notice').textContent='Uma outra janela já está processando esta fila. Feche-a e recarregue para continuar aqui.';return;}
  await boot();await new Promise(()=>{});
});else boot();
})();
