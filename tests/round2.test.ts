/** Round 2 (terminal): scan modes, activity (known-only), alert rules, settings. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow } from '../shared/types';
import { newAlertState, newRule, parseFired, parseRules, pushHistory, RATE_MS, ruleSentence, runAlerts, type AlertContext, type FiredAlert } from '../web/src/lib/alertRules';
import { coversLast, flat5m, trades5m, type History } from '../web/src/lib/coinView';
import { cooldownLeft, gapMs, isPaused, parseMode, pollMs } from '../web/src/lib/scan';
import { defaultSettings, hideCoin, moveColumn, parseSettings, toggleColumn, unhideCoin, visibleColumns } from '../web/src/lib/settings';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
function row(p: Partial<BoardRow> & { mint: string }): BoardRow {
  return {
    name: null, symbol: p.mint.toUpperCase(), image: null, createdAt: NOW - 10 * MIN, createdIsPool: false, stage: 'new', curvePct: 50, mcUsd: 10_000,
    change5m: null, vol5mUsd: null, buys5m: null, sells5m: null, buyers: 5, top3Share: null, sniperSol: null, creatorSoldSol: null, botShare: null,
    creatorCoins: null, mayhem: false, socials: { x: null, telegram: null, web: null }, socialsKnown: true, signal: null, signalPeak: null, safety: null,
    telegram: null, source: 'recorder', ...p,
  };
}
/** A history of steady 3 s refreshes from `from` to `to` at one price, then optional later price. */
const hist = (runs: [number, number, number][]): History => ({ runs: runs.map(([t0, t1, p]) => ({ t0, t1, p, v: p, n: 1 })), start: runs[0]?.[0] ?? NOW, ver: 1 });

// ── Scan modes ──────────────────────────────────────────────
test('scan modes: Live 3 s, Slow 15 s, Manual and Freeze run no timer', () => {
  assert.equal(pollMs('live', false), 3_000);
  assert.equal(pollMs('slow', false), 15_000);
  assert.equal(pollMs('manual', false), null);
  assert.equal(pollMs('live', true), null, 'freeze stops polling');
  assert.equal(pollMs('slow', true), null);
  assert.equal(isPaused('manual', false), true);
  assert.equal(isPaused('live', true), true);
  assert.equal(isPaused('slow', false), false, 'Slow still updates on its own');
  assert.equal(parseMode('slow'), 'slow');
  assert.equal(parseMode('junk'), 'live');
  assert.equal(parseMode(null), 'live');
});

test('scan now: 2 s cooldown; price-run gap follows the poll interval', () => {
  assert.equal(cooldownLeft(null, NOW), 0);
  assert.equal(cooldownLeft(NOW - 500, NOW), 1_500);
  assert.equal(cooldownLeft(NOW - 2_000, NOW), 0);
  assert.equal(gapMs('live'), 10_000);
  assert.equal(gapMs('slow'), 37_500, 'a 15 s refresh is not a gap');
  assert.equal(gapMs('manual'), 10_000);
});

// ── Activity (known-only) ───────────────────────────────────
test('activity: DexScreener counts decide; a page-seen move means traded', () => {
  assert.equal(trades5m(row({ mint: 'd', source: 'dexscreener', buys5m: 0, sells5m: 0 }), undefined, NOW, true, 10_000), 'no');
  assert.equal(trades5m(row({ mint: 'd', source: 'dexscreener', buys5m: 0, sells5m: 2 }), undefined, NOW, true, 10_000), 'yes');
  const moved = hist([
    [NOW - 6 * MIN, NOW - 2 * MIN, 100],
    [NOW - 2 * MIN + 3000, NOW, 110],
  ]);
  assert.equal(trades5m(row({ mint: 'r' }), moved, NOW, true, 10_000), 'yes');
});

