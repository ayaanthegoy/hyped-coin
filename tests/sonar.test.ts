import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow, SignalRow } from '../shared/types';
import {
  ageRadius,
  announceable,
  BLIP_MAX,
  BLIP_MIN,
  blipLabel,
  blipSize,
  blipState,
  bufferRows,
  diffEvents,
  layoutBlips,
  mergeEvents,
  mintAngle,
  radarSummary,
  RINGS,
  seedEvents,
  strongest,
} from '../web/src/lib/sonar';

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

test('radius: age on a log scale, centre = now, edge = 24 h, rings in order', () => {
  assert.ok(ageRadius(0) < ageRadius(MIN) && ageRadius(MIN) < ageRadius(5 * MIN) && ageRadius(5 * MIN) < ageRadius(60 * MIN));
  assert.equal(ageRadius(24 * 60 * MIN), 1);
  assert.equal(ageRadius(48 * 60 * MIN), 1, 'older than 24 h sits on the edge');
  assert.equal(ageRadius(null), ageRadius(0));
  // Log scale: the first 5 minutes take a real share of the radius, not a crushed dot.
  assert.ok(RINGS[0].r > 0.2 && RINGS[0].r < RINGS[1].r && RINGS[1].r < RINGS[2].r);
});

test('bearing: stable per mint, within a full turn, different mints spread', () => {
  assert.equal(mintAngle('abcpump'), mintAngle('abcpump'));
  const a = ['a', 'b', 'c', 'd', 'e', 'f'].map((m) => mintAngle(`${m}xyzpump`));
  for (const v of a) assert.ok(v >= 0 && v < Math.PI * 2);
  assert.equal(new Set(a.map((v) => v.toFixed(3))).size, a.length);
});

test('size: market cap on a log scale with min and max; inconsistent or unknown → minimum', () => {
  assert.equal(blipSize(null), BLIP_MIN);
  assert.equal(blipSize(50_000, 'inconsistent'), BLIP_MIN);
  assert.equal(blipSize(100), BLIP_MIN);
  assert.equal(blipSize(50_000_000), BLIP_MAX);
  assert.ok(blipSize(10_000) < blipSize(100_000));
});

test('state: red flag or collapse always wins over a signal; warnings show as warn; otherwise signal or neutral', () => {
  assert.equal(blipState(firing('a', 90, { safety: { score: 20, grade: 'red' } }), NOW), 'danger');
  assert.equal(blipState(firing('b', 90, { collapsed: true, drawdownPct: 90 }), NOW), 'danger');
  assert.equal(blipState(firing('c', 60, { warnings: [{ key: 'relaunch', text: 'relaunched 7×' }] }), NOW), 'warn');
  assert.equal(blipState(firing('d', 60, { warnings: [{ key: 'creator-unknown', text: 'unknown', neutral: true }] }), NOW), 'signal', 'neutral notes are not warnings');
  assert.equal(blipState(firing('e', 90), NOW), 'signal');
  assert.equal(blipState(row({ mint: 'f' }), NOW), 'neutral');
  // A lapsed signal (not re-checked for 10+ minutes) is not current.
  assert.equal(blipState(row({ mint: 'g', signal: 90, signalAt: iso(NOW - 30 * MIN) }), NOW), 'neutral');
});

test('labels: only signals and flagged coins, with a symbol so state never relies on colour', () => {
  assert.equal(blipLabel(firing('sonia', 90), NOW), 'SONIA 90');
  assert.equal(blipLabel(firing('oblo', 60, { warnings: [{ key: 'relaunch', text: 'x' }] }), NOW), '! OBLO 60');
  assert.equal(blipLabel(row({ mint: 'bet', safety: { score: 12, grade: 'red' } }), NOW), '✕ BET');
  assert.equal(blipLabel(row({ mint: 't100', collapsed: true, drawdownPct: 94 }), NOW), '✕ T100 −94%');
  assert.equal(blipLabel(row({ mint: 'quiet' }), NOW), null);
});

