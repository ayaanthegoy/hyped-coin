import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pfHypeV1, pfHype1Features, TIERS, PF_HYPE1_VERSION, type PfHype1Input } from '../server/research/pfHypeV1.js';

const MIN = 60_000;
/** A coin whose history is given as [minutesAgo, rs, mc] points; `at` carries the last point at or before then. */
function input(now: { rs: number; mc: number; ageMin: number }, hist: [number, number, number][], extra: Partial<PfHype1Input> = {}): PfHype1Input {
  const pts = [...hist].sort((a, b) => b[0] - a[0]);
  return {
    ageMs: now.ageMin * MIN,
    rs: now.rs,
    mc: now.mc,
    peak: Math.max(now.mc, ...hist.map((h) => h[2])),
    progress: Math.min(100, (now.rs / 85) * 100),
    status: 'curve',
    txPerMin: null,
    txCapped: false,
    socials: null,
    mayhem: false,
    devBuySol: 1,
    creatorCoins: 1,
    at: (ms) => {
      let s = { rs: 0, mc: 28 };
      for (const [ago, rs, mc] of pts) if (ago * MIN >= ms) s = { rs, mc };
      return s;
    },
    ...extra,
  };
}

test('version and tiers are frozen in descending strictness', () => {
  assert.equal(PF_HYPE1_VERSION, 'pf-hype-1');
  assert.deepEqual(TIERS.map((t) => t.score), [95, 90, 80, 60]);
});

test('a quiet coin scores 0', () => {
  assert.equal(pfHypeV1(input({ rs: 1, mc: 29, ageMin: 10 }, [[5, 1, 29], [1, 1, 29]])).score, 0);
});

test('a near-full curve that is holding its price reaches tier 60', () => {
  assert.equal(pfHypeV1(input({ rs: 55, mc: 120, ageMin: 20 }, [[5, 54, 118], [1, 55, 120]])).score, 60);
});

test('a vertical move near graduation by a new creator reaches tier 95', () => {
  // 72 SOL in, 3x in the last minute, 7x in 5 minutes.
  const x = input({ rs: 72, mc: 350, ageMin: 6 }, [[5, 8, 50], [1, 40, 110]]);
  assert.equal(pfHypeV1(x).score, 95);
  // The same move by a serial launcher (more than 22 coins) does not.
  assert.ok(pfHypeV1({ ...x, creatorCoins: 40 }).score < 95);
});

test('features look back only through at(), never forward', () => {
  const x = input({ rs: 30, mc: 90, ageMin: 8 }, [[5, 10, 45], [3, 20, 60], [1, 28, 80]]);
  const f = pfHype1Features(x);
  assert.equal(f.in5, 20);
  assert.equal(f.in1, 2);
  assert.equal(f.mr5, 2);
  assert.ok(Math.abs(f.mr1 - 90 / 80) < 1e-9);
  assert.equal(f.dd, 0);
});