test('activity: "no" only when the page watched an unbroken 5 min, the trade feed was up and the coin is on the curve', () => {
  const flat = hist([[NOW - 6 * MIN, NOW, 100]]);
  assert.equal(coversLast(flat, NOW, 5 * MIN, 10_000), true);
  assert.equal(trades5m(row({ mint: 'r' }), flat, NOW, true, 10_000), 'no');
  assert.equal(trades5m(row({ mint: 'r' }), flat, NOW, false, 10_000), 'unknown', 'trade feed down');
  assert.equal(trades5m(row({ mint: 'r' }), flat, NOW, null, 10_000), 'unknown', 'trade feed state not sent');
  assert.equal(trades5m(row({ mint: 'r', stage: 'graduated', curvePct: null }), flat, NOW, true, 10_000), 'unknown', 'graduated: no curve to watch');
  const short = hist([[NOW - 3 * MIN, NOW, 100]]);
  assert.equal(trades5m(row({ mint: 'r' }), short, NOW, true, 10_000), 'unknown', 'watched under 5 min');
  const gap = hist([
    [NOW - 6 * MIN, NOW - 3 * MIN, 100],
    [NOW - 2 * MIN, NOW, 100],
  ]);
  assert.equal(trades5m(row({ mint: 'r' }), gap, NOW, true, 10_000), 'unknown', 'a 1-minute gap (tab hidden) is not proof');
  assert.equal(trades5m(row({ mint: 'r' }), gap, NOW, true, 2 * MIN), 'no', 'unless that pause is normal for the scan mode');
  assert.equal(trades5m(row({ mint: 'r', change5m: 12 }), short, NOW, true, 10_000), 'yes', 'server says it moved');
});

test('flat market cap: only over an unbroken 5 min of watching', () => {
  assert.equal(flat5m(hist([[NOW - 6 * MIN, NOW, 100]]), NOW, 10_000), true);
  assert.equal(flat5m(hist([[NOW - 4 * MIN, NOW, 100]]), NOW, 10_000), false);
  assert.equal(flat5m(hist([[NOW - 6 * MIN, NOW - MIN, 100], [NOW - MIN + 3000, NOW, 101]]), NOW, 10_000), false);
  assert.equal(flat5m(undefined, NOW, 10_000), false);
});

// ── Alert rules ─────────────────────────────────────────────
const actx = (p: Partial<AlertContext> = {}): AlertContext => ({ now: NOW, watched: new Set(), historyOf: () => undefined, ...p });
const sig = (mint: string, tier: number, p: Partial<BoardRow> = {}) => row({ mint, signal: tier, signalPeak: tier, signalAt: iso(NOW - 30_000), signalPeakAt: iso(NOW - 30_000), ...p });

test('alerts: no alert for coins already matching on the first run; fires when a coin newly matches', () => {
  const rule = newRule({ id: 'r1', scope: 'any', cond: { kind: 'signal', min: 90 } });
  const st = newAlertState();
  assert.deepEqual(runAlerts([rule], [sig('a', 90)], st, actx()), [], 'already at 90 when the page opened');
  const fired = runAlerts([rule], [sig('a', 90), sig('b', 60)], st, actx({ now: NOW + 3000 }));
  assert.equal(fired.length, 0, 'b is below the rule');
  const up = runAlerts([rule], [sig('a', 90), sig('b', 90)], st, actx({ now: NOW + 6000 }));
  assert.deepEqual(up.map((a) => a.mint), ['b']);
  assert.equal(up[0].text, 'signal 90');
  const fresh = runAlerts([rule], [sig('a', 90), sig('b', 90), sig('c', 95)], st, actx({ now: NOW + 9000 }));
  assert.deepEqual(fresh.map((a) => a.mint), ['c'], 'a brand-new coin arriving at the level alerts');
});

test('alerts: once per coin and rule per 10 minutes; off rules never fire', () => {
  const rule = newRule({ id: 'r1', scope: 'any', cond: { kind: 'mcap', dir: 'above', usd: 20_000 }, noRedFlags: false });
  const st = newAlertState();
  const at = (mc: number, t: number) => runAlerts([rule], [row({ mint: 'a', mcUsd: mc })], st, actx({ now: t }));
  at(10_000, NOW);
  assert.equal(at(25_000, NOW + 3000).length, 1);
  at(15_000, NOW + 6000);
  assert.equal(at(25_000, NOW + 9000).length, 0, 'crossed again within 10 min');
  at(15_000, NOW + RATE_MS);
  assert.equal(at(25_000, NOW + RATE_MS + 3001).length, 1, 'after 10 min it can fire again');
  const off = { ...rule, id: 'r2', on: false };
  const st2 = newAlertState();
  runAlerts([off], [row({ mint: 'a', mcUsd: 10_000 })], st2, actx());
  assert.equal(runAlerts([off], [row({ mint: 'a', mcUsd: 30_000 })], st2, actx({ now: NOW + 3000 })).length, 0);
});

