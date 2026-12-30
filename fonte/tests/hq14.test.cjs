const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const basedir = path.resolve(__dirname, '../public');
const settings = {
  'hq-narrator': { value: 'local:pm_alex' },
  'hq-cast': { checked: true, getAttribute(){return String(this.checked)} },
  'cast-mode':{value:'shuffle'},
  'hq-young': { checked: true },
};
global.document = { getElementById: (id) => settings[id] };
require('../public/voices14.js');
require('../public/hq14.js');
require('../public/regions14.js');
const core = require('../public/comic-reader.js');
test('eight local voices in Portuguese, matching phonemes and sample rates',()=>{
 const list=MosaicoVoices.list;
 assert.equal(list.length,8);
 const hashes=new Set();
 for(const {voice} of list){
   if(voice.expressive){
     assert.equal(voice.lang,'pt');
     const data=fs.readFileSync(path.join(basedir,'tts','express','voice_styles',voice.style.slice(4)+'.json'));
     assert(JSON.parse(data).style_ttl.data.length);
     hashes.add(crypto.createHash('sha256').update(data).digest('hex'));continue;
   }
   assert.equal(voice.lang,'pt-BR');
   assert.match(voice.style,/^br_(jeff|edresson|cadu|faber|helena)$/);
   const low=voice.style==='br_edresson';
   const model=path.join(basedir,'tts','pt_BR-'+voice.style.slice(3)+(low?'-low':'-medium')+'.onnx');
   const info=JSON.parse(fs.readFileSync(model+'.json'));
   assert.equal(info.language.code,'pt_BR');
   assert.equal(info.espeak.voice,'pt-br');
   assert.equal(info.audio.sample_rate,low?16000:22050);
   assert(fs.statSync(model).size>5e7);
   hashes.add(crypto.createHash('sha256').update(fs.readFileSync(model)).digest('hex'));
 }
 assert.equal(hashes.size,8);
 assert.equal(MosaicoVoices.lookup('local:exp_F4').name,'Clara');
});
test('narrator reserved, same balloon holds one voice and casting honors overrides', () => {
  const narr = MosaicoVoices.select(null, { row: { type: 'narração' } });
  assert.equal(narr.name, 'Jeff');
  const batch = [];
  for (let i = 0; i < 240; i++) {
    const segment = { row: { type: 'balão' } };
    const v = MosaicoVoices.select(null, segment);
    assert.notEqual(narr, v);
    assert.notEqual(batch.at(-1), v);
    assert.equal(MosaicoVoices.select(null, segment), v);
    batch.push(v);
  }
  assert.equal(new Set(batch.slice(0, 7)).size, 7);
  assert.equal(MosaicoVoices.select(null, { row: { type: 'balão', voiceId: 'local:br_edresson' } }).name, 'Edresson');
  settings['hq-young'].checked = false;
  for (let i = 0; i < 50; i++)
    assert.equal(MosaicoVoices.select(null, { row: { type: 'balão' } }).juvenile, false);
});
test('issue index and word to page coordinates', () => {
  const pages = Object.entries(require('../public/issue14/pages.json'));
  assert.equal(pages.length, 51);
  const totals = [0, 0];
  for (const [key, counts] of pages) {
    assert(fs.statSync(path.join(basedir, 'issue14', key + '.bin')).size > 28);
    counts.forEach((n, i) => (totals[i] += n));
  }
  assert.deepEqual(totals, [320, 178]);
  const words = HQ14.symbols(
    [{ words: [{ symbols: [{ text: 'A', bbox: { x0: 5, y0: 12, x1: 10, y1: 20 }, confidence: 93 }] }] }],
    2,
    -4,
    2,
    0.5,
  );
  assert.deepEqual(words, [[['A', 12, 2, 22, 6, 93]]]);
});
test('panel split through gutters respects right-to-left order', () => {
  const w = 300,
    h = 260,
    mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++)
    if ((i % w > 144 && i % w < 157) || (Math.floor(i / w) > 124 && Math.floor(i / w) < 137)) mask[i] = 1;
  const arr = [
    { x0: 30, y0: 20, x1: 90, y1: 70 },
    { x0: 170, y0: 20, x1: 235, y1: 70 },
    { x0: 30, y0: 160, x1: 75, y1: 190 },
    { x0: 180, y0: 170, x1: 258, y1: 200 },
  ];
  const result = core.order(arr, true, mask, w, h);
  assert.deepEqual(
    result.map((r) => r.panel),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    result.map((r) => r.x0),
    [170, 30, 180, 30],
  );
});

test('stable casting by panel and page and complete disable button',()=>{
 const main=MosaicoVoices.lookup('local:br_faber');
 const choose=(page,panel)=>MosaicoVoices.select(main,{page,row:{panel,type:'balão'}});
 settings['cast-mode'].value='panel';
 assert.equal(choose(0,1),main);assert.notEqual(choose(0,2),main);assert.equal(choose(1,1),main);
 settings['cast-mode'].value='page';
 assert.equal(choose(0,2),main);assert.notEqual(choose(1,2),main);
 settings['hq-cast'].checked=false;
 assert.equal(choose(1,2),main);
 assert.equal(MosaicoVoices.select(main,{row:{type:'narração'}}).name,'Jeff');
 assert(!MosaicoVoices.lookup('local:af_sky'));
});
