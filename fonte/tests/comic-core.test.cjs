const test=require('node:test'),assert=require('node:assert/strict'),core=require('../public/comic-reader.js');
function fixture(){const w=400,h=400,data=new Uint8ClampedArray(w*h*4).fill(255);function shade(x,y,v){const i=(y*w+x)*4;data[i]=data[i+1]=data[i+2]=v;}for(let y=5;y<395;y++)for(let x=5;x<395;x++)if(x<194||x>206)shade(x,y,90);for(const [cx,cy] of [[95,80],[305,90],[95,260],[305,270]]){for(let y=cy-35;y<=cy+35;y++)for(let x=cx-65;x<=cx+65;x++)if(((x-cx)/65)**2+((y-cy)/35)**2<1)shade(x,y,255);for(let y=cy-7;y<cy+7;y++)for(let x=cx-30;x<cx+30;x++)if(x%8<3)shade(x,y,0);}return{w,h,data};}
test('enclosed balloons, panel ordering and direction',()=>{const {w,h,data}=fixture(),{boxes,mask}=core.detect(data,w,h);assert.equal(boxes.length,4);const coords=items=>items.map(b=>[Math.round((b.x0+b.x1)/2),Math.round((b.y0+b.y1)/2)]);assert.deepEqual(coords(core.order(boxes,false,mask,w,h)),[[96,81],[96,261],[306,91],[306,271]]);assert.deepEqual(coords(core.order(boxes,true,mask,w,h)),[[306,91],[306,271],[96,81],[96,261]]);});
test('vertical and horizontal line order',()=>{const lines=[{text:'A',bbox:{x0:3,y0:4}},{text:'B',bbox:{x0:20,y0:3}}];assert.equal(core.combine(lines,true),'BA');assert.equal(core.combine(lines,false),'B A');});
const buffer=require('../public/reader-buffer.js');
const line=(text,x,y,w=100,h=16)=>({text,bbox:{x0:x,y0:y,x1:x+w,y1:y+h}});
test('upper-case and lower-case hyphenation is reconstructed only across physical lines',()=>{
 assert.equal(core.combine([line('EU PRECISO ENCON-',20,10),line('TRAR A SAÍDA!',20,30)],false),'EU PRECISO ENCONTRAR A SAÍDA!');
 assert.equal(core.paragraph('Vamos cami-\r\nnhar juntos!\nEstá bem?'),'Vamos caminhar juntos! Está bem?');
 assert.equal(core.paragraph('GUARDA-CHUVA E BEM-ESTAR.\n— OI! -3'), 'GUARDA-CHUVA E BEM-ESTAR. — OI! -3');
 assert.equal(core.paragraph('RECON\u00ad\nHECER'),'RECONHECER');
 assert.equal(core.paragraph('PALAVRA -\n OUTRA'),'PALAVRA - OUTRA');
});
test('fallback groups nearby lines but not different balloons',()=>{
 assert.deepEqual(core.recoveryParagraphs([line('QUERO ENCON-',20,10),line('TRAR VOCÊ!',25,30),line('OI!',190,10),line('ATÉ LOGO!',190,100)],false),['QUERO ENCONTRAR VOCÊ!','OI!','ATÉ LOGO!']);
});
test('consecutive balloons share a bounded speech request without line breaks',()=>{
 const result=core.speechSegments('VAMOS ENCON-\nTRAR O CAMINHO!\n\nSIM\nAGORA\n\nESTÁ BEM?',3,buffer.chunk);
 assert.deepEqual(result,[{text:'VAMOS ENCONTRAR O CAMINHO! SIM AGORA. ESTÁ BEM?',page:3,endPage:3,boundaries:[]}]);
 const balloons=Array.from({length:200},(_,i)=>`Balão ${i} com algumas palavras.`);const batches=core.speechSegments(balloons.join('\n\n'),9,buffer.chunk);
 assert.ok(batches.length<balloons.length);assert.ok(batches.every(x=>x.text.length<=550&&x.page===9&&!x.text.includes('\n')));assert.equal(batches.map(x=>x.text).join(' '),balloons.join(' '));
});
test('metadata and isolated page numbers are rejected, not dialogue numbers',()=>{
 for(const s of ['127','- 12 -','12/60','Página 23','Page 14 of 60','© Editora Exemplo','Copyright 2020','Todos os direitos reservados','Tradução: Equipe','Revisão por Ana','www.exemplo.com','XIV','第12頁'])assert.ok(core.isMetadata(s),s);
 for(const s of ['Tenho 12 anos.','Encontro você às 14 horas.','Capítulo XIV: vamos lá!','Vamos embora!','O que é tradução?'])assert.ok(!core.isMetadata(s),s);
});
test('optional recovery rejects marginal text and publication credits before grouping',()=>{
 const l=(text,x,y)=>({text,bbox:{x0:x,y0:y,x1:x+100,y1:y+16}});
 const lines=[l('EDITORA EXEMPLO',400,8),l('OLÁ AMIGO',400,300),l('© Editora',400,500),l('Página 10',400,650),l('FIM DO ARQUIVO',400,970),l('TRADUÇÃO: EQUIPE',400,700)];
 assert.deepEqual(core.recoveryFilter(lines,1000,1000).map(l=>l.text),['OLÁ AMIGO']);
});
test('pastel colored balloon is recognized without turning entire colored background into speech',()=>{const w=500,h=500,data=new Uint8ClampedArray(w*h*4).fill(255);for(let i=0;i<w*h;i++){data[i*4]=data[i*4+1]=data[i*4+2]=60;}for(let y=80;y<160;y++)for(let x=90;x<290;x++){if(((x-190)/100)**2+((y-120)/40)**2<1){const p=(y*w+x)*4;data[p]=245;data[p+1]=220;data[p+2]=135;}}for(let y=112;y<128;y++)for(let x=125;x<255;x++)if(x%10<4){const p=(y*w+x)*4;data[p]=data[p+1]=data[p+2]=0;}const r=core.detect(data,w,h);assert.equal(r.boxes.length,1);assert.equal(r.boxes[0].colored,true);});
test('rectangular narration caption is detected alongside speech balloons',()=>{
 const {w,h,data}=fixture();for(let y=155;y<195;y++)for(let x=30;x<165;x++){const p=(y*w+x)*4;data[p]=data[p+1]=data[p+2]=255;}for(let y=168;y<180;y++)for(let x=50;x<145;x++)if(x%8<3){const p=(y*w+x)*4;data[p]=data[p+1]=data[p+2]=0;}
 const r=core.detect(data,w,h);assert.equal(r.boxes.length,5);assert.ok(r.boxes.some(b=>b.rectangular&&b.y0===155));
});
