import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activeChips,
  decodeSetup,
  defaultColumn,
  defaultSetup,
  deletePreset,
  emptyFilters,
  encodeSetup,
  hiddenBy,
  matches,
  parsePresets,
  removeChip,
  renamePreset,
  savePreset,
  starterPresets,
  type RowContext,
} from '../web/src/lib/boardFilters.ts';
import type { BoardRow } from '../shared/types.ts';

const NOW = 1_800_000_000_000;
const row = (p: Partial<BoardRow> = {}): BoardRow =>
  ({
    mint: 'Abcpump', name: 'Cat Coin', symbol: 'CAT', image: null, createdAt: NOW - 10 * 60_000, createdIsPool: false, stage: 'new',
    curvePct: 40, mcUsd: 12_000, change5m: 25, vol5mUsd: 3_000, buys5m: 30, sells5m: 10, buyers: 80, top3Share: 0.3, sniperSol: 1,
    creatorSoldSol: 0, botShare: 0.1, creatorCoins: 2, mayhem: false, socials: { x: 'https://x.com/cat', telegram: null, web: null },
    socialsKnown: true, signal: 60, signalPeak: 60, safety: null, telegram: null, source: 'recorder', ...p,
  }) as BoardRow;
const ctx = (p: Partial<RowContext> = {}): RowContext => ({ now: NOW, trades: 'yes', flat: false, ...p });
/** Filters with the default hides off, to test one thing at a time. */
const bare = () => ({ ...emptyFilters(), hideNoTrades: false, hideTraps: false });

test('ranges: min/max, units ($K, %), age in minutes', () => {
  const f = bare();
  f.ranges.mcK = { min: 10, max: 20 };
  f.ranges.top3 = { min: null, max: 40 };
  f.ranges.ageMin = { min: null, max: 15 };
  assert.equal(matches(row(), f, ctx()), true);
  assert.equal(matches(row({ mcUsd: 25_000 }), f, ctx()), false);
  assert.equal(matches(row({ top3Share: 0.5 }), f, ctx()), false);
  assert.equal(matches(row({ createdAt: NOW - 20 * 60_000 }), f, ctx()), false);
});

test('trading fields: buys, buy/sell ratio, volume minimums', () => {
  const f = bare();
  f.ranges.buys5m = { min: 20, max: null };
  f.ranges.buySell = { min: 2, max: null };
  f.ranges.vol5mK = { min: 2, max: null };
  assert.equal(matches(row(), f, ctx()), true);
  assert.equal(matches(row({ buys5m: 10 }), f, ctx()), false);
  assert.equal(matches(row({ sells5m: 20 }), f, ctx()), false, '30/20 = 1.5 < 2');
  assert.equal(matches(row({ vol5mUsd: 1_000 }), f, ctx()), false);
  assert.equal(matches(row({ sells5m: 0 }), f, ctx()), true, 'buys with no sells pass any ratio');
});

test('unknown values are hidden by a filter unless the user keeps them', () => {
  const f = bare();
  f.ranges.buyers = { min: 50, max: null };
  assert.equal(matches(row({ buyers: null }), f, ctx()), false);
  assert.equal(matches(row({ buyers: null }), { ...f, includeUnknown: true }, ctx()), true);
  const g = { ...bare(), need: { x: true, telegram: false, web: false } };
  assert.equal(matches(row({ socialsKnown: false, socials: { x: null, telegram: null, web: null } }), g, ctx()), false);
  assert.equal(matches(row({ socials: { x: null, telegram: null, web: null } }), g, ctx()), false);
  assert.equal(matches(row(), g, ctx()), true);
});

test('activity is known-only: "no trades" hides only coins known to have had none; flat is a separate opt-in', () => {
  const f = emptyFilters();
  assert.equal(f.hideNoTrades, true, 'on by default');
  assert.equal(f.hideFlat, false, 'off by default');
  assert.equal(hiddenBy(row(), f, ctx({ trades: 'no' })), 'noTrades');
  assert.equal(hiddenBy(row(), f, ctx({ trades: 'unknown', flat: true })), null, 'unknown stays visible');
  assert.equal(hiddenBy(row(), { ...f, hideFlat: true }, ctx({ trades: 'unknown', flat: true })), 'flat');
  assert.equal(hiddenBy(row(), { ...f, hideFlat: true }, ctx({ trades: 'yes', flat: true })), null, 'known trades are never hidden as flat');
  assert.equal(hiddenBy(row(), { ...f, hideNoTrades: false }, ctx({ trades: 'no' })), null);
});

test('traps (red flag, collapsed) are hidden by default and counted first', () => {
  const f = emptyFilters();
  const red = row({ safety: { score: 10, grade: 'red' } as BoardRow['safety'] });
  assert.equal(hiddenBy(red, f, ctx({ trades: 'no' })), 'trap', 'trap wins over no-trades');
  assert.equal(hiddenBy(row({ collapsed: true } as Partial<BoardRow>), f, ctx()), 'trap');
  assert.equal(hiddenBy(red, { ...f, hideTraps: false }, ctx()), null);
});

