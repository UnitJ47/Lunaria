const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../public/comic-reader.js');
const speech=require('../public/comic-speech.js');
test('Numbers in verified sentences and corrections survive the speech path',()=>{
 for(const t of ['Tenho 12 anos.', 'Amanhã, às 18:45.', 'Oi, Zarina!','Vamos às 19 horas.']){
  assert.equal(speech.dialogue(t).text,t);
 }
 assert.equal(speech.dialogue('127').text,'');
});
test('Conflicting numeric readings require review and a punctuation tie keeps the complete reading',()=>{
 const reading=(text,avg)=>({text,avg,meaningful:1,clean:text});
 assert.equal(core.consensus([reading('Tenho 12 anos',97),reading('Tenho 17 anos',98)]).accepted,false);
 const result=core.consensus([reading('Tenho 12 anos',97),reading('Tenho 12 anos.',96)]);
 assert.equal(result.accepted,true);
 assert.equal(result.text,'Tenho 12 anos.');
});
test('Loose OCR excludes margins, already matched regions, page numbers and guesses',()=>{
 const line=(text,x,y,confidence=95)=>({text,confidence,bbox:{x0:x,x1:x+85,y0:y,y1:y+17}});
 const rows=core.looseLines([line('Título',40,8),line('Duplicada',60,110),line('Certo',180,160),line('127',110,360),line('Incerto',40,80,43),line('Perto',180,180)],[{x0:55,y0:100,x1:149,y1:137}],400,400,false,false);
 assert.equal(rows.length,1);
 assert.equal(rows[0].accepted,false);
 assert.equal(rows[0].text,'Certo Perto');
});
test('Inverted panels are separated from a dark background and ordered for manga',()=>{
 const w=600,h=420,pixels=new Uint8ClampedArray(w*h*4).fill(255);
 const fill=(left,right,top,bottom,v)=>{for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)pixels.fill(v,(y*w+x)*4,(y*w+x)*4+3);};
 fill(0,w,0,h,140);
 for(const x of [110,380]){
  fill(x,x+140,90,165,22);
  for(let p=x+20;p<x+120;p+=10)fill(p,p+5,112,140,254);
 }
 const {boxes,mask,darkMask}=core.detect(pixels,w,h);
 assert.equal(boxes.length,2);
 assert.ok(boxes.every(b=>b.inverse));
 assert.deepEqual(core.order(boxes,true,mask,w,h,darkMask).map(b=>b.x0),[380,110]);
});
