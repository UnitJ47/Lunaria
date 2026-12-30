'use strict';
// Parse, never execute, uploaded JavaScript. Only replace whitelisted source spans.
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./vendor/acorn.js'):root.acorn);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.NexoJS=api;
})(typeof window!=='undefined'?window:null,function(acorn){
 const display=/^(?:text|message|caption|label|title|description|tooltip|placeholder|innerText|textContent|ariaLabel|dialogue|dialog|helpText|displayName|buttonText|choiceText|choices|messages|labels|dialogues|errorMessage|successMessage|warningMessage|subtitle|heading|promptText)$/i;
 const sinks=/^(?:drawText|drawTextEx|addText|setText|setMessage|showMessage|showText|showDialog|showDialogue|showNotification|setTitle|setLabel|setTooltip|setPlaceholder|alert|confirm|prompt|notify|toast|fillText|strokeText|addCommand|setChoices|addChoice)$/i;
 const meta=/^(?:plugindesc|text|desc|on|off)$/i;
 const name=n=>n?.type==='Identifier'?n.name:n?.type==='Literal'&&typeof n.value==='string'?n.value:n?.type==='MemberExpression'?name(n.property):'';
 function parse(source){
  let last;for(const sourceType of ['script','module']){const comments=[],tokens=[];try{const tree=acorn.parse(source,{ecmaVersion:'latest',sourceType,allowHashBang:true,onComment:comments,onToken:tokens});return {tree,comments,tokens,sourceType};}catch(e){last=e;}}
  throw Error('JavaScript inválido ou sintaxe não suportada: '+last.message+' (nenhum código foi executado).');
 }
 function walk(n,fn,parent=null,key=''){
  if(!n||typeof n.type!=='string')return;fn(n,parent,key);
  for(const k of Object.keys(n)){const v=n[k];if(Array.isArray(v)){for(const x of v)walk(x,fn,n,k);}else if(v&&typeof v==='object'&&typeof v.type==='string')walk(v,fn,n,k);}
 }
 const human=s=>/\p{L}/u.test(s)&&!/^\s*(?:true|false|null|undefined|NaN|Infinity|use strict|use asm|none|auto|default|on|off|ok|cancel|left|right|up|down|shift|control|tab|pageup|pagedown|escape|enter|space|click|touch|input|button|submit|text|number|string|boolean|object|function|symbol|bigint|module|commonjs|utf-?8|px|rgb|rgba|transparent|black|white|red|green|blue|center)\s*$/i.test(s)&&!/^\s*(?:https?:|data:|file:|[./\\]|#[\da-f]{3,8}\b)/i.test(s)&&!/^\s*[\w.-]+\.(?:\w{1,6})\s*$/u.test(s)&&!/^\s*[\w$]+(?:[_:./-][\w$]+)+\s*$/u.test(s)&&!/^\s*[\w$]*[a-z][A-Z][\w$]*\s*$/u.test(s)&&!/[{};]|=>|<\/?[a-z][^>]*>/i.test(s.replace(/\$\{[^}]*\}|\{\w+\}/g,''));
 function build(source,Core,language='auto',customTokens=[],mode='safe'){
  const parsed=parse(source),{tree,comments}=parsed, edits=[],candidates=[],parents=new Map(),protectedValues=new Set(), identifiers=new Set(), eligible=new Map();
  function block(n){if(n?.type==='ArrayExpression'){for(const x of n.elements)block(x);}if(n?.type==='Literal'&&typeof n.value==='string')protectedValues.add(n.value);if(n?.type==='TemplateLiteral')for(const q of n.quasis)protectedValues.add(q.value.cooked);}
  walk(tree,(n,p,k)=>{parents.set(n,[p,k]);if(n.type==='Identifier'&&n.name.length>1)identifiers.add(n.name);
   if(n.type==='TemplateLiteral'||n.type==='Literal'&&typeof n.value==='string'){
    if((p?.type==='MemberExpression'&&k==='property')||(['Property','MethodDefinition','PropertyDefinition'].includes(p?.type)&&k==='key')||p?.directive||/^(?:Import|Export)/.test(p?.type||'')||['BinaryExpression','SwitchCase'].includes(p?.type)&&p.operator!=='+')block(n);
   }
   if(n.type==='CallExpression'||n.type==='NewExpression'){
    const nm=name(n.callee),obj=name(n.callee?.object);
    const recognized=(sinks.test(nm)&&obj!=='console')||(obj==='console'&&/^(?:log|warn|error|info|debug)$/.test(nm))||(nm==='add'&&obj==='$gameMessage')||(n.type==='NewExpression'&&/^(?:Error|TypeError|RangeError|SyntaxError)$/.test(nm));
    if(recognized){if(obj==='console')for(const arg of n.arguments)eligible.set(arg,true);else if(n.arguments[0])eligible.set(n.arguments[0],true);}
    else if(nm==='setAttribute'&&/^(?:value|title|placeholder|aria-label|alt)$/.test(n.arguments[0]?.value||'')){block(n.arguments[0]);if(n.arguments[1])eligible.set(n.arguments[1],true);}
    else for(const arg of n.arguments)block(arg);
   }
   if(n.type==='Property'&&display.test(name(n.key))&&!n.computed)eligible.set(n.value,true);
   if(n.type==='AssignmentExpression'&&n.operator==='='&&display.test(name(n.left)))eligible.set(n.right,true);
   if(n.type==='VariableDeclarator'&&display.test(name(n.id))&&n.init)eligible.set(n.init,true);
   if(n.type==='JSXElement')throw Error('JSX requer compilação prévia para JavaScript.');
  });
  // Plugin metadata keys are runtime identifiers even when written in Japanese.
  for(const c of comments){if(!c.type.includes('Block'))continue;for(const m of c.value.matchAll(/^\s*\*?\s*@(param|arg|command|value|default|parent|base|orderAfter|orderBefore)\s+([^\r\n]+)\s*$/gm))protectedValues.add(m[2].trim());}
  function add(start,end,kind,quote='',forced=false){
   if(end<=start)return;const original=source.slice(start,end);let raw=original, positions=null;
   if(kind!=='comment'&&/\\(?:u|x)/.test(original)){
    const pieces=[], map=[0];let i=0;
    while(i<original.length){const m=/^\\(?:u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|\r\n|[\s\S])/.exec(original.slice(i));let part=m?m[0]:original[i],shown=part;
     if(m&&/^\\(?:u|x)/.test(part)){const cp=parseInt(part.slice(2).replace(/[{}]/g,''),16);if(Number.isFinite(cp)&&cp<=0x10ffff){const ch=String.fromCodePoint(cp);if(/^[\p{L}\p{M}\p{N} ]$/u.test(ch))shown=ch;}}
     pieces.push(shown);for(let j=1;j<=shown.length;j++)map.push(i+(shown===part?j:Math.floor(part.length*j/shown.length)));i+=part.length;
    }raw=pieces.join('');positions=map;
   }
   if(!forced&&!human(raw))return;
   // Preserve every JS escape exactly, including RPG Maker escapes represented by \\.
   // Also preserve interpolation and all physical line breaks.
   const escapes=kind==='comment'?[]:[...raw.matchAll(/\\(?:u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|\r\n|[\s\S])(?:[A-Za-z]+\[[^\]\r\n]*\])?/gu)].map(m=>m[0]);
   const local=[...customTokens,...escapes];
   // Preserve explicitly referenced code/parameters inside help and description lines.
   if(kind==='comment'&&!forced){
    for(const value of protectedValues)if(typeof value==='string'&&value.length>=3&&(/\s|[^\x00-\x7f]/u.test(value))&&raw.includes(value))local.push(value);
    for(const m of raw.matchAll(/`[^`]*`|\b[A-Za-z_$][\w$]*(?:\.[\w$]+)+\b|\b[A-Za-z_$][\w$]*\([^()\r\n]*\)|\b[A-Z][A-Za-z\d]*[A-Z][\w]*\b|\b[A-Za-z_]\w*\s*=\s*[^\s,;]+/gu))local.push(m[0]);
    for(const m of raw.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu))if((identifiers.has(m[0])||protectedValues.has(m[0]))&&/[_$]|[a-z][A-Z]|^[A-Z]{2,}$/.test(m[0]))local.push(m[0]);
   }
   let at=0;
   for(const line of Core.splitLinesKeepingEol(raw)){
    for(const p of Core.splitProtected(line.text,false,language,local)){
     const to=at+p.text.length;
     if(p.type==='text'&&p.text.trim()&&(!forced?human(p.text):/\p{L}/u.test(p.text))){edits.push({start:start+(positions?positions[at]:at),end:start+(positions?positions[to]:to),text:p.text,kind,quote});candidates.push(p.text);}
     at=to;
    }at+=line.eol.length;
   }
   if(at!==raw.length)throw Error('Falha no mapeamento de texto JavaScript.');
  }
  function stringAllowed(n){return !protectedValues.has(n.value)&&(human(n.value)||/^(?:Cancel|Back|Next|Previous|Continue|Close|Open|Exit|Start|Retry|Yes|No)$/i.test(n.value));}
  function collect(n){if(!n)return;
   if(n.type==='Literal'&&typeof n.value==='string'&&stringAllowed(n))add(n.start+1,n.end-1,'string',source[n.start],true);
   else if(n.type==='TemplateLiteral'&&!protectedValues.has(n.quasis.map(q=>q.value.cooked).join(''))){for(const q of n.quasis)if(q.value.cooked&&human(q.value.cooked)&&!protectedValues.has(q.value.cooked))add(q.start,q.end,'template','`',true);}
   else if(n.type==='BinaryExpression'&&n.operator==='+'){collect(n.left);collect(n.right);}
   else if(n.type==='ConditionalExpression'){collect(n.consequent);collect(n.alternate);}
   else if(n.type==='LogicalExpression'){collect(n.right);}
   else if(n.type==='ArrayExpression'){for(const e of n.elements)collect(e);}
  }
  for(const n of eligible.keys())collect(n);
  // Optional broader mode still excludes identifiers, call arguments of unknown
  // functions, keys, comparisons, modules, directives, and embedded code.
  if(mode==='expanded')walk(tree,(n,p,k)=>{
   const container=(p?.type==='VariableDeclarator'&&k==='init')||(p?.type==='ReturnStatement'&&k==='argument')||(p?.type==='Property'&&k==='value'&&!p.computed)||(p?.type==='AssignmentExpression'&&k==='right'&&p.operator==='=')||p?.type==='ArrayExpression';
   if(container&&n.type==='Literal'&&typeof n.value==='string'&&stringAllowed(n)&&/\s|[^\x00-\x7F]/u.test(n.value))collect(n);
   if(container&&n.type==='TemplateLiteral')collect(n);
  });
  // RPG Maker metadata: only explicitly human-facing tags. Options without
  // @value are also their own keys and must not change. Keep @default intact.
  for(const c of comments){
   if(c.type!=='Block'||!/^\s*(?::(?:[\w-]+)?|~struct~[^:\r\n]+:)/u.test(c.value)){
    if(mode==='expanded'&&!source.startsWith('#!',c.start)&&!/(?:@license|@copyright|copyright|MIT license|public domain|SPDX|eslint|prettier|sourceMappingURL|sourceURL|@ts-|@preserve|@cc_on)/i.test(c.value)){
     let off=c.start+2;for(const {text,eol} of Core.splitLinesKeepingEol(c.value)){const lead=/^[ \t]*\*?[ \t]*/u.exec(text)[0],body=text.slice(lead.length);if(body&&/\s|[^\x00-\x7f]/u.test(body)&&!/^(?:[@#]|[-=*]{2,}|\d{4}[/-]\d|(?:var|let|const|function|return|if|else|for|while|class)\b|https?:|\w+\s*[:=])/iu.test(body)&&!/[{};=<>]|=>/.test(body))add(off+lead.length,off+text.length,'comment','',false);off+=text.length+eol.length;}
    }continue;
   }
   const lines=Core.splitLinesKeepingEol(c.value);let offset=c.start+2,help=false,continuation=false;
   for(let i=0;i<lines.length;i++){
    const {text,eol}=lines[i];const m=/^(\s*\*?\s*)@([\w]+)(?:[ \t]+(.*))?$/u.exec(text);
    if(m){const tag=m[2].toLowerCase();help=tag==='help';continuation=meta.test(tag)||help;let option=false;
     if(tag==='option'){for(let j=i+1;j<lines.length;j++){const t=/^\s*\*?\s*@(\w+)/u.exec(lines[j].text);if(t){option=t[1].toLowerCase()==='value';break;}if(lines[j].text.trim().replace(/^\*\s*/,''))break;}}
     if((meta.test(tag)||option||help)&&m[3])add(offset+text.length-m[3].length,offset+text.length,'comment','',option||/^(?:text|on|off)$/.test(tag));
    }else if(i>0&&(help||continuation)){
     const lead=/^[ \t]*\*?[ \t]*/u.exec(text)[0],body=text.slice(lead.length);
     if(body&&!/^(?:[-=*_]{2,}|[\w$]+\s*[:=]|\w+\s+\w+\s+\w+\s*\/\s*\w+|[◆◇]|https?:|\[version|\/\/|\/\*|<)/iu.test(body)&&!/[{};=]|=>/.test(body))add(offset+lead.length,offset+text.length,'comment','',false);
    }
    offset+=text.length+eol.length;
   }
  }
  edits.sort((a,b)=>a.start-b.start||a.end-b.end);const unique=edits.filter((e,i)=>i===0||e.start!==edits[i-1].start||e.end!==edits[i-1].end);for(let i=1;i<unique.length;i++)if(unique[i].start<unique[i-1].end)throw Error('Trechos JavaScript sobrepostos.');
  return {source,edits:unique,candidates:unique.map(e=>e.text),sourceType:parsed.sourceType,signature:JSON.stringify(signature(parsed))};
 }
 function escapeText(v,quote){return v.replace(/\\/g,'\\\\').replace(/\r/g,'\\r').replace(/\n/g,'\\n').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029').replace(/\u0000/g,'\\x00').split(quote).join('\\'+quote).replace(quote==='`'?/\$\{/g:/(?!)/g,'\\${');}
 function signature(parsed){return parsed.tokens.map(t=>{const label=t.type.label;return [label, ['string','template','invalidTemplate'].includes(label)?null:typeof t.value==='bigint'?String(t.value):t.value instanceof RegExp?String(t.value):t.value];});}
 function reassemble(plan,mapped){
  const output=[];let cursor=0;
  for(const e of plan.edits){const v=mapped.get(e.text);if(typeof v!=='string')throw Error('Tradução JavaScript incompleta.');if(v===e.text)continue;
   let safe;if(e.kind==='comment'){safe=v.replace(/[\r\n\u2028\u2029]+/g,' ').replace(/\*\//g,'* /').replace(/\u0000/g,'');if(/^[\s]*@/.test(safe))safe=safe.replace('@','＠');}else safe=escapeText(v,e.quote);
   output.push(plan.source.slice(cursor,e.start),safe);cursor=e.end;
  }
  output.push(plan.source.slice(cursor));const result=output.join('');
  // Token equality except literal text; syntax errors or accidental code edits
  // are blocked before the original filename can be exported.
  if(result!==plan.source&&plan.signature!==JSON.stringify(signature(parse(result))))throw Error('A validação JavaScript detectou alteração de código; exportação bloqueada.');
  return result;
 }
 return {build,reassemble,parse};
});
