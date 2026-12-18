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

test('listener restore rebuilds recent calls and deleted marks, skips old ones', async () => {
  const { TelegramListener } = await import('../server/telegram/listener.ts');
  const ch = loadChannels();
  const l = new TelegramListener({ showNames: true, resolve: () => null }, ch);
  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  const a = ch[0].username;
  const b = ch[1].username;
  const n = l.restore([
    { ev: 'call', t: iso(3_600_000), ch: a, postId: 10, mint: 'MintA', text: 'buy', risk: 12, sig: ['x'], info: [] },
    { ev: 'call', t: iso(1_800_000), ch: b, postId: 20, mint: 'MintA', text: 'buy' },
    { ev: 'call', t: iso(3 * 86_400_000), ch: a, postId: 5, mint: 'Old', text: 'old' },
    { ev: 'deleted', t: iso(60_000), ch: b, postId: 20, mint: 'MintA' },
    { ev: 'repost', t: iso(120_000), ch: a, postId: 11, mint: 'MintA' },
    { ev: 'repost', t: iso(110_000), ch: a, postId: 11, mint: 'MintA' },
    { ev: 'call', t: iso(60_000), ch: 'not_tracked', postId: 1, mint: 'MintB', text: '' },
  ]);
  assert.equal(n, 2);
  assert.deepEqual(l.calledMints(), ['MintA']);
  const act = l.activityFor('MintA')!;
  assert.equal(act.calls.length, 2);
  assert.equal(act.calls[0].risk, 12);
  assert.equal(act.calls[1].deleted, true);
  assert.equal(act.calls[0].reposts.length, 1);
  assert.match(act.calls[0].reposts[0].url!, /\/11$/);
  assert.match(act.calls[0].url!, /^https:\/\/t\.me\//);
});
