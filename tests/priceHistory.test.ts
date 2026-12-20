import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { attachHistory, BOARD_MAX, PriceHistory, RECENT_MAX, type HistorySource } from '../server/history/priceHistory';

const T = 1_800_000_000_000;
const up = { connected: true, reconnects: 0, lastMessageAt: T };

test('snapshots fold into runs of equal prices; a gap ends a run', () => {
  const h = new PriceHistory();
  for (let i = 0; i < 5; i++) h.snapshot('A', T + i * 60_000, 30.00001);
  h.snapshot('A', T + 5 * 60_000, 31);
  h.snapshot('A', T + 20 * 60_000, 31); // 15 min later: new run
  assert.deepEqual(h.snapRuns('A'), [
    [T, T + 4 * 60_000, 30, 5],
    [T + 5 * 60_000, T + 5 * 60_000, 31, 1],
    [T + 20 * 60_000, T + 20 * 60_000, 31, 1],
  ]);
});

test('recent: starts when the feed came up; price at start is the board price when no trade since', () => {
  const h = new PriceHistory();
  h.probeFeed(up, T);
  const now = T + 60_000;
  h.trade('A', T + 30_000, 40, 0.5);
  h.trade('A', T + 31_000, 40, 0.25);
  h.trade('A', T + 45_000, 42, 1);
  const r = h.recentRuns('A', now, T - 3_600_000, 38, true)!;
  assert.deepEqual(r.map((x) => [x[0] - T, x[2], x[4], x[5]]), [
    [0, 38, 0, 0],
    [30_000, 40, 2, 0.75],
    [45_000, 42, 1, 1],
  ]);
  assert.equal(r[2][1], now);
  // 15 s at 3 s sampling = 6 samples (as the page would have taken)
  assert.equal(r[2][3], 6);
});

test('recent: none while the feed is down; restarts the window after a reconnect', () => {
  const h = new PriceHistory();
  h.probeFeed({ ...up, connected: false }, T);
  assert.equal(h.recentRuns('A', T + 1000, 0, 10, true), null);
  h.probeFeed(up, T);
  h.probeFeed({ ...up, reconnects: 1, lastMessageAt: T + 100_000 }, T + 100_000);
  const r = h.recentRuns('A', T + 160_000, 0, 10, true)!;
  assert.equal(r[0][0], T + 100_000);
});

test('recent: window is 5 minutes and at most RECENT_MAX changes per coin', () => {
  const h = new PriceHistory();
  h.probeFeed(up, T - 3_600_000);
  for (let i = 0; i < 2000; i++) h.trade('A', T + i * 100, 10 + (i % 2), 0.01);
  h.prune(T + 200_000);
  const r = h.recentRuns('A', T + 200_000, 0, 10, true)!;
  assert.ok(r.length <= RECENT_MAX);
  // The cap dropped older changes: the window starts at the first one kept, at its own price (not a guess).
  assert.equal(r[0][0], T + (2000 - RECENT_MAX) * 100);
  assert.equal(r[0][2], 10 + ((2000 - RECENT_MAX) % 2));
  // A quiet coin: 5-minute window.
  h.trade('Q', T + 10_000, 5, 1);
  h.prune(T + 600_000);
  const q = h.recentRuns('Q', T + 600_000, 0, 5, true)!;
  assert.equal(q[0][0], T + 600_000 - 5 * 60_000);
  assert.equal(q[0][2], 5);
});

test('rebuild reads only snapshot rows with mc from the day files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-'));
  const f = path.join(dir, 'pumpfun-x.ndjson');
  fs.writeFileSync(
    f,
    [
      JSON.stringify({ t: new Date(T - 60_000).toISOString(), mint: 'A', mc: 30.5, rs: 1 }),
      JSON.stringify({ t: new Date(T - 50_000).toISOString(), ev: 'launch', mint: 'A', mc: 99 }),
      JSON.stringify({ t: new Date(T - 40_000).toISOString(), mint: 'B', rs: 2 }),
      'not json',
    ].join('\n'),
  );
  const h = new PriceHistory();
  h.snapshot('A', T, 31);
  await h.rebuildFrom([f], T);
  assert.deepEqual(h.snapRuns('A')!.map((r) => r[2]), [30.5, 31]);
  assert.equal(h.snapRuns('B'), null);
});

