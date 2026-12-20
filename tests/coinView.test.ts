import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow } from '../shared/types';
import {
  activeTier,
  badgeText,
  changeOver,
  buildCandles,
  candleGeometry,
  changeText,
  chartEvents,
  flatText,
  isFlat,
  mcView,
  priceOf,
  trapReason,
  coinState,
  HISTORY_MS,
  isDead,
  passesTier,
  reasonLine,
  recordHistory,
  spokenMoney,
  stableOrder,
  tileNameDetail,
  type Point,
} from '../web/src/lib/coinView';
import { decodeView } from '../web/src/components/coins/viewSetup';
import { liveRank } from '../web/src/lib/boardFilters';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function row(p: Partial<BoardRow> & { mint: string }): BoardRow {
  return {
    name: null, symbol: p.mint.toUpperCase(), image: null, createdAt: NOW - 10 * MIN, createdIsPool: false, stage: 'new', curvePct: 50, mcUsd: 10_000,
    change5m: null, vol5mUsd: null, buys5m: null, sells5m: null, buyers: null, top3Share: null, sniperSol: null, creatorSoldSol: null, botShare: null,
    creatorCoins: null, mayhem: false, socials: { x: null, telegram: null, web: null }, socialsKnown: true, signal: null, signalPeak: null, safety: null,
    telegram: null, source: 'recorder', ...p,
  };
}
const firing = (mint: string, tier: number, extra: Partial<BoardRow> = {}) =>
  row({ mint, signal: tier, signalPeak: tier, signalAt: iso(NOW - MIN), signalPeakAt: iso(NOW - MIN), ...extra });
const warn = { key: 'w1', text: 'Creator launched 12 coins today' };

test('state: red flag and collapse beat a signal; warnings beat a clean signal; stale signal is neutral', () => {
  assert.equal(coinState(firing('a', 90), NOW), 'signal');
  assert.equal(coinState(firing('b', 95, { safety: { score: 20, grade: 'red' } }), NOW), 'danger');
  assert.equal(coinState(firing('c', 95, { collapsed: true, drawdownPct: 85 }), NOW), 'danger');
  assert.equal(coinState(firing('d', 80, { warnings: [warn] }), NOW), 'warn');
  assert.equal(coinState(firing('e', 80, { warnings: [{ key: 'n', text: 'Info', neutral: true }] }), NOW), 'signal', 'neutral notes are not warnings');
  const stale = row({ mint: 'f', signal: 90, signalPeak: 90, signalAt: iso(NOW - 30 * MIN), signalPeakAt: iso(NOW - 30 * MIN) });
  assert.equal(activeTier(stale, NOW), null);
  assert.equal(coinState(stale, NOW), 'neutral');
});

test('badge and reason: never colour alone, red flag text always present', () => {
  assert.equal(badgeText(firing('a', 90), NOW), 'Signal 90');
  assert.equal(badgeText(firing('a', 60, { warnings: [warn] }), NOW), '! Signal 60');
  assert.equal(badgeText(firing('a', 95, { safety: { score: 20, grade: 'red' } }), NOW), '✕ Red flag');
  assert.equal(badgeText(row({ mint: 'a', collapsed: true }), NOW), '✕ Collapsed');
  assert.equal(badgeText(row({ mint: 'a' }), NOW), 'No signal');
  assert.match(reasonLine(firing('a', 95, { safety: { score: 20, grade: 'red' } }), false).text, /^✕ Red flags · safety 20/);
  assert.match(reasonLine(row({ mint: 'a', warnings: [warn, { key: 'w2', text: 'x' }] }), false).text, /^! Creator launched 12 coins today \(\+1 more\) · untested$/);
  assert.equal(reasonLine(row({ mint: 'a', safety: { score: 74, grade: 'green' } }), false).text, 'No red flags · safety 74');
  assert.equal(reasonLine(row({ mint: 'a', safety: { score: 74, grade: 'green' } }), true).text, 'Safety score needs Pro');
  assert.equal(reasonLine(row({ mint: 'a' }), false).text, 'Safety not checked yet');
});

