const test = require('node:test'),
  assert = require('node:assert/strict'),
  tables = require('../public/tables.js'),
  core = require('../public/engine.js'),
  save = require('../public/save-core.js');
const parse = (s, kind = 'csv', opts = {}) => tables.plan(s, kind, core, { lang: 'en', tokens: [], ...opts });
test('TSV preserves paths, keys, literal commands and tab quoting', () => {
  const p = parse('code\tline\tname\r\n01\tD_TEXT Day\tDay\r\n02\t"Open\tthe door"\tKEY\r\n', 'tsv');
  assert.deepEqual(p.candidates, ['Day', 'Open\tthe door']);
  assert.equal(
    tables.render(
      p,
      new Map([
        ['Day', 'Dia'],
        ['Open\tthe door', 'Abra\ta porta'],
      ]),
    ),
    'code\tline\tname\r\n01\tD_TEXT Dia\tDay\r\n02\t"Abra\ta porta"\tKEY\r\n',
  );
});
test('CSV semicolons, escaped quote, multiline cell, formula, leading zeros', () => {
  const src = 'ID;src;other\r\n0001;"Say ""hi""\nDay";=SUM(1)\r\n0002;=A1;Night\r\n';
  const p = parse(src, 'csv', { sep: ';' });
  assert.deepEqual(p.candidates, ['Say "hi"', 'Day']);
  assert.equal(
    tables.render(
      p,
      new Map([
        ['Say "hi"', 'Diga "oi"'],
        ['Day', 'Dia'],
      ]),
    ),
    src.replace('Say ""hi""', 'Diga ""oi""').replace('Day', 'Dia'),
  );
});
test('column choice, no header and separator introduced by translation', () => {
  const p = parse('Day,unused', 'csv', { column: 1, head: false });
  assert.equal(tables.render(p, new Map([['Day', 'Bom, dia']])), '"Bom, dia",unused');
});
test('refuses generated formulas and bad configuration', () => {
  const p = parse('a,b\n1,Day');
  assert.throws(() => tables.render(p, new Map([['Day', '=A2']])), /fórmula/);
  assert.throws(() => parse('a,b\n1,"Day'), /Aspas/);
  assert.throws(() => parse('a,b\n1,Day', 'csv', { column: 9 }), /ausente/);
});
test('oversized save integer rejected instead of silently rounded', async () => {
  await assert.rejects(save.decode(new TextEncoder().encode('{"id":9007199254740993}')), /precisão/);
});
