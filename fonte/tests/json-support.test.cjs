'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Core = require('../public/engine.js');
const Turbo = require('../public/turbo.js');
const JSONSupport = require('../public/json-support.js');

const fixtures = process.argv.slice(2);
const inputs = fixtures.length ? fixtures : [null];
for (const filename of inputs) {
  const source = filename
    ? fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/u, '')
    : '{\n  "items": [{"name": "Tea Gift Voucher", "desc": "Use \\\\str[120] now"}],\n  "dynamic": "Capacity: ${QJ.MPMZ.tl.inventory()}",\n  "count": 4, "flag": true, "nothing": null, "sentinel": "true",\n  "empty": "", "nested": {"message": "Hello world"}\n}';
  const parsedOriginal = JSON.parse(source);
  const plan = JSONSupport.makePlan(source, Core, Turbo, 300);
  assert.ok(plan.stats.stringValues > 0, 'must find JSON value strings');
  assert.ok(plan.candidates.length > 0, 'must find natural text to translate');
  const unique = [...new Set(plan.candidates)];
  // Deterministic translation stub verifies JSON extraction/reconstruction,
  // while actual provider behavior is covered by Go streaming tests.
  const mapped = new Map(unique.map(text => [text, `PT-BR ${text}`]));
  const output = JSONSupport.reassemble(plan, mapped);
  const audit = JSONSupport.audit(plan, output);
  assert.equal(audit.ok, true, audit.message);
  const parsedOutput = JSON.parse(output);
  assert.deepEqual(Object.keys(parsedOutput), Object.keys(parsedOriginal));
  assert.notDeepEqual(parsedOutput, parsedOriginal, 'string values should change');
  const sourceStrings = JSONSupport.scanValueStrings(source).map(x => x.value);
  const outputStrings = JSONSupport.scanValueStrings(output).map(x => x.value);
  for (const command of ['\\str[120]', '\\c[17]', '\\ii[22]', '${QJ.MPMZ.tl.inventory()}']) {
    const sourceHas = sourceStrings.some(s => s.includes(command));
    if (sourceHas) assert.ok(outputStrings.some(s => s.includes(command)), `missing protected token ${command}`);
  }
  assert.equal(parsedOutput.flag, parsedOriginal.flag);
  assert.equal(parsedOutput.count, parsedOriginal.count);
  assert.equal(parsedOutput.nothing, parsedOriginal.nothing);
  if (filename) console.log(`${filename}: ${plan.stats.stringValues} strings, ${plan.stats.translatedValues} text values, ${plan.candidates.length} chunks, ${unique.length} unique chunks — OK`);
  else console.log('inline JSON structure and protected-token test — OK');
}
