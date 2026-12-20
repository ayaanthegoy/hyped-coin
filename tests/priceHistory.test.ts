import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { attachHistory, PriceHistory, RECENT_MAX, type HistorySource } from '../server/history/priceHistory';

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

test('attach: hooks set on the source; recent answers board mints, times relative to base', async () => {
  const src: HistorySource = {
    priceListener: null,
    priceInfo: (m) => (m === 'A' ? { createdAt: Date.now() - 600_000, curve: true, mcSol: 33 } : m === 'G' ? { createdAt: 0, curve: false, mcSol: 400 } : null),
    tradeStats: () => ({ connected: true, reconnects: 0, lastMessageAt: Date.now() }),
    solPriceUsd: () => 120,
  };
  const a = attachHistory(src, '/nonexistent');
  await a.rebuilt;
  assert.ok(src.priceListener);
  src.priceListener!.snapshot('G', Date.now() - 60_000, 400);
  const out = a.recent(['A', 'G', 'X']);
  a.stop();
  assert.equal(src.priceListener, null);
  assert.equal(out.solUsd, 120);
  assert.deepEqual(out.coins.map((c) => [c[0], c[2]]), [['G', 'snapshots']]); // A: feed up for 0 s, nothing yet
  assert.ok(out.coins[0][1][0][0] <= 0);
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
