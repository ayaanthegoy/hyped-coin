import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axisMoney, toChartBars, visibleRange } from '../web/src/lib/chartData';
import { buildCandles, type Candle, type Run } from '../web/src/lib/coinView';

const C = (t: number, o: number, c: number, h = Math.max(o, c), l = Math.min(o, c)): Candle => ({ t, o, h, l, c, n: 3, r: 1 });

test('chart bars: time in seconds; missing intervals become empty slots so the time axis stays honest', () => {
  const { bars, index } = toChartBars([C(0, 1, 2), C(15_000, 2, 3), C(60_000, 3, 1)], 15_000);
  assert.deepEqual(bars.map((b) => b.time), [0, 15, 30, 45, 60]);
  assert.deepEqual(index, [0, 1, -1, -1, 2]);
  assert.ok(!('open' in bars[2]));
  // Long gaps are capped, keeping the slots nearest the next candle.
  const capped = toChartBars([C(0, 1, 1), C(15_000 * 100, 1, 1)], 15_000, 3);
  assert.deepEqual(capped.bars.map((b) => b.time), [0, 1455, 1470, 1485, 1500]);
});

test('axis money: 3 significant figures so neighbouring ticks differ', () => {
  assert.equal(axisMoney(3120, 'usd', null), '$3.12K');
  assert.equal(axisMoney(3180, 'usd', null), '$3.18K');
  assert.equal(axisMoney(1_250_000, 'usd', null), '$1.25M');
  assert.equal(axisMoney(415, 'usd', null), '$415');
  assert.equal(axisMoney(3120, 'sol', 120), '26.0 SOL');
});

test('visible range: robust over the bars in view; a reversing spike is clipped and reported', () => {
  const cs = [C(0, 100, 101), C(15e3, 101, 100.5), C(30e3, 100.5, 101.5), C(45e3, 101.5, 101), C(60e3, 101, 86), C(75e3, 86, 100.8), C(90e3, 100.8, 101.2)];
  const { index } = toChartBars(cs, 15_000);
  const v = visibleRange(cs, index, 0, index.length - 1, false)!;
  assert.ok(v.min > 86);
  assert.deepEqual([...v.big].sort(), [4, 5]);
  const lg = visibleRange(cs, index, 0, index.length - 1, true)!;
  assert.ok(lg.min > 86 && lg.max < 110);
  assert.equal(visibleRange(cs, index, 50, 60, false), null, 'nothing in view');
});

test('candles only where sample times fall: 1-minute snapshots make no 30-second candles in between', () => {
  // One run of 4 snapshots a minute apart at the same price.
  const runs: Run[] = [{ t0: 0, t1: 180_000, p: 10, v: 10, n: 4 }];
  assert.deepEqual(buildCandles(runs, 30_000).map((c) => c.t), [0, 60_000, 120_000, 180_000]);
  assert.deepEqual(buildCandles(runs, 60_000).map((c) => [c.t, c.n]), [[0, 1], [60_000, 1], [120_000, 1], [180_000, 1]]);
  // The page's 3 s sampling still fills every 30 s interval.
  const page: Run[] = [{ t0: 0, t1: 87_000, p: 10, v: 10, n: 30 }];
  assert.deepEqual(buildCandles(page, 30_000).map((c) => c.n), [10, 10, 10]);
});

test('trades and volume: counted where each run starts; unknown when any run lacks them', () => {
  const runs: Run[] = [
    { t0: 0, t1: 6_000, p: 10, v: 10, n: 3, k: 1, vol: 0.5 },
    { t0: 9_000, t1: 12_000, p: 11, v: 11, n: 2, k: 2, vol: 1.25 },
    { t0: 31_000, t1: 31_000, p: 12, v: 12, n: 1 },
  ];
  const c = buildCandles(runs, 30_000);
  assert.equal(c[0].k, 3);
  assert.equal(c[0].vol, 1.75);
  assert.equal(c[1].k, undefined, 'page samples carry no trade data');
});

test('seeding: server runs go before the page’s own record and are marked; the page record wins on overlap', async () => {
  const { seedHistory, fromWire, recordHistory } = await import('../web/src/lib/coinView');
  const h = new Map();
  const base = 1_800_000_000_000;
  // Page has recorded from base.
  recordHistory(h, [{ mint: 'A', mcUsd: 3600, source: 'pumpfun' } as never], base, 120);
  const server = fromWire([[-300_000, -120_001, 29, 61, 3, 1.5], [-120_000, 2_000, 30, 41, 1, 0.2]], base, 120, 'trades');
  seedHistory(h, 'A', server, base);
  const e = h.get('A');
  assert.equal(e.runs.length, 3);
  assert.equal(e.runs[0].src, 'trades');
  assert.equal(e.runs[1].t1, base - 1, 'cut at the page’s first own sample');
  assert.equal(e.runs[1].k, undefined, 'a cut run’s trade count is no longer exact');
  assert.equal(e.runs[2].src, undefined);
  assert.equal(e.seededUntil, base);
  assert.equal(e.start, base - 300_000);
  // The next board refresh never extends a server run.
  const c = buildCandles(e.runs, 30_000);
  assert.equal(c[0].src, 'trades');
  assert.equal(c[0].k, 3);
});
