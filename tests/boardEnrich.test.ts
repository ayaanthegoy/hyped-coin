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
