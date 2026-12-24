/** EXPLORATORY: rule checks on synthetic paths.  node --import tsx selftest.ts */
import assert from 'node:assert/strict';
import type { Signal } from './extract.js';
import { entryNew, entryOld, exitGrid, exitScale, netReturn } from './sim.js';

const M = 60_000;
const sig = (prices: number[], rs = 72, step = M): Signal => ({
  tier: 95, mint: 'x', day: 1, created: 0, t: 10 * M, p0: 100, rs,
  path: prices.map((p, i) => [10 * M + i * step, p] as [number, number]),
});

// Old entry: first price in (s+60 s, s+120 s].
assert.deepEqual(entryOld(sig([100, 110, 120])), { t: 11 * M, p: 110 });
// New entry: zone, limit −20%, gap filter (first price below 65 = failed).
assert.equal(entryNew(sig([100, 90, 85], 80)), 'outside zone');
assert.equal(entryNew(sig([100, 90, 85, 82, 81, 70])), 'not filled'); // 70 is at minute 5, outside the 4 min window
assert.deepEqual(entryNew(sig([100, 90, 79])), { t: 12 * M, p: 80 }); // fills at exactly the limit
assert.equal(entryNew(sig([100, 90, 60])), 'gapped past limit');
assert.deepEqual(entryNew(sig([100, 66])), { t: 11 * M, p: 80 }); // 66 is not more than 35% below
// Grid: stop at the recorded price; take-profit at exactly its level; 24 h otherwise.
const e = { t: 10 * M, p: 100 };
assert.deepEqual(exitGrid(sig([100, 120, 160]), e, 1.5, 0.3), [{ f: 1, m: 1.5, why: 'take-profit' }]);
assert.deepEqual(exitGrid(sig([100, 90, 40]), e, 1.5, 0.3), [{ f: 1, m: 0.4, why: 'stop' }]);
assert.deepEqual(exitGrid(sig([100, 110, 105]), e, 1.5, 0.3), [{ f: 1, m: 1.05, why: '24 h' }]);
// Scale-out: TP1 then hard stop on the remaining 50% (time exit cancelled after TP1).
let f = exitScale(sig([100, 140, 120, 110, 100, 90, 80, 70]), e);
assert.deepEqual(f.map((x) => [x.why, x.f, x.m]), [['TP1', 0.5, 1.35], ['hard stop', 0.5, 0.7]]);
// Scale-out: no TP1 within 20 min → time exit at the next price after 20 min.
f = exitScale(sig(Array.from({ length: 30 }, () => 110)), e);
assert.deepEqual(f.map((x) => x.why), ['time exit']);
// Scale-out: TP1 and TP2 at one snapshot, then the trailing stop on the last 15% at 25% below the high.
f = exitScale(sig([100, 250, 300, 220]), e);
assert.deepEqual(f.map((x) => [x.why, x.f, x.m]), [['TP1', 0.5, 1.35], ['TP2', 0.35, 2], ['trailing stop', 0.15000000000000002, 2.2]]);
// TP1 filled after 20 min would be too late: the time exit wins (no TP1 within 20 min).
f = exitScale(sig([100, ...Array.from({ length: 21 }, () => 110), 140]), e);
assert.deepEqual(f.map((x) => x.why), ['time exit']);
// Costs on both sides.
assert.ok(Math.abs(netReturn([{ f: 1, m: 1.5, why: '' }], 0.05) - (1.5 * 0.95 * 0.95 - 1)) < 1e-12);
console.log('selftest: all rule checks pass');