test('attach: hooks set on the source; recent answers board mints, times relative to base; switch frees and detaches', async () => {
  const src: HistorySource = {
    priceListener: null,
    priceInfo: (m) => (m === 'A' ? { createdAt: Date.now() - 600_000, curve: true, mcSol: 33 } : m === 'G' ? { createdAt: 0, curve: false, mcSol: 400 } : null),
    tradeStats: () => ({ connected: true, reconnects: 0, lastMessageAt: Date.now() }),
    solPriceUsd: () => 120,
  };
  const a = attachHistory(src, '/nonexistent', { reportMs: 3_600_000 });
  await a.rebuilt;
  assert.ok(src.priceListener);
  src.priceListener!.snapshot('G', Date.now() - 60_000, 400);
  a.boardSample('D', Date.now() - 30_000, 9_000);
  a.boardSample('D', Date.now() - 3_000, 9_500);
  const out = (await a.recent(['A', 'G', 'D', 'X']))!;
  assert.equal(out.solUsd, 120);
  // A: feed up for 0 s, nothing yet; G: held snapshots; D: the board's own USD record; X: nothing known
  assert.deepEqual(out.coins.map((c) => [c[0], c[2]]), [['G', 'snapshots'], ['D', 'board']]);
  assert.deepEqual(out.coins[1][1].map((r) => r[2]), [9000, 9500]);
  assert.ok(out.coins[0][1][0][0] <= 0);
  // Off at run time: hooks detached, memory freed, endpoints answer nothing; on again: hooks back.
  assert.equal(a.setEnabled(false), false);
  assert.equal(src.priceListener, null);
  assert.equal(await a.recent(['G', 'D']), null);
  assert.equal(a.coinHistory('G'), null);
  assert.deepEqual(a.history.counts(), { snapCoins: 0, snapRuns: 0, recentCoins: 0, recentChanges: 0, boardCoins: 0, boardRuns: 0 });
  a.boardSample('D', Date.now(), 1);
  assert.equal(a.history.counts().boardCoins, 0, 'nothing collected while off');
  assert.equal(a.setEnabled(true), true);
  assert.ok(src.priceListener);
  a.stop();
  assert.equal(src.priceListener, null);
  // Started off (HISTORY=off)
  const off = attachHistory(src, '/nonexistent', { enabled: false, reportMs: 3_600_000 });
  assert.equal(src.priceListener, null);
  off.stop();
});

test('recent build yields: a large board is built in slices, not one event-loop turn', async () => {
  const src: HistorySource = { priceListener: null, priceInfo: () => null, tradeStats: () => null, solPriceUsd: () => 120 };
  const a = attachHistory(src, '/nonexistent', { reportMs: 3_600_000 });
  const t = Date.now();
  const mints = Array.from({ length: 20_000 }, (_, i) => `M${i}`);
  for (const m of mints) for (let k = 0; k < 20; k++) a.boardSample(m, t - 290_000 + k * 14_000, 1000 + k);
  let ticks = 0;
  const iv = setInterval(() => ticks++, 1);
  const r = (await a.recent(mints))!;
  clearInterval(iv);
  a.stop();
  assert.equal(r.coins.length, 20_000);
  assert.ok(ticks > 0, 'timers ran while it was building');
});

test('board-priced ring: runs of equal prices, 5-minute window, bounded per coin', () => {
  const h = new PriceHistory();
  for (let i = 0; i < 1_000; i++) h.boardSample('D', T + i * 3_000, 100 + (i % 2));
  assert.ok(h.counts().boardRuns <= BOARD_MAX + 100);
  const r = h.boardRuns('D', T + 999 * 3_000)!;
  assert.ok(r.length <= BOARD_MAX);
  assert.ok(r[0][0] >= T + 999 * 3_000 - 5 * 60_000);
  const q = new PriceHistory();
  for (let i = 0; i < 10; i++) q.boardSample('Q', T + i * 3_000, 50);
  assert.deepEqual(q.boardRuns('Q', T + 27_000), [[T, T + 27_000, 50, 10]]);
  q.prune(T + 27_000 + 6 * 60_000);
  assert.equal(q.counts().boardCoins, 0);
});

