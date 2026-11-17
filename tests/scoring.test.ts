import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mention, SafetyFacts } from '../shared/types.js';
import { computeHype, X_HYPE_VERSION } from '../server/analysis/hypeEngine.js';
import { scoreSafety } from '../server/security/safetyScorer.js';

const cfg = { velocityWindowMin: 5, reachWindowMin: 30, highHypeMinVelocity: 1.5, highHypeMinUniqueAuthors: 5, highHypeMaxBotRatio: 0.4 };
const now = Date.parse('2026-11-17T12:00:00Z');
const mention = (i: number, over: Partial<Mention> = {}): Mention => ({
  tweetId: `t${i}`, tokenId: 'solana:x', createdAt: new Date(now - 60_000).toISOString(), text: 'gm', authorHandle: `a${i}`,
  authorFollowers: 1000, authorVerified: false, sentiment: 0.5, sentimentLabel: 'bullish', botScore: 0, isBotLike: false, isAlphaCaller: false, ...over,
});

test('x-hype keeps its inputs, and they reproduce the score', () => {
  const h = computeHype(Array.from({ length: 10 }, (_, i) => mention(i)), cfg, now);
  const c = h.components!;
  assert.equal(c.version, X_HYPE_VERSION);
  const rebuilt = Math.round(100 * (0.45 * c.velocity + 0.3 * c.reach + 0.15 * c.sentiment + 0.1 * c.alpha) * c.botMultiplier);
  assert.ok(Math.abs(rebuilt - h.hypeScore) <= 1);
  assert.equal(h.uniqueAuthors, 10);
});

test('bots lower the x-hype score', () => {
  const clean = computeHype(Array.from({ length: 10 }, (_, i) => mention(i)), cfg, now).hypeScore;
  const botty = computeHype(Array.from({ length: 10 }, (_, i) => mention(i, { isBotLike: i < 6 })), cfg, now).hypeScore;
  assert.ok(botty < clean);
});

const facts: SafetyFacts = {
  lp: { status: 'burned', lockedPct: 100 }, mintAuthority: 'renounced', freezeAuthority: 'renounced', top10HolderPct: 15,
  projectAccount: { handle: 'proj', ageDays: 90, verified: false, followers: 100 },
  traps: { honeypot: false, cannotSellAll: false, buyTax: 0, sellTax: 0, ownerPowers: [], dangers: [] },
  evidence: { onChain: { label: 'RugCheck report', url: 'https://rugcheck.xyz/tokens/x' }, projectAccount: { label: '@proj on X', url: 'https://x.com/proj' } },
};

test('safety: clean token is green and every factor links its source', () => {
  const r = scoreSafety(facts, 'live');
  assert.equal(r.grade, 'green');
  for (const f of r.factors) assert.ok(f.source?.url, `${f.key} has a source`);
  assert.equal(r.factors.find((f) => f.key === 'socialAccount')!.source!.url, 'https://x.com/proj');
});

test('safety: honeypot is capped at 20 whatever else looks fine', () => {
  const r = scoreSafety({ ...facts, traps: { ...facts.traps!, honeypot: true } }, 'live');
  assert.ok(r.score <= 20);
  assert.equal(r.grade, 'red');
});

test('safety: unverified facts never get a source link or full points', () => {
  const r = scoreSafety({ ...facts, lp: { status: 'unknown', lockedPct: null } }, 'live');
  const lp = r.factors.find((f) => f.key === 'liquidity')!;
  assert.equal(lp.status, 'unknown');
  assert.equal(lp.source, undefined);
  assert.ok(lp.points < lp.maxPoints);
});
