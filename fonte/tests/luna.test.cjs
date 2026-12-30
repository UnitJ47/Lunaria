const assert=require('node:assert/strict'),test=require('node:test');
const c=require('../public/engine.js'),s=require('../public/sentinel.js');
test('Number changes require review',()=>assert.equal(s.issue('Take 15 apples','Pegue 5 maçãs',{lang:'en'},c).kind,'suspect'));
test('Corrupted characters rejected',()=>assert.equal(s.issue('Hello','Ol�',{lang:'en'},c).kind,'invalid'));
test('Memoized lines retain their own separators and positions',()=>{
 const memo=new Map();
 for(const input of ['D_TEXT Day\r\nD_TEXT Day\n','D_TEXT Day\nD_TEXT Day']){
 const plan=c.getPlan(input,true,'en',[],memo);
 assert.equal(c.reassemble(plan,plan.candidates),input);
 assert.equal(c.reassemble(plan,['Dia','Dia']),input.replaceAll('Day','Dia'));
 }
});
