'use strict';
// Pure helpers shared by the browser and Node. No remote calls or dependencies.
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  if (root) root.GuardatextoTurbo = lib;
})(typeof window !== 'undefined' ? window : null, function () {
  function utf8Size(cp) { return cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4; }
  function splitUtf8(input, maxBytes = 330) {
    if (typeof input !== 'string') throw new TypeError('Texto inválido.');
    if (!Number.isInteger(maxBytes) || maxBytes < 4) throw new RangeError('Tamanho de trecho inválido.');
    if (!input) return [];
    if(input.length*3<=maxBytes)return [input];
    const chunks = [];
    let start = 0, end = 0, bytes = 0, boundary = -1;
    while (end < input.length) {
      const cp = input.codePointAt(end);
      const step = cp > 0xffff ? 2 : 1;
      const add = utf8Size(cp);
      if (bytes > 0 && bytes + add > maxBytes) {
        const pos = boundary >= start + (end - start) / 2 ? boundary : end;
        chunks.push(input.slice(start, pos));
        start = pos;
        bytes = 0;
        boundary = -1;
        // Only scan the residual fragment, bounded by maxBytes.
        for (let i = start; i < end;) {
          const c = input.codePointAt(i), n = c > 0xffff ? 2 : 1;
          bytes += utf8Size(c);
          if (/\s/u.test(String.fromCodePoint(c))) boundary = i + n;
          i += n;
        }
      }
      bytes += add;
      if (/\s/u.test(String.fromCodePoint(cp))) boundary = end + step;
      end += step;
    }
    if (start < end) chunks.push(input.slice(start));
    return chunks;
  }
  function encodedLength(str) {
    // The remote service uses a URL with query parameters: count percent-encoded bytes.
    try { return encodeURIComponent(str).length; }
    catch { return [...str].reduce((n, ch) => n + 3 * utf8Size(ch.codePointAt(0)), 0); }
  }
  function batchUnits(units, maxItems = 48, maxEncoded = 6000) {
    if (!Number.isInteger(maxItems) || maxItems < 1 || !Number.isInteger(maxEncoded) || maxEncoded < 1) throw new RangeError('Limites de lote inválidos.');
    const batches = [];
    let batch = [], cost = 0;
    for (const unit of units) {
      const size = encodedLength(unit.text) + 8;
      if (batch.length && (batch.length >= maxItems || cost + size > maxEncoded)) {
        batches.push(batch); batch = []; cost = 0;
      }
      batch.push(unit); cost += size;
      if (batch.length >= maxItems || cost >= maxEncoded) {
        batches.push(batch); batch = []; cost = 0;
      }
    }
    if (batch.length) batches.push(batch);
    return batches;
  }
  class ProgressTracker {
    constructor(ownerLengths, occurrences) {
      this.remaining = ownerLengths.slice();
      this.occurrences = occurrences.slice();
      this.totalUnits = ownerLengths.reduce((n, x) => n + x, 0);
      this.totalFragments = occurrences.reduce((n, x) => n + x, 0);
      this.doneUnits = 0; this.doneFragments = 0;
      this.completed = new Set();
      this.seen = new Set();
    }
    mark(unitId, ownerId) {
      if (this.seen.has(unitId)) return false;
      if (!Number.isInteger(ownerId) || ownerId < 0 || ownerId >= this.remaining.length || this.remaining[ownerId] <= 0) throw new RangeError('Dono de trecho inválido.');
      this.seen.add(unitId); this.doneUnits++;
      this.remaining[ownerId]--;
      if (this.remaining[ownerId] === 0) {
        this.completed.add(ownerId);
        this.doneFragments += this.occurrences[ownerId];
      }
      return true;
    }
    get percent() { return this.totalFragments ? Math.round(100 * this.doneFragments / this.totalFragments) : 100; }
  }
  class LruCache {
    constructor(maxSize = 5000, ttlMs = 1800000, clock = () => Date.now()) {
      this.maxSize = maxSize; this.ttlMs = ttlMs; this.clock = clock;
      this.map = new Map();
    }
    get(key) {
      const entry = this.map.get(key);
      if (!entry) return undefined;
      if (entry.until <= this.clock()) { this.map.delete(key); return undefined; }
      this.map.delete(key); this.map.set(key, entry);
      return entry.value;
    }
    set(key, value) {
      if (this.maxSize <= 0) return;
      this.map.delete(key);
      this.map.set(key, { value, until: this.clock() + this.ttlMs });
      while (this.map.size > this.maxSize) this.map.delete(this.map.keys().next().value);
    }
    clear() { this.map.clear(); }
    get size() { return this.map.size; }
  }
  // Consecutive no-progress passes are bounded; successful passes reset the counter.
  function nextRetry(job, now=Date.now()) {
    const current=Math.max(0,Number(job.done)||0), best=Math.max(0,Number(job.bestDone)||0);
    const stagnant=current>best?0:(Number(job.stagnant)||0)+1;
    const tries=(Number(job.tries)||0)+1;
    return {bestDone:Math.max(best,current),stagnant,tries,status:job.kind==='text'?(tries>=2?'error':'wait'):(stagnant>=3?'error':'wait'),retryAt:now+(job.kind==='text'?Math.min(120,3*2**Math.min(6,stagnant)):Math.min(180,20*2**Math.min(4,stagnant)))*1000};
  }
  function clockText(ms) {
    const n=Math.max(0,Math.floor(ms/1000));
    const pad=v=>String(v).padStart(2,'0');
    return pad(Math.floor(n/3600))+':'+pad(Math.floor(n/60)%60)+':'+pad(n%60);
  }
  // ETA uses actual completed units, excludes the resumed checkpoint, and avoids
  // inventing a prediction while the total is unknown or progress is stalled.
  function eta(samples,remaining,now=Date.now()) {
    if(!remaining)return 0;
    if(samples.length<2)return null;
    const first=samples[0],last=samples.at(-1),elapsed=last[0]-first[0];
    if(elapsed<2000||now-last[0]>15000||last[1]<=first[1])return null;
    return remaining*elapsed/(last[1]-first[1]);
  }
  // Keep similar lengths together for the neural backend, but spread heavy
  // batches throughout a queue. Each count bucket is visited exactly once per round.
  function distribute(batches) {
    if (batches.length < 2) return batches;
    const rounds = Math.ceil(batches.length / 8), columns = Math.ceil(batches.length / rounds);
    const out=[];
    for(let i=0;i<rounds;i++){
      for(let j=columns-1;j>=0;j--){
        const k=j*rounds+i;
        if(k<batches.length)out.push(batches[k]);
      }
    }
    return out;
  }
  // Map.keys().next() rescans deleted cells on repeated eviction in a large JS Map.
  class RingMemory extends Map {
    constructor(capacity) { super(); this.limit=capacity; this.keysByAge=[]; this.cursor=0; }
    set(k,v){
      if(!this.has(k)){
        if(this.size>=this.limit)super.delete(this.keysByAge[this.cursor]);
        this.keysByAge[this.cursor]=k;
        this.cursor=(this.cursor+1)%this.limit;
      }
      return super.set(k,v);
    }
    clear(){super.clear();this.keysByAge=[];this.cursor=0;}
  }
  return { distribute, RingMemory, splitUtf8, batchUnits, encodedLength, ProgressTracker, LruCache, nextRetry, clockText, eta };
});
