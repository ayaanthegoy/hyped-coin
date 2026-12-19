/** Board display checks (server/launch/boardEnrich.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BoardRow } from '../shared/types';
import { checkMarketCap } from '../server/launch/boardEnrich';

export const baseRow = (over: Partial<BoardRow> = {}): BoardRow => ({
  mint: 'M', name: 'Coin', symbol: 'C', image: null, createdAt: Date.now() - 60_000, createdIsPool: false, stage: 'new',
  curvePct: 50, mcUsd: null, change5m: null, vol5mUsd: null, buys5m: null, sells5m: null, buyers: null, top3Share: null,
  sniperSol: null, creatorSoldSol: null, botShare: null, creatorCoins: null, mayhem: false,
  socials: { x: null, telegram: null, web: null }, socialsKnown: true, signal: null, signalPeak: null, safety: null,
  telegram: null, source: 'recorder', ...over,
});

test('1.2 a $7 cap at 77% curve is hidden and kept out of Graduating soon', () => {
  const r = checkMarketCap(baseRow({ stage: 'stretch', curvePct: 77.3, mcUsd: 7, mayhem: true }), 56);
  assert.equal(r.mcIssue, 'inconsistent');
  assert.equal(r.mcUsd, null);
  assert.equal(r.curvePct, null);
  assert.equal(r.stage, 'new');
});
test('1.2 an ordinary coin is left alone; graduated coins are not checked against the curve', () => {
  const ok = checkMarketCap(baseRow({ curvePct: 50, mcUsd: 66 * 56 }), 56);
  assert.equal(ok.mcIssue, null);
  assert.equal(ok.mcUsd, 66 * 56);
  assert.equal(checkMarketCap(baseRow({ stage: 'graduated', curvePct: 100, mcUsd: 1200 }), 56).mcIssue, null);
});

import { impersonationHits, loadWarningConfig, RelaunchIndex, untestedWarnings } from '../server/launch/boardEnrich';

const cfg = loadWarningConfig();
const ctx0 = { creator: null, relaunches: 0, sellers: null, buyers: null };
const keys = (w: { key: string }[]) => w.map((x) => x.key).sort();

test('1.4 serial creator (81dN… had 207 coins and showed "No red flags")', () => {
  assert.deepEqual(keys(untestedWarnings(baseRow({ creatorCoins: 207 }), ctx0, cfg)), ['serial-creator']);
  assert.deepEqual(keys(untestedWarnings(baseRow({ creatorCoins: 3 }), ctx0, cfg)), []);
});
test('1.4 creator history unknown is neutral, never a pass', () => {
  const w = untestedWarnings(baseRow({ creatorCoins: null }), ctx0, cfg);
  assert.equal(w[0].key, 'creator-unknown');
  assert.equal(w[0].neutral, true);
});
test('1.4 relaunch spam (BetOnBlack x7 from one creator)', () => {
  const idx = new RelaunchIndex();
  const now = Date.now();
  idx.build(Array.from({ length: 7 }, (_, i) => ({ mint: `m${i}`, creator: 'W', name: 'BetOnBlack', symbol: `BOB${i}`, created_timestamp: now - i * 60_000 })), now);
  assert.equal(idx.launches('W', 'Bet On Black', null), 7);
  assert.equal(idx.creator('m3'), 'W');
  const w = untestedWarnings(baseRow({ creatorCoins: 7 }), { ...ctx0, creator: 'W', relaunches: 7 }, cfg);
  assert.ok(keys(w).includes('relaunch'));
});
test('1.4 impersonation names (seen 19 Dec)', () => {
  assert.deepEqual(impersonationHits('Anthropic | Official Team', null, cfg.impersonationWords).sort(), ['anthropic', 'official', 'team']);
  assert.ok(impersonationHits('NIKE - Backpack Securities', null, cfg.impersonationWords).includes('nike'));
  assert.ok(impersonationHits('Google Gemini Helium', null, cfg.impersonationWords).includes('gemini'));
  assert.deepEqual(impersonationHits('Metaverse Dog', 'MVD', cfg.impersonationWords), []); // whole words only
});
test('1.4 most buyers already sold (234 buyers, 212 sold) and high bot share', () => {
  assert.ok(keys(untestedWarnings(baseRow({ creatorCoins: 1 }), { ...ctx0, sellers: 212, buyers: 234 }, cfg)).includes('sellers'));
  assert.ok(!keys(untestedWarnings(baseRow({ creatorCoins: 1 }), { ...ctx0, sellers: 100, buyers: 234 }, cfg)).includes('sellers'));
  assert.ok(keys(untestedWarnings(baseRow({ creatorCoins: 1, botShare: 0.6 }), ctx0, cfg)).includes('bots'));
});

import { ObservedPeaks } from '../server/launch/boardEnrich';

test('1.3 observed peaks keep the highest value and expire after 25 h', () => {
  const p = new ObservedPeaks();
  const t = Date.now();
  assert.equal(p.update('m', 500, t), 500);
  assert.equal(p.update('m', 900, t), 900);
  assert.equal(p.update('m', 300, t), 900);
  assert.equal(p.update('m', null, t), 900);
  p.prune(t + 26 * 3_600_000);
  assert.equal(p.size, 0);
});
