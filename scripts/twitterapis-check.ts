/**
 * One real TwitterAPIs search (≈ $0.0008) to confirm the live response matches what the
 * source expects: field names, follower counts, links, and how many tweets a page brings.
 *
 *   npm run twitterapis:check
 *
 * Needs TWITTERAPIS_API_KEY in .env. Doesn't change X_PROVIDER or anything the scanner uses.
 * Prints field names and counts only, never the key.
 */
import 'dotenv/config';
import { buildSearchTerms, normalizeApifyItem } from '../server/ingestion/sources/apifyXSource.js';
import { packQueries, TWITTERAPIS_BASE_URL, withSuffix } from '../server/ingestion/sources/twitterApisXSource.js';
import { config } from '../server/config.js';

const key = process.env.TWITTERAPIS_API_KEY?.trim();
if (!key) {
  console.error('TWITTERAPIS_API_KEY is not set in .env');
  process.exit(1);
}

const terms = buildSearchTerms({ hashtags: config.hashtags, alphaCallers: config.alphaCallers, extraQueries: config.apify.extraQueries });
const packed = packQueries(terms);
const query = withSuffix(packed[0], Math.floor(Date.now() / 1000) - 15 * 60);
console.log(`queries: ${packed.length} · query 1 is ${Buffer.byteLength(query)} bytes:\n  ${query}\n`);

const url = new URL(`${TWITTERAPIS_BASE_URL}/tweet/advanced_search`);
url.searchParams.set('query', query);
url.searchParams.set('product', 'Latest');
const started = Date.now();
const res = await fetch(url, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
console.log(`HTTP ${res.status} in ${Date.now() - started} ms`);
if (!res.ok) {
  console.log(`error: ${String(body.error)} · ${String(body.message)}`);
  process.exit(1);
}

const items = (body.tweets ?? body.data ?? body.results ?? []) as Record<string, unknown>[];
console.log(`top-level keys: ${Object.keys(body).join(', ')}`);
console.log(`tweets on page 1: ${items.length} · next_cursor: ${body.next_cursor ? 'yes' : 'no'}`);
if (!items.length) process.exit(0);

console.log(`tweet keys:  ${Object.keys(items[0]).join(', ')}`);
console.log(`author keys: ${Object.keys((items[0].author ?? {}) as object).join(', ')}`);

const tweets = items.map(normalizeApifyItem).filter((t) => t !== null);
const withFollowers = tweets.filter((t) => t.author.followers > 0).length;
const withUrls = tweets.filter((t) => t.urls?.length).length;
const ages = tweets.map((t) => (Date.now() - Date.parse(t.createdAt)) / 60_000);
console.log(`\nparsed ${tweets.length}/${items.length} tweets`);
console.log(`  with follower counts: ${withFollowers}/${tweets.length}${withFollowers ? '' : '  ← hype reach would be 0: needs a fix'}`);
console.log(`  with expanded links:  ${withUrls}/${tweets.length}`);
console.log(`  age: newest ${Math.min(...ages).toFixed(1)} min, oldest ${Math.max(...ages).toFixed(1)} min`);
console.log(`  sample: @${tweets[0].author.handle} (${tweets[0].author.followers} followers): ${tweets[0].text.slice(0, 90).replace(/\s+/g, ' ')}`);
console.log(`\nAt ${tweets.length} tweets per page with a 15-minute look-back, one search a minute should cover the feed${tweets.length >= 18 ? ' only if busy minutes get extra pages' : ''}.`);