test('layout: cap keeps every signal and flagged coin; labels never overlap', () => {
  const rows: BoardRow[] = [];
  for (let i = 0; i < 400; i++) rows.push(row({ mint: `n${i}pump`, createdAt: NOW - i * MIN }));
  for (let i = 0; i < 20; i++) rows.push(row({ mint: `c${i}pump`, collapsed: true, drawdownPct: 90 }));
  rows.push(firing('sig1pump', 95), firing('sig2pump', 60));
  const blips = layoutBlips(rows, { size: 480, now: NOW, cap: 300 });
  assert.equal(blips.length, 300);
  for (const m of ['sig1pump', 'sig2pump', ...Array.from({ length: 20 }, (_, i) => `c${i}pump`)]) assert.ok(blips.some((b) => b.mint === m), `${m} drawn`);
  const lab = blips.filter((b) => b.label);
  assert.ok(lab.length <= 14 && lab.some((b) => b.mint === 'sig1pump'), 'top signal labelled');
  for (const b of blips) assert.ok(b.x >= 0 && b.x <= 480 && b.y >= 0 && b.y <= 480);
  assert.ok(lab.every((b) => b.aria && b.aria.startsWith(b.label!.replace(/^[✕!] /, '').split(' ')[0])));
});

test('aria label reads state in words', () => {
  const b = layoutBlips([firing('sonia', 90, { safety: { score: 80, grade: 'green' }, signalPeakAt: iso(NOW - 38_000) })], { size: 480, now: NOW })[0];
  assert.equal(b.aria, 'SONIA, signal 90, fired 38 seconds ago, no red flags');
  const one = layoutBlips([firing('kuro', 60)], { size: 480, now: NOW })[0];
  assert.equal(one.aria, 'KURO, signal 60, fired 1 minute ago, safety not checked');
  assert.ok(b.pulse, 'fired within 2 minutes pulses');
});

test('events: seeded only from real timestamps; diff finds tier rises, new red flags, collapses, new calls', () => {
  const call = { channel: 'TG5', url: null, at: iso(NOW - 5 * MIN), mcUsd: null, trust: 61, risk: 0 };
  const seeded = seedEvents([firing('a', 80), row({ mint: 'b', telegram: { channels: 1, posts: 1, bestTrust: 61, first: call, calls: [call] } }), row({ mint: 'old', signal: 0, signalPeak: 90, signalPeakAt: iso(NOW - 9 * 60 * MIN) })], NOW);
  assert.deepEqual(seeded.map((e) => e.text), ['▲ A → 80', 'TG5 called B']);
  assert.ok(seeded.every((e) => !e.observed));

  const prev = new Map([row({ mint: 'x' }), row({ mint: 'y' }), row({ mint: 'z' }), row({ mint: 'w', telegram: { channels: 1, posts: 1, bestTrust: 61, first: call, calls: [call] } })].map((r) => [r.mint, r]));
  const call2 = { ...call, channel: 'TG9', at: iso(NOW - MIN) };
  const next = [
    firing('x', 90),
    row({ mint: 'y', safety: { score: 10, grade: 'red' } }),
    row({ mint: 'z', collapsed: true, drawdownPct: 88 }),
    row({ mint: 'w', telegram: { channels: 2, posts: 2, bestTrust: 61, first: call, calls: [call, call2] } }),
    row({ mint: 'brandnew' }),
  ];
  const ev = diffEvents(prev, next, NOW);
  assert.deepEqual(ev.map((e) => e.kind).sort(), ['collapse', 'flag', 'signal', 'telegram']);
  assert.equal(ev.find((e) => e.kind === 'telegram')!.text, 'TG9 called W');
  assert.ok(ev.find((e) => e.kind === 'flag')!.observed, 'a flag time is when the page saw it');
  assert.equal(mergeEvents(ev, ev).length, ev.length, 'no duplicates');
});

