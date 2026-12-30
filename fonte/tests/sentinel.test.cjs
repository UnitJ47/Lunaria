'use strict';
const assert=require('node:assert/strict');
const test=require('node:test'),S=require('../public/sentinel.js'),C=require('../public/engine.js');
const settings={lang:'en',mode:'turbo'};
test('common acronyms and commands stay at original positions, uppercase text remains eligible',()=>{
 const src='NPC OPEN THE DOOR \\V[2] HP increased\r\nAPI request';
 const plan=C.getPlan(src,true,'en');
 assert.deepEqual(plan.candidates,['OPEN THE DOOR','increased','request']);
 assert.equal(C.reassemble(plan,['ABRA A PORTA','aumentado','solicitação']),'NPC ABRA A PORTA \\V[2] HP aumentado\r\nAPI solicitação');
});
test('unchanged likely English, missing and malformed are distinguished from neutral names',()=>{
 const texts=['Open the door','Mika','Welcome home','Close the window','Text \\V[1]'];
 const map=new Map([[texts[0],texts[0]],[texts[1],texts[1]],[texts[2],'Bem-vindo para casa'],[texts[4],'Texto \\V[2]']]);
 const a=S.inspect(texts,map,settings,C);
 assert.equal(a.passed,2);assert.equal(a.missing,1);assert.equal(a.invalid,1);assert.equal(a.suspect,1);
});
test('only suspicious/invalid units are retried; good translations retained',async()=>{
 const src=['Open the door','Welcome home','Close the window'];
 const map=new Map([[src[0],src[0]],[src[1],'Bem-vindo para casa'],[src[2],'linha\nextra']]);
 const a=await S.review(src,map,settings,C,async subset=>{
   assert.deepEqual(subset,[src[0],src[2]]);
   return new Map([[src[0],'Abra a porta'],[src[2],'Feche a janela']]);
 });
 assert.equal(a.repaired,2);assert.equal(a.passed,3);assert.equal(map.get(src[1]),'Bem-vindo para casa');
});
test('failed correction retains uncertain value but removes invalid code',async()=>{
 const src=['Open the door','Text \\V[1]'];
 const map=new Map([[src[0],src[0]],[src[1],'Texto \\V[2]']]);
 const a=await S.review(src,map,settings,C,async()=>new Map());
 assert.equal(a.invalid,1);assert.equal(a.suspect,1);assert.ok(!map.has(src[1]));assert.equal(map.get(src[0]),src[0]);
});
test('accent-only mode does not mistake identical text for a failed translation',()=>{
 assert.equal(S.issue('Open the door','Open the door',{mode:'accents'},C),null);
});
test('interruption preserves all previously valid values and corrected partial',async()=>{
 const src=['Open the door','Welcome home'],map=new Map([[src[0],src[0]],[src[1],'Bem-vindo']]);
 await assert.rejects(S.review(src,map,settings,C,async()=>{const e=Error('pause');e.interrupted=true;e.partial=new Map([[src[0],'Abra a porta']]);throw e;}),e=>e.partial.get(src[1])==='Bem-vindo'&&e.partial.get(src[0])==='Abra a porta');
});
