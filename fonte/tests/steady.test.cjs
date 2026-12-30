const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('node:vm'),
  fs = require('node:fs');
const turbo = require('../public/turbo.js'),
  core = require('../public/engine.js'),
  save = require('../public/save-core.js');
test('Long-queue ordering visits every batch exactly once and spreads long sentences', () => {
  for (const length of [0, 1, 7, 8, 9, 17, 251, 100000]) {
    const input = Array.from({ length }, (_, i) => i),
      order = turbo.distribute(input);
    assert.equal(new Set(order).size, length);
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      input,
    );
    if (length > 100) {
      const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
      assert.ok(
        Math.abs(mean(order.slice(0, Math.floor(length / 4))) - mean(order.slice(-Math.floor(length / 4)))) <
          length * 0.2,
      );
    }
  }
});
test('Bounded RAM cache survives large numbers of evictions and key updates', () => {
  const ring = new turbo.RingMemory(16000);
  for (let i = 0; i < 120000; i++) {
    ring.set('k' + i, i);
    ring.set('k' + i, i + 1);
  }
  assert.equal(ring.size, 16000);
  assert.equal(ring.get('k119999'), 120000);
  assert.equal(ring.get('k104000'), 104001);
  assert.equal(ring.get('k103999'), undefined);
  ring.clear();
  ring.set('x', 42);
  assert.equal(ring.get('x'), 42);
});
test('During a slow online response local workers finish independent tasks and output stays in original order', async () => {
  const sent = new Set(),
    all = new Set();
  let localBefore = false,
    onlineReceived = false;
  const add = (t) => {
    assert.ok(!all.has(t), 'duplicate ' + t);
    all.add(t);
  };
  const context = {
    navigator: { hardwareConcurrency: 4, deviceMemory: 4 },
    URL,
    location: { href: 'http://localhost/' },
    window: {},
    crypto: { subtle: { digest: async () => new Uint8Array(32).buffer } },
    AbortSignal,
    TextDecoderStream,
    Response,
    Map,
    Set,
    Promise,
    Date,
    Uint8Array,
    GuardatextoCore: core,
    GuardatextoTurbo: turbo,
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms);
      if (ms > 5000) t.unref();
      return t;
    },
    clearTimeout,
    fetch: async (url, opts) => {
      if (url === '/models/registry.json')
        return { json: async () => ({ en: { model: { url: '/model', hash: '0'.repeat(64) } } }) };
      if (url === '/api/translate-stream') {
        const req = JSON.parse(opts.body);
        req.texts.forEach((t) => {
          sent.add(t);
          add(t);
        });
        await new Promise((r) => setTimeout(r, 800));
        onlineReceived = true;
        return new Response(
          req.texts
            .map((t, index) =>
              JSON.stringify({ type: 'result', index, result: { text: 'Frase ' + t, service: 'Simulado' } }),
            )
            .join('\n') + '\n',
        );
      }
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    },
    NexoDB: { readMemory: async () => new Map(), writeMemory: async () => true },
    Worker: class {
      postMessage({ id, args }) {
        if (!onlineReceived) localBefore = true;
        args[1].forEach(add);
        setTimeout(() => this.onmessage({ data: { id, result: args[1].map((t) => 'Frase ' + t) } }), 2);
      }
      terminate() {}
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('public/translator.js', 'utf8') + '\nthis.engine=TranslatorEngine;', context);
  const lines = Array.from({ length: 700 }, (_, i) => 'Phrase ' + i + ' in ' + 'a'.repeat(i % 30));
  const out = await context.engine.translate(lines, 'en', () => {}, { turbo: true });
  assert.equal(all.size, 700);
  assert.ok(sent.size > 0 && sent.size < 700);
  assert.ok(localBefore);
  assert.deepEqual([...out.keys()], lines);
});
test('Bulk quantities cannot underflow or change another field and preview is read only', () => {
  const data = { party: { _items: { 1: 8, 2: 2 } } },
    snapshot = structuredClone(data),
    rows = save.rows(data);
  assert.throws(() => save.planBatch(data, snapshot, rows, 'subtract', '3'), /negativa/);
  assert.throws(() => save.planBatch(data, snapshot, rows, 'set', '1.1'));
  assert.throws(() => save.planBatch(data, snapshot, [{ p: ['party', '_gold', '1'] }], 'set', '2'));
  assert.deepEqual(
    save.planBatch(data, snapshot, rows, 'subtract', '2').map((r) => r.v),
    [6, undefined],
  );
  assert.deepEqual(data, snapshot);
});
test('Mixed drafts, wrapped variables, literal replacements, invalid rows and duplicate selection', () => {
  const data = { variables: { _data: { '@a': [null, 3, 'Lago Sul', true] } } },
    rows = save.rows(data);
  const drafts = rows.map((r, i) => ({ ...r, draft: ['8', 'Serra', 'false'][i] }));
  assert.deepEqual(
    save.planBatch(data, data, drafts, 'draft').map((r) => r.v),
    [8, 'Serra', false],
  );
  assert.deepEqual(
    save.planBatch(data, data, [rows[1], rows[1]], 'replace', '$&', 'Lago').map((r) => r.v),
    ['$& Sul'],
  );
  assert.throws(() => save.planBatch(data, data, rows, 'set', '8'));
  assert.throws(() => save.planBatch(data, data, [{ ...rows[0], value: 1 }], 'set', '8'), /mudou/);
});
