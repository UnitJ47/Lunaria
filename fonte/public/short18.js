'use strict';
// Tiny plain-text jobs can be prepared in a single event-loop turn without
// spinning up a worker per open plan. Larger or structured files stay in workers.
function smallTextPlan(){
 let file,settings,decoded,eligible;
 const core=GuardatextoCore,split=t=>GuardatextoTurbo.splitUtf8(t,420);
 return async d=>{
   if(d.op==='open'){
     file=d.file;settings=d.settings;
     decoded=GuardatextoEncoding.decode(new Uint8Array(await file.arrayBuffer()),'auto');
     if(decoded.text.includes('\0'))throw Error('Conteúdo binário em um arquivo de texto.');
     eligible=core.getPlan(decoded.text,true,settings.mode==='accents'?'auto':settings.lang,settings.tokens);
     return {texts:[...new Set(eligible.candidates.flatMap(split).filter(t=>t.trim()))],fragments:eligible.candidates.length};
   }
   const map=new Map(d.translations);
   function apply(plan,ordered){
     const out=core.reassemble(plan,ordered);
     if(!core.audit(plan,out,true,ordered).ok)throw Error('Falha na conferência das linhas e variáveis.');
     return out;
   }
   let text=apply(eligible,eligible.candidates.map(t=>split(t).map(k=>{
     if(!k.trim()||(!map.has(k)&&d.partial))return k;
     if(!map.has(k))throw Error('Falta um trecho para exportar.');
     return GuardatextoAccents.convert(map.get(k),settings.accent);
   }).join('')));
   if(!d.partial&&settings.accent==='remove'){
     const p=core.getPlan(text,true,'auto',settings.tokens);
     text=apply(p,p.candidates.map(t=>GuardatextoAccents.withoutAccents(t)));
   }
   if(text===decoded.text)return {blob:file};
   try{return {blob:new Blob([GuardatextoEncoding.encode(text,decoded.encoding,decoded.bom)])};}
   catch{return {blob:new Blob([new TextEncoder().encode(text)]),note:'Saída em UTF-8'};}
 };
}
