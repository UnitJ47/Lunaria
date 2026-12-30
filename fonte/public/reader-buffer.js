/* Natural boundaries and browser-provided online Portuguese voices. */
'use strict';
(function(root){
 function split(text,limit){const out=[];let rest=String(text||'').replace(/\r\n?/g,'\n');while(rest.length>limit){let cut=0;const sample=rest.slice(0,limit+1);for(const m of sample.matchAll(/[.!?…]+[”»"’)]*(?=\s|$)|\n{2,}/gu)){const e=m.index+m[0].length;if(e<=limit&&e>limit*.35&&!/\b(?:sr|sra|srta|dr|dra|prof|profa|págs?|cap|vol|av|ex|tel)\.$/iu.test(sample.slice(0,e)))cut=e;}if(!cut)for(const m of sample.matchAll(/[,;:]\s+/gu))if(m.index>limit*.58&&m.index+m[0].length<=limit)cut=m.index+m[0].length;if(!cut)for(const m of sample.matchAll(/\s/gu))if(m.index>0&&m.index<limit)cut=m.index+1;if(!cut)cut=limit;const br=rest.lastIndexOf('[',cut-1);if(br>0&&br>cut-42&&rest.indexOf(']',br)>=cut&&rest.indexOf(']',br)-br<=41)cut=br;if(/[\uD800-\uDBFF]/.test(rest[cut-1]))cut--;out.push(rest.slice(0,cut));rest=rest.slice(cut);}if(rest)out.push(rest);return out;}
 const chunk=t=>split(t,550).map(v=>v.trim()).filter(Boolean);
 const pages=t=>split(t,4500).filter(Boolean).concat(String(t||'').length?[]:['']);
 // The displayed page is never changed. Only the speech stream is normalized.
 function romanValue(word){const v={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};if(!/^(?=[IVXLCDM]+$)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/.test(word))return null;let n=0;for(let i=0;i<word.length;i++)n+=v[word[i]]<(v[word[i+1]]||0)?-v[word[i]]:v[word[i]];return n;}
 function naturalNumbers(text){return text.replace(/[\u2160-\u217f]/gu,c=>c.normalize('NFKC').toUpperCase()).replace(/\b(?:[IVXLCDMivxlcdm]+)\b/g,(w,offset,all)=>{const n=romanValue(w.toUpperCase());if(n===null)return w;const before=all.slice(0,offset),context=/(?:cap[ií]tulo|s[eé]culo|parte|livro|volume|tomo|ato|cena|se[cç][aã]o|rei|papa|lu[ií]s|jo[aã]o|henrique|pedro|felipe|elizabeth|carlos|artigo|anexo|t[ií]tulo)\s*$/iu.test(before);const heading=w===w.toUpperCase()&&/^\s*$/u.test(before)&&/^\s*[.\-–—:)]/u.test(all.slice(offset+w.length));return context||heading||(w===w.toUpperCase()&&w.length>=2&&!['CD','DC','MC','MD','DI','MI','MIX','CIV','CM','VI'].includes(w))?String(n):w;});}
 function normalizeSpeech(text){return String(text||'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/\u00ad[ \t]*(?:\n[ \t]*)?/gu,'').replace(/(\p{L})-[ \t]*\n[ \t]*(\p{Ll})/gu,'$1$2').split(/\n[ \t]*\n+/u).map(p=>naturalNumbers(p.replace(/\s+/gu,' ').trim().replace(/(?<!\p{L})(?:\p{Lu}[ \t]+){3,}\p{Lu}(?!\p{L})/gu,m=>m.replace(/\s+/g,'')).replace(/(?<!\p{L})(?:\p{Ll}[ \t]+){4,}\p{Ll}(?!\p{L})/gu,m=>m.replace(/\s+/g,'')))).filter(Boolean).join('\n\n');}
 function ocrSpeech(lines,height){const rows=lines.filter(l=>l.text?.trim()&&l.bbox).map(l=>({...l,text:l.text.trim()}));const sizes=rows.map(l=>l.bbox.y1-l.bbox.y0).sort((a,b)=>a-b),body=sizes[Math.floor(sizes.length/2)]||15;let prev=null,prevHeading=false,result=[];for(const l of rows){const b=l.bbox,h=b.y1-b.y0;if((b.y0>height*.87||b.y1<height*.12)&&h<body*1.2&&/^\s*[-–—·]*\s*(?:(?:p(?:ág(?:ina)?)?\.?|page)\s*)?(?:\d+|[IVXLCDMivxlcdm]+|[Ⅰ-ⅿ]+)\s*[-–—·]*\s*$/iu.test(l.text))continue;const heading=h>body*1.3&&l.text.length<140||/^(?:cap[ií]tulo|parte|livro|volume|chapter)\s+(?:[IVXLCDM]+|\d+)\s*$/iu.test(l.text);const boundary=heading||prevHeading||prev&&(b.y0-prev.y1>body*.65||b.x0-prev.x0>body*.65);let t=l.text;if(heading&&!/[.!?…:;]$/.test(t))t+='.';if(!result.length){if(heading)result.push('');result.push(t);}else if(boundary)result.push(t);else result[result.length-1]+='\n'+t;prev=b;prevHeading=heading;}if(prevHeading)result.push('');return result.join('\n\n');}
 // Keep paragraphs distinct, while carrying incomplete sentences into the next page.
 function flow(limit=550){let text='',marks=[],lastPage=null;
  function push(raw,page,final=false){raw=String(raw||'');const t=normalizeSpeech(raw);if(t){if(text.trim()){if(/^\s*\n[ \t]*\n/u.test(raw)){text+='\n\n';}else if(/\p{L}-$/u.test(text)&&/^\p{Ll}/u.test(t)){text=text.slice(0,-1);}else if(!/\s$/u.test(text)){text+=' ';}}marks.push({offset:text.length,page});text+=t;if(/\n[ \t]*\n\s*$/u.test(raw))text+='\n\n';lastPage=page;}
   const pieces=[];let cursor=0;for(const m of text.matchAll(/\n{2,}/g)){const end=m.index+m[0].length;pieces.push(...split(text.slice(cursor,m.index),limit));if(pieces.length)pieces[pieces.length-1]+=m[0];cursor=end;}const tail=text.slice(cursor);const tailParts=split(tail,limit);if(!final&&tailParts.length){const last=tailParts.at(-1);if(!/[.!?…][”»"’)]*\s*$/u.test(last)||/\b(?:sr|sra|srta|dr|dra|prof|profa|págs?|cap|vol|av|ex|tel)\.\s*$/iu.test(last))tailParts.pop();}pieces.push(...tailParts);
   const out=[];let consumed=0;for(const piece of pieces){const start=consumed+piece.search(/\S/u),end=consumed+piece.length;const from=marks.filter(m=>m.offset<=start).at(-1)?.page??lastPage;const spoken=piece.trim();const boundaries=marks.filter(m=>m.offset>start&&m.offset<start+spoken.length).map(m=>({offset:m.offset-start,page:m.page}));if(spoken)out.push({text:spoken,page:from,boundaries,endPage:boundaries.at(-1)?.page??from});consumed=end;}
   if(consumed){const previous=marks.filter(m=>m.offset<=consumed).at(-1);marks=marks.filter(m=>m.offset>=consumed).map(m=>({offset:m.offset-consumed,page:m.page}));if(previous&&!marks.some(m=>m.offset===0))marks.unshift({offset:0,page:previous.page});text=text.slice(consumed);}
   return out;}
  return {push};}
 const catalog=Object.freeze([{id:'antonio',label:'Antônio · Microsoft'},{id:'francisca',label:'Francisca · Microsoft'},{id:'thalita',label:'Thalita · Microsoft'},{id:'google-br',label:'Google português do Brasil'},{id:'google-pt',label:'Google português de Portugal'}]);
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const lang=v=>String(v.lang||'').replace('_','-').toLowerCase();
 const online=v=>v.localService===false;
 const naturalLocal=v=>v.localService===true&&/natural|neural|premium|enhanced|compact neural/i.test(v.name||'');
 const eligible=v=>(online(v)||naturalLocal(v))&&/^pt(?:-|$)/.test(lang(v))&&!/\b(child|kid|boy|girl|infantil|crianca|menino|menina)\b/i.test(normalize(v.name));
 const dynamicId=v=>(online(v)?'remote:':'natural:')+encodeURIComponent(JSON.stringify([v.voiceURI||'',v.name||'',lang(v)]));
 function chooseVoice(voices,id='francisca'){
   const remote=voices.filter(online);
   if(id==='google-br'||id==='google-pt')return remote.find(v=>lang(v)===(id==='google-br'?'pt-br':'pt-pt')&&/google/i.test(v.name))||null;
   if(id.startsWith('remote:')||id.startsWith('natural:'))return voices.find(v=>eligible(v)&&dynamicId(v)===id)||null;
   if(!['antonio','francisca','thalita'].includes(id))return null;
   const pattern=new RegExp('(?:^|[^a-z])'+id+'(?=$|[^a-z]|(?:multilingual)?neural|online)');
   const matches=remote.filter(v=>lang(v)==='pt-br'&&pattern.test(normalize(v.name))&&/microsoft|^pt-br-/i.test(v.name+' '+(v.voiceURI||'')));
   return matches.find(v=>/online.*natural/i.test(v.name))||matches[0]||null;
 }
 function listVoices(voices){
   const fixed=catalog.map(v=>({...v,voice:chooseVoice(voices,v.id)}));
   const used=new Set(fixed.filter(v=>v.voice).map(v=>dynamicId(v.voice)));
   const extra=[];for(const v of voices){if(!eligible(v)||used.has(dynamicId(v)))continue;
     if(/\b(child|kid|boy|girl|infantil|crianca|menino|menina)\b/i.test(normalize(v.name)))continue;
     used.add(dynamicId(v));extra.push({id:dynamicId(v),label:v.name+(naturalLocal(v)?' · Natural do sistema':''),voice:v});}
   extra.sort((a,b)=>Number(lang(b.voice)==='pt-br')-Number(lang(a.voice)==='pt-br')||a.label.localeCompare(b.label,'pt-BR'));
   return fixed.concat(extra);
 }
 const api={chunk,pages,normalizeSpeech,naturalNumbers,ocrSpeech,flow,chooseVoice,catalog,listVoices,naturalLocal};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NexoReaderBuffer=api;
})(typeof globalThis!=='undefined'?globalThis:this);