test('signal minimum, safety minimum (skipped when locked), untested and unchecked', () => {
  const f = { ...bare(), hideUnchecked: true };
  assert.equal(matches(row({ safety: null }), f, ctx()), false);
  assert.equal(matches(row({ safety: null }), f, ctx({ safetyLocked: true })), true, 'locked plans never hide by safety');
  const s = bare();
  s.ranges.safety = { min: 70, max: null };
  assert.equal(matches(row({ safety: { score: 60, grade: 'yellow' } as BoardRow['safety'] }), s, ctx()), false);
  assert.equal(matches(row({ safety: { score: 80, grade: 'green' } as BoardRow['safety'] }), s, ctx()), true);
  const u = { ...bare(), hideUntested: true };
  assert.equal(matches(row({ warnings: [{ key: 'x', text: 'x', neutral: false }] } as Partial<BoardRow>), u, ctx()), false);
  assert.equal(matches(row({ warnings: [{ key: 'x', text: 'x', neutral: true }] } as Partial<BoardRow>), u, ctx()), true);
  assert.equal(matches(row({ signal: null, signalPeak: null }), { ...bare(), signalMin: 60 }, ctx()), false);
});

test('keywords, mayhem, telegram calls with trust', () => {
  assert.equal(matches(row(), { ...bare(), include: 'dog, cat' }, ctx()), true);
  assert.equal(matches(row(), { ...bare(), exclude: 'cat' }, ctx()), false);
  assert.equal(matches(row({ mayhem: true }), { ...bare(), mayhem: 'hide' }, ctx()), false);
  assert.equal(matches(row({ mayhem: false }), { ...bare(), mayhem: 'only' }, ctx()), false);
  const calls = [
    { channel: 'TG1', trust: 80, at: new Date(NOW).toISOString() },
    { channel: 'TG2', trust: 40, at: new Date(NOW).toISOString() },
  ];
  const r = row({ telegram: { calls } as unknown as BoardRow['telegram'] });
  assert.equal(matches(r, { ...bare(), tgMin: 2 }, ctx()), true);
  assert.equal(matches(r, { ...bare(), tgMin: 2, tgTrustMin: 60 }, ctx()), false);
  assert.equal(matches(r, { ...bare(), tgMin: 1, tgTrustMin: 60 }, ctx()), true);
  assert.equal(matches(row(), { ...bare(), tgMin: 1 }, ctx()), false);
});

test('chips read like settings and remove their filter', () => {
  const f = emptyFilters();
  f.ranges.mcK = { min: 5, max: null };
  f.need.web = true;
  const chips = activeChips(f);
  assert.deepEqual(
    chips.map((c) => c.text),
    ['Hide: no trades 5m', 'Hide: traps', 'Hide: no market cap', 'Filter: mcap ≥ $5K', 'Filter: has website'],
  );
  assert.equal(chips.find((c) => c.id === 'r:mcK')!.field, 'mcK');
  assert.equal(activeChips(removeChip(f, 'r:mcK')).length, 4);
  assert.equal(removeChip(f, 'noTrades').hideNoTrades, false);
  assert.equal(activeChips(defaultColumn('graduated').filters).some((c) => c.text === 'Filter: mcap ≥ $5K'), true);
});

test('setup survives the link round trip; junk and old shapes fall back safely', () => {
  const s = defaultSetup();
  s.stretch.sort = 'curve';
  s.stretch.dir = 'asc';
  s.new.filters.ranges.curvePct = { min: 30, max: null };
  s.new.filters.hideFlat = true;
  assert.deepEqual(decodeSetup(encodeSetup(s)), s);
  assert.equal(decodeSetup('%%%'), null);
  // Same version, old field shapes: unknown fields dropped, the rest filled from the defaults.
  const old = decodeSetup(btoa(JSON.stringify({ v: 5, new: { sort: 'signal', filters: { hideMayhem: true, ranges: { tgChannels: { min: 1 } } } } })))!;
  assert.equal(old.new.sort, 'live');
  assert.deepEqual(old.new.filters.ranges, {});
  assert.equal(old.new.filters.hideNoTrades, true);
});

test('presets: starters when none saved; save, update by name, rename, delete', () => {
  assert.deepEqual(parsePresets(null).map((p) => p.name), ['Early movers', 'Near graduation', 'Safer graduates']);
  assert.deepEqual(parsePresets('[]'), [], 'a user who deleted all presets keeps none');
  assert.equal(parsePresets('not json').length, 3);
  let list = starterPresets();
  const col = defaultColumn('new');
  col.filters.signalMin = 90;
  list = savePreset(list, 'My 90s', col, 'p1');
  assert.equal(list.length, 4);
  col.filters.signalMin = 95;
  list = savePreset(list, 'my 90S ', col);
  assert.equal(list.length, 4, 'same name (any case) updates');
  assert.equal(list[3].setup.filters.signalMin, 95);
  assert.equal(savePreset(list, '   ', col), list);
  assert.equal(renamePreset(list, 'p1', 'Early movers'), list, 'no duplicate names');
  list = renamePreset(list, 'p1', 'Top tier');
  assert.equal(list[3].name, 'Top tier');
  list = deletePreset(list, 'starter-early');
  assert.equal(list.length, 3);
  const back = parsePresets(JSON.stringify(list));
  assert.deepEqual(back.map((p) => p.name), ['Near graduation', 'Safer graduates', 'Top tier']);
});