test('alerts: scope (new, watched, one coin) and "no red flags"', () => {
  const red = { score: 10, grade: 'red' } as BoardRow['safety'];
  const st = newAlertState();
  const rules = [
    newRule({ id: 'new', scope: 'new', cond: { kind: 'signal', min: 80 } }),
    newRule({ id: 'watch', scope: 'watched', cond: { kind: 'signal', min: 80 }, noRedFlags: false }),
    newRule({ id: 'one', scope: 'coin', mint: 'g', cond: { kind: 'signal', min: 80 }, noRedFlags: false }),
  ];
  const ctx = actx({ watched: new Set(['g']) });
  runAlerts(rules, [row({ mint: 'n' }), row({ mint: 'g', stage: 'graduated' }), row({ mint: 'r' })], st, ctx);
  const out = runAlerts(rules, [sig('n', 80), sig('g', 90, { stage: 'graduated' }), sig('r', 80, { safety: red })], st, { ...ctx, now: NOW + 3000 });
  assert.deepEqual(out.map((a) => `${a.ruleId}:${a.mint}`).sort(), ['new:n', 'one:g', 'watch:g'], '"r" has a red flag and the new-coin rule asks for none');
});

test('alerts: watched coin moves ±X% in Y min (from the page history); Telegram calls by trust; red flag', () => {
  const st = newAlertState();
  const move = newRule({ id: 'm', scope: 'watched', cond: { kind: 'move', dir: 'either', pct: 20, mins: 5 }, noRedFlags: false });
  const h = new Map<string, History>([['w', hist([[NOW - 6 * MIN, NOW - 3000, 100]])]]);
  const ctx = (t: number) => actx({ now: t, watched: new Set(['w']), historyOf: (m) => h.get(m) });
  runAlerts([move], [row({ mint: 'w' })], st, ctx(NOW));
  h.set('w', hist([[NOW - 6 * MIN, NOW - 3000, 100], [NOW, NOW, 75]]));
  const out = runAlerts([move], [row({ mint: 'w' })], st, ctx(NOW + 3000));
  assert.equal(out.length, 1);
  assert.equal(out[0].text, '−25.0% in 5 min');

  const call = newRule({ id: 'c', scope: 'any', cond: { kind: 'call', trustMin: 60 }, noRedFlags: false });
  const calls = (n: { trust: number | null }[]) => ({ telegram: { channels: n.length, posts: n.length, bestTrust: null, first: null, calls: n.map((x, i) => ({ channel: `TG${i + 1}`, url: null, at: iso(NOW), mcUsd: null, trust: x.trust, risk: null })) } }) as unknown as Partial<BoardRow>;
  const s2 = newAlertState();
  runAlerts([call], [row({ mint: 't', ...calls([{ trust: 80 }]) })], s2, actx());
  assert.equal(runAlerts([call], [row({ mint: 't', ...calls([{ trust: 80 }, { trust: 40 }]) })], s2, actx({ now: NOW + 3000 })).length, 0, 'low-trust call');
  const c2 = runAlerts([call], [row({ mint: 't', ...calls([{ trust: 80 }, { trust: 40 }, { trust: 70 }]) })], s2, actx({ now: NOW + 6000 }));
  assert.equal(c2.length, 1);
  assert.equal(c2[0].text, 'called by TG3 (trust 70)', 'channels stay anonymised as on the board');

  const risk = newRule({ id: 'k', scope: 'watched', cond: { kind: 'risk' } });
  const s3 = newAlertState();
  const wctx = actx({ watched: new Set(['x']) });
  runAlerts([risk], [row({ mint: 'x' })], s3, wctx);
  const rf = runAlerts([risk], [row({ mint: 'x', collapsed: true })], s3, { ...wctx, now: NOW + 3000 });
  assert.equal(rf[0]?.text, 'collapsed');
});

