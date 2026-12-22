import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow } from '../shared/types';
import { defaultSetup } from '../web/src/lib/boardFilters';
import { displayName, fillCandles, layoutCandles, realCount } from '../web/src/lib/coinView';
import { columnLists, feedEvents, flashDir, holdOrder, mergeFeed, nextAnnouncement, signalLineFor, signedPct, since, type FeedMemory } from '../web/src/lib/terminal';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
function row(p: Partial<BoardRow> & { mint: string }): BoardRow {
  return {
    name: null, symbol: p.mint.toUpperCase(), image: null, createdAt: NOW - 10 * MIN, createdIsPool: false, stage: 'new', curvePct: 50, mcUsd: 10_000,
    change5m: 1, vol5mUsd: 100, buys5m: 3, sells5m: 1, buyers: 5, top3Share: null, sniperSol: null, creatorSoldSol: null, botShare: null,
    creatorCoins: null, mayhem: false, socials: { x: null, telegram: null, web: null }, socialsKnown: true, signal: null, signalPeak: null, safety: null,
    telegram: null, source: 'recorder', ...p,
  };
}
const opts = { feedUp: true, gap: 10_000 };
const noHistory = () => undefined;

test('flash: only on a real change, never on the first value or unknowns', () => {
  assert.equal(flashDir(undefined, 100), null, 'first value (mount / seeded load) does not flash');
  assert.equal(flashDir(null, 100), null);
  assert.equal(flashDir(100, null), null);
  assert.equal(flashDir(100, 100), null, 'same value: no flash');
  assert.equal(flashDir(100, 101), 'up');
  assert.equal(flashDir(100, 99.5), 'down');
  assert.equal(flashDir(Number.NaN, 5), null);
});

test('pause on hover: order held while paused, values only; leavers drop out, joiners go last; live re-sorts', () => {
  const before = ['a', 'b', 'c', 'd'];
  const resorted = ['d', 'e', 'a', 'c']; // b left, e joined, d jumped to the top
  assert.deepEqual(holdOrder(before, resorted, true), ['a', 'c', 'd', 'e'], 'nothing above a card moves down; new coin waits at the bottom');
  assert.deepEqual(holdOrder(before, resorted, false), resorted, 'not paused: the fresh order');
  assert.deepEqual(holdOrder(null, resorted, true), resorted, 'nothing on screen yet: fill straight in');
  // Resume: the next unpaused refresh uses the sorted order again.
  const held = holdOrder(before, resorted, true);
  assert.deepEqual(holdOrder(held, resorted, false), resorted);
});

test('column sorting: each column uses its own sort; active above quiet; traps hidden and counted; ties keep board order', () => {
  const rows = [
    row({ mint: 'n1', createdAt: NOW - 5 * MIN }),
    row({ mint: 'n2', createdAt: NOW - 2 * MIN, signal: 90, signalPeak: 90, signalAt: iso(NOW - MIN), signalPeakAt: iso(NOW - MIN) }),
    row({ mint: 'n3', createdAt: NOW - 1 * MIN }),
    row({ mint: 'nq', createdAt: NOW - 1 * MIN, change5m: 0, vol5mUsd: 0, buys5m: null, sells5m: null }),
    row({ mint: 'nt', safety: { score: 10, grade: 'red' } }),
    row({ mint: 's1', stage: 'stretch', curvePct: 75 }),
    row({ mint: 's2', stage: 'stretch', curvePct: 95 }),
    row({ mint: 'g1', stage: 'graduated', curvePct: null, mcUsd: 50_000, createdAt: NOW - 30 * MIN }),
    row({ mint: 'g2', stage: 'graduated', curvePct: null, mcUsd: 60_000, createdAt: NOW - 3 * MIN }),
    row({ mint: 'g3', stage: 'graduated', curvePct: null, mcUsd: 3_000 }),
  ];
  const L = columnLists(rows, defaultSetup(), '', NOW, noHistory, opts);
  assert.deepEqual(L.new.sorted.map((r) => r.mint).slice(0, 2), ['n2', 'n3'], 'New: signal first, then newest among equal activity');
  assert.equal(L.new.sorted.at(-1)!.mint, 'nq', 'quiet coin after active ones');
  assert.equal(L.new.traps['red-flag'], 1);
  assert.ok(!L.new.sorted.some((r) => r.mint === 'nt'), 'trap hidden by default');
  assert.deepEqual(L.stretch.sorted.map((r) => r.mint), ['s1', 's2'], 'Final stretch: signal sort by default, ties keep board order');
  const byCurve = defaultSetup();
  byCurve.stretch.sort = 'curve';
  assert.deepEqual(columnLists(rows, byCurve, '', NOW, noHistory, opts).stretch.sorted.map((r) => r.mint), ['s2', 's1'], 'bonding-curve sort');
  assert.deepEqual(L.graduated.sorted.map((r) => r.mint), ['g2', 'g1'], 'Graduated: newest first; default $5K floor hides dust');
  const off = defaultSetup();
  off.new.filters.hideTraps = false;
  const shown = columnLists(rows, off, '', NOW, noHistory, opts);
  assert.ok(shown.new.sorted.some((r) => r.mint === 'nt'), 'turning off "Hide traps" brings it back');
  const setup = defaultSetup();
  setup.stretch.sort = 'mc';
  const two = [row({ mint: 'x', stage: 'stretch', mcUsd: 1 }), row({ mint: 'y', stage: 'stretch', mcUsd: 9 }), row({ mint: 'z', stage: 'stretch', mcUsd: null })];
  const hid = columnLists(two, setup, '', NOW, noHistory, opts).stretch;
  assert.deepEqual(hid.sorted.map((r) => r.mint), ['y', 'x'], 'no market cap: hidden by default');
  assert.equal(hid.hidden.noMcap, 1);
  setup.stretch.filters.hideNoMcap = false;
  assert.deepEqual(columnLists(two, setup, '', NOW, noHistory, opts).stretch.sorted.map((r) => r.mint), ['y', 'x', 'z']);
  setup.stretch.dir = 'asc';
  assert.deepEqual(columnLists(two, setup, '', NOW, noHistory, opts).stretch.sorted.map((r) => r.mint), ['x', 'y', 'z'], 'ascending; no market cap stays last');
  assert.deepEqual(columnLists(rows, defaultSetup(), 'n3', NOW, noHistory, opts).new.sorted.map((r) => r.mint), ['n3'], 'search');
});

