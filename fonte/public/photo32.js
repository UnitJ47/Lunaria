/* Coordenadas em pixels da foto original em todas as passagens. */
(function(root){
'use strict';
function overlap(a,b){
 const area=r=>Math.max(1,(r.x1-r.x0)*(r.y1-r.y0));
 const intersection=Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0));
 return intersection/Math.min(area(a),area(b));
}
function merge(first,other){
 if(!first.length)return other;if(!other.length)return first;
 const rows=first.slice(),rank=x=>x.confidence+Math.min(12,Math.log2(x.text.length+1)*2);
 for(const hit of other){
  if(hit.confidence<40)continue;
  const j=rows.findIndex(x=>overlap(x.bbox,hit.bbox)>.45);
  if(j<0){if(hit.confidence>=63&&!rows.some(x=>overlap(x.bbox,hit.bbox)>.15))rows.push(hit)}
  else if(rank(hit)>rank(rows[j])+4&&!rows.some((x,k)=>j!==k&&overlap(x.bbox,hit.bbox)>.3))rows[j]=hit;
 }
 return rows.sort((a,b)=>a.bbox.y0-b.bbox.y0||a.bbox.x0-b.bbox.x0);
}
function summary(lines){
 const avg=lines.length?lines.reduce((s,x)=>s+x.confidence,0)/lines.length:0;
 return {count:lines.length,low:lines.filter(x=>x.confidence<60).length,avg:Math.round(avg)};
}
if(typeof document==='undefined'){module.exports={overlap,merge,summary};return}
const $=id=>document.getElementById(id);
const modes={
 auto:['Inteligente','Combina as leituras quando há letras pouco nítidas.'],
 speed:['Rápido','Reduz a resolução para capturas nítidas. Recupera detalhes se não encontrar texto.'],
 small:['Letras pequenas','Amplia letras pequenas antes de localizar o texto.'],
 shadows:['Luz e sombras','Equilibra o contraste local em fotos de papel, letreiros e fundos manchados.'],
 page:['Documento','Lê blocos de texto, como páginas de livro e cartazes.'],
 caption:['Legenda','Analisa a imagem como uma linha de texto. Recorte a legenda para obter o melhor resultado.'],
 dark:['Fundo escuro','Prioriza texto claro sobre fundos escuros.'],
 thorough:['Revisão dupla','Compara duas leituras com contraste diferente. Demora mais, mas pode recuperar linhas.']
};
$('pdfPanel31').insertAdjacentHTML('afterend',`<details id="photos32" class="lnPanel"><summary>Tradutor de fotos <span id="photoName32"></span></summary>
<div class="photoGrid32"><label>Perfil da foto<select id="photoMode32"></select></label><label>Idioma na imagem<select id="source32"></select></label>
<label>Reconhecimento mínimo <output id="cut32"></output><input id="limit32" type="range" min="15" max="90" step="1" value="27"></label><label>Fonte da tradução<select id="photoFont32"></select></label></div>
<small id="photoHint32"></small>
<div class="lnRow"><label class="lnCheck"><input type="checkbox" id="combine32" checked> Juntar linhas de prosa</label><label class="lnCheck"><input type="checkbox" id="review32" checked> Recuperar falhas</label></div>
<div class="lnRow"><button class="la31" id="selectPics32">Escolher fotos</button><button class="lb31" id="pastePics32">Colar imagem</button><button class="lb31" id="resetPics32">Padrão</button></div>
<input type="file" id="pics32" hidden multiple accept="image/*,.tif,.tiff,.avif,.heic">
<small>O mínimo controla quais regiões podem ser redesenhadas. Use Editar imagem para conferir as demais. Os perfis valem para fotos da fila.</small><output id="photoState32" role="status">Pronto para receber fotos.</output></details>`);
for(const [v,[title]] of Object.entries(modes))$('photoMode32').add(new Option(title,v));
for(const [v,t] of [['space','Space Grotesk'],['fraunces','Fraunces'],['mono','Monoespaçada'],['lora','Lora'],['display','Impacto']])$('art-font').add(new Option(t,v));
for(const o of $('art-font').options)$('photoFont32').add(new Option(o.text,o.value));
for(const o of $('ocr').options)$('source32').add(new Option(o.text,o.value));
$('art-font').insertAdjacentHTML('afterend',`<div class="lnRow align32"><label>Alinhamento<select id="art-align"><option value="center">Centro</option><option value="left">Esquerda</option><option value="right">Direita</option></select></label>
<label>Contorno<select id="art-stroke"><option value="auto">Auto</option><option value="on">Sim</option><option value="off">Não</option></select></label></div>
<div class="lnRow artButtons32"><button type="button" id="art-read" class="quiet">OCR da área</button><button type="button" id="art-weak" class="quiet">Próxima dúvida</button><button type="button" id="art-style" class="quiet">Estilo em todas</button><button type="button" id="art-text" class="quiet">Baixar textos</button></div>`);
const keys=['photoMode32','photoFont32','combine32','review32','limit32'];
function settings(){return {mode:$('photoMode32').value,font:$('photoFont32').value,prose:$('combine32').checked,retry:$('review32').checked,cut:+$('limit32').value}}
function sync(){
 const s=settings();$('cut32').value=s.cut+'%';$('photoName32').textContent=modes[s.mode][0];$('photoHint32').textContent=modes[s.mode][1];$('source32').value=$('ocr').value;$('source32').disabled=$('ocr').disabled;
 try{localStorage.setItem('lunaria-photo32',JSON.stringify(keys.map(k=>$(k).type==='checkbox'?$(k).checked:$(k).value)))}catch{}
}
function set(list){keys.forEach((k,i)=>{if($(k).type==='checkbox')$(k).checked=list[i];else $(k).value=list[i]});if(!modes[$('photoMode32').value])$('photoMode32').value='auto';sync()}
const defaults=['auto','',true,true,27];try{set(JSON.parse(localStorage.getItem('lunaria-photo32'))||defaults)}catch{set(defaults)}
for(const k of keys)$(k).oninput=sync;
$('resetPics32').onclick=()=>set(defaults);$('selectPics32').onclick=()=>$('pics32').click();
$('source32').onchange=()=>{$('ocr').value=$('source32').value;$('ocr').dispatchEvent(new Event('change',{bubbles:true}))};
for(const k of ['direction29','ocr'])$(k).addEventListener('change',()=>queueMicrotask(sync));
const status=t=>$('photoState32').textContent=t;
async function queue(files){if(files.length){await root.LunaQueue32.add(files);status('Confira a fila e clique em Iniciar tradução.');$('drop').scrollIntoView({block:'center'})}}
$('pics32').onchange=e=>{queue(Array.from(e.target.files));e.target.value=''};
$('pastePics32').onclick=async()=>{
 try{
  const files=[];for(const item of await navigator.clipboard.read()){
   const type=item.types.find(t=>t.startsWith('image/'));if(type)files.push(new File([await item.getType(type)],'Recorte-'+Date.now()+'-'+files.length+'.'+type.split('/')[1].replace('jpeg','jpg'),{type}))
  }
  if(files.length)await queue(files);else status('A área de transferência não contém uma imagem.');
 }catch{status('A colagem não está disponível. Escolha uma foto ou arraste o arquivo para a fila.')}
};
function report(file,lines,ms,reused){
 const {count,avg,low}=summary(lines);
 status(file.name+' · '+count+' regiões · confiança média de '+avg+'% · '+low+' para revisar · '+(reused?'leitura reutilizada':(ms/1000).toFixed(2)+' s de preparação e OCR'));
}
root.LunaPhoto32={merge,settings,report,summary};
})(globalThis);