test('accessible name: ticker is visible text, detail adds signal, flags and spoken market cap', () => {
  assert.equal(spokenMoney(25_000), '25 thousand dollars');
  assert.equal(spokenMoney(1_250_000), '1.3 million dollars');
  assert.equal(tileNameDetail(firing('sonia', 90, { mcUsd: 25_000 }), NOW), ', signal 90, market cap 25 thousand dollars, open details');
  assert.equal(tileNameDetail(firing('x', 95, { safety: { score: 20, grade: 'red' } }), NOW), ', red flags, safety 20, signal 95, market cap 10 thousand dollars, open details');
  assert.match(tileNameDetail(row({ mint: 'x', warnings: [warn] }), NOW), /no signal, 1 untested warning, /);
  assert.match(tileNameDetail(row({ mint: 'x', mcIssue: 'inconsistent', mcUsd: null }), NOW), /market cap unreliable/);
  assert.match(tileNameDetail(row({ mint: 'x', mcIssue: 'inconsistent', mcUsd: null, mayhem: true }), NOW), /market cap not sent yet/);
});

test('dead: only coins the trade feed saw idle; unknown activity is not dead', () => {
  assert.equal(isDead(row({ mint: 'a', vol5mUsd: 0, buys5m: 0, sells5m: 0 })), true);
  assert.equal(isDead(row({ mint: 'a' })), false, 'all null = unknown');
  assert.equal(isDead(row({ mint: 'a', vol5mUsd: 0, buys5m: 1, sells5m: 0 })), false);
  assert.equal(isDead(row({ mint: 'a', vol5mUsd: 0, buys5m: null, sells5m: null })), false);
});

test('tier filter: 95/90/80 use the current signal only', () => {
  assert.equal(passesTier(row({ mint: 'a' }), 0, NOW), true);
  assert.equal(passesTier(firing('a', 90), 90, NOW), true);
  assert.equal(passesTier(firing('a', 90), 95, NOW), false);
  assert.equal(passesTier(firing('a', 80), 80, NOW), true);
  assert.equal(passesTier(row({ mint: 'a', signal: 95, signalPeak: 95, signalAt: iso(NOW - 40 * MIN) }), 80, NOW), false, 'stale signal does not pass');
});

test('history: kept coins only, 10 minutes max, bad market caps skipped, left coins dropped, new arrays', () => {
  const h = new Map<string, Point[]>();
  const keep = new Set(['a', 'b']);
  for (let i = 0; i <= 12; i++) recordHistory(h, [row({ mint: 'a', mcUsd: 1000 + i }), row({ mint: 'c', mcUsd: 5 })], keep, NOW + i * MIN);
  assert.equal(h.has('c'), false, 'not kept, not recorded');
  const a = h.get('a')!;
  assert.ok(a[a.length - 1].t - a[0].t <= HISTORY_MS);
  assert.equal(a.length, 11);
  recordHistory(h, [row({ mint: 'a', mcUsd: null }), row({ mint: 'b', mcUsd: 9, mcIssue: 'inconsistent' })], keep, NOW + 13 * MIN);
  assert.equal(h.get('a')!.length, 10, 'null market cap adds no point, old points still age out');
  assert.notEqual(h.get('a'), a, 'a new array, so memoised charts redraw');
  assert.equal(h.has('b'), false);
  recordHistory(h, [], new Set(['b']), NOW + 14 * MIN);
  assert.equal(h.has('a'), false, 'coin that left the view loses its history');
});

