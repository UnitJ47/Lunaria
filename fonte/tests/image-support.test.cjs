const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const listeners = {};
const fakeDocument = {
  readyState: 'loading',
  addEventListener(name, fn) { listeners[name] = fn; },
  scripts: [],
  head: { append() {} },
  createElement() { return { width: 0, height: 0, getContext() { return { drawImage() {}, set imageSmoothingEnabled(v) {}, set imageSmoothingQuality(v) {} }; } }; },
  getElementById() { return null; }
};
const window = {};
const context = { window, document: fakeDocument, URL, TextEncoder, console, setTimeout, clearTimeout, DOMException };
vm.runInNewContext(fs.readFileSync('public/image-translation.js', 'utf8'), context);
const core = window.GuardatextoImageCore;
assert.ok(core, 'Image helpers must be exported for tests');

assert.equal(core.isSupportedImage({ name: 'scene.png', type: 'image/png' }), true);
assert.equal(core.isSupportedImage({ name: 'scene.jpeg', type: 'image/jpeg' }), true);
assert.equal(core.isSupportedImage({ name: 'scene.webp', type: 'image/webp' }), true);
assert.equal(core.isSupportedImage({ name: 'scene.gif', type: 'image/gif' }), true);
assert.equal(core.isSupportedImage({ name: 'scan.tiff', type: '' }), true);
assert.equal(core.isSupportedImage({ name: 'drawing.avif', type: 'image/avif' }), true);
assert.equal(core.isSupportedImage({ name: 'not-a-picture.txt', type: 'text/plain' }), false);
assert.equal(core.mimeFor({ name: 'a.JPEG' }), 'image/jpeg');
assert.equal(core.mimeFor({ name: 'a.webp' }), 'image/webp');
assert.equal(core.mimeFor({ name: 'a.png' }), 'image/png');
assert.equal(core.mimeFor({ name: 'a.gif', type: 'image/gif' }), 'image/png');
assert.equal(core.outputNameFor({ name: 'scan.tiff', type: 'image/tiff' }, 'image/png'), 'scan.png');
assert.equal(core.outputNameFor({ name: 'photo.jpg', type: 'image/jpeg' }, 'image/jpeg'), 'photo.jpg');
assert.equal(core.MAX_PIXELS, 30000000);
const smallOCR = core.scaledOCRCanvas({ width: 540, height: 720 });
assert.equal(smallOCR.canvas.width, 1620);
assert.equal(smallOCR.canvas.height, 2160);
assert.ok(Math.abs(smallOCR.scaleX - 1 / 3) < 0.001);
const largeOCR = core.scaledOCRCanvas({ width: 6000, height: 4000 });
assert.ok(largeOCR.canvas.width <= 2800);
assert.ok(largeOCR.canvas.width * largeOCR.canvas.height <= 8000000);

const lines = core.extractLines({ blocks: [{ paragraphs: [{ lines: [
  { text: 'Hello world', confidence: 95, bbox: { x0: 10, y0: 10, x1: 80, y1: 25 } },
  { text: '   ', confidence: 95, bbox: { x0: 10, y0: 30, x1: 80, y1: 45 } },
  { text: 'Low confidence', confidence: 5, bbox: { x0: 10, y0: 50, x1: 80, y1: 65 } }
] }] }] });
assert.equal(lines.length, 1);
assert.equal(lines[0].text, 'Hello world');
assert.deepEqual(JSON.parse(JSON.stringify(lines[0].bbox)), { x0: 10, y0: 10, x1: 80, y1: 25 });
const grouped = core.groupVerticalColumns([
  { text: 'ひと', confidence: 80, bbox: { x0: 20, y0: 10, x1: 34, y1: 80 } },
  { text: '右列', confidence: 75, bbox: { x0: 2, y0: 12, x1: 16, y1: 78 } },
  { text: 'Hello', confidence: 90, bbox: { x0: 100, y0: 10, x1: 160, y1: 25 } }
]);
assert.equal(grouped.length, 2);
assert.equal(grouped.find(x => x.bbox.x0 === 2).text, 'ひと右列');

const long = 'This is a translation paragraph. '.repeat(40);
const parts = core.splitForAPI(long, 460);
assert.ok(parts.length > 1);
assert.ok(parts.every(p => Buffer.byteLength(p, 'utf8') <= 460));

const fakeCtx = { font: '', measureText(s) { return { width: [...s].length * 8 }; } };
const wrapped = core.wrapText(fakeCtx, 'Portuguese text should wrap into short lines', 100);
assert.ok(wrapped.length > 1);

const r = core.clampRect({ x0: -5, y0: 5, x1: 30, y1: 35 }, 100, 100, 3);
assert.deepEqual(JSON.parse(JSON.stringify(r)), { x: 0, y: 2, w: 33, h: 36 });
console.log('Image translation helper tests passed.');
