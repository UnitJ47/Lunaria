const test=require('node:test'),assert=require('node:assert/strict');
globalThis.NexoPortugueseLexicon=require('../public/pt-lexicon.js');
require('../public/modelo31.js');require('../public/book31.js');require('../public/direcao31.js');
const {repair,quality,create,paragraphs}=LunaLivro31;
const {parse}=LunaDirecao31;
const buffer=require('../public/reader-buffer.js');
test('Corrige espaços sem juntar artigos',()=>{
 assert.equal(repair('M as N ão E ntão E u E le V ocê',true),'Mas Não Então Eu Ele Você');
 for(const t of ['O que','A menina','O sol','E agora','É claro','E você','E se','A noite','O livro','I know'])assert.equal(repair(t,true),t);
 assert.equal(repair('I am in New York',false),'I am in New York');
});
test('Letras espaçadas, ligaturas e limites',()=>{
 assert.equal(repair('P o r t a',true),'Porta');assert.equal(repair('V E N T O',true),'VENTO');
 assert.equal(repair('ﬂor',true),'flor');assert(quality('\uFFFD\uFFFD\uFFFD'));assert(!quality('Em 1940, eu tinha 12 livros.'));
});
const item=(str,x,y)=>({str,transform:[1,0,0,12,x,y],width:str.length*6});
function fake(pages){
 return create({numPages:pages.length,getPage:async n=>({getViewport:()=>({height:800,width:500}),getTextContent:async()=>({items:pages[n-1]})})},{Util:{transform:(v,t)=>t}});
}
test('Filtra cabeçalho, rodapé, duplicatas e texto fora da página',async()=>{
 const doc=fake(Array.from({length:4},(_,i)=>[item('Caderno de viagem',14,20),item('Era uma vez.',44,100),item('Era uma vez.',44,100),item('42',200,200),item('invisível',510,150),item('Página '+(i+1),45,757)]));
 const d=await doc.inspect(0);assert.equal(d.removed.length,2);assert.equal(d.stats.outside,1);assert.equal(d.stats.duplicate,1);assert.equal(d.text,'Era uma vez.\n\n42');
});
test('Reconstrói colunas na ordem de leitura',async()=>{
 const doc=fake([[...Array.from({length:4},(_,i)=>[item('linha'+i,44,110+15*i),item('outra'+i,285,110+15*i)]).flat()]]);
 const {text}=await doc.inspect(0);assert(text.indexOf('linha3')<text.indexOf('outra0'));
});
test('Une palavra na quebra antes de narrar',async()=>{
 const d=await fake([[item('Essa é a nossa primei-',12,110),item('ra canção.',12,125)]]).inspect(0);
 assert.equal(d.text,'Essa é a nossa primeira canção.');
});
test('Parágrafos devolvem todas as palavras às linhas',()=>{
 const rows=['Uma noite de chuva muito forte','na cidade.','Capítulo 3'].map((text,i)=>({text,bbox:{x0:10,x1:180,y0:i*14,y1:i*14+12},set(v){this.value=v}}));
 const g=paragraphs(rows);assert.equal(g.length,2);g[0].set('One very rainy night in the city.');
 assert.equal(rows.slice(0,2).map(r=>r.value).join(' '),'One very rainy night in the city.');
});
test('Direção de voz mantém os gestos e troca o estilo',()=>{
 const state={};const out=parse({text:'[respirar] [voz dramática] Oi! [susurrar] Olá. [normal] Fim.',page:1},state);
 assert.deepEqual(out.map(x=>x.text),['Oi!','Olá.','Fim.']);assert.deepEqual(out.map(x=>x.fx.style),['drama','whisper','']);assert.deepEqual(out.map(x=>x.fx.gesture),['breath','','']);
});
test('Pausas com limite, diretivas entre trechos e colchetes literais',()=>{
 const state={};assert.deepEqual(parse({text:'[pausa 9s] [sussurrar]'},state),[]);
 const t=parse({text:'Vai [Ana].',page:4},state)[0];assert.equal(t.fx.pause,5000);assert.equal(t.text,'Vai [Ana].');assert.equal(t.fx.style,'whisper');
});
test('Comando próximo de uma quebra não é falado',()=>{
 const state={};const out=buffer.flow(118).push('a'.repeat(107)+' [voz dramática] Algo se moveu.',1,true).flatMap(x=>parse(x,state));
 assert(!out.some(x=>x.text.includes('[')));assert.equal(out.at(-1).fx.style,'drama');
});
test('Navegação preservada depois de uma diretiva',()=>{
 const out=parse({page:3,boundaries:[{page:4,offset:16}],text:'Oi! [sussurrar] Sim.'},{});
 assert.deepEqual(out.map(x=>x.page),[3,4]);
});
test('Modelo mantém avaliação separada',()=>{
 const s=LunaModelo31.score;assert.equal(s.test,s.tp+s.tn+s.fn+s.fp);assert(s.tp/(s.tp+s.fp)>.98);
});
