import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow } from '../shared/types';
import { defaultSetup } from '../web/src/lib/boardFilters';
import { displayName } from '../web/src/lib/coinView';
import { columnLists, feedEvents, flashDir, holdOrder, mergeFeed, nextAnnouncement, signedPct, since, type FeedMemory } from '../web/src/lib/terminal';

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
const view = { tier: 0 as const, showTraps: false, activeOnly: false };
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
  const L = columnLists(rows, defaultSetup(), view, '', NOW, noHistory);
  assert.deepEqual(L.new.sorted.map((r) => r.mint).slice(0, 2), ['n2', 'n3'], 'New: signal first, then newest among equal activity');
  assert.equal(L.new.sorted.at(-1)!.mint, 'nq', 'quiet coin after active ones');
  assert.equal(L.new.traps['red-flag'], 1);
  assert.ok(!L.new.sorted.some((r) => r.mint === 'nt'), 'trap hidden by default');
  assert.deepEqual(L.stretch.sorted.map((r) => r.mint), ['s2', 's1'], 'Final stretch: by bonding curve');
  assert.deepEqual(L.graduated.sorted.map((r) => r.mint), ['g2', 'g1'], 'Graduated: newest first; default $5K floor hides dust');
  const shown = columnLists(rows, defaultSetup(), { ...view, showTraps: true }, '', NOW, noHistory);
  assert.ok(shown.new.sorted.some((r) => r.mint === 'nt'), 'Show traps brings it back');
  const setup = defaultSetup();
  setup.stretch.sort = 'mc';
  const byMc = columnLists([row({ mint: 'x', stage: 'stretch', mcUsd: 1 }), row({ mint: 'y', stage: 'stretch', mcUsd: 9 })], setup, view, '', NOW, noHistory);
  assert.deepEqual(byMc.stretch.sorted.map((r) => r.mint), ['y', 'x']);
  assert.deepEqual(columnLists(rows, defaultSetup(), view, 'n3', NOW, noHistory).new.sorted.map((r) => r.mint), ['n3'], 'search');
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
