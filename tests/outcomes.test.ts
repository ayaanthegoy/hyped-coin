import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_EXIT, firstSignal, HOUR, outcomeOf, simulateExit, valueAt, wilson, type Point } from '../server/research/outcomes.js';

const MIN = 60_000;
const series = (pts: [number, number, number?][]): Point[] => pts.map(([m, mcap, score]) => ({ t: m * MIN, mcap, score: score ?? null }));

test('wilson interval matches known values', () => {
  const w = wilson(10, 100);
  assert.equal(w.p, 0.1);
  assert.ok(Math.abs(w.lo - 0.0552) < 0.001 && Math.abs(w.hi - 0.1744) < 0.001);
  assert.deepEqual(wilson(0, 0), { p: 0, lo: 0, hi: 0 });
  assert.ok(wilson(0, 50).lo === 0 && wilson(0, 50).hi > 0);
});

test('valueAt carries the last value forward', () => {
  const s = series([[0, 30], [10, 60], [20, 15]]);
  assert.equal(valueAt(s, -1), null);
  assert.equal(valueAt(s, 15 * MIN), 60);
  assert.equal(valueAt(s, 99 * MIN), 15);
});

test('signal uses the first crossing and enters at least 60s later (no lookahead)', () => {
  const s = series([[0, 30, 10], [1, 40, 75], [1.5, 45, 80], [3, 50, 90]]);
  const sig = firstSignal(s, 70)!;
  assert.equal(sig.signalT, 1 * MIN);
  // The 1.5-min snapshot is too soon; entry is the 3-min snapshot.
  assert.equal(sig.entryT, 3 * MIN);
  assert.equal(sig.entryMcap, 50);
  assert.equal(firstSignal(s, 95), null);
});

test('signal on the last snapshot enters at the carried-forward value', () => {
  const s = series([[0, 30, 10], [5, 40, 75]]);
  const sig = firstSignal(s, 70)!;
  assert.equal(sig.entryT, 6 * MIN);
  assert.equal(sig.entryMcap, 40);
});

test('outcome: fixed horizons and max multiple within 24h only', () => {
  const s = series([[0, 100], [30, 250], [120, 50], [25 * 60, 5000]]);
  const o = outcomeOf(s, 0, 100);
  assert.equal(o.at1h, 2.5);
  assert.equal(o.at6h, 0.5);
  assert.equal(o.at24h, 0.5);
  assert.equal(o.max24h, 2.5);
  assert.ok(o.hit2x && !o.hit5x && !o.hit10x);
});

test('exit rule: take profit, stop loss with gap, time exit, and costs', () => {
  const tp = simulateExit(series([[0, 100], [10, 210]]), 0, 100);
  assert.equal(tp.reason, 'tp');
  assert.ok(Math.abs(tp.ret - (2.1 * 0.98 * 0.98 - 1)) < 1e-9);
  const sl = simulateExit(series([[0, 100], [10, 20]]), 0, 100);
  assert.equal(sl.reason, 'sl');
  assert.ok(sl.ret < -0.8); // gapped through the -50% stop
  const time = simulateExit(series([[0, 100], [10, 120]]), 0, 100);
  assert.equal(time.reason, 'time');
  assert.ok(Math.abs(time.ret - (1.2 * 0.98 * 0.98 - 1)) < 1e-9);
  assert.equal(DEFAULT_EXIT.horizonMs, 24 * HOUR);
});
