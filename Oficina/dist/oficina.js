'use strict';
(()=>{
 const $=id=>document.getElementById('of-'+id);
 let file,rows=[],changes=new Map(),original,encoded,offset=0;
 function status(s){$('status').textContent=s}
 function busy(v){for(const e of ['file','export','reset'])$(e).disabled=v;$('grid').inert=v;$('tools').inert=v}
 async function backend(){
  const response=await fetch('/oficina',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({file:encoded,changes:Object.fromEntries(changes)})});
  if(!response.ok)throw Error('Abra o app pelo OFICINA.cmd para utilizar os formatos adicionais.');
  const result=await response.json();if(result.error)throw Error(result.error);return result
 }
 function count(){$('count').textContent=changes.size+' alterações';$('export').disabled=!changes.size}
 let visible=[],undo=null;
 function render(){
  const q=$('search').value.toLowerCase();
  const match=new RegExp($("group").value,"i");const list=visible=rows.map((v,i)=>i).filter(i=>match.test(rows[i][0])&&(!$('changed').checked||changes.has(i))&&(!q||rows[i].slice(0,2).join(' ').toLowerCase().includes(q)));
  if(offset>=list.length)offset=0;
  $('grid').replaceChildren();
  for(const i of list.slice(offset,offset+40)){
   const [key,old]=rows[i],label=document.createElement('label'),name=document.createElement('span'),input=document.createElement('textarea');
   name.textContent=key;input.rows=1;input.value=changes.get(i)??old;input.title='Original · '+old;
   function mark(){label.classList.toggle('edited',changes.has(i))}
   input.oninput=()=>{undo=null;if(input.value===old)changes.delete(i);else changes.set(i,input.value);mark();count()};
   const before=document.createElement('small');before.textContent='Original · '+old.slice(0,100);name.append(before);
   const reset=document.createElement('button');reset.textContent='Restaurar';reset.onclick=()=>{changes.delete(i);render()};
   mark();label.append(name,input,reset);$('grid').append(label)
  }
  $('prev').disabled=!offset;$('next').disabled=offset+40>=list.length;
  $('page').textContent=list.length?(offset+1)+'–'+Math.min(offset+40,list.length)+' de '+list.length:'Nenhum campo';
  count()
 }
 $('prev').onclick=()=>{offset-=40;render()};$('next').onclick=()=>{offset+=40;render()};
 $('group').onchange=$('search').oninput=$('changed').onchange=()=>{offset=0;render()};
 $('reset').onclick=()=>{undo=new Map(changes);changes.clear();render()};
 $('undo').onclick=()=>{if(undo){changes=undo;undo=null;render()}};
 $('apply').onclick=()=>{
   render();
   const op=$('operation').value,v=$('number').valueAsNumber;
   if(!Number.isFinite(v))return status('Informe um número.');
   const next=new Map(changes);let n=0;
   for(const i of visible){
     const [key,old,path,val]=rows[i];
     if(original?typeof val!=='number':!/^[-+]?\d+(?:[.]\d+)?$/.test(old))continue;
     if(/(?:^|[ /._])(?:id|actorid|mapid|classid|versionid|version|index)$/i.test(key))continue;
     const cur=Number(changes.get(i)??old),num=op==='add'?cur+v:op==='mul'?cur*v:v;
     if(!Number.isFinite(num)||Math.abs(num)>Number.MAX_SAFE_INTEGER||(Number.isInteger(Number(old))&&!Number.isInteger(num)))return status('Resultado inválido em '+key);
     if(num===cur)continue;
     if(num===Number(old))next.delete(i);else next.set(i,String(num));n++;
   }
   if(!n)return status('Nenhum número para alterar.');
   if(confirm('Alterar '+n+' números em todas as páginas do filtro atual? Confira os campos antes de exportar.')){undo=changes;changes=next;render();status(n+' alterações em lote. Revise em Só alterações.')}
 };

 $('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  e.target.value='';busy(true);status('Lendo '+f.name);$('tools').hidden=true;
  undo=null;rows=[];changes.clear();offset=0;$('group').value='';original=null;encoded=null;$('search').value='';$('changed').checked=false;
  try{
   file=f;if(f.size>33554432)throw Error('O editor avançado aceita até 32 MiB.');
   const bytes=new Uint8Array(await f.arrayBuffer());let fmt;
   try{original=await SaveCore.decode(bytes,f.name)}catch(err){
    if(/^\s*[\[{]/.test(new TextDecoder().decode(bytes.slice(0,16)))&&!/\.ini$/i.test(f.name))throw err
   }
   if(original){
    fmt=original.codec.toUpperCase();
    SaveCore.walk(original.data,(v,p)=>{
     if(v===null||!p.length||['@','@c','@r','@a'].includes(p.at(-1)))return;
     if(rows.length>=80000)throw Error('Mais de 80 mil campos.');
     rows.push([p.join(' / '),String(v),p,v])
    });
   }else{
    encoded=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>fail(r.error);r.readAsDataURL(file)});
    const data=await backend();rows=data.rows;fmt=data.fmt;
   }
   if(!rows.length)throw Error('Nenhum valor editável.');
   const [mode,title]=/Ren.Py/i.test(fmt)?['ren','✒ Ren’Py']:/SQLite/i.test(fmt)?['db','▦ Tabelas SQLite']:/Flash/i.test(fmt)?['flash','ϟ Flash SOL']:/^(MV|MZ)/.test(fmt)?['rpg','♜ RPG Maker']:/zip|zlib|gzip/i.test(fmt)?['packed','▤ Dados compactados']:['text','{ } Campos e valores'];
   document.body.dataset.mode=mode;document.querySelector('h1').textContent=title;
   status(file.name+' · '+fmt);$('tools').hidden=false;render()
  }catch(err){status('Não foi possível abrir · '+err.message)}
  finally{busy(false);count()}
 };
 $('export').onclick=async()=>{
  busy(true);
  try{
   let bytes;
   if(original){
    const data=structuredClone(original.data);
    for(const [i,s] of changes){
     const [key,,path,v]=rows[i];let next=s;
     if(typeof v==='number'){
      next=Number(s);
      if(!s.trim()||!Number.isFinite(next)||Math.abs(next)>Number.MAX_SAFE_INTEGER||(Number.isInteger(v)&&!Number.isInteger(next)))throw Error('Número inválido em '+key)
     }
     if(typeof v==='boolean'){if(!['true','false'].includes(s))throw Error('Use true ou false em '+key);next=s==='true'}
     SaveCore.set(data,path,next)
    }
    bytes=await SaveCore.encode(data,original.codec);
    const test=await SaveCore.decode(bytes);
    if(JSON.stringify(test.data)!==JSON.stringify(data))throw Error('A conferência falhou.')
   }else bytes=Uint8Array.from(atob((await backend()).output),c=>c.charCodeAt(0));
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   status('Cópia conferida · '+file.name+' · teste no jogo antes de substituir o original.')
  }catch(err){status(err.message)}finally{busy(false);count()}
 };
})();