test('price measure: SOL market cap for curve coins (a SOL/USD move is not a trade), USD for DexScreener rows', () => {
  assert.deepEqual(priceOf(row({ mint: 'a', mcUsd: 6000 }), 60), { v: 6000, p: 100 });
  assert.deepEqual(priceOf(row({ mint: 'a', mcUsd: 6000, source: 'dexscreener' }), 60), { v: 6000, p: 6000 });
  assert.equal(priceOf(row({ mint: 'a', mcUsd: null }), 60), null);
  assert.equal(priceOf(row({ mint: 'a', mcUsd: 500, mcIssue: 'inconsistent' }), 60), null, 'non-mayhem inconsistent: unreliable cap, no point');
  assert.ok(priceOf(row({ mint: 'a', mcUsd: 500, mcIssue: 'inconsistent', mayhem: true }), 60), 'mayhem: cap is right, chart it');
  // Same SOL cap, SOL price moved: the price measure is unchanged.
  const h = new Map<string, Point[]>();
  recordHistory(h, [row({ mint: 'a', mcUsd: 2351.56 })], new Set(['a']), NOW, 59.36);
  recordHistory(h, [row({ mint: 'a', mcUsd: 2353.54 })], new Set(['a']), NOW + 3000, 59.41);
  assert.equal(isFlat(h.get('a')), true);
});

test('market cap view: mayhem flagged → curve unknown (cap kept); other flagged → hidden', () => {
  assert.equal(mcView(row({ mint: 'a' })), 'ok');
  assert.equal(mcView(row({ mint: 'a', mcIssue: 'inconsistent', mayhem: true, mcUsd: 400 })), 'curve-unknown');
  assert.equal(mcView(row({ mint: 'a', mcIssue: 'inconsistent', mayhem: true, mcUsd: null })), 'mayhem-not-sent');
  assert.equal(mcView(row({ mint: 'a', mcIssue: 'inconsistent', mcUsd: null })), 'hidden');
});

test('change text: sign and arrow, never colour alone; no minus zero', () => {
  assert.equal(changeText(2.14), '▲ +2.1%');
  assert.equal(changeText(-1.26), '▼ −1.3%');
  assert.equal(changeText(-0.01), '0.0%');
});

const P = (t: number, p: number): Point => ({ t, v: p, p });
test('changes: 1-minute change needs a point a minute old', () => {
  const pts = [P(0, 100), P(30_000, 110), P(61_000, 150)];
  assert.equal(changeOver(pts, MIN), 50);
  assert.equal(changeOver(pts.slice(1), MIN), null);
  assert.equal(changeOver(undefined, MIN), null);
});

test('candles: OHLC per interval from real samples; one sample = thin bar; 2 candles needed', () => {
  const c = buildCandles([P(0, 10), P(3000, 12), P(6000, 9), P(9000, 11), P(30_000, 11)], 30_000);
  assert.deepEqual(c, [
    { t: 0, o: 10, h: 12, l: 9, c: 11, n: 4 },
    { t: 30_000, o: 11, h: 11, l: 11, c: 11, n: 1 },
  ]);
  assert.equal(candleGeometry(c.slice(0, 1), 30_000, 300, 140, 20), null, 'one candle: still collecting');
  const g = candleGeometry(c, 30_000, 300, 140, 20)!;
  assert.equal(g.bars.length, 2);
  assert.equal(g.bars[0].up, true);
  assert.equal(g.bars[1].single, true);
  assert.ok(g.bars[1].x > g.bars[0].x, 'newest on the right');
});

test('candles: flat series sits centred (1% minimum range), not on the top edge', () => {
  const c = buildCandles([P(0, 50), P(30_000, 50), P(60_000, 50)], 30_000);
  const g = candleGeometry(c, 30_000, 300, 140, 20)!;
  assert.ok(Math.abs(g.lastY - 70) < 1, `centred, got ${g.lastY}`);
  // A 0.01% wiggle draws nearly flat, not full height.
  const w = candleGeometry(buildCandles([P(0, 100), P(30_000, 100.01)], 30_000), 30_000, 300, 140, 20)!;
  assert.ok(Math.abs(w.bars[0].bodyTop - w.bars[1].bodyTop) < 2);
});

test('flat text: honest reason for a flat chart', () => {
  const pts = [P(NOW, 5), P(NOW + 3000, 5)];
  assert.equal(flatText(row({ mint: 'a', createdAt: NOW - 30 * MIN }), pts), 'No trades since you opened the page');
  assert.equal(flatText(row({ mint: 'a', createdAt: NOW }), pts), 'No trades yet');
  assert.equal(flatText(row({ mint: 'a', source: 'dexscreener' }), pts), 'No price change yet · updates about every minute');
  assert.equal(flatText(row({ mint: 'a' }), [P(NOW, 5), P(NOW + 3000, 6)]), null);
});

