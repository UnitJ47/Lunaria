// Fault injection is restricted to this test VM. Real-model runs use duet-browser.py.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const { setTimeout: delay } = require('node:timers/promises');
const core = require('../public/engine.js'),
  turbo = require('../public/turbo.js');
function setup(respond, transform = (t) => 'Local ' + t) {
  const log = { http: [], cpu: [], active: 0, peak: 0, concurrent: false, cache: new Map() };
  const context = {
    navigator: { hardwareConcurrency: 8, deviceMemory: 8 },
    URL,
    location: { href: 'http://localhost/' },
    window: {},
    crypto: { subtle: { digest: async () => new Uint8Array(32).buffer } },
    AbortController,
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
    clearTimeout,
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms);
      if (ms > 5000) t.unref();
      return t;
    },
    fetch: async (url, opts) => {
      if (url === '/models/registry.json')
        return { json: async () => ({ en: { model: { url: '/model', hash: '0'.repeat(64) } } }) };
      if (url !== '/api/translate-stream') return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
      const req = JSON.parse(opts.body);
      log.http.push(req);
      log.active++;
      log.peak = Math.max(log.peak, log.active);
      try {
        return await respond(req, opts.signal, log.http.length);
      } finally {
        log.active--;
      }
    },
    Worker: class {
      postMessage({ id, args }) {
        log.cpu.push(...args[1]);
        if (log.active) log.concurrent = true;
        setTimeout(() => this.onmessage({ data: { id, result: args[1].map(transform) } }), 3);
      }
      terminate() {}
    },
    NexoDB: {
      readMemory: async () => new Map(),
      writeMemory: async (rows) => {
        for (const [k, v] of rows) log.cache.set(k, v);
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('public/translator.js', 'utf8') + '\nthis.engine=TranslatorEngine;', context);
  return { engine: context.engine, log };
}
const response = (lines) =>
  new Response(
    lines
      .map((text, index) => JSON.stringify({ type: 'result', index, result: { text, service: 'Teste' } }))
      .join('\n') + '\n{"type":"done"}\n',
  );
test('10k unique segments: partial stream, corrupted result and quota limit never advance a line twice', async () => {
  let bad, good;
  const { engine, log } = setup(async (req, signal, call) => {
    await delay(6);
    if (call >= 3) return new Response('', { status: 429 });
    if (call === 1) {
      [good, bad] = req.texts;
      return response(['Online ' + good, '�']);
    }
    return response(req.texts.map((t) => 'Online ' + t));
  });
  const input = Array.from({ length: 10000 }, (_, i) => 'Please bring the books to room ' + i + '.');
  const got = [],
    reported = [];
  const out = await engine.translate(
    input,
    'en',
    (n, total, phase, t, v, m) => {
      if (t) {
        got.push(t);
        reported.push([n, m.local + m.online + m.cached]);
      }
    },
    { turbo: true },
  );
  assert.ok(log.concurrent);
  assert.ok(log.peak <= 2);
  assert.ok(log.http.length >= 3 && log.http.length <= 4);
  assert.ok(log.http.every((r) => r.fast && r.texts.length <= 48));
  assert.equal(log.cpu.filter((t) => t === bad).length, 1);
  assert.ok(!log.cpu.includes(good));
  assert.equal(out.get(good), 'Online ' + good);
  assert.equal(out.get(bad), 'Local ' + bad);
  assert.deepEqual([...out.keys()], input);
  assert.equal(got.length, input.length);
  assert.equal(new Set(got).size, input.length);
  assert.ok(reported.every(([n, sum], i) => n === i + 1 && sum === n));
  assert.ok([...log.cache.values()].every((t) => !t.includes('�')));
  assert.equal(engine.activity.online, 0);
});
test('If the last network requests stall, abort before reassignment and finish only missing rows', async () => {
  let aborted = 0;
  const { engine, log } = setup(
    async (req, signal) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            aborted++;
            reject(new Error('cancelado'));
          },
          { once: true },
        );
      }),
  );
  const input = Array.from({ length: 520 }, (_, i) => 'Do you have a note from room ' + i + '?');
  const out = await engine.translate(input, 'en', () => {}, { turbo: true });
  assert.equal(aborted, 2);
  assert.equal(log.http.length, 2);
  assert.equal(out.size, input.length);
  assert.equal(log.cpu.length, input.length);
  assert.equal(new Set(log.cpu).size, input.length);
  assert.equal(log.active, 0);
});
test('Automatic mode overlaps unsupported script requests with English inference', async () => {
  const { engine, log } = setup(async (req) => {
    await delay(12);
    return response(req.texts.map((t) => 'Online ' + t));
  });
  const mixed = ['The door is open', 'I found my keys', 'مرحباً'];
  const out = await engine.translate(mixed, 'auto', () => {}, { turbo: true });
  assert.ok(log.concurrent);
  assert.ok(log.cpu.includes(mixed[1]));
  assert.deepEqual(log.http[0].texts, [mixed[2]]);
  assert.equal(log.http[0].sourceLanguage, 'auto');
  assert.deepEqual([...out.keys()], mixed);
});
test('Invalid output is retried before the first progress event, with no network on local mode', async () => {
  let tries = 0;
  const { engine, log } = setup(null, (t) => (++tries === 1 ? 'Texto �' : 'Resultado recuperado'));
  const reported = [];
  const out = await engine.translate(
    ['Open this window please'],
    'en',
    (n, total, phase, t, v) => {
      if (t) reported.push(v);
    },
    { offline: true },
  );
  assert.deepEqual(reported, ['Resultado recuperado']);
  assert.deepEqual([...out.values()], reported);
  assert.equal(tries, 2);
  assert.equal(log.http.length, 0);
});
