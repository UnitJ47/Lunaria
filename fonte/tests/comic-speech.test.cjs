const test=require('node:test'),assert=require('node:assert/strict'),speech=require('../public/comic-speech.js'),comic=require('../public/comic-reader.js');
test('reconstruct spaced and hyphenated Portuguese words without swallowing intact words',()=>{
 assert.equal(speech.repair('P R E C I S A M O S ENCON-\nTRAR UMA SAÍDA!').text,'precisamos encontrar uma saída!');
 assert.equal(speech.repair('EU S E I POR ONDE IR!').text,'eu sei por onde ir!');
 assert.equal(speech.repair('V O C Ê ESTÁ BEM?').text,'você está bem?');
 assert.equal(speech.repair('ES T A MOS AQUI!').text,'estamos aqui!');
 assert.equal(speech.repair('O gato e a menina.').text,'o gato e a menina.');
 assert.equal(speech.repair('GUARDA-CHUVA E BEM-ESTAR.').text,'guarda-chuva e bem-estar.');
});
test('omit isolated noise, page numbers and obvious English; preserve paragraph boundaries',()=>{
 const result=speech.cleanPage('X Q Z\n\nBOM DIA!\n\n127\n\nTUDO BEM?\n\nI LOVE YOU\n\nG O O D M O R N I N G');
 assert.equal(result.text,'bom dia!\n\ntudo bem?');assert.equal(result.skipped,4);assert.ok(result.discarded>0);
});
test('foreign OCR translation never falls back to original; keep order and partial results',async()=>{
 const raw='Good morning!\n\nWhere are you?\n\nGood night!';
 const r=await speech.prepare(raw,'eng',async(items,lang)=>{assert.equal(lang,'eng');assert.equal(items.length,3);const e=Error('test');e.partial=new Map([[items[0],'Bom dia!'],[items[1],items[1]],[items[2],'Boa noite!']]);throw e;});
 assert.equal(r.text,'bom dia!\n\nboa noite!');assert.equal(r.skipped,1);
});
test('recovery tracks two neighboring columns independently',()=>{
 const l=(text,x,y)=>({text,bbox:{x0:x,y0:y,x1:x+100,y1:y+16}});
 assert.deepEqual(comic.recoveryParagraphs([l('PRIMEIRO',10,10),l('SEGUNDO',180,10),l('BALÃO',10,30),l('BALÃO',180,30)],false),['PRIMEIRO BALÃO','SEGUNDO BALÃO']);
});
test('publication metadata is removed before Portuguese reconstruction and foreign translation',async()=>{
 const raw='Copyright 2024\n\nOLÁ AMIGO!\n\nTradução: Equipe\n\nPágina 9\n\nwww.example.com\n\nTenho 12 anos.';
 assert.equal(speech.cleanPage(raw).text,'olá amigo!\n\ntenho anos.');
 const r=await speech.prepare('Copyright 2024\n\nHello!\n\nTranslation: Team','eng',async units=>{assert.deepEqual(units,['Hello!']);return new Map([['Hello!','Olá!']]);});assert.equal(r.text,'olá!');
});
test('strict speech bans digits, isolated consonants, copyright and invented OCR tokens',()=>{
 const raw='OLÁ X Q Z AMIGO! 127\n\nCopyright 2024\n\nTENHO 12 ANOS.\n\nB C D F G H J K L M N P Q R S T V W X Y Z\n\nQXZVVV\n\nA MENINA VAI À ESCOLA.';
 const r=speech.cleanPage(raw);assert.equal(r.text,'olá amigo!\n\ntenho anos.\n\na menina vai à escola.');assert.ok(!/\p{N}|copyright|(?:^|\s)[bcdfghjklmnpqrstvwxyzç](?=\s|[.!?]|$)/iu.test(r.text));
});
