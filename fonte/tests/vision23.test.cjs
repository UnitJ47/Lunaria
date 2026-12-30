const assert=require('node:assert/strict'),test=require('node:test'),fs=require('fs'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/../public/'+f,'utf8');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test('fila OCR, memória, isolamento, idioma, leitura forçada e modo leve',async()=>{
 let mode='auto',active=0,peak=0,runs=0;
 const ctx={crypto,URL,Blob,structuredClone,location:{origin:'http://localhost'},setTimeout:(f,n)=>setTimeout(f,n).unref(),clearTimeout,document:{getElementById:id=>id==='pace16'?{value:mode}:null},navigator:{deviceMemory:8,hardwareConcurrency:8},GuardatextoImageCore:{extractLines:x=>x,groupVerticalColumns:x=>x},Tesseract:{createWorker:async lang=>({setParameters:async()=>{},terminate:async()=>{},recognize:async b=>{peak=Math.max(peak,++active);runs++;await delay(12);active--;return {data:[{text:lang+await b.text()}]}}})}};
 const api=vm.runInNewContext(read('ocr-client.js')+';NexoOCR',ctx);
 const run=(t,l='eng',f=false)=>api.read(new Blob([t]),l,null,false,false,11,f);
 let v=await Promise.all([run('a'),run('b'),run('a'),run('c')]);assert.equal(peak,2);assert.equal(runs,3);
 v[0][0].text='changed';assert.equal((await run('a'))[0].text,'enga');assert.equal((await run('a','jpn'))[0].text,'jpna');
 await run('a','eng',true);assert.equal(runs,5);
 mode='light';peak=0;await Promise.all([run('x'),run('z')]);assert.equal(peak,1)
});
test('PDF escaneado com páginas fora de ordem',async()=>{
 const ready=[],order=[];
 const ctx={Blob,File,TextEncoder,TextDecoder,GuardatextoCore:{splitProtected:t=>[{type:'text',text:t}]},GuardatextoTurbo:{splitUtf8:t=>[t]},GuardatextoAccents:{identityMap:a=>new Map(a.map(t=>[t,t])),convert:x=>x},NexoOCR:{capacity:()=>2},Reader15:{openPDF:async()=>({numPages:6,layout:async()=>({width:300,height:400,rows:[]}),render:async i=>new Blob([String(i)]),close:async()=>{}})},setTimeout,clearTimeout,Worker:class{terminate(){}async postMessage(d){if(d.op==='open')order.push(await d.file.text());this.onmessage({data:{result:{blob:new Blob(['1'],{type:'image/jpeg'}),width:100,height:100}}})}}};
 vm.runInNewContext(read('web-docs.js'),ctx);
 const job={file:new File([],'scan.pdf'),settings:{ocr:'eng',mode:'accents'}};
 await ctx.WebDocs.translateFile(job,()=>{},()=>false,async b=>{let i=Number(await b.text());await delay(i%2?2:25);ready.push(i);return [{text:'Page '+i,bbox:{x0:2,y0:2,x1:45,y1:20}}]},{},x=>x);
 assert.equal(ready[0],1);assert.deepEqual(order,['0','1','2','3','4','5']);assert.equal(job.done,6)
});
test('mangá vertical preserva sequência de balões com OCR concorrente',async()=>{
 const noop=()=>{},g=new Proxy({getImageData:()=>({data:new Uint8Array(4)})},{get:(o,k)=>o[k]||noop});
 const boxes=Array.from({length:5},(_,i)=>({x0:i*200,x1:i*200+110,y0:0,y1:160,panel:i+1,neural:true,outline:1,left:Array(160).fill(0),right:Array(160).fill(110)}));
 const ctx={createImageBitmap:async()=>({width:2080,height:1600,close:noop}),NexoOCR:{capacity:()=>2},document:{createElement:()=>({getContext:()=>g,toBlob:f=>f({})})},boxes};
 vm.runInNewContext(read('comic-reader.js').replace('await geometry(c, opts.rtl, neural)','boxes'),ctx);
 let n=0;const ready=[];
 const res=await ctx.NexoComic.read({}, {lang:'jpn_vert'},async(b,l,t,d,r,p)=>{if(p===5)return [];let k=n++;await delay(k%2?1:18);ready.push(k);return [{text:'あいうえお',confidence:99,bbox:{x0:22,y0:23,x1:30,y1:60}}]});
 assert.equal(ready[0],1);assert.deepEqual(Array.from(res.review,x=>x.panel),[1,2,3,4,5])
});
