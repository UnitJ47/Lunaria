'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Core = require('../public/engine.js');
const source = fs.readFileSync(process.argv[2] || __dirname+'/fixture.txt', 'utf8').replace(/^\uFEFF/u, '');
const plan = Core.getPlan(source, true);
const output = Core.reassemble(plan, plan.candidates);
assert.equal(output, source, 'reassembly without translation must be byte-for-byte identical');
for (const line of ['S_INN|61|225', 'S_guild|216|225', 'S_menu|270|335', 'susumu|88|335', 'modoru_moji|50|550', 'hosi1toubatu|61|225']) {
  const parts = Core.splitProtected(line, true);
  assert.equal(parts.length, 1, `${line} must be protected as a complete metadata line`);
  assert.equal(parts[0].type, 'protected');
}
for (const sample of ['en(s[360])Recover with a drink', 'if(s[200])Open the chest']) {
  const parts = Core.splitProtected(sample, true);
  assert.equal(parts[0].type, 'protected', `${sample} macro must be protected`);
  assert.equal(parts[0].text, sample.match(/^(?:en|if)\([^()]+\)/u)[0]);
  assert.ok(parts.some(p => p.type === 'text'), 'natural-language text after macro remains translatable');
}
assert.ok(plan.candidates.some(x => x.includes('Welcome back')));

// Plugin command identifiers such as D_TEXT are immutable tokens. The
// translator receives only the words after/before them, never the command.
for (const sample of ['D_TEXT Day', 'D_TEXT Welcome back!', 'Day D_TEXT']) {
  const parts = Core.splitProtected(sample, true);
  const command = parts.find(p => p.type === 'protected' && p.text === 'D_TEXT');
  assert.ok(command, `${sample}: D_TEXT must be protected in its original position`);
  const translated = parts.map(p => p.type === 'text' ? ({'Day':'Dia','Welcome back!':'Bem-vindo de volta!'}[p.text] || p.text) : p.text).join('');
  if (sample === 'D_TEXT Day') assert.equal(translated, 'D_TEXT Dia');
  if (sample === 'D_TEXT Welcome back!') assert.equal(translated, 'D_TEXT Bem-vindo de volta!');
  if (sample === 'Day D_TEXT') assert.equal(translated, 'Dia D_TEXT');
}

const markers = source.match(/^\s*-{3,}\s*\d+\s*$/gmu) || [];
assert.equal(markers.length, plan.stats.markers, 'all RPG Maker entry separators must be detected');
console.log(`TXT structure test passed: ${plan.stats.markers} separators, ${plan.stats.fragments} text fragments, ${plan.stats.commands} protected commands.`);

// Japanese plugin metadata is a command/configuration record, never dialogue.
for (const sample of ['<SG説明: String Pants (Blue)', '<SG説明: String Pants (Blue)>']) {
  const parts = Core.splitProtected(sample, true, 'auto');
  assert.equal(parts.length, 1, `${sample} must remain a single protected command`);
  assert.equal(parts[0].type, 'protected');
  assert.equal(parts[0].text, sample);
}

// Language selection: English-only mode must leave Japanese untouched.
const languageSample = 'Hello, welcome back!\nこんにちは、ようこそ！\n今日はいい天気です。\nS_INN|61|225';
const englishOnly = Core.getPlan(languageSample, true, 'en');
assert.deepEqual(englishOnly.candidates, ['Hello, welcome back!']);
assert.equal(Core.reassemble(englishOnly, ['Olá, bem-vindo de volta!']), 'Olá, bem-vindo de volta!\nこんにちは、ようこそ！\n今日はいい天気です。\nS_INN|61|225');
const japaneseOnly = Core.getPlan(languageSample, true, 'ja');
assert.deepEqual(japaneseOnly.candidates, ['こんにちは、ようこそ！', '今日はいい天気です。']);

// Additional common variable syntaxes and user-defined protected literals.
for (const token of ['$item_id', '@actor_name', '__PLUGIN_FLAG__', '%PLAYER_NAME%']) {
  const pieces = Core.splitProtected(`Hello ${token} welcome`, true, 'auto');
  assert.ok(pieces.some(p => p.type === 'protected' && p.text === token), `${token} must be immutable`);
}
const custom = Core.getPlan('Welcome MY_VARIABLE now', true, 'auto', ['MY_VARIABLE']);
assert.deepEqual(custom.candidates, ['Welcome', 'now']);
assert.equal(Core.reassemble(custom, ['Olá', 'agora']), 'Olá MY_VARIABLE agora');
