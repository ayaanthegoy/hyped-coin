import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { RateLimitedError } from '../server/lib/http.js';
import { MAX_QUERY_BYTES, packQueries, TwitterApisXSource, withSuffix } from '../server/ingestion/sources/twitterApisXSource.js';

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

const tmpUsage = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tapi-')), 'usage.json');

/** A tweet in the shape the TwitterAPIs docs show (snake_case). */
const tweet = (i: number, secAgo = 10) => ({
  id: String(1_000_000 + i),
  text: `$PEPE to the moon ${i}`,
  created_at: new Date(Date.now() - secAgo * 1000).toUTCString().replace('GMT', '+0000'),
  author: { id: `u${i}`, username: `user${i}`, name: `User ${i}`, followers_count: 1234, is_blue_verified: true },
  favorite_count: 5,
  retweet_count: 2,
  reply_count: 1,
  view_count: 300,
});

/** Fake API: returns the given pages in order and records the URLs called. */
function fakeApi(pages: Array<{ status?: number; body: unknown }>) {
  const calls: URL[] = [];
  globalThis.fetch = (async (input: URL | string) => {
    calls.push(new URL(String(input)));
    const p = pages[Math.min(calls.length - 1, pages.length - 1)];
    return new Response(JSON.stringify(p.body), { status: p.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return calls;
}

const source = (over: Partial<ConstructorParameters<typeof TwitterApisXSource>[0]> = {}) =>
  new TwitterApisXSource({
    apiKey: 'test-key',
    hashtags: ['solana', 'memecoins'],
    alphaCallers: [],
    extraQueries: [],
    pollIntervalMs: 60_000,
    maxPages: 3,
    dailyBudgetUsd: 1.5,
    hardCapUsd: 2,
    costPerCallUsd: 0.0008,
    usageFile: tmpUsage(),
    baseUrl: 'https://example.test/twitter',
    ...over,
  });

test('search terms pack into one OR query that fits the 511-byte limit', () => {
  const packed = packQueries(['#solana -filter:retweets', '"CA:" memecoin -filter:retweets']);
  assert.deepEqual(packed, ['((#solana) OR ("CA:" memecoin))']);
  const full = withSuffix(packed[0], 1_765_000_000);
  assert.ok(full.endsWith(' -filter:retweets since_time:1765000000'));
  assert.ok(Buffer.byteLength(full) <= MAX_QUERY_BYTES);
});

test('too many terms split into several queries, each within the limit', () => {
  const terms = Array.from({ length: 60 }, (_, i) => `"some long launch phrase number ${i}" (token OR coin)`);
  const packed = packQueries(terms);
  assert.ok(packed.length > 1);
  for (const q of packed) assert.ok(Buffer.byteLength(withSuffix(q, 1_765_000_000)) <= MAX_QUERY_BYTES, `${Buffer.byteLength(q)} bytes`);
  // No term is lost or duplicated.
  const joined = packed.join(' ');
  for (const t of terms) assert.equal(joined.split(t).length - 1, 1);
});

test('maps the documented response fields to tweets', async () => {
  const calls = fakeApi([{ body: { tweets: [tweet(1)], next_cursor: null } }]);
  const src = source();
  src.scanNow();
  await src.waitForRun();
  const [t] = await src.fetchLatest();
  assert.equal(t.id, '1000001');
  assert.equal(t.author.handle, 'user1');
  assert.equal(t.author.followers, 1234);
  assert.equal(t.author.verified, true);
  assert.deepEqual(t.metrics, { likes: 5, reposts: 2, replies: 1, views: 300 });
  assert.ok(Date.now() - Date.parse(t.createdAt) < 60_000);
  // Request: Latest, bearer key, query with the suffix.
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pathname, '/twitter/tweet/advanced_search');
  assert.equal(calls[0].searchParams.get('product'), 'Latest');
  assert.match(calls[0].searchParams.get('query')!, / -filter:retweets since_time:\d+$/);
});

test('a full page of new tweets fetches the next page; a partial page stops', async () => {
  const full = Array.from({ length: 20 }, (_, i) => tweet(i));
  const calls = fakeApi([
    { body: { tweets: full, next_cursor: 'c2' } },
    { body: { tweets: [tweet(100)], next_cursor: 'c3' } },
  ]);
  const src = source();
  src.scanNow();
  await src.waitForRun();
  assert.equal((await src.fetchLatest()).length, 21);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].searchParams.get('cursor'), 'c2');
  assert.equal(src.usageToday().calls, 2);
});

test('extra pages stop at the daily budget; page 1 still runs', async () => {
  const full = Array.from({ length: 20 }, (_, i) => tweet(i));
  const calls = fakeApi([{ body: { tweets: full, next_cursor: 'c2' } }]);
  const src = source({ dailyBudgetUsd: 0.0008 }); // room for exactly one call
  src.scanNow();
  await src.waitForRun();
  assert.equal(calls.length, 1);
});

test('the hard daily cap pauses scanning until midnight UTC', async () => {
  const calls = fakeApi([{ body: { tweets: [tweet(1)] } }]);
  const usageFile = tmpUsage();
  fs.writeFileSync(usageFile, JSON.stringify({ day: new Date().toISOString().slice(0, 10), calls: 2500 })); // $2.00 spent
  const src = source({ usageFile });
  src.scanNow();
  await src.waitForRun();
  await assert.rejects(src.fetchLatest(), (err: unknown) => err instanceof RateLimitedError && err.retryAt > Date.now());
  assert.equal(calls.length, 0);
});

test('out of credits (402) becomes a vendor-neutral cooldown', async () => {
  fakeApi([{ status: 402, body: { error: 'insufficient_credits', message: 'Top up', top_up_url: 'x' } }]);
  const src = source();
  src.scanNow();
  await src.waitForRun();
  await assert.rejects(src.fetchLatest(), (err: unknown) => err instanceof RateLimitedError && /out of credits/.test((err as Error).message) && !/twitterapis/i.test((err as Error).message));
  assert.equal(src.usageToday().calls, 0); // refused calls aren't counted as spend
});

test('the next scan only asks for tweets since the newest one seen', async () => {
  const calls = fakeApi([{ body: { tweets: [tweet(1, 5)] } }]);
  const src = source();
  src.scanNow();
  await src.waitForRun();
  await src.fetchLatest();
  src.scanNow();
  await src.waitForRun();
  const since = (u: URL) => Number(/since_time:(\d+)/.exec(u.searchParams.get('query')!)![1]);
  // First scan looks back 15 min; the second starts 60 s before the newest tweet.
  assert.ok(since(calls[1]) > since(calls[0]) + 10 * 60);
  assert.ok(Math.floor(Date.now() / 1000) - since(calls[1]) <= 60 + 10);
});

test('Kaito gets one combined Latest query, so maxItems is the run total', async () => {
  const { buildActorInput } = await import('../server/ingestion/sources/apifyXSource.js');
  const input = buildActorInput('kaitoeasyapi/twitter-scraper', ['#solana -filter:retweets', '"CA:" memecoin -filter:retweets'], 100) as {
    searchTerms: string[]; maxItems: number; queryType: string;
  };
  assert.equal(input.searchTerms.length, 1);
  assert.match(input.searchTerms[0], /^\(\(#solana\) OR \("CA:" memecoin\)\) -filter:retweets since_time:\d+$/);
  assert.equal(input.maxItems, 100);
  assert.equal(input.queryType, 'Latest');
});