test('announce only meaningful events: signal 80+, flags on watched coins; never Telegram or low tiers', () => {
  const sig = (tier: number) => ({ id: `s${tier}`, at: NOW, kind: 'signal' as const, mint: 'm', name: 'M', text: '', detail: '', tone: 'signal' as const, tier });
  assert.ok(announceable(sig(80), new Set()));
  assert.ok(!announceable(sig(60), new Set()));
  const flag = { id: 'f', at: NOW, kind: 'flag' as const, mint: 'm', name: 'M', text: '', detail: '', tone: 'danger' as const };
  assert.ok(!announceable(flag, new Set()));
  assert.ok(announceable(flag, new Set(['pumpfun:m'])));
  assert.ok(!announceable({ ...flag, kind: 'telegram', tone: 'neutral' }, new Set(['pumpfun:m'])));
});

test('contact: highest tier, then most recent; sticky while still top; stale signals ignored', () => {
  const seen = new Map<string, number>();
  const a = firing('a', 60, { signalPeakAt: iso(NOW - MIN) });
  const b = firing('b', 90, { signalPeakAt: iso(NOW - 5 * MIN) });
  const c = firing('c', 90, { signalPeakAt: iso(NOW - 2 * MIN) });
  assert.equal(strongest([a, b, c], [], NOW, seen, null)!.mint, 'c');
  assert.equal(strongest([a, b, c], [], NOW, seen, 'b')!.mint, 'b', 'keeps the current contact at the same tier');
  assert.equal(strongest([a, b, c], [], NOW, seen, 'a')!.mint, 'c', 'moves up to a higher tier');
  const off: SignalRow = {
    mint: 'off', name: 'Off', symbol: 'OFF', telegram: null, pumpUrl: '',
    signal: { score: 95, version: 'pf-hype-1', why: { tier: 95, conditions: [] }, peak: null, oldScore: 0, wallets: null, marketCapSol: 300, bondingPct: 80, ageMin: 20, at: iso(NOW - MIN) },
  };
  const got = strongest([a], [off], NOW, seen, null)!;
  assert.equal(got.mint, 'off');
  assert.equal(got.row, null, 'not on the board: safety unknown, never shown as clean');
  assert.equal(strongest([a], [{ ...off, signal: { ...off.signal, at: iso(NOW - 30 * MIN) } }], NOW, seen, null)!.mint, 'a', 'stale signal ignored');
  assert.equal(strongest([row({ mint: 'q' })], [], NOW, seen, null), null);
});

test('list buffer: shown coins keep updating, new coins wait', () => {
  const rows = [row({ mint: 'a' }), row({ mint: 'b' }), row({ mint: 'c' })];
  assert.deepEqual(bufferRows(rows, null).rows.length, 3);
  const r = bufferRows(rows, new Set(['a', 'c']));
  assert.deepEqual(r.rows.map((x) => x.mint), ['a', 'c']);
  assert.deepEqual(r.pending, ['b']);
});

test('summary text', () => {
  assert.equal(radarSummary([firing('a', 90), row({ mint: 'b', collapsed: true }), row({ mint: 'c' })], NOW, 10861), 'Radar: 1 signal firing, 1 flagged or collapsed, 10,861 coins in the last 24 hours');
});

test('labels: a red-flag coin keeps its label even when many coins sit at 60', () => {
  const rows = Array.from({ length: 40 }, (_, i) => firing(`s${i}pump`, 60, { createdAt: NOW - (i + 1) * 20 * MIN }));
  rows.push(row({ mint: 'redpump', safety: { score: 15, grade: 'red' }, createdAt: NOW - 3 * MIN }));
  const lab = layoutBlips(rows, { size: 480, now: NOW }).filter((b) => b.label);
  assert.ok(lab.some((b) => b.mint === 'redpump'));
});