test('alerts: sentences, history cap 50 (newest first), storage survives junk', () => {
  assert.equal(ruleSentence(newRule({ scope: 'new', cond: { kind: 'signal', min: 95 }, noRedFlags: true })), 'Notify me when any coin on the curve reaches signal ≥ 95 and has no red flags.');
  assert.equal(ruleSentence(newRule({ scope: 'coin', coinName: 'CAT', cond: { kind: 'mcap', dir: 'above', usd: 100_000 }, noRedFlags: false })), 'Notify me when CAT market cap crosses above $100K.');
  assert.equal(ruleSentence(newRule({ scope: 'watched', cond: { kind: 'risk' } })), 'Notify me when a watched coin gets a red flag or collapses.');
  const mk = (i: number): FiredAlert => ({ id: String(i), ruleId: 'r', mint: 'm', name: 'M', text: 't', at: i });
  let h: FiredAlert[] = [];
  for (let i = 0; i < 60; i++) h = pushHistory(h, [mk(i)]);
  assert.equal(h.length, 50);
  assert.equal(h[0].at, 59);
  assert.deepEqual(parseRules('nope'), []);
  assert.deepEqual(parseRules(null), []);
  const r = parseRules(JSON.stringify([{ id: 'x', cond: { kind: 'signal', min: 90 } }, { bad: true }]));
  assert.equal(r.length, 1);
  assert.equal(r[0].deliver.toast, true, 'missing fields get defaults');
  assert.deepEqual(parseFired('{'), []);
});

// ── Settings ────────────────────────────────────────────────
test('settings: defaults, junk, ranges; the old unit key is honoured', () => {
  assert.deepEqual(parseSettings(null), defaultSettings());
  assert.deepEqual(parseSettings('{bad'), defaultSettings());
  assert.equal(parseSettings(null, 'sol').unit, 'sol');
  const s = parseSettings(JSON.stringify({ density: 'compact', cardCandleMs: 7, sound: { on: false, volume: 4 }, columns: ['graduated', 'new', 'stretch'], hiddenColumns: ['new', 'new', 'x'] }));
  assert.equal(s.density, 'compact');
  assert.equal(s.cardCandleMs, 0, 'unknown candle size falls back to Auto');
  assert.equal(parseSettings(JSON.stringify({ cardCandleMs: 30_000 })).cardCandleMs, 0, 'a size saved before Auto existed was the old default: Auto');
  assert.equal(parseSettings(JSON.stringify({ cardCandleMs: 60_000, cardCandleV: 2 })).cardCandleMs, 60_000, 'a size chosen since Auto exists is kept');
  assert.deepEqual(s.sound, { on: false, volume: 1 });
  assert.deepEqual(s.columns, ['graduated', 'new', 'stretch']);
  assert.deepEqual(s.hiddenColumns, ['new']);
  assert.deepEqual(parseSettings(JSON.stringify({ columns: ['new', 'new', 'stretch'] })).columns, ['new', 'stretch', 'graduated'], 'invalid order resets');
});

test('settings: columns move and hide (one always stays); hide and unhide coins', () => {
  let s = defaultSettings();
  s = moveColumn(s, 'graduated', -1);
  assert.deepEqual(s.columns, ['new', 'graduated', 'stretch']);
  assert.equal(moveColumn(s, 'new', -1), s);
  s = toggleColumn(s, 'new', false);
  s = toggleColumn(s, 'stretch', false);
  assert.deepEqual(visibleColumns(s), ['graduated']);
  assert.equal(toggleColumn(s, 'graduated', false), s, 'the last column cannot be hidden');
  s = hideCoin(s, 'm1', 'CAT', 5);
  s = hideCoin(s, 'm1', 'CAT', 6);
  assert.deepEqual(s.hiddenCoins, [{ mint: 'm1', name: 'CAT', at: 5 }]);
  assert.deepEqual(unhideCoin(s, 'm1').hiddenCoins, []);
});

