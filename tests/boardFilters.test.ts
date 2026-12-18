import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeChips, decodeSetup, defaultSetup, emptyFilters, encodeSetup, matches, removeChip } from '../web/src/lib/boardFilters.ts';
import type { BoardRow } from '../shared/types.ts';

const NOW = 1_800_000_000_000;
const row = (p: Partial<BoardRow> = {}): BoardRow => ({
  mint: 'Abcpump', name: 'Cat Coin', symbol: 'CAT', image: null, createdAt: NOW - 10 * 60_000, createdIsPool: false, stage: 'new',
  curvePct: 40, mcUsd: 12_000, change5m: 25, vol5mUsd: 3_000, buys5m: 30, sells5m: 10, buyers: 80, top3Share: 0.3, sniperSol: 1,
  creatorSoldSol: 0, botShare: 0.1, creatorCoins: 2, mayhem: false, socials: { x: 'https://x.com/cat', telegram: null, web: null },
  socialsKnown: true, signal: 60, signalPeak: 60, safety: null, telegram: null, source: 'recorder', ...p,
});

test('ranges: min/max, units ($k, %), age in minutes', () => {
  const f = emptyFilters();
  f.ranges.mcK = { min: 10, max: 20 };
  f.ranges.top3 = { min: null, max: 40 };
  f.ranges.ageMin = { min: null, max: 15 };
  assert.equal(matches(row(), f, NOW), true);
  assert.equal(matches(row({ mcUsd: 25_000 }), f, NOW), false);
  assert.equal(matches(row({ top3Share: 0.5 }), f, NOW), false);
  assert.equal(matches(row({ createdAt: NOW - 20 * 60_000 }), f, NOW), false);
});

test('unknown values are hidden by a filter unless the user keeps them', () => {
  const f = emptyFilters();
  f.ranges.buyers = { min: 50, max: null };
  assert.equal(matches(row({ buyers: null }), f, NOW), false);
  assert.equal(matches(row({ buyers: null }), { ...f, includeUnknown: true }, NOW), true);
  const g = { ...emptyFilters(), need: { x: true, telegram: false, web: false } };
  assert.equal(matches(row({ socialsKnown: false, socials: { x: null, telegram: null, web: null } }), g, NOW), false);
  assert.equal(matches(row({ socials: { x: null, telegram: null, web: null } }), g, NOW), false);
  assert.equal(matches(row(), g, NOW), true);
});

test('keywords, mayhem, telegram channels', () => {
  assert.equal(matches(row(), { ...emptyFilters(), include: 'dog, cat' }, NOW), true);
  assert.equal(matches(row(), { ...emptyFilters(), exclude: 'cat' }, NOW), false);
  assert.equal(matches(row({ mayhem: true }), { ...emptyFilters(), hideMayhem: true }, NOW), false);
  const f = emptyFilters();
  f.ranges.tgChannels = { min: 1, max: null };
  assert.equal(matches(row(), f, NOW), false);
});

test('chips describe and remove filters', () => {
  const f = emptyFilters();
  f.ranges.mcK = { min: 5, max: null };
  f.need.web = true;
  const chips = activeChips(f);
  assert.deepEqual(chips.map((c) => c.text), ['Market cap ≥ $5k', 'Has website']);
  assert.equal(activeChips(removeChip(f, 'r:mcK')).length, 1);
});

test('setup survives the link round trip; junk is rejected', () => {
  const s = defaultSetup();
  s.stretch.sort = 'signal';
  s.new.filters.ranges.curvePct = { min: 30, max: null };
  const back = decodeSetup(encodeSetup(s));
  assert.deepEqual(back, s);
  assert.equal(decodeSetup('%%%'), null);
});