test('column lists: known no-trade coins hidden and counted; hidden coins and the watchlist view', () => {
  const rows = [
    row({ mint: 'dead', source: 'dexscreener', buys5m: 0, sells5m: 0, change5m: 0 }),
    row({ mint: 'unk', buys5m: null, sells5m: null, change5m: 0 }),
    row({ mint: 'live' }),
  ];
  const L = columnLists(rows, defaultSetup(), '', NOW, noHistory, opts);
  assert.deepEqual(L.new.sorted.map((r) => r.mint), ['live', 'unk'], 'unknown activity stays visible');
  assert.equal(L.new.hidden.noTrades, 1);
  assert.equal(L.new.total, 3);
  const off = defaultSetup();
  off.new.filters.hideNoTrades = false;
  const all = columnLists(rows, off, '', NOW, noHistory, opts);
  assert.ok(all.new.quiet.has('dead'), 'shown but marked quiet');
  assert.deepEqual(columnLists(rows, off, '', NOW, noHistory, { ...opts, hiddenCoins: new Set(['live']) }).new.sorted.map((r) => r.mint).sort(), ['dead', 'unk']);
  assert.deepEqual(columnLists(rows, off, '', NOW, noHistory, { ...opts, only: new Set(['unk']) }).new.sorted.map((r) => r.mint), ['unk']);
});

test('feed: signals timed by the server; warnings and traps only when seen changing; first load records only', () => {
  const mem: FeedMemory = new Map();
  const sig = row({ mint: 'sig', signal: 90, signalPeak: 90, signalAt: iso(NOW - MIN), signalPeakAt: iso(NOW - 2 * MIN) });
  const trapNow = row({ mint: 'old', collapsed: true, drawdownPct: 91 });
  const clean = row({ mint: 'c' });
  const first = feedEvents([sig, trapNow, clean], NOW, mem, true, displayName);
  assert.deepEqual(first.map((e) => e.kind), ['signal'], 'an existing trap is not news on page load');
  assert.equal(first[0].t, NOW - 2 * MIN, 'signal time is the server time');
  assert.equal(first[0].seen, false);
  const later = feedEvents([sig, trapNow, row({ mint: 'c', safety: { score: 12, grade: 'red' } })], NOW + 3000, mem, false, displayName);
  const trap = later.find((e) => e.kind === 'trap')!;
  assert.equal(trap.mint, 'c');
  assert.match(trap.text, /^Red flags · safety 12 of 100$/);
  assert.equal(trap.seen, true);
  const w = feedEvents([row({ mint: 'c2' })], NOW, new Map([['c2', { trap: null, warn: null }]]), false, displayName);
  assert.equal(w.length, 0);
  const w2 = feedEvents([row({ mint: 'c2', warnings: [{ key: 'serial-creator', text: 'Serial creator: 133 coins' }] })], NOW, new Map([['c2', { trap: null, warn: null }]]), false, displayName);
  assert.equal(w2[0].kind, 'warning');
  assert.equal(w2[0].text, 'Serial creator: 133 coins');
  const merged = mergeFeed(first, [...first, ...later], 2);
  assert.equal(merged.length, 2, 'capped');
  assert.equal(new Set(merged.map((e) => e.id)).size, 2, 'no duplicates');
});

