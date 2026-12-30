'use strict';
(function(root){
 const fail=m=>{throw Error('PAK Chromium: '+m);};
 const bytes=b=>b instanceof Uint8Array?b:new Uint8Array(b);
 function parse(input){
  const b=bytes(input);if(b.length<9)fail('cabeçalho incompleto');
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength),v=d.getUint32(0,true);
  if(v!==4&&v!==5)fail('formato não suportado (somente DataPack GRIT v4/v5, não Unreal ou Quake)');
  const h=v===4?9:12;if(b.length<h)fail('cabeçalho incompleto');
  const enc=b[v===4?8:4],n=v===4?d.getUint32(4,true):d.getUint16(8,true),a=v===4?0:d.getUint16(10,true);
  if(enc!==1&&enc!==2)fail('pacote binário ou codificação desconhecida; não é um pacote de idioma');
  const table=h+(n+1)*6+a*4;if(n>65535||table>b.length)fail('índice inválido');
  const entries=[],ids=new Set();let prev=-1;
  for(let i=0;i<=n;i++){
   const p=h+i*6,id=d.getUint16(p,true),off=d.getUint32(p+2,true);
   if(off<table||off>b.length||(i&&off<entries[i-1].off))fail('offset inválido');
   if(i===n){if(id!==0||off!==b.length)fail('marcador final inválido');}
   else{if(!id||id<=prev)fail('IDs fora de ordem');ids.add(id);prev=id;}
   entries.push({id,off});
  }
  const aliases=[];let last=0;
  for(let i=0;i<a;i++){
   const p=h+(n+1)*6+i*4,id=d.getUint16(p,true),index=d.getUint16(p+2,true);
   if(id<=last||ids.has(id)||index>=n)fail('alias inválido');ids.add(id);last=id;aliases.push({id,index});
  }
  return {b,v,enc,h,n,a,entries,aliases,ids};
 }
 function info(source){
  const result=new Map();for(const line of source.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/)){
   if(!line.trim())continue;const m=/^([A-Za-z_][A-Za-z0-9_]*),(\d+),(.+)$/u.exec(line);
   if(!m||Number(m[2])<1||Number(m[2])>65535||result.has(Number(m[2])))fail('arquivo .pak.info não reconhecido ou ID repetido');
   result.set(Number(m[2]),m[1]);
  }if(!result.size)fail('índice .pak.info vazio');return result;
 }
 const technicalName=/(?:^IDR_|^PRINT_PREVIEW_MEDIA_|^IDS_(?:PRODUCT_NAME|ACCEPT_LANGUAGES|DEFAULT_ENCODING|SPELLCHECK_DICTIONARY|(?:MINIMUM_)?(?:LOGICAL_)?FONT_SIZE|(?:[A-Z]+_)*FONT_FAMILY(?:_|$)|UI_FONT_SIZE_SCALER|WEB_FONT_SIZE)(?:_|$)|(?:^|_)(?:URL|URI|LOCALE_CODE|LANGUAGE_CODE|CHARSET|MIME_TYPE|FILE_EXTENSION|KEYBOARD_LAYOUT|CSS_CLASS|REGEX|REGEXP)(?:_|$))/u;
 function technical(s){return !/\p{L}/u.test(s)||/^(?:[a-z]{2,3}(?:-[A-Za-z]{2,8})+(?:,[a-z]{2,3}(?:-[A-Za-z]{2,8})?)*|(?:windows|iso|utf|us-ascii)[-\w]+|nwjs|Chromium|Google Chrome|(?:[a-z][a-z0-9+.-]*:\/\/|data:|about:|chrome:).+|[\w.-]+\.(?:js|html|css|png|json|dll|exe)|[A-Z0-9_]+|(?:[\w.-]+[\/\\])+[\w.-]+)$/u.test(s.trim())||/^\s*(?:<!doctype|<html\b|<script\b|<style\b|[\[{]\s*")/iu.test(s);}
 const additional=/\$\d+|\$\$|&&?|#|[{}]|\u0000/gu;
 function ordinary(s,Core,language,tokens,icu=false){
  const result=[];for(const line of Core.splitLinesKeepingEol(s)){
   // Keep GRIT substitutions, accelerators and braces outside the translation engine.
   const special=[...line.text.matchAll(additional)].map(m=>m[0]);
   // Core's tag matcher takes precedence within a tag; split using its protection first.
   const protectedTokens=[...new Set([...tokens,...special.filter(x=>!['&','{','}'].includes(x))])];
   // Handle tags/entities before splitting standalone ampersands or braces.
   for(const p of Core.splitProtected(line.text,false,language,protectedTokens)){
    if(p.type!=='text'){result.push(p);continue;}
    let start=0;for(const m of p.text.matchAll(additional)){
     if(m.index>start)result.push(...Core.splitProtected(p.text.slice(start,m.index),false,language,tokens));
     result.push({type:'protected',text:m[0]});start=m.index+m[0].length;
    }if(start<p.text.length)result.push(...Core.splitProtected(p.text.slice(start),false,language,tokens));
   }if(line.eol)result.push({type:'protected',text:line.eol});
  }return result.map(p=>({...p,icu:icu&&p.type==='text'}));
 }
 // Accept only a complete, flat ICU plural/select message. Complex grammar is left untouched.
 function icuPlan(s,Core,language,tokens){
  const start=/^\s*\{\s*[\w]+\s*,\s*(?:plural|selectordinal|select)\s*,\s*(?:offset:\s*\d+\s*)?/u.exec(s);
  if(!start)return null;
  let i=start[0].length;const pieces=[{type:'protected',text:start[0]}];let other=false;const seen=new Set();
  while(i<s.length){
   const close=/^\s*\}\s*$/u.exec(s.slice(i));if(close)return other?[...pieces,{type:'protected',text:close[0]}]:null;
   const branch=/^\s*(=?[\w-]+)\s*\{/u.exec(s.slice(i));if(!branch||seen.has(branch[1]))return null;
   seen.add(branch[1]);if(branch[1]==='other')other=true;
   pieces.push({type:'protected',text:branch[0]});i+=branch[0].length;
   const end=s.indexOf('}',i);if(end<0)return null;const body=s.slice(i,end);
   if(body.includes('{')||/''|'[{}#]/u.test(body))return null;
   pieces.push(...ordinary(body,Core,language,tokens,true),{type:'protected',text:'}'});i=end+1;
  }return null;
 }
 function build(input,Core,language,tokens=[],metadata=null){
  const pak=parse(input);if(metadata&&(metadata.size!==pak.ids.size||[...pak.ids].some(id=>!metadata.has(id))))fail('o .pak.info não corresponde ao conjunto de IDs deste pacote');
  const names=new Map();if(metadata){for(const id of pak.ids)names.set(id,[metadata.get(id)]);for(const a of pak.aliases)names.get(pak.entries[a.index].id).push(metadata.get(a.id));}
  const dec=new TextDecoder(pak.enc===1?'utf-8':'utf-16le',{fatal:true,ignoreBOM:true}),rows=[],candidates=[];let binary=0,complex=0,skipped=0;
  for(let i=0;i<pak.n;i++){
   const {id,off}=pak.entries[i],raw=pak.b.subarray(off,pak.entries[i+1].off);let s;
   try{if(raw[0]===31&&raw[1]===139)throw Error('gzip');s=dec.decode(raw);if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s))throw Error('binary');}catch{binary++;rows.push({raw});continue;}
   if((names.get(id)||[]).some(n=>technicalName.test(n))||(!metadata&&id>=101&&id<=145)||technical(s)){skipped++;rows.push({raw});continue;}
   let pieces;
   if(/\{\s*\w+\s*,\s*(?:plural|selectordinal|select)\s*,/u.test(s)){pieces=icuPlan(s,Core,language,tokens);if(!pieces){complex++;rows.push({raw});continue;}}
   else pieces=ordinary(s,Core,language,tokens);
   if(pieces.map(p=>p.text).join('')!==s)fail('falha de extração no ID '+id);
   candidates.push(...pieces.filter(p=>p.type==='text').map(p=>p.text));rows.push({raw,s,pieces});
  }
  return {pak,rows,candidates,binary,complex,skipped};
 }
 function encode(s,enc){if(enc===1)return new TextEncoder().encode(s);const b=new Uint8Array(s.length*2),d=new DataView(b.buffer);for(let i=0;i<s.length;i++)d.setUint16(i*2,s.charCodeAt(i),true);return b;}
 function reassemble(plan,map,rejected=null){
  const {pak,rows}=plan;let pos=pak.entries[0].off;const parts=[];
  for(const row of rows){let raw=row.raw;if(row.pieces){const s=row.pieces.map(p=>{
   if(p.type!=='text'||!map.has(p.text))return p.text;let t=map.get(p.text);if(t===p.text)return t;
   if(typeof t!=='string'||/[\x00-\x1f\x7f{}$<>#&]/u.test(t)){if(rejected){rejected.add(p.text);return p.text;}fail('tradução introduziu um caractere de controle ou marcador; trecho: '+p.text.slice(0,70));}
   if(p.icu)t=t.replace(/'/gu,"''");return t;
  }).join('');if(s!==row.s)raw=encode(s,pak.enc);}
  parts.push(raw);pos+=raw.length;if(pos>0xffffffff)fail('saída excede o limite de 4 GB');}
  const out=new Uint8Array(pos);out.set(pak.b.subarray(0,pak.entries[0].off));const d=new DataView(out.buffer);pos=pak.entries[0].off;
  for(let i=0;i<parts.length;i++){d.setUint32(pak.h+i*6+2,pos,true);out.set(parts[i],pos);pos+=parts[i].length;}
  d.setUint32(pak.h+parts.length*6+2,pos,true);
  const check=parse(out);if(check.ids.size!==pak.ids.size||check.aliases.some((x,i)=>x.id!==pak.aliases[i].id||x.index!==pak.aliases[i].index))fail('auditoria do índice falhou');
  return out;
 }
 const api={parse,info,build,reassemble};if(typeof module!=='undefined')module.exports=api;if(root)root.NexoPak=api;
})(typeof window!=='undefined'?window:null);