// ── Pop-up chart helpers ────────────────────────────────────
import { collapseAt, rangeAvailable, sma } from '../web/src/lib/chartData';
const cdl = (t: number, c: number, h = c) => ({ t, o: c, h, l: c, c, n: 1, r: 1 }) as Parameters<typeof sma>[0][number];

test('chart: ranges longer than the data are not offered; All always is', () => {
  const cs = [cdl(0, 1), cdl(14 * MIN, 1)];
  assert.equal(rangeAvailable(cs, 15 * MIN), true, '14 of 15 minutes is enough');
  assert.equal(rangeAvailable(cs, 60 * MIN), false);
  assert.equal(rangeAvailable(cs, null), true);
  assert.equal(rangeAvailable([], null), false);
});

test('chart: MA 20 only where 20 candles exist', () => {
  const cs = Array.from({ length: 25 }, (_, i) => cdl(i * MIN, i + 1));
  const m = sma(cs, 20);
  assert.equal(m.length, 6);
  assert.equal(m[0].t, 19 * MIN);
  assert.equal(m[0].v, 10.5);
  assert.equal(m[5].v, 15.5);
});

test('chart: collapse marker at the first close 80% below the high, else none', () => {
  assert.equal(collapseAt([cdl(0, 10), cdl(1, 100), cdl(2, 30), cdl(3, 20), cdl(4, 5)]), 3);
  assert.equal(collapseAt([cdl(0, 10), cdl(1, 100), cdl(2, 30)]), null, 'only a 70% fall on the chart');
  assert.equal(collapseAt([cdl(0, 1, 100), cdl(1, 20)]), 1, 'uses the high, not the close');
});

// ── Round 3 ─────────────────────────────────────────────────
import { activeChips, decodeSetup, defaultColumn, defaultSetup, emptyFilters, encodeSetup, hiddenBy } from '../web/src/lib/boardFilters';
import { chipsThatFit, columnLists } from '../web/src/lib/terminal';

test('round 4: "On the curve" has no default age filter; age max stays strict when set by hand', () => {
  assert.ok(!activeChips(defaultColumn('new').filters).some((c) => c.text.includes('age')));
  const f = { ...emptyFilters(), ranges: { ageMin: { min: null, max: 60 } } };
  assert.ok(activeChips(f).some((c) => c.text === 'Filter: age < 1h'));
  const ctx = { now: NOW, trades: 'yes' as const, flat: false };
  assert.equal(hiddenBy(row({ mint: 'a', mcUsd: 5_000, createdAt: NOW - 59 * MIN }), f, ctx), null);
  assert.equal(hiddenBy(row({ mint: 'a', mcUsd: 5_000, createdAt: NOW - 60 * MIN }), f, ctx), 'filter', 'exactly 1 h is not "under 1 h"');
});

test('round 4: setups from older versions (saved or #board= links) fall back to the defaults', () => {
  const cur = defaultSetup();
  cur.stretch.sort = 'mc';
  assert.equal(decodeSetup(encodeSetup(cur))?.stretch.sort, 'mc', 'current version round-trips');
  const old = btoa(JSON.stringify({ new: { filters: { ranges: {} } }, graduated: { filters: { ranges: {} } } }));
  assert.equal(decodeSetup(old), null, 'no version: not reused');
  const v4 = btoa(JSON.stringify({ v: 4, ...defaultSetup() }));
  assert.equal(decodeSetup(v4), null);
  for (const k of ['new', 'stretch', 'graduated'] as const) assert.deepEqual(defaultSetup()[k], defaultColumn(k), `${k}: defaults are the column defaults`);
});

