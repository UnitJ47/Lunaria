const test=require('node:test'), assert=require('node:assert/strict');
const {pair}=require('../public/spread32.js');
const {overlap,merge,summary}=require('../public/photo32.js');
const {measure,fileName,norm}=require('../public/perf32.js');
for(const cover of [true,false])for(const dual of [true,false]){
 test('Todas as páginas aparecem uma vez • dupla '+dual+' • capa '+cover,()=>{
  for(let count=1;count<=101;count++){
   const visited=[];let page=0,prior=null;
   while(page!=null){
    const group=pair(page,count,dual,cover);
    assert.equal(group.prev,prior);assert.equal(group.first,page);
    assert.ok(group.last<count&&group.last>=page);
    assert.equal(group.last-page,Number(dual&&(!cover||page!==0)&&page<count-1));
    for(let i=page;i<=group.last;i++){assert.deepEqual(pair(i,count,dual,cover),group);visited.push(i)}
    prior=page;page=group.next;
   }
   assert.deepEqual(visited,Array.from({length:count},(_,i)=>i));
  }
 });
}
function line(y,c=90,t='Janela'){return {confidence:c,text:t,bbox:{x0:30,x1:100,y0:y,y1:y+20}}}
test('Foto • linhas independentes e mudança de contraste',()=>{
 let first=[line(1,54),line(31,92)],newer=[line(0,88),line(32,65),line(64),line(121,30)];
 const rows=merge(first,newer);
 assert.deepEqual(rows,[newer[0],first[1],newer[2]]);assert.equal(first.length,2);
 assert.deepEqual(summary(rows),{avg:90,count:3,low:0});assert.equal(summary(first).low,1);
 assert.equal(overlap(first[0].bbox,first[1].bbox),0);assert.equal(overlap(first[0].bbox,first[0].bbox),1)
});
test('Foto • preserva duas falas se a outra tentativa juntou ambas',()=>{
 const first=[line(1,65),line(26,66)],larger=line(0,99);larger.bbox.y1=48;
 assert.deepEqual(merge(first,[larger]),first);assert.deepEqual(summary([]),{avg:0,count:0,low:0});
});
test('Fila • métricas, volume, arquivos híbridos e pendências',()=>{
 const jobs=[{kind:'doc',status:'done',file:{size:33},total:10,done:10,metrics:{cached:3,local:1,online:6}},{kind:'image',file:{size:7},total:2,done:1,status:'work',settings:{mode:'turbo'},started:10},{status:'error',kind:'text'}];
 const s=measure(jobs,20);assert.equal(s.bytes,40);assert.equal(s.percent,50);assert.equal(s.hybridActive,true);assert.equal(s.pending,1);assert.equal(s.first,10);assert.equal(s.last,20);assert.equal(s.metrics.cached,3);assert.equal(s.working,1);assert.deepEqual(s.unfinished,jobs.slice(1));assert.equal(s.kinds.image,1);
});
test('Fila • vazia e de grande porte',()=>{
 assert.equal(measure([]).percent,0);const s=measure(new Array(150000).fill({status:'done',kind:'text',file:{size:2}}));
 assert.equal(s.percent,100);assert.equal(s.done,150000);assert.equal(s.bytes,300000)
});
test('Pesquisa sem acentos não altera o nome original',()=>{
 const f=Object.freeze({name:'Época_ação.TXT'});assert.equal(fileName(f),'epoca_acao.txt');assert.equal(fileName(f),norm(f.name));assert.equal(f.name,'Época_ação.TXT')
});