test('trade ring stays bounded and O(1) per trade (chunked trimming)', () => {
  const h = new PriceHistory();
  h.probeFeed(up, T - 3_600_000);
  const started = performance.now();
  for (let i = 0; i < 200_000; i++) h.trade('A', T + i, 10 + (i % 2), 0.01);
  const ms = performance.now() - started;
  assert.ok(h.counts().recentChanges <= RECENT_MAX + 100);
  assert.ok(ms < 1_000, `200k trades took ${Math.round(ms)} ms`);
});

test('recorder: a throwing price hook never stops recording', async () => {
  const { PumpfunCohort } = await import('../server/research/pumpfunCohort');
  const { ResearchStore } = await import('../server/research/store');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cohort-'));
  const store = new ResearchStore(dir);
  const cohort = new PumpfunCohort(store, {} as never, null, { sampleRate: 1, maxTracked: 10 });
  const now = Date.now();
  const coin = {
    mint: 'MintA', curve: 'CurveA', creator: 'Dev', uri: null, createdAt: now - 120_000, mayhem: false, vTok0: null,
    base: { t: now - 120_000, rs: 1, mc: 30 }, hist: [], peak: 30, last: null, status: 'curve', progress: 5,
    nextSnapAt: now, checkpoints: 0, tx: null, txCheckedRs: null, nextTxAt: now + 60_000, meta: null, metaTried: true,
    safety: null, safetyChecks: 0, liquidityUsd: null,
  };
  const c = cohort as unknown as { coins: Map<string, unknown>; record(c: unknown, now: number, mc: number, rs: number): void; onTrade(ev: unknown, slot: number): void; wallets: Map<string, unknown> };
  c.coins.set('MintA', coin);
  let calls = 0;
  cohort.priceListener = {
    snapshot: () => {
      calls++;
      throw new Error('boom');
    },
    trade: () => {
      calls++;
      throw new Error('boom');
    },
  };
  c.record(coin, now, 31, 1.2);
  c.record(coin, now + 60_000, 35, 1.5);
  c.onTrade({ mint: 'MintA', sol: 0.5, tokens: 1e6, isBuy: true, user: 'W1', ts: Math.floor(now / 1000), vSol: 31e9, vTok: 1e15, rSol: 1e9 }, 1);
  assert.equal(calls, 3, 'every hook was called');
  assert.equal(cohort.priceHookErrors, 3);
  assert.equal(cohort.stats.rows, 2, 'both snapshot rows still recorded');
  assert.equal(cohort.stats.errors, 0);
  assert.ok(c.wallets.has('MintA'), 'the trade was still counted');
  assert.equal((coin as { nextSnapAt: number }).nextSnapAt, now + 60_000 + 60_000, 'next snapshot still scheduled');
  store.stop();
});

test('graduated coins: snapshot prices held as the board shows them, never past a recorder gap', () => {
  const h = new PriceHistory();
  h.snapshot('G', T - 7 * 60_000, 400); // shown at the window start
  h.snapshot('G', T - 2 * 60_000, 410);
  const r = h.recentRuns('G', T, 0, null, false)!;
  assert.deepEqual(r.map((x) => [x[0] - T, x[1] - T, x[2]]), [
    [-300_000, -120_001, 400],
    [-120_000, 0, 410],
  ]);
  assert.equal(r[0][3], 60);
  const g = new PriceHistory();
  g.snapshot('G', T - 20 * 60_000, 5); // recorder stopped long ago: nothing honest to show
  assert.equal(g.recentRuns('G', T, 0, null, false), null);
});

test('a rebuild superseded by switching off never refills memory', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-'));
  const f = path.join(dir, 'pumpfun-x.ndjson');
  fs.writeFileSync(f, Array.from({ length: 50_000 }, (_, i) => JSON.stringify({ t: new Date(T - 60_000 + i).toISOString(), mint: `M${i % 500}`, mc: 30 + (i % 7), rs: 1 })).join('\n'));
  const h = new PriceHistory();
  const p = h.rebuildFrom([f], T);
  await new Promise((r) => setImmediate(r));
  h.clear();
  await p;
  assert.equal(h.counts().snapCoins, 0);
  assert.equal(h.stats.rebuildRows, 0);
});
