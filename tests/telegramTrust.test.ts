import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shrink, channelTrust, callRisk, telegramHype, looksPaid, overlap, type ChannelRecord } from '../server/telegram/trust.js';

const priors = { hit2x: 0.3, collapse: 0.45, late: 0.45, spikeDump: 0.08 };
const rec = (o: Partial<ChannelRecord> = {}): ChannelRecord => ({
  hit2x: { k: 30, n: 100 }, collapse: { k: 45, n: 100 }, late: { k: 45, n: 100 }, spikeDump: { k: 8, n: 100 }, viewsPerSub: 0.05, scamLabel: false, fakeLabel: false, ...o,
});

test('shrink pulls small samples toward the average', () => {
  assert.equal(shrink(0, 0, 0.3), 0.3);
  assert.ok(Math.abs(shrink(5, 5, 0.3) - (5 + 15) / 55) < 1e-12); // 5 of 5 is not treated as 100%
  assert.ok(shrink(500, 1000, 0.3) > 0.49); // a big sample mostly speaks for itself
});

test('trust rewards a clean record and ignores the doubling rate', () => {
  const clean = channelTrust(rec({ collapse: { k: 5, n: 200 }, late: { k: 5, n: 200 }, spikeDump: { k: 0, n: 200 } }), priors);
  const messy = channelTrust(rec({ collapse: { k: 150, n: 200 }, late: { k: 170, n: 200 }, spikeDump: { k: 40, n: 200 } }), priors);
  assert.ok(clean.score > 75 && messy.score < 40, `${clean.score} / ${messy.score}`);
  const lucky = channelTrust(rec({ hit2x: { k: 90, n: 100 } }), priors);
  const unlucky = channelTrust(rec({ hit2x: { k: 5, n: 100 } }), priors);
  assert.equal(lucky.score, unlucky.score);
  assert.ok(messy.signals.some((s) => s.startsWith('Late calls')));
});

test("Telegram's own scam or fake label caps trust at 10", () => {
  assert.equal(channelTrust(rec({ scamLabel: true }), priors).score <= 10, true);
});

test('call risk counts the channel record and a red token, but a prior rise is information only', () => {
  const base = { preRun1h: null, text: 'new gem', copiedFromNetwork: false, channelTrust: 80 } as const;
  assert.equal(callRisk(base).score, 0);
  assert.equal(callRisk({ ...base, preRun1h: 3 }).score, 0);
  assert.equal(callRisk({ ...base, preRun1h: 3 }).info.length, 1);
  assert.equal(callRisk({ ...base, channelTrust: 40 }).score, 30);
  assert.equal(callRisk({ ...base, safetyGrade: 'red' }).score, 35);
  assert.equal(callRisk({ ...base, channelTrust: 0, safetyGrade: 'red', text: '#ad', copiedFromNetwork: true }).score, 100);
});

test('paid-promotion wording', () => {
  assert.equal(looksPaid('Sponsored post: $XYZ'), true);
  assert.equal(looksPaid('#ad new launch'), true);
  assert.equal(looksPaid('Adding liquidity soon, road to 1M'), false);
});

test('Telegram hype grows with distinct channels and their trust', () => {
  assert.equal(telegramHype([]), 0);
  const one = telegramHype([{ channel: 'a', trust: 50 }, { channel: 'a', trust: 50 }]);
  assert.equal(one, telegramHype([{ channel: 'a', trust: 50 }])); // repeats by one channel count once
  assert.ok(telegramHype(['a', 'b', 'c'].map((c) => ({ channel: c, trust: 80 }))) > telegramHype(['a', 'b', 'c'].map((c) => ({ channel: c, trust: 30 }))));
});

test('copy-network overlap', () => {
  assert.equal(overlap(new Set(['x', 'y']), new Set(['y', 'z'])), 1 / 3);
  assert.equal(overlap(new Set(), new Set(['y'])), 0);
});
