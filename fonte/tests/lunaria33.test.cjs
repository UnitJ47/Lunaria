
const assert=require('node:assert/strict'),test=require('node:test');
const P=require('../public/portraits33.js');
const people=n=>Array.from({length:n},(_,i)=>({key:'p-'+i}));
function random(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
const values=o=>Object.values(o).map(x=>x.art);
test('Duas coleções de 12 artes identificáveis',()=>{
 assert.equal(P.entries.length,24);
 assert.equal(new Set(P.entries.map(r=>r.name)).size,24);
 for(const name of ['Aurora','Eclipse'])assert.equal(P.entries.filter(t=>t.series===name&&t.url.endsWith('.png')).length,12);
});
test('Distribuição aleatória sem repetições até 24 e equilibrada depois',()=>{
 for(let n=1;n<=99;n++){
  const rand=random(n),cast=people(n),map=P.allocate(cast,{},rand);
  function ok(){
   const a=P.usage(map);
   assert.equal(new Set(values(map)).size,Math.min(24,n));
   assert.ok(Math.max(...a)-Math.min(...a)<=1)
  }
  ok();
  const old=map['p-0'].art;
  map['p-0'].lock=true;
  for(let i=0;i<20;i++){
   P.shuffle(map,undefined,rand);ok();assert.equal(map['p-0'].art,old)
  }
  assert.deepStrictEqual(P.allocate(cast,JSON.parse(JSON.stringify(map)),rand),map)
 }
});
test('Trocar com outro preserva os retratos distintos e respeita o dono fixado',()=>{
 const m=P.allocate(people(24),{},random(5)),[a,b]=values(m);
 m['p-1'].lock=true;
 assert.equal(P.take(m,'p-0',b),false);assert.equal(m['p-0'].art,a);
 m['p-1'].lock=false;assert.ok(P.take(m,'p-0',b));assert.equal(m['p-1'].art,a);
 assert.equal(new Set(values(m)).size,24)
});
test('Preferências antigas, IDs inválidos e notas muito longas',()=>{
 const m=P.allocate(people(3),{'p-0':{art:'🦊'},'p-1':{art:24},'p-2':{art:-1,color:'invalid',tag:'a'.repeat(80),note:'b'.repeat(1000)}});
 assert.ok(values(m).every(P.valid));assert.equal(new Set(values(m)).size,3);
 assert.equal(m['p-2'].tag.length,44);assert.equal(m['p-2'].note.length,480);assert.equal(m['p-2'].color,'mint')
});
test('Ren’Py reconhece caminhos de dicionário, prefixos e sufixos de atributos',()=>{
 const fields={'store.ana["love"]':1,'store.ana["name"]':'Ana','store.luca_trust':4,'store.affection_nina':7,'store.money':35,'store.persistent.settings':true};
 const list=P.detect(fields,true);
 assert.deepEqual(list.map(x=>x.name),['Ana','Luca','Nina']);assert.equal(list[0].refs.size,2)
});
test('JSON com nomes iguais e identificadores separados não altera dados de origem',()=>{
 const data={characters:[{name:'Ela',level:3,hp:70},{name:'Ela',level:1,hp:30}],system:{name:'World',level:2}};
 const before=JSON.stringify(data),a=P.detect(data);
 assert.equal(a.length,2);assert.notEqual(a[0].key,a[1].key);
 assert.ok(a[1].refs.has('["characters","1","hp"]'));P.shuffle(P.allocate(a));assert.equal(before,JSON.stringify(data))
});
test('JSON de afinidades e busca sem acento',()=>{
 assert.equal(P.norm('ÔNIX'),'onix');
 assert.equal(P.detect({relationships:{Liz:12,Sora:10},flags:{shop:false}}).length,2)
});
test('Escolhas já feitas permanecem quando chega outro personagem',()=>{
 const cast=people(22),m=P.allocate(cast),after=P.allocate(people(24),m);
 assert.deepStrictEqual(values(after).slice(0,22),values(m));
 assert.equal(new Set(values(after)).size,24)
});