test('round 3: no market cap hidden by default (counted), and always sorted after coins with one', () => {
  assert.equal(emptyFilters().hideNoMcap, true);
  const rows = [
    row({ mint: 'nomc-sig', mcUsd: null, signal: 60, signalPeak: 60, signalAt: iso(NOW - MIN), createdAt: NOW - 5 * MIN }),
    row({ mint: 'small', mcUsd: 3_000, change5m: 1, createdAt: NOW - 5 * MIN }),
    row({ mint: 'big', mcUsd: 50_000, change5m: 1, createdAt: NOW - 6 * MIN }),
  ];
  const opts = { feedUp: true, gap: 10_000 };
  const L = columnLists(rows, defaultSetup(), '', NOW, () => undefined, opts);
  assert.deepEqual(L.new.sorted.map((r) => r.mint), ['small', 'big']);
  assert.equal(L.new.hidden.noMcap, 1);
  for (const sort of ['live', 'mc', 'age', 'buyers', 'curve'] as const) {
    for (const dir of ['desc', 'asc'] as const) {
      const s = defaultSetup();
      s.new = { ...s.new, sort, dir, filters: { ...s.new.filters, hideNoMcap: false } };
      const order = columnLists(rows, s, '', NOW, () => undefined, opts).new.sorted.map((r) => r.mint);
      assert.equal(order.at(-1), 'nomc-sig', `${sort} ${dir}: no market cap last, even with a signal`);
    }
  }
});

test('round 3: chips that fit on one line, else "+N more"', () => {
  assert.equal(chipsThatFit([100, 100, 100, 100], 210, 4, 60, 2), 4, 'two lines: 2 + 2 fit');
  assert.equal(chipsThatFit([100, 100, 100, 100, 100], 210, 4, 60, 2), 3, 'two lines: 2 + 1 + "+2 more"');
  assert.equal(chipsThatFit([50, 50, 50], 158, 4, 60), 3, 'all fit exactly');
  assert.equal(chipsThatFit([50, 50, 50, 50], 158, 4, 60), 1, 'one chip + "+3 more"');
  assert.equal(chipsThatFit([200], 100, 4, 60), 0, 'nothing fits: only "+1 more"');
  assert.equal(chipsThatFit([], 100, 4, 60), 0);
});

test('round 3: "Hold order while hovering" is on by default and saved', () => {
  assert.equal(defaultSettings().holdOnHover, true);
  assert.equal(parseSettings(JSON.stringify({ holdOnHover: false })).holdOnHover, false);
  assert.equal(parseSettings(JSON.stringify({ holdOnHover: 'x' })).holdOnHover, true);
});

// ── Round 4 ─────────────────────────────────────────────────
import { addressFits } from '../web/src/components/terminal/CoinCard';
import { chooseInterval, flatSpan, slotsFor, spanWords, windowCandles, type Run } from '../web/src/lib/coinView';
import { top10FromSafety, walletRows } from '../web/src/components/coins/PopupRail';

test('round 4: compact address shows only when the name keeps 6+ characters', () => {
  assert.equal(addressFits(200, 30, 60, 6, 52), true, 'whole name fits');
  assert.equal(addressFits(145, 30, 120, 12, 52), false, '63 px left < 6 chars (60) + ellipsis');
  assert.equal(addressFits(160, 30, 120, 12, 52), true, '78 px left: 6 chars + ellipsis fit');
});

test('round 4: one candle shape; the candle size per coin fills the chart with real candles', () => {
  assert.equal(slotsFor(279), 56, '4 px + 1 px gap');
  const now = 10_000_000;
  // Busy coin: a new price every 3 s for 20 min → 15 s fills (56 slots = 14 min).
  const busy: Run[] = Array.from({ length: 400 }, (_, i) => ({ t0: now - (400 - i) * 3000, t1: now - (400 - i) * 3000, p: 100 + (i % 7), v: 100, n: 1 }));
  assert.equal(chooseInterval(busy, now, 56), 15_000);
  // Snapshot coin: one point every 5 min for 10 h → 15s/30s/1m leave gaps; 5m fills.
  const snaps: Run[] = Array.from({ length: 120 }, (_, i) => ({ t0: now - (120 - i) * 300_000, t1: now - (120 - i) * 300_000, p: 400 + (i % 5), v: 400, n: 1, src: 'snapshots' as const }));
  assert.equal(chooseInterval(snaps, now, 56), 300_000);
  // Young coin, 4 min of data: nothing fills; the size with the most real candles (15 s) wins.
  const young: Run[] = Array.from({ length: 80 }, (_, i) => ({ t0: now - (80 - i) * 3000, t1: now - (80 - i) * 3000, p: 50 + i, v: 50, n: 1 }));
  assert.equal(chooseInterval(young, now, 56), 15_000);
  // Drawn window: the newest 56 slots, gaps inside filled, nothing before the first real candle.
  const w = windowCandles(snaps, 300_000, now, 56);
  assert.ok(w.length <= 56 && w.every((c) => c.t >= Math.floor(now / 300_000) * 300_000 - 55 * 300_000));
});

