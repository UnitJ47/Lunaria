'use strict';
const NexoDB=(()=>{
  const opened=new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve(null),10000);try{const r=indexedDB.open('nexolingua-41',1);r.onupgradeneeded=()=>{r.result.createObjectStore('jobs');r.result.createObjectStore('memory');};
      r.onsuccess=()=>{clearTimeout(timeout);resolve(r.result);};r.onerror=r.onblocked=()=>{clearTimeout(timeout);resolve(null);};}catch{resolve(null);}
  });
  async function tx(name,mode,fn,fallback){
    try{const db=await opened;if(!db)throw Error();return await new Promise((resolve,reject)=>{
      const tr=db.transaction(name,mode),result=fn(tr.objectStore(name));const timer=setTimeout(()=>{try{tr.abort();}catch{}reject(Error('Tempo de armazenamento excedido'));},20000);tr.oncomplete=()=>{clearTimeout(timer);resolve(result());};tr.onabort=tr.onerror=()=>{clearTimeout(timer);reject(tr.error);};
    });}catch{document.dispatchEvent(new Event('storage-warning'));return fallback;}
  }
  return {
    jobs:()=>tx('jobs','readonly',s=>{const r=s.getAll();return ()=>r.result;},[]),
    put:j=>tx('jobs','readwrite',s=>{s.put(j,j.id);return ()=>true;},false),
    putMany:async rows=>{
      const batches=[];
      for(let i=0;i<rows.length;i+=40){
        const slice=rows.slice(i,i+40);
        batches.push(tx('jobs','readwrite',s=>{for(const j of slice)s.put(j,j.id);return ()=>true;},false));
      }
      return (await Promise.all(batches)).every(Boolean);
    },
    replace:(oldId,j)=>tx('jobs','readwrite',s=>{s.put(j,j.id);s.delete(oldId);return ()=>true;},false),
    clear:ids=>tx('jobs','readwrite',s=>{for(const id of ids)s.delete(id);return ()=>true;},false),
    readMemory:keys=>!keys.length?Promise.resolve(new Map()):tx('memory','readonly',s=>{const m=new Map();for(const k of keys){const r=s.get(k);r.onsuccess=()=>{if(r.result!=null)m.set(k,r.result);};}return ()=>m;},new Map()),
    writeMemory:list=>list.length?tx('memory','readwrite',s=>{for(const [k,v] of list)s.put(v,k);return ()=>true;},false):true
  };
})();
