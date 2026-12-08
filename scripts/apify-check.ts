/** One small Apify X scan (20 tweets, capped at $0.01) to check an actor's output.  npm run apify:check [actorId] */
import 'dotenv/config';
import { ApifyClient } from 'apify-client';
import { buildActorInput, buildSearchTerms, normalizeApifyItem } from '../server/ingestion/sources/apifyXSource.js';
import { config } from '../server/config.js';

const ACTOR = process.argv[2] ?? 'kaitoeasyapi/twitter-scraper';
const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const terms = buildSearchTerms({ hashtags: config.hashtags, alphaCallers: config.alphaCallers, extraQueries: config.apify.extraQueries });
const input = buildActorInput(ACTOR, terms, 20) as { searchTerms: string[] };
console.log('query:', input.searchTerms[0]);
const t0 = Date.now();
const run = await client.actor(ACTOR).call(input, { waitSecs: 180, maxItems: 20, maxTotalChargeUsd: 0.01, log: null });
const { items } = await client.dataset(run.defaultDatasetId).listItems({ limit: 20 });
const full = await client.run(run.id).get();
console.log(`status ${run.status} in ${Math.round((Date.now() - t0) / 1000)}s · items ${items.length} · cost $${full?.usageTotalUsd ?? '?'} ${run.statusMessage ?? ''}`);
if (items[0]) {
  console.log('item keys:', Object.keys(items[0]).slice(0, 30).join(', '));
  console.log('author keys:', Object.keys((items[0] as Record<string, object>).author ?? {}).slice(0, 30).join(', '));
}
const tw = items.map((i) => normalizeApifyItem(i as Record<string, unknown>)).filter((t) => t !== null);
const ages = tw.map((t) => (Date.now() - Date.parse(t.createdAt)) / 60000);
console.log(
  `parsed ${tw.length}/${items.length} · with followers ${tw.filter((t) => t.author.followers > 0).length} · with links ${tw.filter((t) => t.urls?.length).length} · age ${Math.min(...ages).toFixed(0)}-${Math.max(...ages).toFixed(0)} min`,
);
if (tw[0]) console.log(`sample: @${tw[0].author.handle} (${tw[0].author.followers} followers): ${tw[0].text.slice(0, 80).replace(/\s+/g, ' ')}`);
