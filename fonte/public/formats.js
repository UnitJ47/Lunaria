'use strict';
(function(root){
 const extensions=['txt','text','csv','tsv','json','js','mjs','cjs','pak','pak.info','html','htm','rpy','rvdata2','assets','asset','unity','prefab','wolf','dat','mps','rpa','rpyc','srt','vtt','ini','properties','lang','md','log','jsonl','ndjson','ass','ssa'];
 const ext=name=>/\.pak\.info$/i.test(String(name))?'pak.info':String(name).split('.').pop().toLowerCase();
 function plan(source,kind,Core,language,tokens,memo){
  if(['txt','text','log'].includes(kind))return Core.getPlan(source,true,language,tokens,memo);
  const pieces=[];let lineNo=0,block=false,cue=false,continuation=false, section='',textField=-1;
  const push=(text,type='protected')=>pieces.push({text,type,line:lineNo});
  const lines=Core.splitLinesKeepingEol(source);
  for(const line of lines){
   lineNo++;const t=line.text;
   if(kind==='srt'||kind==='vtt'){
    if(!t.trim()){block=false;cue=false;}
    if(t.includes('-->'))cue=true;
    if(/^(?:NOTE|STYLE|REGION)(?:\s|$)/u.test(t))block=true;
    if(block||lines[lineNo]?.text.includes('-->')||/^\s*(?:WEBVTT\b|\d+\s*$|.*-->.*$|X-TIMESTAMP-MAP\b)/u.test(t))push(t);
    else if(!cue)push(t);
    else for(const part of Core.splitProtected(t,true,language,tokens))push(part.text,part.type);
   }else if(kind==='ass'||kind==='ssa'){
    if(/^\s*\[.+\]\s*$/u.test(t)){section=t.trim().toLowerCase();textField=-1;}
    if(section==='[events]'&&/^format\s*:/iu.test(t)){
      const names=t.slice(t.indexOf(':')+1).toLowerCase().trim().split(/\s*,\s*/u);textField=names.at(-1)==='text'?names.length-1:-1;
    }
    if(section==='[events]'&&/^dialogue\s*:/iu.test(t)&&textField>=0){
      let cursor=t.indexOf(':')+1;
      for(let i=0;i<textField&&cursor>=0;i++){const end=t.indexOf(',',cursor);cursor=end<0?-1:end+1;}
      if(cursor<0)push(t);else{push(t.slice(0,cursor));for(const seg of t.slice(cursor).split(/(\\[Nnh])/u)){
        if(/^\\[Nnh]$/u.test(seg))push(seg);
        else for(const part of Core.splitProtected(seg,false,language,tokens))push(part.text,part.type);
      }}
    }else push(t);
   }else if(['ini','properties','lang'].includes(kind)){
    const m=/^(\s*[^#;!\s][^=:]*?[=:][ \t]*)(.*)$/u.exec(t);
    if(continuation||!m||/^\s*[#;!\[]/u.test(t)||/\\$/.test(t)||/^(?:true|false|null|on|off|yes|no)$/iu.test(m?.[2]||''))push(t);
    else{push(m[1]);for(const part of Core.splitProtected(m[2],true,language,tokens))push(part.text,part.type);}
    continuation=/\\$/.test(t);
   }else if(kind==='md'){
    if(/^\s*(?:```|~~~)/u.test(t)){block=!block;push(t);}
    else if(block||/^\s*(?:\[.*\]:|<|\|)/u.test(t))push(t);
    else{const m=/^(\s*(?:#{1,6}\s+|[-*+]\s+|>\s+|\d+\.\s+)?)(.*)$/u.exec(t);push(m[1]);for(const part of Core.splitProtected(m[2],true,language,[...tokens,...(m[2].match(/`[^`]+`|\[[^\]]*\]\([^)]*\)/gu)||[])]))push(part.text,part.type);}
   }
   if(line.eol)pieces.push({type:'protected',text:line.eol,eol:true});
  }
  const candidates=pieces.filter(p=>p.type==='text').map(p=>p.text);
  return {pieces,candidates,stats:{markers:0,commands:0,lines:lineNo,translatableLines:new Set(pieces.filter(p=>p.type==='text').map(p=>p.line)).size,fragments:candidates.length}};
 }
 const api={extensions,ext,accept:extensions.map(x=>'.'+x).join(','),supports:name=>extensions.includes(ext(name)),plan};
 if(typeof module!=='undefined')module.exports=api;if(root)root.NexoFormats=api;
})(typeof window!=='undefined'?window:null);
