const {test}=require('node:test'),assert=require('node:assert/strict');
const {prepare,number,dictionary}=require('../public/fala17.js');
const R=require('../public/reader-buffer.js');
test('BRL and punctuation',()=>{
 assert.equal(prepare('R$ 1,01 e R$ 0,50.'),'um real e um centavo e cinquenta centavos.');
 assert.equal(prepare('R$ 1.234,56'),'mil duzentos e trinta e quatro reais e cinquenta e seis centavos');
 assert.equal(prepare('R$ 2.000.000,00'),'dois milhões de reais');
});
test('dates and time without losing day or seconds',()=>{
 assert.equal(prepare('01/03/2025 às 18:45.'),'primeiro de março de dois mil e vinte e cinco às dezoito horas e quarenta e cinco minutos.');
 assert.equal(prepare('12h, 00:00, 1:01:01, 2h30'),'meio-dia, meia-noite, uma hora e um minuto e um segundo, duas horas e trinta minutos');
 assert(!prepare('30/02/2023').includes('fevereiro'));
});
test('units and percentages',()=>{
 assert.equal(prepare('1 km, 20 km/h, 15 °C e 2,5%.'),'um quilômetro, vinte quilômetros por hora, quinze graus Celsius e dois vírgula cinco por cento.');
 assert.equal(prepare('21,05%'),'vinte e um vírgula zero cinco por cento');
});
test('agreement and order',()=>{
 assert.equal(prepare('2 meninas, 21 páginas e 2 livros'),'duas meninas, vinte e uma páginas e dois livros');
 assert.equal(prepare('1º e 23ª'),'primeiro e vigésima terceira');
 assert.equal(number(2030),'dois mil e trinta');
 assert.equal(number(400,true),'quatrocentas');
 assert.equal(prepare('007'),'zero zero sete');
});
test('names, initials and glossary precedence, no code evaluation',()=>{
 assert.equal(prepare('A Dra. Ana leu HQs na TV.'),'A doutora Ana leu agá quês na tevê.');
 assert.equal(prepare('Leo e Leona. A+B vem antes.','leo = Liô\nA+B = mais'),'Liô e Leona. mais vem antes.');
 assert.equal(prepare('Ana Clara e Ana','Ana = Âna\nAna Clara = Clara'),'Clara e Âna');
 assert.equal(dictionary('a = <sigh>\nb = árvore').size,1);
});
test('narrative context and upper case OCR',()=>{
 assert.equal(prepare(R.normalizeSpeech('EU VI A LUA. Capítulo VI.')),'EU VI A LUA. Capítulo seis.');
 assert.equal(prepare('— O senhor voltou…'),'O senhor voltou…');
 assert.equal(prepare('Ela lia na sala.'),'Ela lia na sala.');
});
test('voice plan recognizes question types and limits pitch',async()=>{
 const {direct}=await import('../public/tts/melody17.mjs');
 const p=direct({voice:'exp_J1',text:'Onde fica? Você sabe? Que bom!'});
 assert.deepEqual(p.parts.map(k=>k.tag),['open','ask','exclaim']);
 assert.equal(p.contour.length,10);
 assert(p.contour.flat().every(Number.isFinite));
});
test('pitch and duration are independent',async()=>{
 const {perform,direct,fundamental}=await import('../public/tts/melody17.mjs');
 for(const sr of [44100,24000,22050]){
  const x=Float32Array.from({length:sr*2},(_,i)=>.1*Math.sin(2*Math.PI*i*207/sr));
  for(const rate of [.75,1,1.6,2]){
   const plan=direct({voice:'exp_J1',text:'Uma história para contar.',rate,depth:0,pause:0});
   const y=perform(x,sr,plan);
   assert(y.every(Number.isFinite));
   const freq=fundamental(y,sr);
   assert(freq>=237&&freq<=270,[rate,freq]);
   assert(Math.abs(y.length/(x.length*plan.engine/plan.pace)-1)<.045,[rate,y.length]);
  }
 }
});
test('Variações por frase e diálogo preservam categorias para as oito vozes',async()=>{
 const {direct}=await import('../public/tts/melody17.mjs');
 for(const voice of ['br_helena','exp_F1','exp_F3','exp_F4','br_cadu','br_jeff','br_edresson','br_faber']){
  const plans=Array.from({length:12},(_,i)=>direct({voice,text:'— Onde foi? Você viu? Que lindo!',take:i+1,dialogue:true,life:1}));
  assert.equal(new Set(plans.map(x=>x.pace)).size,12);
  for(const p of plans)assert.deepEqual(p.parts.map(x=>x.tag),['open','ask','exclaim']);
 }
});
