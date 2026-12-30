/* A coleção é um anexo local do editor. Nenhum campo visual entra no save. */
(function(root){
'use strict';
const entries=[
 ['Solana','Princesa do sol','Coroa dourada de flores','Corte'],
 ['Aren','Príncipe das marés','Cabelo azul e manto real','Corte'],
 ['Flora','Elfa do bosque','Tranças ruivas e folhas','Floresta'],
 ['Bento','Capitão do céu','Barba grisalha e dirigível','Viajantes'],
 ['Nival','Raposa das neves','Pelo branco, cachecol e óculos','Familiares'],
 ['Mei','Senhora das flores','Crisântemos dourados no cabelo preto','Corte'],
 ['Elio','Bardo do verão','Cachos brancos e sorriso','Viajantes'],
 ['Amora','Bruxa do crepúsculo','Chapéu de lua e cabelo violeta','Magia'],
 ['Téo','Aprendiz de botânica','Óculos redondos e cabelo loiro','Floresta'],
 ['Zara','Guardiã da enseada','Cabelo curto e gola turquesa','Corte'],
 ['Pingo','Panda-vermelho','Capuz bordado cor de fogo','Familiares'],
 ['Elian','Elfo das estrelas','Cabelo prateado e tiara azul','Magia'],
 ['Dália','Guardiã das histórias','Trança grisalha e rosa vermelha','Floresta'],
 ['Rui','Inventor do vento','Coque ruivo e sardas','Viajantes'],
 ['Celina','Oráculo da lua','Cabelo branco e olhos violetas','Magia'],
 ['Ônix','Gato dos feitiços','Gato preto com chapéu roxo','Familiares'],
 ['Jaci','Músico da aurora','Locs e gola rubi','Corte'],
 ['Yume','Elfa das cerejeiras','Cabelo verde e flores rosas','Floresta'],
 ['Ícaro','Piloto das nuvens','Óculos de aviador e sardas','Viajantes'],
 ['Anika','Rainha das especiarias','Trança preta e joias vermelhas','Corte'],
 ['Lua','Coruja astrônoma','Penas brancas e olhos dourados','Familiares'],
 ['Ravi','Navegador das dunas','Turbante azul e barba escura','Viajantes'],
 ['Marina','Cantora das conchas','Tranças azuis e enfeites do mar','Magia'],
 ['Caio','Duque do eclipse','Mecha branca e casaco preto','Magia']
].map(([name,title,desc,type],id)=>({id,name,title,desc,type,series:id<12?'Aurora':'Eclipse',url:id<12?'/aurora-33.png':'/eclipse-33.png'}));
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const ids=entries.map(t=>t.id);
const valid=n=>Number.isInteger(n)&&n>=0&&n<24;
function hash(text){
 let a=2166136261,b=5381;
 for(let k=0;k<text.length;k++){a=Math.imul(a^text.charCodeAt(k),16777619);b=Math.imul(b,33)^text.charCodeAt(k)}
 return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}
const label=k=>k.replace(/[_-]/g,' ').replace(/^./u,c=>c.toLocaleUpperCase('pt-BR'));
const stat=/^(name|nome|nickname|hp|mp|tp|level|life|strength|stamina|health|energy|speed|xp|exp|agility|affection|love|romance|trust|friendship|bond|affinity|relationship|respect|mood|heart|hearts|amizade|amor|vida|nivel|mana|points|pontos)$/i;
const group=/^(characters?|atores|actors?|personagens|personagem|players?|heroes|hero|companions?|companheiros|npcs?|party|members|herois|cast|elenco)$/i;
const blocked=/^(@.*|__proto__|prototype|constructor|stats|persistent|system|config|flags?|settings|options|game|time|map|quests?|all|items?|weapons?|armors?|max|min|base|current|total)$/i;
function detect(data,ren=false){
 const found=new Map(),seen=new Set();
 function add(id,name,field,v,key,explicit){
  if(!id||blocked.test(id)||!stat.test(field)||(!explicit&&!/^\p{L}/u.test(id)))return;
  if(!['number','string','boolean'].includes(typeof v))return;
  const uid='p-'+hash(id);
  if(!found.has(uid))found.set(uid,{key:uid,name:label(String(name||id)).slice(0,80),refs:new Set(),data:{},explicit});
  const h=found.get(uid);
  h.refs.add(key);h.data['_'+field.toLowerCase()]=v;
  if(/^(name|nome)$/i.test(field)&&typeof v==='string'&&v.trim())h.name=v.slice(0,80);
 }
 function visit(v,path,depth){
  if(!v||typeof v!=='object'||depth>8||seen.has(v))return;
  seen.add(v);
  for(const k of Object.keys(v)){
   if(/^(@|__proto__$|constructor$|prototype$)/.test(k))continue;
   const x=v[k],p=path.concat(k);
   if(x&&typeof x==='object'){visit(x,p,depth+1);continue}
   const parts=ren?k.replace(/^store\./,'').replace(/\[["']?([^"'\]]+)["']?\]/g,'.$1').split('.'):p;
   const f=parts.at(-1).replace(/^_/,''),parent=parts.at(-2),base=parts.at(-3);
   const ref=ren?k:JSON.stringify(p);
   if(parent&&stat.test(f)&&!blocked.test(parent)){
    const explicit=group.test(base)||group.test(parent);
    if(!group.test(parent)||!base||/^(hero|player|character)$/i.test(parent)){
     add(parts.slice(0,-1).join('/'),/^\d+$/.test(parent)?'Personagem '+parent:parent,f,x,ref,explicit);
    }
   }
   if(parent&&/^(love|trust|affection|amizade|bond|friendship|relationships?|affinity|respect|romance)$/i.test(parent)&&!blocked.test(f))
    add(f,f,parent.replace(/relationships$/i,'relationship'),x,ref,true);
   if(parts.length===1||ren){
    let pair=f.match(/^(.+)_([^_]+)$/u);
    if(pair&&stat.test(pair[2]))add(pair[1],pair[1],pair[2],x,ref,/love|trust|affection|friendship|bond|amor|amizade|respect|romance/i.test(pair[2])||group.test(pair[1]));
    else if(pair&&stat.test(pair[1]))add(pair[2],pair[2],pair[1],x,ref,true);
   }
  }
 }
 visit(data,[],0);
 return [...found.values()].filter(h=>h.explicit||h.refs.size>=2&&Object.keys(h.data).some(k=>/^_(name|nome|love|hp|affection|trust|level|friendship|romance|bond|respect|amor|amizade|affinity|health)$/.test(k)));
}
const parse=(o={})=>({art:valid(o?.art)?o.art:-1,lock:o?.lock===true,active:o?.active===true,tag:typeof o?.tag==='string'?o.tag.slice(0,44):'',note:typeof o?.note==='string'?o.note.slice(0,480):'',color:['mint','rose','ice','gold','iris'].includes(o?.color)?o.color:'mint'});
function choose(usage,exclude,candidates=ids,random=Math.random){
 const pool=candidates.filter(n=>valid(n)&&n!==exclude);
 if(!pool.length)return exclude;
 const min=Math.min(...pool.map(i=>usage[i]));
 const best=pool.filter(i=>usage[i]===min);
 return best[Math.floor(random()*best.length)];
}
function allocate(people,saved={},random=Math.random){
 const out=Object.create(null),used=ids.map(()=>0);
 for(const {key} of people){
  const row=out[key]=parse(saved?.[key]);if(valid(row.art))used[row.art]++;
 }
 for(const {key} of people){
  const row=out[key];if(!valid(row.art)){row.art=choose(used,-1,ids,random);used[row.art]++}
 }
 return out;
}
function shuffle(map,keys=Object.keys(map),random=Math.random){
 const used=ids.map(()=>0),todo=new Set(keys.filter(k=>map[k]&&!map[k].lock));
 for(const k of Object.keys(map))if(!todo.has(k))used[map[k].art]++;
 let previous=null;
 for(const k of todo){
   const r=map[k],old=r.art;
   const min=Math.min(...used);let next=choose(used,old,ids,random);
   if(used[next]>min){
    if(previous!==null&&map[previous].art!==old){next=map[previous].art;map[previous].art=old;used[old]++;used[next]--}
    else next=old;
   }
   r.art=next;r.active=true;used[next]++;previous=k;
 }
}
function take(map,key,id){
 const row=map[key];
 if(!valid(id)||!row)return false;
 const holder=Object.keys(map).find(k=>k!==key&&map[k].art===id&&!map[k].lock);
 if(row.art!==id){
  if(holder){map[holder].art=row.art;map[holder].active=true}
  else if(Object.values(map).some(r=>r.art===id&&r.lock))return false;
 }
 row.art=id;row.active=true;return true;
}
function usage(records){
 const counts=ids.map(()=>0);
 for(const r of Object.values(records))counts[r.art]++;
 return counts
}
const API={entries,norm,ids,hash,valid,detect,allocate,parse,choose,usage,take,shuffle};
root.LunaPortraits33=API;
if(typeof module!=='undefined')module.exports=API;
})(globalThis);