test('traps: red flag, collapsed and known-dead coins; unknown activity is not a trap', () => {
  assert.equal(trapReason(row({ mint: 'a', safety: { score: 20, grade: 'red' } })), 'red-flag');
  assert.equal(trapReason(row({ mint: 'a', collapsed: true })), 'collapsed');
  assert.equal(trapReason(row({ mint: 'a', vol5mUsd: 0, buys5m: 0, sells5m: 0 })), 'dead');
  assert.equal(trapReason(row({ mint: 'a' })), null);
});

test('chart events: real timestamps only (tier reached and Telegram calls)', () => {
  const r = firing('a', 90, { telegram: { channels: 1, posts: 1, bestTrust: 70, first: iso(NOW - 3 * MIN), calls: [{ channel: 'TG4', url: null, at: iso(NOW - 3 * MIN), mcUsd: 8000, trust: 70, risk: 10 }] } });
  const e = chartEvents(r);
  assert.deepEqual(e.map((x) => x.label), ['TG4 called', 'Signal 90 reached']);
  assert.deepEqual(chartEvents(row({ mint: 'b' })), []);
});

test('stable order: tiles never reorder; new coins wait until "show" or a view change', () => {
  assert.deepEqual(stableOrder([], ['a'], false), { order: ['a'], pending: [] }, 'empty board fills in at once');
  const first = stableOrder(null, ['a', 'b'], false);
  assert.deepEqual(first, { order: ['a', 'b'], pending: [] });
  const next = stableOrder(first.order, ['c', 'b', 'a'], false);
  assert.deepEqual(next, { order: ['a', 'b'], pending: ['c'] });
  assert.deepEqual(stableOrder(next.order, ['c', 'b', 'a'], true), { order: ['c', 'b', 'a'], pending: [] });
});

test('view setup: decodes saved values, falls back safely on junk', () => {
  assert.deepEqual(decodeView(null), { stage: 'new', tier: 0, showTraps: false, layout: 'tiles' });
  assert.deepEqual(decodeView('not base64 !!'), { stage: 'new', tier: 0, showTraps: false, layout: 'tiles' });
  const enc = Buffer.from(JSON.stringify({ stage: 'graduated', tier: 90, showDead: true, layout: 'table' })).toString('base64url');
  assert.deepEqual(decodeView(enc), { stage: 'graduated', tier: 90, showTraps: true, layout: 'table' });
  const bad = Buffer.from(JSON.stringify({ stage: 'x', tier: 70, layout: 'grid' })).toString('base64url');
  assert.deepEqual(decodeView(bad), { stage: 'new', tier: 0, showTraps: false, layout: 'tiles' });
});

test('default sort: current signal first (highest tier), then coins that moved in 5 min, then newest', () => {
  const now = Date.now();
  const at = new Date(now - MIN).toISOString();
  const rs = [
    row({ mint: 'quiet-new', createdAt: now }),
    row({ mint: 'moved', change5m: -40, createdAt: now - 5 * MIN }),
    row({ mint: 's60', signal: 60, signalPeak: 60, signalAt: at, createdAt: now - 9 * MIN }),
    row({ mint: 's90', signal: 90, signalPeak: 90, signalAt: at, createdAt: now - 20 * MIN }),
    row({ mint: 'stale95', signal: 95, signalPeak: 95, signalAt: new Date(now - 30 * MIN).toISOString(), createdAt: now - 30 * MIN }),
  ];
  const order = rs.map((r) => ({ m: r.mint, k: liveRank(r, now) })).sort((a, b) => b.k - a.k).map((x) => x.m);
  assert.deepEqual(order, ['s90', 's60', 'moved', 'quiet-new', 'stale95']);
  const noCap = row({ mint: 'no-cap', mcUsd: null, mcIssue: 'inconsistent', mayhem: true, change5m: 300, createdAt: now });
  assert.ok(liveRank(noCap, now) < liveRank(rs[0], now), 'a coin the board cannot chart ranks after charted coins');
});
