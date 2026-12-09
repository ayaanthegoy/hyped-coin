import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeCall, priceAt, type Candle } from '../server/telegram/grade.js';

const T0 = 1_800_000_000; // seconds, minute-aligned
const c = (minute: number, o: number, h: number, l: number, cl: number): Candle => [T0 + minute * 60, o, h, l, cl];
const callT = (T0 + 10 * 60) * 1000 + 15_000; // call posted at minute 10 + 15 s
const NOW = (T0 + 3 * 86400) * 1000;

test('priceAt carries the last closed candle forward', () => {
  const s = [c(0, 1, 1, 1, 1), c(5, 1, 2, 1, 2)];
  assert.equal(priceAt(s, (T0 + 3 * 60) * 1000), 1);
  assert.equal(priceAt(s, (T0 + 6 * 60) * 1000), 2);
  assert.equal(priceAt(s, (T0 - 60) * 1000), null);
});

test('entry uses the price at call + 60 s, never the spike that happens later in that minute', () => {
  // Trades before the call at 1.0; the call minute itself spikes to 3 but closes after entry time.
  const s = [c(9, 1, 1, 1, 1), c(11, 1, 3, 1, 3), c(30, 3, 3, 2, 2)];
  const g = gradeCall(s, callT, NOW);
  assert.equal(g.status, 'graded');
  assert.equal(g.entryPrice, 1); // minute-11 candle had not closed by call+60 s
  assert.equal(g.maxMult24h, 3);
  assert.equal(g.hit2x, true);
  assert.equal(g.hit5x, false);
  assert.equal(g.minutesToPeak, 19); // the minute-11 candle began before entry, so its high is excluded; the peak is minute 30
});

test('no trade near the call → no_price (counted, not dropped)', () => {
  const s = [c(-500, 1, 1, 1, 1), c(200, 1, 1, 1, 1)];
  assert.deepEqual(gradeCall(s, callT, NOW), { status: 'no_price' });
});

test('stale last trade → waits for the first trade after the call', () => {
  const s = [c(-100, 5, 5, 5, 5), c(20, 2, 2, 2, 2)];
  const g = gradeCall(s, callT, NOW);
  assert.equal(g.entryPrice, 2);
  assert.ok(g.entryLagMs! > 0);
});

test('late call: price had already tripled in the hour before the post', () => {
  const s = [c(-60, 1, 1, 1, 1), c(-30, 1, 3, 1, 3), c(9, 3, 3, 3, 3), c(40, 3, 3, 0.2, 0.2)];
  const g = gradeCall(s, callT, NOW);
  assert.ok(Math.abs(g.preRun1h! - 2) < 1e-9);
  assert.equal(g.collapsed24h, true);
  assert.ok(Math.abs(g.mult24h! - 0.2 / 3) < 1e-9);
});

test('horizons in the future are null (no look-ahead)', () => {
  const s = [c(9, 1, 1, 1, 1)];
  const g = gradeCall(s, callT, callT + 2 * 3_600_000);
  assert.equal(g.mult1h, 1);
  assert.equal(g.mult6h, null);
  assert.equal(g.mult24h, null);
  assert.equal(g.collapsed24h, false);
});
