import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pfHypeV0, PF_HYPE_VERSION } from '../server/research/pfHypeV0.js';
import { sampled } from '../server/research/pumpfunCohort.js';
import { curveMcapSol, curveProgressPct, decodeCurve, CURVE_TOKENS } from '../server/research/solana.js';

const quiet = { inflowSol5m: 0, mcapRatio5m: 1, bondingPctPerMin: 0, txPerMin: null, socials: null, drawdownFromPeak: 0 };

test('pf-hype-0 is frozen: version and known values', () => {
  assert.equal(PF_HYPE_VERSION, 'pf-hype-0');
  assert.equal(pfHypeV0(quiet).score, 0);
  const max = pfHypeV0({ inflowSol5m: 20, mcapRatio5m: 3, bondingPctPerMin: 2, txPerMin: 30, socials: 3, drawdownFromPeak: 0 });
  assert.equal(max.score, 100);
  // Being sold off (>50% below peak) cuts the score by 40%.
  assert.equal(pfHypeV0({ inflowSol5m: 20, mcapRatio5m: 3, bondingPctPerMin: 2, txPerMin: 30, socials: 3, drawdownFromPeak: 0.6 }).score, 60);
});

test('pf-hype-0 ignores bad inputs and outflows', () => {
  assert.equal(pfHypeV0({ ...quiet, inflowSol5m: -5, mcapRatio5m: 0.2 }).score, 0);
  assert.equal(pfHypeV0({ ...quiet, mcapRatio5m: Number.NaN }).score, 0);
  const s = pfHypeV0({ ...quiet, inflowSol5m: 1e9 });
  assert.equal(s.components.inflow, 1);
});

test('bonding curve decoding and market cap', () => {
  const b = Buffer.alloc(49);
  const put = (o: number, v: bigint) => b.writeBigUInt64LE(v, o);
  put(8, 1_073_000_000_000_000n); // virtual tokens
  put(16, 30_000_000_000n); // virtual SOL (30)
  put(24, BigInt(CURVE_TOKENS)); // nothing sold yet
  put(32, 0n);
  put(40, 1_000_000_000_000_000n);
  b[48] = 0;
  const c = decodeCurve(b.toString('base64'))!;
  assert.ok(Math.abs(curveMcapSol(c)! - 27.959) < 0.01); // pump.fun's ~28 SOL starting cap
  assert.equal(curveProgressPct(c), 0);
  assert.equal(curveProgressPct({ ...c, complete: true }), 100);
  // Same answer from the starting reserves: half the standard curve sold.
  const half = { ...c, virtualTokenReserves: 1_073_000_000_000_000 - CURVE_TOKENS / 2, realTokenReserves: CURVE_TOKENS / 2 };
  assert.ok(Math.abs(curveProgressPct(half, 1_073_000_000_000_000) - 50) < 1e-6);
  assert.ok(Math.abs(curveProgressPct(half) - 50) < 1e-6);
  // Mayhem-style curve with different reserves: 176M of 793M sold.
  const mayhem = { ...c, virtualTokenReserves: 896_830_678_302_525, realTokenReserves: 616_930_678_302_525 };
  assert.ok(Math.abs(curveProgressPct(mayhem, 1_073_000_000_000_000) - 22.2) < 0.1);
  assert.equal(decodeCurve(Buffer.alloc(10).toString('base64')), null);
});

test('sampling is deterministic and roughly proportional', () => {
  const mints = Array.from({ length: 4000 }, (_, i) => `mint${i}pump`);
  assert.equal(mints.filter((m) => sampled(m, 1)).length, 4000);
  const share = mints.filter((m) => sampled(m, 0.25)).length / 4000;
  assert.ok(share > 0.22 && share < 0.28);
  assert.equal(sampled('abc', 0.25), sampled('abc', 0.25));
});
