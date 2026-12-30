'use strict';
(function(root){
const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
function makeParts(value,core,lang,tokens,extra=[]){
 return core.splitLinesKeepingEol(value).flatMap(({text,eol})=>{
  const masks=[...tokens,...extra,...(text.match(/\{[^{}\r\n]*\}|\[(?:[^\[\]\r\n]|\[[^\]\r\n]*\])+\]|\\[a-z]+(?:\[[^\]\r\n]*\]|<[^>\r\n]*>)?|\\[nrt"'\\]|<<[\s\S]*?>>/giu)||[])];
  return [...core.splitProtected(text,false,lang,masks),...(eol?[{type:'protected',text:eol}]:[])];
 });
}
function builder(source,core,lang,tokens){
 const edits=[],candidates=[];
 function add(start,end,escape,extra=[]){
  if(end<=start)return;
  const raw=source.slice(start,end),parts=makeParts(raw,core,lang,tokens,extra);
  if(!parts.some(x=>x.type==='text'))return;
  edits.push({start,end,parts,escape});candidates.push(...parts.filter(x=>x.type==='text').map(x=>x.text));
 }
 return {source,edits,candidates,add};
}
const htmlEscape=x=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function rpy(source,core,lang,tokens){
 const b=builder(source,core,lang,tokens);
 let offset=0,skipIndent=null;
 for(const {text:line,eol} of core.splitLinesKeepingEol(source)){
  const indent=line.match(/^\s*/)[0].replace(/\t/g,'    ').length, t=line.trim();
  if(skipIndent!==null&&t&&!t.startsWith('#')&&indent<=skipIndent)skipIndent=null;
  if(/^(?:init(?:\s+(?:-?\d+\s+)?python)?|python(?:\s+early)?|screen\s+\w+|style\s+\w+|transform\s+\w+)\b.*:\s*(?:#.*)?$/u.test(t))skipIndent=indent;
  if(skipIndent===null&&!/^(?:#|\$|old\b|label\b|jump\b|call\b|image\b|scene\b|show\b|hide\b|play\b|queue\b|stop\b|define\b|default\b|translate\b|menu\b|if\b|elif\b|else\b|while\b|for\b|return\b|pass\b|voice\b|with\b|text\b|textbutton\b|button\b|add\b|action\b|use\b|timer\b|pause\b|window\b|show_layer\b|extend\b)/u.test(t)){
   const m=/^(\s*(?:(?:new|[a-zA-Z_]\w*(?:\s+@?\w+)*)\s+)?)(["'])((?:\\.|(?!\2)[^\\])*)\2(\s*(?::|\s+with\s+\w+)?\s*(?:#.*)?)$/u.exec(line);
   // Only ordinary single-line dialogue, choice labels and translation `new` values.
   if(m&&!m[3].startsWith(m[2])&&!m[3].endsWith(m[2])){
    const q=m[2],start=offset+m[1].length+1;
    b.add(start,start+m[3].length,x=>x.replace(/\\/g,'\\\\').replaceAll(q,'\\'+q).replace(/\r?\n/g,'\\n').replace(/\[/g,'[[').replace(/\{/g,'{{'));
   }
  }
  offset+=line.length+eol.length;
 }
 return b;
}
function html(source,core,lang,tokens){
 const b=builder(source,core,lang,tokens),twine=/<tw-storydata\b/i.test(source),stack=[];
 // HTML tokenizer: preserve raw markup, attributes, comments and executable blocks.
 const re=/<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/g;
 const blocked=new Set(['script','style','code','pre','textarea','svg','math','template','noscript','head']);
 function passage(raw,start){
  // Unknown nested macros or raw code are intentionally not translated.
  if(/\b(?:javascript:|eval\s*\(|function\s*\(|Story\.get\s*\()/i.test(raw)||/\([\w-]+\s*:[^\r\n]*\([^\r\n]*\)/u.test(raw))return;
  const safeTwine=x=>{if(/[\[\]{}<>$|\\]/u.test(x))throw Error('Tradução introduziu sintaxe Twine; trecho rejeitado.');return htmlEscape(x);};
  // Twine passage source is HTML-entity encoded. Preserve complete macros,
  // expressions, links and tags by default; only explicit link labels are editable.
  const mask=/&lt;&lt;[\s\S]*?&gt;&gt;|&lt;[\s\S]*?&gt;|<<[\s\S]*?>>|\[\[[\s\S]*?\]\]|\([^()\r\n]*(?::|\$)[^()\r\n]*\)|\{[^{}\r\n]*\}|\$[\w.]+|_[A-Za-z]\w*|&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);/giu;
  let cursor=0;
  for(const m of raw.matchAll(mask)){
   if(m.index>cursor)b.add(start+cursor,start+m.index,safeTwine);
   const link=/^\[\[([^\[\]|]+?)(?:\||->)([^\[\]]+)\]\]$/u.exec(m[0]);
   if(link)b.add(start+m.index+2,start+m.index+2+link[1].length,safeTwine);
   cursor=m.index+m[0].length;
  }
  b.add(start+cursor,start+raw.length,safeTwine);
 }
 let at=0,m;
 const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
 function text(end){
  if(end<=at||stack.some(x=>blocked.has(x.name)))return;
  const raw=source.slice(at,end);
  if(twine){const p=stack.find(x=>x.name==='tw-passagedata');if(p&&!p.special)passage(raw,at);}
  else if(stack.some(x=>x.name==='body')||!/<body\b/i.test(source))b.add(at,end,htmlEscape);
 }
 while((m=re.exec(source))){
  const tag=m[0],name=/^<\/?([\w:-]+)/.exec(tag)?.[1]?.toLowerCase();
  // Raw text of script/style may contain apparent tags. Ignore until exact closing tag.
  const rawBlock=stack.at(-1)?.name;
  if(['script','style','textarea'].includes(rawBlock)&&!(name===rawBlock&&tag.startsWith('</')))continue;
  text(m.index);
  if(name){if(tag.startsWith('</')){const i=stack.map(x=>x.name).lastIndexOf(name);if(i>=0)stack.splice(i);}
  else if(!voids.has(name)&&!tag.endsWith('/>'))stack.push({name,special:name==='tw-passagedata'&&(/(?:\bname\s*=\s*["'](?:Story(?:Init|Script|Stylesheet|Data|Settings)|Passage(?:Header|Footer|Ready|Done))["']|\btags\s*=\s*["'][^"']*\b(?:script|stylesheet|widget|Twine\.private)\b)/i.test(tag))});}
  at=re.lastIndex;
 }
 text(source.length);return b;
}
function assemble(plan,mapped){
 let cursor=0,out='';
 for(const e of plan.edits){
  if(e.start<cursor)throw Error('Sobreposição de regiões de tradução.');
  out+=plan.source.slice(cursor,e.start);
  out+=e.parts.map(p=>{if(p.type!=='text')return p.text;const v=mapped.get(p.text);if(typeof v!=='string'||v.includes('\0'))throw Error('Tradução inválida.');return v===p.text?p.text:e.escape(v);}).join('');
  cursor=e.end;
 }
 return out+plan.source.slice(cursor);
}
function inspect(bytes,size,kind){
 if(kind==='wolf'){
  if(bytes.length<64||bytes[0]!==68||bytes[1]!==88)return 'WOLF: cabeçalho DXArchive não reconhecido. Arquivo preservado.';
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),v=d.getUint16(2,true);
  return `WOLF / DXArchive v${v} · ${size.toLocaleString('pt-BR')} bytes · pacote identificado, mas ainda sem reconstrução binária validada. Nenhum dado foi alterado.`;
 }
 if(kind==='rpa')return `Ren’Py ${new TextDecoder().decode(bytes.slice(0,8)).replace(/[^ -~]/g,'')} · arquivo de recursos; tradução direta ainda não implementada.`;
 if(kind==='rpyc')return 'Ren’Py compilado · use o projeto-fonte .rpy autorizado. Não é seguro traduzir bytes de scripts compilados.';
 return 'WOLF: arquivo de dados binário identificado pela extensão; esquema específico ainda não validado. Nenhum dado foi alterado.';
}

// Ruby Marshal 4.8: inert parsing only. Never instantiate classes or execute hooks.
function parseMarshal(bytes){
 const refs=[],syms=[];let pos=0,steps=0;
 function fail(msg){throw Error('Ruby Marshal: '+msg+' (byte '+pos+').');}
 function byte(){if(pos>=bytes.length)fail('fim inesperado');return bytes[pos++];}
 function integer(){let c=byte();if(c>=128)c-=256;if(!c)return 0;if(c>4)return c-5;if(c< -4)return c+5;let n=0,m=1;for(let i=0;i<Math.abs(c);i++){n+=byte()*m;m*=256;}return c<0?n-m:n;}
 function count(){const n=integer();if(n<0||n>1000000||n>bytes.length)fail('contagem inválida');return n;}
 function raw(){const start=pos,n=integer();if(n<0||pos+n>bytes.length)fail('comprimento inválido');const data=bytes.subarray(pos,pos+n);pos+=n;return {start,end:pos,data};}
 function symbol(){const n=read(1);if(n.type!=='sym')fail('símbolo esperado');return n.value;}
 function pairs(depth){const n=count(),v=[];for(let i=0;i<n;i++)v.push([symbol(),read(depth+1)]);return v;}
 function register(n){refs.push(n);return n;}
 function read(depth=0){
  if(depth>300||++steps>4000000)fail('limite estrutural excedido');
  const tag=String.fromCharCode(byte());
  if(tag==='0'||tag==='T'||tag==='F')return {type:'atom',value:tag==='0'?null:tag==='T'};
  if(tag==='i')return {type:'atom',value:integer()};
  if(tag===':'){const n={type:'sym',value:dec.decode(raw().data)};syms.push(n);return n;}
  if(tag===';'){const i=integer();if(!syms[i])fail('referência de símbolo inválida');return syms[i];}
  if(tag==='@'){const i=integer();if(!refs[i])fail('referência de objeto inválida');return refs[i];}
  if(tag==='I'){const n=read(depth+1);n.meta=(n.meta||[]).concat(pairs(depth));return n;}
  if(tag==='"')return register({type:'str',...raw()});
  if(tag==='['){const n=register({type:'array',values:[]}),k=count();for(let i=0;i<k;i++)n.values.push(read(depth+1));return n;}
  if(tag==='{'||tag==='}'){const n=register({type:'hash',values:[]}),k=count();for(let i=0;i<k;i++)n.values.push([read(depth+1),read(depth+1)]);if(tag==='}')n.default=read(depth+1);return n;}
  if(tag==='o'||tag==='S'){const klass=symbol(),n=register({type:'object',klass,fields:[]});n.fields=pairs(depth);return n;}
  if(tag==='u'){const klass=symbol(),n=register({type:'opaque',klass});raw();return n;}
  if(tag==='U'||tag==='d'){const klass=symbol(),n=register({type:'wrapped',klass});n.child=read(depth+1);return n;}
  if(tag==='C'||tag==='e'){symbol();const n=read(depth+1);n.custom=true;return n;}
  if(tag==='f'||tag==='c'||tag==='m'||tag==='M'){const n=register({type:'opaque'});raw();return n;}
  if(tag==='/'){const n=register({type:'opaque'});raw();byte();return n;}
  if(tag==='l'){const n=register({type:'opaque'});byte();const k=count()*2;if(pos+k>bytes.length)fail('bignum truncado');pos+=k;return n;}
  fail('tipo não suportado '+tag);
 }
 if(byte()!==4||byte()!==8)fail('versão não suportada');
 const root=read();if(pos!==bytes.length)fail('dados extras');
 return root;
}
function rubyLength(n){
 if(n===0)return Uint8Array.of(0);
 if(n<=122)return Uint8Array.of(n+5);
 const a=[];while(n){a.push(n%256);n=Math.floor(n/256);}return Uint8Array.of(a.length,...a);
}
function rvdata(bytes,core,lang,tokens){
 const root=parseMarshal(bytes),uses=new Map(),visited=new Set();let steps=0;
 const classes=new Set(['Actor','Class','Skill','Item','Weapon','Armor','Enemy','State','Map','MapInfo','System','System::Terms']);
 const fields=new Set(['@name','@nickname','@description','@message1','@message2','@message3','@message4','@display_name','@game_title','@currency_unit']);
 function walk(n,allow=false,mode=''){
  if(!n||++steps>4000000)throw Error('Ruby Marshal: limite de referências excedido.');
  if(n.type==='str'){const previous=uses.get(n);uses.set(n,(previous!==false)&&allow&&!n.custom);return;}
  // Revisit a shared array in both eligibility modes; do not recurse cyclic objects.
  const key=mode+':'+String(allow);let seen=n._vis||(n._vis=new Set());if(seen.has(key))return;seen.add(key);
  if(n.type==='array'){for(let i=0;i<n.values.length;i++){
   const a=mode.startsWith('cmd:')?mode.slice(4):null;let ok=allow;
   if(a!==null){const c=Number(a);ok=([401,405,102].includes(c)&&i===0)||(c===402&&i===1)||([320,324,325].includes(c)&&i===1);}
   walk(n.values[i],ok);
  }}
  if(n.type==='hash'){for(const [k,v] of n.values){walk(k,false);walk(v,false);}if(n.default)walk(n.default,false);}
  if(n.type==='object'){
   const cls=n.klass.startsWith('RPG::')?n.klass.slice(5):'';
   const code=n.fields.find(([k])=>k==='@code')?.[1]?.value;
   for(const [k,v] of n.fields){
    if(cls==='EventCommand'&&k==='@parameters'&&typeof code==='number')walk(v,false,'cmd:'+code);
    else walk(v,classes.has(cls)&&(fields.has(k)||(cls==='System::Terms'&&['@basic','@params','@etypes','@commands'].includes(k))));
   }
  }
  if(n.child)walk(n.child,false);
  if(n.meta)for(const [,v] of n.meta)walk(v,false);
 }
 walk(root);const edits=[],candidates=[];
 for(const [n,allow] of uses){
  if(!allow)continue;
  // Accept strings explicitly marked UTF-8; never rewrite legacy/binary encodings.
  const utf8=n.meta?.some(([k,v])=>(k==='E'&&v.type==='atom'&&v.value===true)||(k==='encoding'&&v.type==='str'&&new TextDecoder().decode(v.data).toUpperCase()==='UTF-8'));
  if(!utf8)continue;
  let text;try{text=dec.decode(n.data);}catch{continue;}
  if(text.includes('\0'))continue;
  const parts=makeParts(text,core,lang,tokens);
  if(!parts.some(p=>p.type==='text'))continue;
  edits.push({...n,text,parts});candidates.push(...parts.filter(p=>p.type==='text').map(p=>p.text));
 }
 edits.sort((a,b)=>a.start-b.start);
 return {bytes,edits,candidates};
}
function assembleRuby(plan,mapped){
 const output=[];let at=0;
 for(const e of plan.edits){
  const text=e.parts.map(p=>{if(p.type!=='text')return p.text;const v=mapped.get(p.text);if(typeof v!=='string'||v.includes('\0'))throw Error('Tradução inválida.');return v;}).join('');
  if(text===e.text)continue;
  const raw=enc.encode(text);output.push(plan.bytes.subarray(at,e.start),rubyLength(raw.length),raw);at=e.end;
 }
 output.push(plan.bytes.subarray(at));const size=output.reduce((n,x)=>n+x.length,0),result=new Uint8Array(size);let pos=0;
 for(const x of output){result.set(x,pos);pos+=x.length;}
 parseMarshal(result);return result;
}

const api={rpy,html,assemble,inspect,rvdata,assembleRuby,diagnostic:['wolf','dat','mps','rpa','rpyc']};
if(typeof module!=='undefined')module.exports=api;if(root)root.NexoGames=api;
})(typeof window!=='undefined'?window:null);
