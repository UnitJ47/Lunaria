'use strict';
const assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs');
const turbo = require('../public/turbo.js'),
  core = require('../public/engine.js');
let fast = 0,
  slow = 0,
  local = 0,
  fail = false;
const memory = new Map();
const context = {
  navigator: { hardwareConcurrency: 8, deviceMemory: 8 },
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
      req.fast ? fast++ : slow++;
      return new Response(
        req.texts
          .map((t, index) =>
            JSON.stringify({
              type: 'result',
              index,
              result: fail ? { error: 'limite simulado' } : { text: 'Teste ' + t, service: 'Online' },
            }),
          )
          .join('\n') + '\n',
      );
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
  },
  NexoDB: {
    readMemory: async (keys) => new Map(keys.filter((k) => memory.has(k)).map((k) => [k, memory.get(k)])),
    writeMemory: async (rows) => {
      for (const [k, v] of rows) memory.set(k, v);
    },
  },
  Worker: class {
    postMessage({ id, args }) {
      local++;
      setTimeout(() => this.onmessage({ data: { id, result: args[1].map((t) => 'Teste ' + t) } }), 1);
    }
    terminate() {}
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('public/translator.js', 'utf8') + '\nthis.engine=TranslatorEngine;', context);
(async () => {
  const lines = Array.from({ length: 1000 }, (_, i) => 'Traveler phrase ' + i);
  let progress = 0;
  const output = await context.engine.translate(
    lines,
    'en',
    (done, total) => {
      assert.ok(done >= progress);
      assert.equal(total, 1000);
      progress = done;
    },
    { turbo: true },
  );
  assert.equal(output.size, 1000);
  assert.equal(progress, 1000);
  assert.ok(local > 0 && fast > 0);
  assert.equal(slow, 0);
  assert.ok(fast <= 25);
  console.log(
    'Turbo online simulated:',
    output.size,
    'results in',
    fast,
    'requests plus concurrent local inference.',
  );
  const count = fast,
    prior = local;
  await context.engine.translate(lines, 'en', () => {}, { turbo: true });
  assert.equal(fast, count);
  assert.equal(local, prior);
  const off = await context.engine.translate(['Offline traveler phrase'], 'en', () => {}, {
    turbo: true,
    offline: true,
  });
  assert.equal(off.size, 1);
  assert.equal(fast, count);
  assert.equal(slow, 0);
  assert.equal(local, prior + 1);
  fail = true;
  const list = Array.from({ length: 160 }, (_, i) => 'Failure recovery phrase ' + i);
  const restored = await context.engine.translate(list, 'en', () => {}, { turbo: true });
  assert.equal(restored.size, 160);
  assert.ok(local > prior + 1);
  assert.equal(slow, 0);
  assert.ok(fast - count <= 4);
  console.log('Offline mode and provider failure fallback passed.');
  assert.equal(turbo.clockText(3661000), '01:01:01');
  assert.equal(
    turbo.eta(
      [
        [0, 0],
        [5000, 50],
      ],
      50,
      5000,
    ),
    5000,
  );
  assert.equal(
    turbo.eta(
      [
        [0, 0],
        [5000, 50],
      ],
      50,
      21000,
    ),
    null,
  );
  assert.equal(turbo.eta([], 0, 0), 0);
  assert.equal(
    turbo.eta(
      [
        [0, 5],
        [1000, 10],
      ],
      10,
      1000,
    ),
    null,
  );
  console.log('Clock and ETA tests passed.');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
