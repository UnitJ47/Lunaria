'use strict';
globalThis.MosaicoVoz30=(()=>{
 const brazil=v=>/^pt[-_]BR$/i.test(v?.lang||'');
 function catalog(cast,available){
   const seen=new Set(), list=[];
   for(const v of available||[]){
     if(!brazil(v)||!v.voiceURI||seen.has(v.voiceURI))continue;
     seen.add(v.voiceURI);
     const online=v.localService===false;
     list.push({id:'system:'+v.voiceURI,voice:v,online,group:online?'Online · português do Brasil':'Vozes do dispositivo',label:v.name,rank:(online?0:2)+(/natural|neural/i.test(v.name)?0:1)})
   }
   list.sort((a,b)=>a.rank-b.rank||a.label.localeCompare(b.label,'pt-BR'));
   for(const row of cast.list)list.push({...row,group:row.category,label:row.voice.name});
   return list;
 }
 function filter(rows,key){
   return rows.filter(x=>key==='net'?x.online:key==='br'?brazil(x.voice):key==='built'?x.voice.kokoro:true);
 }
 function populate(menu,rows){
   const frag=document.createDocumentFragment();let group;
   for(const row of rows){
     if(group?.label!==row.group){
       group=document.createElement('optgroup');group.label=row.group;frag.append(group)
     }
     group.append(new Option(row.label,row.id));
   }
   menu.replaceChildren(frag);
 }
 function inflect(u,text,style,dialog){
   if(style==='steady')return;
   const factor=style==='dramatic'?1.25:.75;
   const question=/[?？][\s”’"»)]*$/u.test(text),shout=/[!！][\s”’"»)]*$/u.test(text);
   const pause=/(?:…|\.\.\.)[\s”’"»)]*$/u.test(text);
   const pitch=question?.075:shout?.052:pause?-.04:dialog?.025:0;
   u.pitch=1+factor*(pitch+(Math.random()-.5)*.024);
   u.rate=Math.max(.7,Math.min(2,u.rate*(1+factor*(question?-.028:shout?.035:pause?-.068:0))));
 }
 return {catalog,filter,populate,inflect,brazil};
})();
