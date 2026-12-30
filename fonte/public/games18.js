'use strict';
// Readers operate on a separate copy. A structural mismatch stops export.
const MosaicoGames18=(()=>{
 const utf=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 const align=(n,k=4)=>Math.ceil(n/k)*k;
 const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 function check(ok,m='Estrutura incompatível ou incompleta. Original preservado.'){if(!ok)throw Error(m)}
 function join(parts){
   const n=parts.reduce((n,b)=>n+b.length,0);check(n<=512*1024*1024,'Saída maior que 512 MiB.');
   const out=new Uint8Array(n);let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out;
 }
 function len32(n){const a=new Uint8Array(4);dv(a).setUint32(0,n,true);return a}
 function cursor(bytes,start=0,limit=bytes.length){
   const view=dv(bytes);
   return {p:start,skip(n){const i=this.p;check(Number.isSafeInteger(n)&&n>=0&&i+n<=limit);this.p+=n;return i},
    u8(){return bytes[this.skip(1)]},u32(){return view.getUint32(this.skip(4),true)},
    count(max=1000000){const n=this.u32();check(n<=max);return n},
    u64(){const n=Number(view.getBigUint64(this.skip(8),true));check(Number.isSafeInteger(n));return n},
    expect(...ns){for(const n of ns)check(this.u8()===n)},
    many(fn,max){const n=this.count(max);for(let i=0;i<n;i++)fn(i)}
   };
 }
 function field(value,s){
   const parts=[];
   for(const {text,eol} of GuardatextoCore.splitLinesKeepingEol(value)){
     const custom=text.match(/\\[a-zA-Z]+(?:\[(?:[^\[\]]|\[[^\]]*\])*\]|<[^>]*>)?|\\[!><.$|^\\]|\{[^{}\r\n]*\}/g)||[];
     parts.push(...GuardatextoCore.splitProtected(text,true,s.lang,[...(s.tokens||[]),...custom]));
     if(eol)parts.push({text:eol,type:'protected'});
   }
   return {candidates:parts.filter(p=>p.type==='text').map(p=>p.text),render(map){
     return parts.map(p=>{
       if(p.type!=='text')return p.text;
       const v=map.get(p.text);
       check(typeof v==='string'&&v.trim()&&!/[\0\r\n]/u.test(v)&&
         JSON.stringify(GuardatextoCore.protectedCodes(v))===JSON.stringify(GuardatextoCore.protectedCodes(p.text)),
         'Um texto de jogo alterou uma variável ou um comando.');
       return v;
     }).join('');
   }};
 }
 function replace(src,edits,map){
   let pos=0;const out=[];
   for(const e of edits){
     const data=e.render(map);if(data===null)continue;
     check(e.a>=pos&&e.b<=src.length);out.push(src.slice(pos,e.a),data);pos=e.b;
   }
   if(!pos)return src;
   out.push(src.slice(pos));return typeof src==='string'?out.join(''):join(out);
 }
 // Wolf RPG Editor. Version marker 0x55 indicates Unicode. For legacy
 // Shift-JIS, untouched characters retain their original byte sequences.
 function wolfFile(raw,kind,s){
   const r=cursor(raw),edits=[],candidates=[],legacy=new TextDecoder('shift_jis',{fatal:true});
   let unicode,events=0,commands=0,limit=0;
   function str(translate=false){
     const a=r.p,len=r.count(8*1024*1024);check(len>0);const pos=r.skip(len);
     check(raw[r.p-1]===0);if(!translate||len===1)return;
     const original=raw.subarray(pos,r.p-1);check(!original.includes(0));
     const v=(unicode?decoder:legacy).decode(original),part=field(v,s);if(!part.candidates.length)return;
     candidates.push(...part.candidates);
     edits.push({a,b:r.p,render(map){
       const t=part.render(map);if(v===t)return null;
       let bytes;
       if(unicode)bytes=utf.encode(t);
       else{
         const table=new Map();let at=0;
         for(const c of v){
           const x=original[at],size=x>=129&&x<=159||x>=224&&x<=252?2:1;
           table.set(c,original.subarray(at,at+size));at+=size;
         }
         const translit={'…':'...','“':'"','”':'"','’':"'",'‘':"'",'–':'-','—':'-','º':'o','ª':'a',' ':' '};
         const pieces=[];
         for(const c of t){
           if(table.has(c)){pieces.push(table.get(c));continue}
           const clean=translit[c]||c.normalize('NFD').replace(/\p{M}/gu,'');
           check(/^[\x01-\x7f]+$/.test(clean),'WOLF antigo. O texto contém caracteres incompatíveis com Shift-JIS.');
           pieces.push(utf.encode(clean));
         }
         bytes=join(pieces);
       }
       return join([len32(bytes.length+1),bytes,Uint8Array.of(0)]);
     }});
   }
   function route(){
     r.many(()=>{r.skip(1);r.skip(4*r.u8());r.expect(1,0)},100000);
   }
   function codeList(){
     r.many(()=>{
       check(++limit<=1800000);
       const args=r.u8();check(args>=1);
       const op=r.u32();check(op<=1000000);
       r.skip((args-1)*4);r.u8();const n=r.u8();
       for(let i=0;i<n;i++)str((op===101&&i===0)||op===102);
       const flag=r.u8();check(flag===0||flag===1);
       if(flag){r.skip(5);route()}
       commands++;
     });
   }
   if(kind==='mps'){
     r.expect(0,0,0,0,0,0,0,0,0,0,87,79,76,70,77,0);
     const marker=r.u8();check(marker===0||marker===85);unicode=marker===85;
     r.expect(0,0,0,100,0,0,0);check([101,102].includes(r.u8()),'Versão de mapa WOLF não suportada.');
     str();r.skip(4);const width=r.count(20000),height=r.count(20000);events=r.count(200000);check(width&&height);
     if(r.u32()!==0xffffffff)r.skip(width*height*12-4);
     for(let i=0;i<events;i++){
       r.expect(111,57,48,0,0);r.skip(4);str();r.skip(8);const pages=r.count(10000);r.expect(0,0,0,0);
       for(let page=0;page<pages;page++){
         r.expect(121);r.skip(4);str();r.skip(41);
         // Movement metadata varies between versions. Resolve only an
         // unambiguous route followed by a complete page and its trailer.
         const start=r.p,a=edits.length,b=candidates.length,c=commands;
         let ok=false;
         for(const size of [6,5,4,7,8,9,10,11,12,3,2,1,0]){
           try{
             r.p=start;r.skip(size);route();codeList();r.expect(3,0,0,0);r.skip(3);r.expect(122);
             check(raw[r.p]===(page+1===pages?112:121));ok=true;break;
           }catch{edits.length=a;candidates.length=b;commands=c;}
         }
         check(ok,'Página WOLF incompatível. O mapa foi preservado.');
       }
       r.expect(112);
     }
     r.expect(102);
   }else{
     r.expect(0,87,0,0,79,76);const marker=r.u8();check([0,85].includes(marker));unicode=marker===85;
     r.expect(70,67,0);r.u8();events=r.count(100000);
     const strings=()=>r.many(()=>str(),10000),numbers=()=>r.skip(r.count()*4);
     for(let i=0;i<events;i++){
       r.expect(142);r.skip(15);str();codeList();str();str();r.expect(143);
       strings();r.skip(r.count(4096));r.many(strings,4096);r.many(numbers,4096);numbers();
       r.expect(144);r.skip(4);for(let n=0;n<100;n++)str();
       r.expect(145);str();const end=r.u8();check(end===145||end===146);
       if(end===146){str();r.skip(4);r.expect(146)}
     }
     check([143,144,145].includes(r.u8()));
   }
   check(r.p===raw.length);
   return {commands,events,candidates,note:'WOLF RPG · '+events+(events===1?' evento · ':' eventos · ')+edits.length+' mensagens e opções · '+(unicode?'UTF-8':'Shift-JIS • português sem acentos'),
     render(map){
       const out=replace(raw,edits,map);
       if(out!==raw){const test=wolfFile(out,kind,s);check(test.events===events&&test.commands===commands)}
       return out;
     }};
 }
 // Plain DXA LZ stream. Keep unrelated stored bytes intact.
 function unpackDX(bytes,size){
   const r=cursor(bytes);
   check(size<=67108864&&r.u32()===size&&r.u32()===bytes.length,'Bloco DXA inválido ou acima de 64 MiB.');
   const key=r.u8(),out=new Uint8Array(size);
   let pos=0;
   while(r.p<bytes.length){
     check(pos<size);
     const c=r.u8();
     if(c!==key){out[pos++]=c;continue}
     let flags=r.u8();
     if(flags===key){out[pos++]=key;continue}
     if(flags>key)flags--;
     const count=4+(flags>>3)+((flags&4)?r.u8()*32:0);
     const width=1+(flags&3);check(width<=3);
     let distance=1;
     for(let i=0;i<width;i++)distance+=r.u8()<<(8*i);
     check(distance<=pos&&pos+count<=size);
     for(let i=0;i<count;i++){out[pos]=out[pos-distance];pos++}
   }
   check(pos===size);return out;
 }
 function archive(raw,s){
   const view=dv(raw);
   const q=p=>{const x=Number(view.getBigUint64(p,true));check(Number.isSafeInteger(x));return x};
   const msg='Use mapas .mps e CommonEvent.dat extraídos ou um DXArchive v8 com índice aberto, sem criptografia ou Huffman.';
   check(raw.length>=64&&view.getUint32(0,true)===0x85844&&(view.getUint32(44,true)&3)===3,msg);
   const start=q(8),table=q(16),files=q(24),dirs=q(32);
   check(start>=64&&table>=start&&table+view.getUint32(4,true)===raw.length&&files<dirs&&
     (dirs-files)%72===0&&table+dirs<=raw.length,msg);
   let skipped=0,expanded=0,packed=0;const candidates=[],edits=[];
   const unset=0xffffffffffffffffn;
   for(let h=files;h<dirs;h+=72){
     const p=table+h;if(view.getUint32(p+8,true)&16)continue;
     if(view.getBigUint64(p+64,true)!==unset){skipped++;continue}
     const compressed=view.getBigUint64(p+56,true)!==unset;
     const a=start+q(p+40),size=q(p+48),b=a+(compressed?q(p+56):size);
     check(a>=start&&b<=table);
     if(size<20)continue;
     let block=raw.subarray(a,b);
     if(compressed){
       if(size>67108864||expanded+size>268435456){skipped++;continue}
       expanded+=size;
       try{block=unpackDX(block,size)}catch{skipped++;continue}
     }
     const kind=same(block.subarray(10,16),[87,79,76,70,77,0])?'mps':
       same(block.subarray(0,6),[0,87,0,0,79,76])&&same(block.subarray(7,10),[70,67,0])?'dat':null;
     if(!kind)continue;
     let part;
     try{part=wolfFile(block,kind,s)}catch{skipped++;continue}
     if(compressed&&part.candidates.length)packed++;
     if(part.candidates.length){for(const t of part.candidates)candidates.push(t);edits.push({h,part,block})}
   }
   check(edits.length,'Pacote WOLF sem eventos elegíveis. '+msg);
   return {candidates,note:'DXArchive v8 · '+(skipped?skipped+' entradas incompatíveis preservadas sem tradução · ':'')+edits.length+(edits.length===1?' arquivo WOLF de texto':' arquivos WOLF de texto'),render(map){
     // Append replacements before the index, leaving all unrelated offsets unchanged.
     const index=raw.slice(table),parts=[raw.subarray(0,table)];let next=table;
     for(const {part,h,block} of edits){
       const bytes=part.render(map);if(same(block,bytes))continue;
       const pad=align(next)-next;next+=pad;parts.push(new Uint8Array(pad),bytes);
       dv(index).setBigUint64(h+40,BigInt(next-start),true);dv(index).setBigUint64(h+48,BigInt(bytes.length),true);dv(index).setBigUint64(h+56,unset,true);next+=bytes.length;
     }
     if(next===table)return raw;
     parts.push(new Uint8Array(align(next)-next),index);
     const out=join(parts);dv(out).setBigUint64(16,BigInt(align(next)),true);archive(out,s);return out;
   }};
 }
 function yaml(src,s){
   check(/^(?:\uFEFF)?%YAML 1\.[12]/.test(src)&&/^--- !u!\d+/m.test(src),'Selecione um arquivo Unity YAML em texto ou um .assets compatível.');
   const candidates=[],edits=[];
   for(const m of src.matchAll(/^([ \t]*(?:- )?(?:m_Text|m_text|m_Localized|m_LocalizedString|m_DisplayName|m_Description|m_Dialogue|m_Message|dialogue|message|description|displayName|subtitle|text):[ \t]+)([^\r\n]+)/gm)){
     const token=m[2].trim();if(!token||/^[|>&*!%#\[\]{},@'"]/.test(token)&&!/^("(?:\\.|[^"\\])*"|'(?:''|[^'])*')$/u.test(token)||/^(?:true|false|null|~|[+-]?[\d.]+)$/i.test(token))continue;
     let val=token;
     if(token.startsWith('"')){try{val=JSON.parse(token)}catch{continue}}
     else if(token.startsWith("'"))val=token.slice(1,-1).replaceAll("''","'");
     else if(/\s#|:\s/.test(token))continue;
     const part=field(val,s);if(!part.candidates.length)continue;
     const a=m.index+m[1].length;candidates.push(...part.candidates);
     edits.push({a,b:a+token.length,render(map){
       const t=part.render(map);return t===val?null:JSON.stringify(t);
     }});
   }
   return {candidates,note:'Unity YAML · '+edits.length+(edits.length===1?' campo de texto':' campos de texto'),render:map=>replace(src,edits,map)};
 }
 // Unity Localization. Only fill empty cells in the selected target locale.
 function localeCSV(src,s){
   const header=src.split(/\r\n|\n|\r/,1)[0];
   if(!/^"?key"?[,;\t]"?id"?[,;\t]/i.test(header))return;
   const sep=header.match(/[,;\t]/)[0],rows=[],candidates=[],edits=[];
   MosaicoTables.scan(src,sep,(a,b,row,col,quoted)=>{
     const v=quoted?src.slice(a+1,b-1).replaceAll('""','"'):src.slice(a,b);
     (rows[row-1]||=[]).push({a,b,v});
   });
   for(const row of rows)if(src[row.at(-1).b]===sep&&[undefined,'\r','\n'].includes(src[row.at(-1).b+1]))row.push({a:row.at(-1).b+1,b:row.at(-1).b+1,v:''});
   const tags=rows[0].map(({v})=>(v.match(/\(([a-z]{2,3}(?:-[a-z0-9]+)*)\)\s*$/i)?.[1]||'').toLowerCase());
   if(!tags.some(Boolean))return;
   const reverse=s.target==='en';
   let dest=tags.indexOf(reverse?'en':'pt-br');
   if(dest===-1)dest=reverse?tags.findIndex(t=>t.startsWith('en-')):tags.indexOf('pt');
   const code=s.lang==='auto'||!s.lang?'en':s.lang.toLowerCase();
   let from=tags.findIndex(t=>t===code||t.startsWith(code+'-'));
   if(from<0&&s.lang==='auto')from=tags.findIndex(t=>t&&!t.startsWith('pt'));
   check(from>=2&&from!==dest,'Escolha o idioma de origem presente na tabela Unity.');
   let kept=0;
   for(let i=0;i<rows.length;i++){
     const row=rows[i];if(row.length===1&&!row[0].v)continue;
     check(row.length===tags.length,'Tabela Unity com coluna ausente na linha '+(i+1));
     const target=row[dest]||{a:row.at(-1).b,b:row.at(-1).b,v:''};
     if(target.v.trim()){if(i)kept++;continue}
     const v=row[from].v;
     const f=i&&v.trim()&&!/^\s*[=+@-]/.test(v)?field(v,s):null;
     if(f)candidates.push(...f.candidates);
     edits.push({...target,render(map){
       const t=!i?(reverse?'English (en)':'Portuguese (Brazil) (pt-BR)'):f?f.render(map):'';
       check(!/^\s*[=+@-]/.test(t),'Uma tradução criaria uma fórmula na tabela Unity.');
       return (dest===-1?sep:'')+'"'+t.replaceAll('"','""')+'"';
     }});
   }
   return {candidates,note:'Unity Localization · '+(reverse?'inglês':'português')+' · '+kept+(kept===1?' entrada existente mantida':' entradas existentes mantidas'),render:map=>replace(src,edits,map)};
 }
 function textAsset(value,name,s){
   const head=value.trimStart(),bom=value.startsWith('\uFEFF')?'\uFEFF':'';
   if(bom)value=value.slice(1);
   if(!head||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))return;
   if(/^[\[{]/.test(head)){
     const p=GuardatextoJSON.makePlan(value,GuardatextoCore,GuardatextoTurbo,420,s.lang,s.tokens||[]);
     return {candidates:p.candidates,render(map){
       const t=GuardatextoJSON.reassemble(p,map);check(GuardatextoJSON.audit(p,t).ok);return bom+t;
     }};
   }
   const csv=localeCSV(value,s);
   if(csv)return {candidates:csv.candidates,render:map=>bom+csv.render(map)};
   if(!/(?:dialog|message|speech|talk|story|subtitle|conversation|chapter|tutorial|narrat|^text|^strings|^lines|\.txt$)/i.test(name)||
     /^(?:[<%#@{\[]|(?:function|using|class|import)\b)|[=;{}][ \t]*$|^.+[,;\t].+[,;\t]/m.test(value))return;
   const f=field(value,s);return {candidates:f.candidates,render:map=>bom+f.render(map)};
 }
 function serialized(raw,s){
   const msg='Unity · use .assets v17 a v22 com TextAsset ou os textos exportados. Bundles, DLL e executáveis ficam intactos.';
   check(raw.length>=48,msg);
   const view=dv(raw),v=view.getUint32(8),big=v===22;
   check(v>=17&&v<=22&&raw[16]===0,msg);
   const header=big?48:20,offset=big?Number(view.getBigUint64(32)):view.getUint32(12),
     size=big?Number(view.getBigUint64(24)):view.getUint32(4),
     meta=header+view.getUint32(big?20:0);
   check(size===raw.length&&meta<=offset&&offset<=size,msg);
   const r=cursor(raw,header,meta),classes=[],objects=[],candidates=[];
   while(r.u8()!==0)check(r.p-header<200);
   const platform=r.u32();check(platform!==0xfffffffe,msg);
   const tree=r.u8();check(tree<=1);
   r.many(()=>{
     const id=r.u32();classes.push(id);r.skip(3);if(id===114)r.skip(16);
     r.skip(16);
     if(tree){
       const nodes=r.count(),pool=r.count(16777216);
       r.skip(nodes*(v>=19?32:24)+pool);
       if(v>=21)r.skip(4*r.count());
     }
   },65536);
   r.many(()=>{
     r.skip(align(r.p)-r.p);r.skip(8);
     const loc=r.p,base=big?r.u64():r.u32(),len=r.u32(),type=r.u32();
     check(type<classes.length&&base+len<=size-offset);
     const a=offset+base,b=a+len;
     objects.push({loc,a,b,type:classes[type]});
   });
   let last=offset,found=0,skipped=0;
   objects.sort((a,b)=>a.a-b.a);
   for(const o of objects){
     const {a,b}=o;check(a>=last);last=b;
     if(o.type!==49)continue;
     try{
       const t=cursor(raw,a,b),length=t.count(65536),nameAt=t.skip(length);
       const name=decoder.decode(raw.subarray(nameAt,nameAt+length));
       t.skip(align(t.p)-t.p);o.pos=t.p;
       const n=t.count(32<<20),p=t.skip(n);check(t.p===b||align(t.p)===b);
       const val=decoder.decode(raw.subarray(p,p+n));
       const part=textAsset(val,name,s);
       if(part?.candidates.length){
         found++;for(const text of part.candidates)candidates.push(text);
         o.render=map=>{
           const text=part.render(map);if(val===text)return null;
           const bytes=utf.encode(text);
           return join([raw.subarray(a,o.pos),len32(bytes.length),bytes,new Uint8Array(align(bytes.length)-bytes.length)]);
         };
       }else skipped++;
     }catch{skipped++}
   }
   return {candidates,objects,note:'Unity v'+v+' · '+found+' TextAsset com texto · '+skipped+' mantidos',render(map){
     // Keep original data blocks and external offsets. Relocate only changed
     // objects to aligned storage at the end and point their records there.
     const front=raw.slice(0,offset),h=dv(front),parts=[front,raw.subarray(offset)];
     let next=size;
     for(const o of objects){
       const b=o.render?.(map);if(!b)continue;
       const pad=align(next,8)-next;parts.push(new Uint8Array(pad),b);next+=pad;
       if(big)h.setBigUint64(o.loc,BigInt(next-offset),true);else h.setUint32(o.loc,next-offset,true);
       h.setUint32(o.loc+(big?8:4),b.length,true);next+=b.length;
     }
     if(next===size)return raw;
     if(big)h.setBigUint64(24,BigInt(next));else h.setUint32(4,next);
     const out=join(parts);const verify=serialized(out,s);
     check(verify.objects.length===objects.length);return out;
   }};
 }
 const kinds=['assets','prefab','unity','asset','mps','dat','wolf'];
 function build(raw,kind,s){
   let plan;
   if(kind==='assets')plan=serialized(raw,s);
   else if(['prefab','unity','asset'].includes(kind)){
     const p=yaml(decoder.decode(raw),s);plan={...p,render:m=>utf.encode(p.render(m))};
   }else if(kind==='wolf'){
     if(same(raw.subarray(10,16),[87,79,76,70,77,0]))plan=wolfFile(raw,'mps',s);
     else if(same(raw.subarray(0,6),[0,87,0,0,79,76]))plan=wolfFile(raw,'dat',s);
     else plan=archive(raw,s);
   }
   else{
     if(kind==='dat')check(raw[0]===0&&raw[1]===87&&raw[7]===70&&raw[8]===67,'WOLF · selecione CommonEvent.dat sem criptografia. Outros DAT não são alterados.');
     plan=wolfFile(raw,kind,s);
   }
   check(plan.candidates.length,plan.note+' · nenhum texto elegível. Confira o idioma de origem.');
   return plan;
 }
 return {kinds,build,localeCSV};
})();
