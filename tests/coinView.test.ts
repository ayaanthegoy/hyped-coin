import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow } from '../shared/types';
import {
  activeTier,
  badgeText,
  changeOver,
  buildCandles,
  layoutCandles,
  spanText,
  isActive,
  HISTORY_MS,
  type History,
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

/** Feeds rows to a history map the way the page does: one refresh every 3 s. */
function feed(h: Map<string, History>, seq: (number | null)[], mint = 'a', t0 = NOW, extra: Partial<BoardRow> = {}, solUsd = 100) {
  seq.forEach((usd, i) => recordHistory(h, [row({ mint, mcUsd: usd, ...extra })], t0 + i * 3000, solUsd));
}

test('history: every coin in the board data, on screen or not; dropped only when it leaves the board', () => {
  const h = new Map<string, History>();
  recordHistory(h, [row({ mint: 'a', mcUsd: 1000 }), row({ mint: 'b', mcUsd: 2000 })], NOW, 100);
  assert.deepEqual([...h.keys()].sort(), ['a', 'b']);
  recordHistory(h, [row({ mint: 'a', mcUsd: 1000 }), row({ mint: 'b', mcUsd: null, mcIssue: 'inconsistent', mayhem: true })], NOW + 3000, 100);
  assert.ok(h.has('b'), 'still on the board (no usable value this refresh): history kept');
  recordHistory(h, [row({ mint: 'a', mcUsd: 1000 })], NOW + 6000, 100, new Set(['b']));
  assert.ok(h.has('b'), 'left the board but its tile is still shown: kept (frozen)');
  recordHistory(h, [row({ mint: 'a', mcUsd: 1000 })], NOW + 9000, 100);
  assert.equal(h.has('b'), false, 'left the board data and no longer shown: dropped');
});

test('history: identical prices extend one run (a quiet coin costs one entry); 60-minute window', () => {
  const h = new Map<string, History>();
  feed(h, Array(1300).fill(1000));
  const e = h.get('a')!;
  assert.equal(e.runs.length, 1);
  assert.ok(e.runs[0].t1 - e.runs[0].t0 <= HISTORY_MS);
  assert.ok(e.runs[0].n <= 1201 && e.runs[0].n >= 1199, `samples in window, got ${e.runs[0].n}`);
  const h2 = new Map<string, History>();
  feed(h2, [1000, 1000, 1100, 1100, 1000]);
  assert.deepEqual(h2.get('a')!.runs.map((r) => [r.p, r.n]), [[10, 2], [11, 2], [10, 1]]);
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

test('changes: 1-minute change needs history a minute old', () => {
  const h = new Map<string, History>();
  feed(h, [1000, ...Array(19).fill(1000), 1500]);
  assert.equal(changeOver(h.get('a'), MIN), 50);
  const short = new Map<string, History>();
  feed(short, [1000, 1500]);
  assert.equal(changeOver(short.get('a'), MIN), null);
  assert.equal(changeOver(undefined, MIN), null);
});

test('candles: OHLC per interval from observed prices; one sample = thin bar; empty intervals stay empty', () => {
  const h = new Map<string, History>();
  // 0 s: 10, 3 s: 12, 6 s: 9, 9 s: 11 … then a 30 s gap (page hidden) … 45 s: 11
  const t0 = 1_800_000_000_000;
  [[0, 1000], [3000, 1200], [6000, 900], [9000, 1100], [45_000, 1100]].forEach(([dt, usd]) => recordHistory(h, [row({ mint: 'a', mcUsd: usd })], t0 + dt, 100));
  const c = buildCandles(h.get('a')!.runs, 15_000);
  assert.deepEqual(c.map(({ t, o, h: hi, l, c: cl, n }) => [t - t0, o, hi, l, cl, n]), [
    [0, 10, 12, 9, 11, 4],
    [45_000, 11, 11, 11, 11, 1],
  ]);
});

test('candle layout: fixed width from the right edge, a few candles are never stretched', () => {
  const h = new Map<string, History>();
  feed(h, [1000, 1000, 1100, 1100, 1050, 1050, 1200], 'a', 1_800_000_000_000);
  const c = buildCandles(h.get('a')!.runs, 3000);
  const L = layoutCandles(c, 3000, 300, 140, 7, 3)!;
  assert.equal(L.bars.length, c.length);
  assert.ok(L.bars.every((b) => b.w === 7));
  const newest = L.bars[L.bars.length - 1];
  assert.equal(newest.x, 300 - 10 + 1.5, 'newest candle in the rightmost slot');
  assert.ok(L.bars[0].x > 200, 'seven candles take 70 px at the right, the rest stays empty');
  // Scrolled back 2 slots: the newest candle moves right out of view.
  const back = layoutCandles(c, 3000, 300, 140, 7, 3, 2)!;
  assert.equal(back.bars.length, c.length - 2);
  assert.equal(layoutCandles(c.slice(0, 1), 3000, 300, 140, 7, 3), null, 'one candle: still collecting');
});

test('candle layout: flat series sits centred (1% minimum range)', () => {
  const h = new Map<string, History>();
  feed(h, Array(30).fill(5000), 'a', 1_800_000_000_000);
  const L = layoutCandles(buildCandles(h.get('a')!.runs, 15_000), 15_000, 300, 140, 7, 3)!;
  assert.ok(Math.abs(L.y(50) - 70) < 1);
});

test('flat: a pause in refreshes splits runs but the same price stays flat and is not a change', () => {
  const h = new Map<string, History>();
  [[0, 1000], [3000, 1000], [30_000, 1000], [33_000, 1000]].forEach(([dt, usd]) => recordHistory(h, [row({ mint: 'a', mcUsd: usd })], NOW + dt, 100));
  assert.equal(h.get('a')!.runs.length, 2);
  assert.equal(isFlat(h.get('a')), true);
  assert.equal(isActive(row({ mint: 'a' }), h.get('a'), NOW + 40_000), false);
});

test('span text', () => {
  assert.equal(spanText(45_000), 'last 45 s');
  assert.equal(spanText(4 * MIN), 'last 4 min');
  assert.equal(spanText(90 * MIN), 'last 1.5 h');
});

test('flat text: honest reason for a flat chart', () => {
  const one = (seq: number[], mint: string, extra: Partial<BoardRow> = {}) => {
    const h = new Map<string, History>();
    feed(h, seq, mint, NOW, extra);
    return flatText(row({ mint, ...extra }), h.get(mint));
  };
  assert.equal(one([5000, 5000], 'old', { createdAt: NOW - 30 * MIN }), 'No trades since you opened the page');
  assert.equal(one([5000, 5000], 'new', { createdAt: NOW }), 'No trades yet');
  assert.equal(one([5000, 5000], 'dex', { source: 'dexscreener' }), 'No price change yet · updates about every minute');
  assert.equal(one([5000, 6000], 'moved'), null);
});

test('active: a trade in about the last 5 minutes, from board fields or a price change this page saw', () => {
  assert.equal(isActive(row({ mint: 'a', buys5m: 1, sells5m: 0 }), undefined, NOW), true);
  assert.equal(isActive(row({ mint: 'a', vol5mUsd: 20 }), undefined, NOW), true);
  assert.equal(isActive(row({ mint: 'a', change5m: -3.2 }), undefined, NOW), true);
  assert.equal(isActive(row({ mint: 'a', change5m: 0 }), undefined, NOW), false);
  assert.equal(isActive(row({ mint: 'a' }), undefined, NOW), false, 'nothing known: quiet');
  const h = new Map<string, History>();
  feed(h, [1000, 1100]);
  assert.equal(isActive(row({ mint: 'a' }), h.get('a'), NOW + 3000), true, 'page saw a price change');
  assert.equal(isActive(row({ mint: 'a' }), h.get('a'), NOW + 6 * MIN), false, 'over 5 minutes ago');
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
  assert.deepEqual(decodeView(null), { stage: 'new', tier: 0, showTraps: false, activeOnly: true, layout: 'tiles' });
  assert.deepEqual(decodeView('not base64 !!'), { stage: 'new', tier: 0, showTraps: false, activeOnly: true, layout: 'tiles' });
  const enc = Buffer.from(JSON.stringify({ stage: 'graduated', tier: 90, showDead: true, layout: 'table' })).toString('base64url');
  assert.deepEqual(decodeView(enc), { stage: 'graduated', tier: 90, showTraps: true, activeOnly: true, layout: 'table' });
  const bad = Buffer.from(JSON.stringify({ stage: 'x', tier: 70, layout: 'grid' })).toString('base64url');
  assert.deepEqual(decodeView(bad), { stage: 'new', tier: 0, showTraps: false, activeOnly: true, layout: 'tiles' });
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
