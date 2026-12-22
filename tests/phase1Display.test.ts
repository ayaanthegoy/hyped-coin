/** Phase 1 display fixes: each test reproduces a bug seen on the live site on 19 Dec 2026. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pumpfunSubtitle } from '../web/src/lib/display';

test('1. graduated coins do not say "Trading on the bonding curve"', () => {
  assert.equal(pumpfunSubtitle('graduated'), 'Trading on PumpSwap');
  assert.equal(pumpfunSubtitle('graduating'), 'About to list on PumpSwap');
  assert.equal(pumpfunSubtitle('live'), 'Trading on the bonding curve');
});

import { expectedStandardMcSol, mcMatchesCurve } from '../shared/curve';

test('2. curve maths: launch about 28 SOL, completion about 411 SOL', () => {
  assert.ok(Math.abs(expectedStandardMcSol(0) - 27.96) < 0.1);
  assert.ok(Math.abs(expectedStandardMcSol(100) - 410.9) < 1);
});
test('2. impossible market caps are caught (real rows, 18 Dec)', () => {
  assert.equal(mcMatchesCurve(0.1277, 77.3), false); // mayhem coin: $7 at 77% curve
  assert.equal(mcMatchesCurve(1208.9, 0), false); // other launchpad: $70k at 0%
  assert.equal(mcMatchesCurve(expectedStandardMcSol(50) * 1.4, 50), true); // ordinary coin
  assert.equal(mcMatchesCurve(null, 50), true); // unknown is not "inconsistent"
});

import { conditionText, drawdownWarn, signalView } from '../web/src/lib/display';
import { addPeakAndSignal } from '../server/launch/boardEnrich';
import { baseRow } from './boardEnrich.test';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

test('3. a current tier shows as an active badge', () => {
  assert.deepEqual(signalView({ signal: 80, signalPeak: 80, signalAt: minsAgo(2), signalPeakAt: minsAgo(30) }, NOW)?.tone, 'active');
});
test('3. a lapsed tier shows muted with its age (The Trench 100 case)', () => {
  const v = signalView({ signal: 0, signalPeak: 80, signalAt: minsAgo(1), signalPeakAt: minsAgo(120) }, NOW)!;
  assert.equal(v.tone, 'muted');
  assert.equal(v.text, 'Signal 80 · 2h ago (lapsed)');
  // A score not re-evaluated for 10+ minutes is not current either.
  assert.equal(signalView({ signal: 60, signalPeak: 60, signalAt: minsAgo(45), signalPeakAt: minsAgo(45) }, NOW)!.tone, 'muted');
});
test('3. a collapsed coin never shows an active signal', () => {
  const v = signalView({ signal: 60, signalPeak: 60, signalAt: minsAgo(1), signalPeakAt: minsAgo(300), collapsed: true, drawdownPct: 95 }, NOW)!;
  assert.equal(v.tone, 'muted');
  assert.match(v.text, /collapsed/);
});
test('3. drawdown and collapse from the observed peak ($1.2K graduated coin, peak ~411 SOL)', () => {
  const r = addPeakAndSignal(baseRow({ stage: 'graduated', mcUsd: 1200 }), 411 * 56, { at: minsAgo(1), peak: null });
  assert.equal(r.collapsed, true);
  assert.ok(r.drawdownPct! > 90);
  assert.equal(drawdownWarn(r.drawdownPct), true);
  const fine = addPeakAndSignal(baseRow({ mcUsd: 5000 }), 100 * 56, null);
  assert.equal(fine.collapsed, false);
  assert.equal(drawdownWarn(fine.drawdownPct), false);
  // Live price above the last recorded peak: drawdown 0, not negative.
  assert.equal(addPeakAndSignal(baseRow({ mcUsd: 9000 }), 100 * 56, null).drawdownPct, 0);
  assert.equal(addPeakAndSignal(baseRow({ mcUsd: 9000 }), null, null).drawdownPct, null);
});
test('3. the peak condition is worded as what it checks', () => {
  assert.equal(conditionText('not collapsed from its peak'), 'not down more than 99% from its peak');
});

import { flowNote } from '../web/src/lib/display';

test('5. lifetime totals never say "more buying than selling"', () => {
  assert.doesNotMatch(flowNote({ boughtSol: 50, soldSol: 49 }), /more buying/);
  assert.match(flowNote({ boughtSol: 10, soldSol: 49 }), /more selling/);
});

import { SAFETY_LABEL, safetyChip, safetyHeadline } from '../web/src/lib/display';

test('6. one label per grade; chip says what the number is (modal showed 79, "No red flags" and "MODERATE RISK")', () => {
  assert.equal(safetyChip({ score: 79, grade: 'yellow' }), 'Safety 79 · No red flags');
  assert.equal(safetyChip({ score: 23, grade: 'red' }), 'Safety 23 · Red flags');
  const h = safetyHeadline({ grade: 'yellow', headline: 'MODERATE RISK: 2 red flags. Be careful with size.', factors: [{ status: 'fail' }, { status: 'fail' }, { status: 'pass' }] });
  assert.doesNotMatch(h, /RISK/);
  assert.match(h, /^No red flags overall, but 2 checks failed/);
  assert.equal(SAFETY_LABEL.green, SAFETY_LABEL.yellow);
});
test('6. a collapsed coin never gets a reassuring safety label (The Trench 100: 97 "LOWER RISK")', () => {
  assert.equal(safetyChip({ score: 97, grade: 'green' }, true), 'Safety 97');
  assert.match(safetyHeadline({ grade: 'green', headline: 'LOWER RISK: the main checks look fine.', factors: [] }, true), /^Collapsed/);
});
test('6. the contract-trap warning is kept as written', () => {
  const t = 'HIGH RISK: the contract blocks or heavily taxes selling. Do not buy.';
  assert.equal(safetyHeadline({ grade: 'red', headline: t, factors: [] }), t);
});

import { redFlagSub } from '../web/src/components/Header';

test('7. the tested rug statistic appears only on Pump.fun', () => {
  assert.match(redFlagSub('pumpfun'), /4×/);
  assert.doesNotMatch(redFlagSub('token-sales'), /4×|rugged/);
  assert.doesNotMatch(redFlagSub('x-launches'), /4×|rugged/);
});

import { matchesQuery, normalizeSearch, handleFromUrl } from '../web/src/lib/display';
import { emptyFilters, matches } from '../web/src/lib/boardFilters';

const trench = ['The Trench 100', 'T100', '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', 'trench100sol'];

test('8. ticker search: "T100" finds $T100 (case, $ prefix, digits)', () => {
  for (const q of ['T100', 't100', '$T100', '$t100', ' T100 ', 'Trench', 'the trench', 'trench t100']) assert.ok(matchesQuery(q, trench), q);
  assert.ok(!matchesQuery('T101', trench));
});
test('8. lookalike and invisible characters in tickers still match', () => {
  assert.ok(matchesQuery('T100', ['Т100'])); // Cyrillic Т
  assert.ok(matchesQuery('T100', ['T１００'])); // full-width digits
  assert.ok(matchesQuery('T100', ['T​100'])); // zero-width space
  assert.equal(normalizeSearch('$GROOM'), 'groom');
});
test('8. full and partial contract addresses, and @handles', () => {
  assert.ok(matchesQuery('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', trench));
  assert.ok(matchesQuery('JosgAsU', trench));
  assert.ok(matchesQuery('@trench100sol', trench));
  assert.equal(handleFromUrl('https://x.com/trench100sol/status/1'), 'trench100sol');
});
test('8. board search uses the same matcher', () => {
  const r = baseRow({ name: 'The Trench 100', symbol: 'T100', socials: { x: 'https://x.com/trench100sol', telegram: null, web: null } });
  const c = { now: Date.now(), trades: 'yes' as const, flat: false };
  const f = { ...emptyFilters(), hideNoMcap: false };
  assert.ok(matches(r, { ...f, include: 'T100' }, c));
  assert.ok(matches(r, { ...f, include: '@trench100sol' }, c));
  assert.ok(!matches(r, { ...f, exclude: '$t100' }, c));
});

import { capNote } from '../web/src/lib/display';
import { overCap } from '../server/launch/pumpfun';

test('9. the cap is stated plainly', () => {
  assert.equal(capNote(150, 1240), 'From the newest 150 of 1,240 coins tracked in the last 24 h');
  assert.equal(capNote(150, 90), 'From the newest 90 of 90 coins tracked in the last 24 h');
  assert.equal(capNote(150, 0), null);
});
test('9. never more than the cap (300 → 482 → 300): oldest dropped, graduating and Telegram-called kept', () => {
  const t = (i: number) => new Date(Date.UTC(2026, 11, 19, 0, i)).toISOString();
  const list = Array.from({ length: 482 }, (_, i) => ({ id: `c${i}`, status: i === 0 ? 'graduating' : 'live', updatedAt: t(i) }) as const);
  const drop = overCap(list as never, 300, new Set(['c1']));
  assert.equal(list.length - drop.length, 300);
  assert.ok(!drop.includes('c0') && !drop.includes('c1'));
  assert.ok(drop.includes('c2'));
  assert.deepEqual(overCap(list.slice(0, 10) as never, 300), []);
});

import { noSignalText } from '../web/src/lib/display';

test('10. the empty-strip message matches the selected tier', () => {
  assert.match(noSignalText(80), /80\+ right now.*about 201 coins a day reached 80/);
  assert.match(noSignalText(90), /about 81 coins a day/);
  assert.match(noSignalText(95), /about 34 coins a day/);
  assert.doesNotMatch(noSignalText(80), /34/);
});

import { checkState, dataAge } from '../web/src/lib/display';

test('11. every card says how old its data is; old data is marked stale', () => {
  assert.deepEqual(dataAge(minsAgo(18 * 60), 'token-sale', NOW), { text: 'Data as of 18h ago', stale: true });
  assert.equal(dataAge(minsAgo(20), 'token-sale', NOW)!.stale, false);
  assert.equal(dataAge(minsAgo(20), 'pumpfun', NOW)!.stale, true);
});
test('11. a check that never finishes times out to "failed" instead of "Scanning…" for 18 h', () => {
  assert.equal(checkState(false, minsAgo(18 * 60), NOW), 'failed');
  assert.equal(checkState(false, minsAgo(5), NOW), 'checking');
  assert.equal(checkState(true, minsAgo(18 * 60), NOW), 'done');
});

test('6. a red grade from unverified checks says so (browser check: "Red flags: 0 checks failed")', () => {
  const h = safetyHeadline({ grade: 'red', headline: 'HIGH RISK: 0 critical flags.', factors: [{ status: 'unknown' }, { status: 'unknown' }, { status: 'pass' }], unknownCount: 2 });
  assert.equal(h, 'Red flags: 2 checks could not be verified. Shown so you can see it, not because it looks safe.');
  assert.match(safetyHeadline({ grade: 'red', headline: '', factors: [{ status: 'fail' }] }), /^Red flags: 1 check failed\./);
});

test('6. alert messages use the dashboard wording, not the scorer\'s HIGH RISK text', async () => {
  const { redFlagReason } = await import('../server/alerts/engine.js');
  assert.equal(redFlagReason({ factors: [{ status: 'fail' }, { status: 'unknown' }, { status: 'unknown' }] }), '1 check failed, 2 checks could not be verified');
  assert.equal(redFlagReason({ factors: [] }), 'score below the red line');
});
