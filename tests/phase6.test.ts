import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, describeCondition, explainTier, pfHype1Features } from '../server/research/pfHypeV1.ts';
import { channelCards, loadChannels } from '../server/telegram/listener.ts';

test('every pf-hype-1 condition has plain words', () => {
  for (const t of TIERS) for (const c of t.rule) assert.ok(describeCondition(c).length > 5, JSON.stringify(c));
});

test('explainTier marks each condition met or not', () => {
  const t60 = TIERS.find((t) => t.score === 60)!;
  const f = { bp: 70, mr5: 1, dd: 0.5 } as unknown as ReturnType<typeof pfHype1Features>;
  const why = explainTier(t60, f);
  assert.equal(why.length, t60.rule.length);
  assert.ok(why.some((w) => w.met));
});

test('channel cards are anonymous unless names are switched on', () => {
  const ch = loadChannels();
  assert.equal(ch.length, 19);
  const anon = channelCards(ch, false);
  assert.ok(anon.length > 0);
  for (const c of anon) {
    assert.match(c.channel, /^Channel [CF]\d+$/);
    assert.equal(c.url, null);
  }
  assert.ok(channelCards(ch, true).every((c) => c.channel.startsWith('@')));
  // Sorted best first.
  for (let i = 1; i < anon.length; i++) assert.ok(anon[i - 1].trust >= anon[i].trust);
});
