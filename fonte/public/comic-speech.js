/* Portuguese-only comic speech normalization. Does not change the visible page. */
'use strict';
(function(root){
 const dict=typeof module!=='undefined'&&module.exports?require('./pt-lexicon.js'):root.NexoPortugueseLexicon;
 const metadata=s=> (typeof module!=='undefined'&&module.exports?require('./comic-reader.js'):root.NexoComic)?.isMetadata(s)||false;
 const lower=s=>s.toLocaleLowerCase('pt-BR');
 const known=s=>dict.has(lower(s))||/^(?:a|à|á|e|é|o|ó|há|ah|oh|uh|hm|hum|hã|ei|ué|né|tá|tô|pra|pro|ok)$/iu.test(s);
 const one=s=>/^[aàeéoó]$/iu.test(s);
 const letter=s=>/^\p{L}$/u.test(s);
 const simple=s=>/^\p{L}{1,3}$/u.test(s);
 const vowel=s=>/[aeiouáàâãéêíóôõúü]/iu.test(s);
 const normalize=s=>String(s||'').normalize('NFC').replace(/[\u200b-\u200f\ufeff]/gu,'').replace(/\u00ad[ \t]*(?:\r?\n[ \t]*)?/gu,'').replace(/(\p{L})[-\u2010][ \t]*\r?\n[ \t]*(?=\p{L})/gu,'$1').replace(/\s+/gu,' ').trim();
 const foreign=new Set('the you your yours hello goodbye good morning night afternoon love this that these those what where when why how who which with without from have has had are were will would could should please thanks thank yes not can cannot want here there come go stop look just very really my our their they them she he him her it is am be been was and of to in for on at'.split(' '));
 const ptAnchor=new Set('eu você voces vocês nós nos ele ela eles elas meu minha seu sua um uma os as não sim que de do da dos das com para por em está estou estamos é são vai vamos vou tenho tem quero bom bem dia noite obrigado obrigada oi olá'.split(' '));
 function repair(s){
  if(metadata(s))return {text:'',discarded:0,repaired:0};
  let text=normalize(s).replace(/\p{L}*[\p{N}]+[\p{L}\p{N}]*/gu,' '),parts=text.match(/\p{L}+(?:[-’']\p{L}+)*|\p{N}+(?:[,.]\p{N}+)*|[^\p{L}\p{N}\s]+|\s+/gu)||[];
  const tokens=parts.filter(x=>!/^\s+$/u.test(x));let out=[],discarded=0,repaired=0;
  for(let i=0;i<tokens.length;){const w=tokens[i];
   if(/^\p{L}+(?:[-’']\p{L}+)*$/u.test(w)){
    // Rejoin only dictionary-backed sequences with at least one suspicious fragment.
    let best=null,joined='',suspect=false,allKnown=true,singles=0;
    const intact=known(w)&&(w.length>3||ptAnchor.has(lower(w))); 
    for(let j=i;j<Math.min(i+18,tokens.length);j++){
     const t=tokens[j];if(!/^\p{L}+$/u.test(t))break;if(j>i&&!simple(t)&&!simple(tokens[j-1]))break;
     joined+=t;suspect ||= !known(t)||letter(t)&&!one(t);allKnown&&=known(t);singles+=Number(letter(t));
     if(j>i&&(!intact||!letter(tokens[i+1]))&&joined.length>=3&&joined.length<=36&&(suspect||singles>=3)&&(!allKnown||singles>=3)&&known(joined))best={end:j+1,text:joined};
     if(joined.length>36)break;
    }
    if(best){out.push(lower(best.text));i=best.end;repaired++;continue;}
    const plausible=(known(w)&&vowel(w)||w.includes('-')&&w.split('-').every(t=>known(t)&&vowel(t)))&&!/^(?:[bcdfghjklmnpqrstvwxyzç]+|[ivxlcdm]{3,})$/iu.test(w)&&!/(.)\1{3,}/iu.test(w);
    if(plausible&&(!letter(w)||one(w)))out.push(lower(w));else discarded++;
   }else if(/^\p{N}+(?:[,.]\p{N}+)*$/u.test(w)){/* All numerals are suppressed in comics. */discarded++;}
   else if(/^[.!?,;:…—–-]+$/u.test(w))out.push(w);
   else discarded++;
   i++;
  }
  text=out.join(' ').replace(/\s+([.!?,;:…])/gu,'$1').replace(/(?:^|\s)[—–-](?=\s|$)/gu,' ').replace(/\s+/gu,' ').replace(/^[.!?,;:…\s]+/u,'').trim();
  // Do not speak fragments containing no meaningful word, numbers, or only an article.
  if(!/\p{L}{2}/u.test(text)&&!/[àáéó]/iu.test(text))text='';
  if(/^[aàeéoó][.!?…]*$/iu.test(text))text='';
  text=text.replace(/\p{N}+/gu,' ').replace(/(^|[^\p{L}])(?:[bcdfghjklmnpqrstvwxyzç]+)(?=$|[^\p{L}])/giu,'$1').replace(/\s+([.!?,;:…])/gu,'$1').replace(/\s+/gu,' ').trim();if(metadata(text))text='';
  const words=lower(text).match(/\p{L}+/gu)||[],foreignCount=words.filter(w=>foreign.has(w)&&!ptAnchor.has(w)).length,ptCount=words.filter(w=>ptAnchor.has(w)).length;
  if(foreignCount>=1&&foreignCount>=words.length*.5&&ptCount===0){discarded+=words.length;text='';}
  return {text,discarded,repaired};
 }
 function cleanPage(raw){const stats={text:'',discarded:0,repaired:0,skipped:0},out=[];for(const p of String(raw||'').split(/\r?\n[ \t]*\r?\n+/u)){if(!p.trim())continue;const r=repair(p);stats.discarded+=r.discarded;stats.repaired+=r.repaired;if(r.text)out.push(r.text);else stats.skipped++;}stats.text=out.join('\n\n');return stats;}
 // Foreign-language OCR may be translated by the existing translation engine.
 // If a translation is unavailable or returned unchanged, never narrate its source.
 async function prepare(raw,lang,translate){if(lang==='por')return cleanPage(raw);const units=String(raw||'').split(/\r?\n[ \t]*\r?\n+/u).map(normalize).filter(t=>t&&!metadata(t));if(!units.length)return cleanPage('');let result;try{result=await translate(units,lang);}catch(e){result=e.partial||new Map();}const translated=units.map(t=>{const v=result?.get(t);return typeof v==='string'&&lower(v.trim())!==lower(t)?v:'';});const cleaned=cleanPage(translated.filter(Boolean).join('\n\n'));cleaned.skipped+=translated.filter(t=>!t).length;return cleaned;}
 // A verified balloon must never lose a number or a name during speech cleanup.
 function dialogue(text){
  const source=normalize(text);
  if(!source||metadata(source))return {text:'',discarded:1,repaired:0};
  const checked=repair(source);
  if(checked.discarded||!checked.text)return {text:source,discarded:Math.max(1,checked.discarded),repaired:0};
  if(/\p{N}/u.test(source))return {text:source,discarded:0,repaired:0};
  return checked.repaired?checked:{text:source,discarded:0,repaired:0};
 }
 const api={dialogue,repair,cleanPage,prepare};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NexoComicSpeech=api;
})(globalThis);