test('formats: sign always shows; relative time counts up; announcements throttled to one per 5 s', () => {
  assert.equal(signedPct(0), '+0.0%');
  assert.equal(signedPct(-0.01), '+0.0%');
  assert.equal(signedPct(-4.12), '−4.1%');
  assert.equal(signedPct(3.8), '+3.8%');
  assert.equal(since(NOW - 38_000, NOW), '38s');
  assert.equal(since(NOW - 4 * MIN, NOW), '4m');
  assert.deepEqual(nextAnnouncement(NOW - 2_000, NOW, 'Signal 90: SONIA'), { say: null, lastAt: NOW - 2_000 });
  assert.deepEqual(nextAnnouncement(NOW - 6_000, NOW, 'Signal 90: SONIA'), { say: 'Signal 90: SONIA', lastAt: NOW });
  assert.deepEqual(nextAnnouncement(0, NOW, null), { say: null, lastAt: 0 });
});

test('SIG line: current signal at the market cap where it fired; no line when that moment is unknown', () => {
  const fired = Date.parse('2026-12-21T00:48:28Z');
  const runs = [
    { t0: fired - 600_000, t1: fired - 300_000, p: 30 },
    { t0: fired - 60_000, t1: fired + 60_000, p: 350 },
    { t0: fired + 120_000, t1: fired + 300_000, p: 420 },
  ];
  // Current = peak: the line uses that tier and the market cap at the moment it fired.
  assert.deepEqual(signalLineFor({ signal: 90, signalPeak: 90, signalPeakAt: new Date(fired).toISOString() }, runs), { p: 350, label: 'SIG 90' });
  // catmas: now 60, peak 95. When the 60 tier fired isn't recorded, so no line (not "SIG 95", not a guess).
  assert.equal(signalLineFor({ signal: 60, signalPeak: 95, signalPeakAt: new Date(fired).toISOString() }, runs), null);
  // Fired in a gap: the sample up to 2 min before counts; further back it doesn't.
  assert.deepEqual(signalLineFor({ signal: 80, signalPeak: 80, signalPeakAt: new Date(fired + 100_000).toISOString() }, runs), { p: 350, label: 'SIG 80' });
  assert.equal(signalLineFor({ signal: 80, signalPeak: 80, signalPeakAt: new Date(fired - 100_000).toISOString() }, runs.slice(0, 1).map((r) => ({ ...r, t1: fired - 280_000 }))), null);
  // No signal, below 60, no time, no chart data: no line.
  assert.equal(signalLineFor({ signal: null, signalPeak: null, signalPeakAt: null }, runs), null);
  assert.equal(signalLineFor({ signal: 40, signalPeak: 40, signalPeakAt: new Date(fired).toISOString() }, runs), null);
  assert.equal(signalLineFor({ signal: 90, signalPeak: 90, signalPeakAt: null }, runs), null);
  assert.equal(signalLineFor({ signal: 90, signalPeak: 90, signalPeakAt: new Date(fired).toISOString() }, []), null);
});

test('card candles: empty slots filled with flat dashes; candles side by side, 1 px apart, 3–10 px wide', () => {
  const mk = (t: number, p: number) => ({ t, o: p, h: p, l: p, c: p + 1, n: 2, r: 1 });
  const cs = fillCandles([mk(0, 10), mk(30_000, 11), mk(120_000, 12)], 30_000); // 5 slots of 30 s
  assert.deepEqual(cs.map((c) => (c.filled ? 'f' : 'c')).join(''), 'ccffc');
  assert.equal(cs[2].o, 12, 'a filled slot sits at the previous close');
  assert.equal(cs[2].h, cs[2].l);
  assert.equal(realCount(cs), 3);
  const few = layoutCandles(cs, 30_000, 250, 46, 3, 1, 0, 3, { even: { min: 3, max: 10 } })!;
  assert.ok(few.bars.every((b) => b.w === 10), 'few candles: capped at the maximum width');
  const steps = few.bars.slice(1).map((b, i) => b.x - few.bars[i].x);
  assert.ok(steps.every((d) => Math.abs(d - 11) < 1e-9), 'evenly spaced: width + 1 px gap');
  assert.ok(Math.abs(few.bars.at(-1)!.x + 10 + 0.5 - 250) < 1, 'newest at the right edge');
  assert.equal(few.bars.filter((b) => b.filled).length, 2);
  const many = fillCandles(Array.from({ length: 50 }, (_, i) => mk(i * 30_000, 10 + i)), 30_000);
  const fit = layoutCandles(many, 30_000, 250, 46, 3, 1, 0, 3, { even: { min: 3, max: 10 } })!;
  assert.ok(Math.abs(fit.bars[0].w - 4) < 1e-9, '50 candles in 250 px: 4 px wide + 1 px gap');
  assert.equal(fit.bars.length, 50, 'all fit');
  const lots = fillCandles(Array.from({ length: 200 }, (_, i) => mk(i * 30_000, 10)), 30_000);
  const L = layoutCandles(lots, 30_000, 250, 46, 3, 1, 0, 3, { even: { min: 3, max: 10 } })!;
  assert.equal(L.bars[0].w, 3, 'too many: minimum width, latest shown');
  assert.equal(L.bars.length, 62);
  assert.equal(fillCandles([mk(0, 1), mk(30_000 * 1000, 1)], 30_000, 600).length, 602, 'long gaps fill at most 600 slots');
});