test('round 4: a chart where nothing moved says so, with the real span', () => {
  const now = 10_000_000;
  const still: Run[] = [{ t0: now - 25 * 60_000, t1: now, p: 7, v: 7, n: 500 }];
  const c = windowCandles(still, 30_000, now, 56);
  assert.equal(spanWords(flatSpan(c, now)!), '25 min');
  const moved: Run[] = [...still.slice(0, 1).map((r) => ({ ...r, t1: now - 60_000 })), { t0: now - 30_000, t1: now, p: 8, v: 8, n: 5 }];
  assert.equal(flatSpan(windowCandles(moved, 30_000, now, 56), now), null);
  assert.equal(spanWords(190 * 60_000), '3 h 10 min');
});

test('round 4: pop-up reads top 10 holders from the safety check text; wallet notes unchanged', () => {
  const mk = (reasoning: string) => ({ score: 67, grade: 'yellow' as const, headline: '', title: 'Safety score', factors: [{ key: 'holders', label: 'On-chain: Top Holders', maxPoints: 25, status: 'warn' as const, points: 12, reasoning }], unknownCount: 0, onChain: true, checkedAt: '' });
  assert.equal(top10FromSafety(mk('CAUTION: Top 10 wallets hold 29% of supply (>20%). A few coordinated sellers could move the price sharply.') as never), 29);
  assert.equal(top10FromSafety(mk('WARNING: Top 10 wallets control 61.5% of supply. That is extreme concentration and a strong sign of insider/dev bags ready to dump.') as never), 61.5);
  assert.equal(top10FromSafety(mk('CAUTION: Holder distribution unavailable. Concentration risk cannot be ruled out.') as never), null);
  assert.equal(top10FromSafety(null), null);
  const rows = walletRows({ buyers: 576, sellers: 478, boughtSol: 751.5, soldSol: 687.1, top3Share: 0.09, snipers: 15, sniperSol: 57.1, creatorSoldSol: 10.9, botBuyers: 65, partial: false });
  assert.deepEqual(rows.map((r) => r.label), ['Buyers', 'Bought / sold', 'Top 3 buyers', 'Snipers', 'Creator sold', 'Bot buyers']);
  assert.equal(rows[1].note, 'totals since launch (not recent flow)');
  assert.equal(rows[3].note, '57.1 SOL bought in the first moments');
});

test('round 4: candles open at the previous close (snapshot coins draw bodies, not dashes)', async () => {
  const { chainOpens, fillCandles } = await import('../web/src/lib/coinView');
  const one = (t: number, p: number) => ({ t, o: p, h: p, l: p, c: p, n: 1, r: 1 });
  const c = chainOpens(fillCandles([one(0, 10), one(60_000, 12), one(180_000, 9)], 60_000));
  assert.deepEqual(c.map((x) => [x.o, x.c]), [[10, 10], [10, 12], [12, 12], [12, 9]]);
  assert.equal(c[1].l, 10, 'low includes the open');
  assert.equal(c[2].filled, true, 'filled slots stay flat dashes');
});

test('round 4: watchlist: old `pumpfun:` stars and bare mints are the same coin on cards and in the pop-up', async () => {
  const { toggleCoin, watchedMints } = await import('../web/src/lib/watchlist');
  assert.deepEqual([...watchedMints(new Set(['pumpfun:AAA', 'BBB']))].sort(), ['AAA', 'BBB']);
  const ids = new Set(['pumpfun:AAA', 'AAA']);
  const flipped: string[] = [];
  toggleCoin(ids, (id) => flipped.push(id), 'AAA');
  assert.deepEqual(flipped, ['AAA', 'pumpfun:AAA'], 'unwatch removes both forms');
  flipped.length = 0;
  toggleCoin(new Set(), (id) => flipped.push(id), 'CCC');
  assert.deepEqual(flipped, ['CCC'], 'new stars use the bare mint');
});
