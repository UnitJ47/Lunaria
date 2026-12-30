/* Lunária • leitura de livros e perfis de tradução. */
(function(root){
'use strict';
const common=new Set("o a é e que de do da os as um uma ou ao se não em na no eu ele ela".split(" "));
const pageNo=/^\s*(?:(?:p(?:á|a)g(?:ina)?s?|page)\.?\s*)?[-–—·•|()\[\] ]*(?:\d{1,6}(?:\s*(?:\/|de)\s*\d{1,6})?|[IVXLCDM]{1,9})[-–—·•|()\[\] ]*$/iu;
function score(c,t){
 const lex=root.NexoPortugueseLexicon;
 const features=[+"AEIOÉÓÀÁ".includes(c),c.charCodeAt(0),Math.min(t.length,15),t.charCodeAt(0),+common.has(t),+!!lex?.has(t),+!!lex?.has((c+t).toLowerCase()),t.charCodeAt(1)||0,t.charCodeAt(2)||0];
 let tree=root.LunaModelo31?.tree||0;
 while(Array.isArray(tree))tree=tree[features[tree[0]]<=tree[1]?2:3];
 return tree;
}
function portuguese(s){
 return /(?:não|ção|você|então|nós|também|estão|n ão|c ão|e ntão|m as\b|v ocê)/iu.test(s)||(s.match(/\b(?:uma|um|da|dos|das|que|de|para|com|pelo|mas|mais|na|por|isso|como|ele|ela|era|em|foi|ao|seu|sua)\b/giu)||[]).length>=4;
}
function repair(s,pt,stats={fix:0}){
 s=s.normalize('NFC').replace(/[\u200b\uFEFF\u2060]/g,'').replace(/[ﬀ-ﬆ]/g,x=>x.normalize('NFKC')).replace(/[ \t\u00a0]+/g,' ');
 s=s.replace(/(?<![\p{L}\d])(?:\p{Lu} ){3,}\p{Lu}(?![\p{L}\d])|(?<![\p{L}\d])\p{L} (?:\p{Ll} ){2,}\p{Ll}(?![\p{L}\d])/gu,m=>{
   stats.fix++;return m.replaceAll(' ','');
 });
 s=s.replace(/(\p{Ll}{2,})([.!?])(?=\p{Lu})/gu,'$1$2 ');
 if(pt)s=s.replace(/(?<![\p{L}\d_.])([A-ZÀ-ÖØ-Þ]) ([a-zà-öø-ÿ]+)(?![\p{L}\d_])/gu,(m,c,t)=>{
   if("AOÉÀÓÁ".includes(c)||c==='E'&&common.has(t)||c==='I'&&/^(?:am|was|have|think|know|can|would|might|do|will|did|could|want|don't|had|said|to|like|love|see|hope|need)$/.test(t)||score(c,t)<.95)return m;
   stats.fix++;return c+t;
 });
 return s.replace(/\s+([,;:!?])/g,'$1').trim();
}
function quality(s){
 const words=s.match(/\p{L}+/gu)||[],single=words.filter(w=>w.length===1&&/[a-zà-ÿ]/i.test(w)).length;
 const corrupt=(s.match(/[\ufffd\ue000-\uf8ff\x00-\x08]/gu)||[]).length;
 return !s.trim()||corrupt>Math.max(1,s.length*.03)||(words.length>=10&&single>words.length*.55);
}
function order(rows,w){
 if(rows.length<6)return rows;
 const left=rows.filter(r=>r.x1<=w*.505),right=rows.filter(r=>r.x0>=w*.495);
 if(Math.min(left.length,right.length)<3||left.length+right.length<rows.length*.75)return rows;
 const out=[],l=[],r=[];
 const flush=()=>{out.push(...l,...r);l.length=r.length=0};
 for(const row of rows){
  if(row.x1<=w*.505)l.push(row);
  else if(row.x0>=w*.495)r.push(row);
  else{flush();out.push(row)}
 }
 flush();return out;
}
function geometry(pg,js,items){
 const v=pg.getViewport({scale:1}),seen=new Set(),fragments=[];
 let outside=0,duplicate=0;
 for(const it of items){
  if(!it.str?.trim())continue;
  const [a,b,c,d,x,y]=js.Util.transform(v.transform,it.transform);
  const h=Math.max(Math.hypot(c,d),1),x1=x+it.width;
  if(x1<=0||x>=v.width||y<=0||y-h>=v.height||Math.abs(b)>Math.abs(a)*.3){outside++;continue}
  const id=[Math.round(x),Math.round(y),it.str].join('|');
  if(seen.has(id)){duplicate++;continue}seen.add(id);
  fragments.push({text:it.str,x0:x,x1,y,h});
 }
 fragments.sort((a,b)=>a.y-b.y||a.x0-b.x0);
 const rows=[];
 for(let i=0;i<fragments.length;){
  const base=fragments[i],line=[base];i++;
  while(i<fragments.length&&fragments[i].y-base.y<base.h*.29)line.push(fragments[i++]);
  line.sort((a,b)=>a.x0-b.x0);
  let last;
  for(const f of line){
   const dx=last?f.x0-last.x1:Infinity;
   if(last&&dx<1.45*f.h){
    last.text+=(dx>.14*f.h?' ':'')+f.text;
    last.x1=Math.max(last.x1,f.x1);last.h=Math.max(last.h,f.h);
   }else{last={...f};rows.push(last)}
  }
 }
 return {rows:order(rows,v.width),height:v.height,outside,duplicate};
}
function margin(r,h){
 const side=r.y<h*.105?'T':r.y>h*.895?'B':'';
 if(!side||r.text.length>108)return '';
 return side+'|'+Math.round(50*r.y/h)+'|'+r.text.toLowerCase().replace(/\d+/g,'#').replace(/\s+/g,' ').trim();
}
function create(doc,js){
 const cache=new Map(),marks=new Map(),registered=new Set();let revision=0;
 function load(i){
  if(cache.has(i))return cache.get(i);
  if(cache.size>=24)cache.delete(cache.keys().next().value);
  const promise=(async()=>{
   const pg=await doc.getPage(i+1),{items}=await pg.getTextContent(),g=geometry(pg,js,items);
   if(!registered.has(i)){
    registered.add(i);
    for(const key of new Set(g.rows.map(r=>margin(r,g.height)).filter(Boolean))){const n=(marks.get(key)||0)+1;marks.set(key,n);if(n===3)revision++}
   }
   return g;
  })().catch(e=>{cache.delete(i);throw e});
  cache.set(i,promise);return promise;
 }
 async function inspect(i){
  const geometry32=await load(i),{rows,height,outside,duplicate}=geometry32;
  if(geometry32.revision===revision&&geometry32.clean){
   const d=geometry32.clean;return {...d,stats:{...d.stats},removed:d.removed.slice()};
  }
  if(rows.some(r=>{const k=margin(r,height);return k&&!pageNo.test(r.text)&&(marks.get(k)||0)<3})){
   const nearby=[1,2,-1,-2,4,-4].map(d=>d+i).filter(j=>j>=0&&j<doc.numPages&&!registered.has(j));
   await Promise.allSettled(nearby.map(load));
  }
  const raw=rows.map(r=>r.text).join('\n'),pt=portuguese(raw);
  const stats={fix:0,duplicate,outside},removed=[],lines=[];
  let prev;
  for(const r of rows){
   const k=margin(r,height);
   if(k&&(pageNo.test(r.text)||((marks.get(k)||0)>=3&&!/^\s*(cap[ií]tulo|livro|parte|volume)\s+[\dIVX]+\s*$/i.test(r.text)))){
    removed.push(r.text);continue;
   }
   const t=repair(r.text,pt,stats);if(!t)continue;
   if(prev&&(r.y-prev.y>1.65*prev.h||r.y<prev.y||/^\s*[—“]/.test(t)))lines.push('');
   lines.push(t);prev=r;
  }
  const text=lines.join('\n').replace(/(\p{L})[-\u00ad]\n(\p{Ll})/gu,(_,a,b)=>{stats.fix++;return a+b}).trim();
  const result={raw,text,stats,removed,needsOCR:quality(text)&&(!removed.length||!!text||!!outside)};
  if(raw.length<120000){geometry32.revision=revision;geometry32.clean={...result,stats:{...stats},removed:removed.slice()}}
  return result;
 }
 async function chapters(){
  const outline=await doc.getOutline()||[],entries=[];
  async function visit(nodes,depth=0){
   for(const node of nodes){
    try{
     const dest=typeof node.dest==='string'?await doc.getDestination(node.dest):node.dest;
     if(dest?.length){
      const n=Number.isInteger(dest[0])?dest[0]:await doc.getPageIndex(dest[0]);
      if(n>=0&&n<doc.numPages)entries.push({title:node.title,n,depth});
     }
    }catch{}
    if(node.items?.length&&depth<8)await visit(node.items,depth+1);
   }
  }
  await visit(outline);return entries;
 }
 return {inspect,chapters};
}
function paragraphs(lines){
 const groups=[];
 for(const l of lines){
  const group=groups.at(-1),last=group?.at(-1);
  const b=l.bbox,h=b.y1-b.y0,a=last?.bbox;
  if(last&&group.length<9&&/^[\p{Ll}]/u.test(l.text)&&!/[.!?:…]$/u.test(last.text)&&last.text.length>22&&
   Math.abs(a.x0-b.x0)<h*1.6&&b.y0>a.y0+.6*h&&b.y0-a.y0<1.62*h&&Math.abs(a.y1-a.y0-h)<h*.2)
    group.push(l);
  else groups.push([l]);
 }
 return groups.map(group=>{
  if(group.length===1)return group[0];
  const text=group.map(l=>l.text).join('\n').replace(/(\p{L})-\n(\p{Ll})/gu,'$1$2').replace(/\n/g,' ');
  return {text,set(value){
   if(!value||value===text)return;
   const words=value.trim().split(/\s+/),width=group.map(l=>l.bbox.x1-l.bbox.x0);
   let left=width.reduce((a,b)=>a+b),len=value.length,pos=0;
   group.forEach((l,i)=>{
    const start=pos,limit=len*width[i]/Math.max(1,left);
    let used=0;
    while(pos<words.length&&(i===group.length-1||pos===start||(words.length-pos>group.length-i-1&&used+words[pos].length*.5<=limit)))used+=words[pos++].length+1;
    l.set(words.slice(start,pos).join(' ')||' ');left-=width[i];len-=used;
   });
  }};
 });
}
root.LunaLivro31={create,repair,portuguese,quality,geometry,paragraphs,score};
})(globalThis);
