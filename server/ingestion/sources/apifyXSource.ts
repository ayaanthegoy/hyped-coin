/**
 * Live X source backed by an Apify Twitter/X scraper actor (via `apify-client`).
 *
 * Each poll starts one actor run with every search term (hashtags, contract-
 * address keyword queries, alpha-caller `from:` queries), waits for it to
 * finish, and reads the tweets from the run's default dataset.
 *
 * Cost & rate-limit handling:
 *   - Actor runs cost platform credits and take ~30–90s, so the actor runs at
 *     most once per APIFY_SCAN_INTERVAL seconds; other scan cycles return [].
 *     The interval can be changed (or set to 0 to pause) at runtime via setIntervalMs.
 *   - `maxItems` + `maxTotalChargeUsd` cap every run's spend.
 *   - apify-client retries 429/5xx itself with exponential back-off
 *     (maxRetries / minDelayBetweenRetriesMillis). Errors that survive those
 *     retries become a cooldown: RateLimitedError for 429s and out-of-credit
 *     errors (402/403), so the worker pauses the source instead of hammering it.
 *
 * Supported actors (APIFY_ACTOR_ID):
 *   - `altimis/scweet` (Scweet): works on Apify's Free plan, pay per tweet.
 *     It takes ONE search per run, so all search terms are joined with OR.
 *   - `apidojo/tweet-scraper` (Tweet Scraper V2): demo mode only (empty
 *     results) on the Free plan.
 * Output normalisation below is defensive and accepts the field names of
 * both, plus other popular X scraper actors.
 */
import { ApifyApiError, ApifyClient } from 'apify-client';
import type { RawTweet } from '../../../shared/types.js';
import { RateLimitedError } from '../../lib/http.js';
import { createLogger } from '../../lib/logger.js';
import type { XSource } from './XSource.js';

const log = createLogger('apify');

export interface ApifySourceOptions {
  token: string;
  actorId: string;
  hashtags: string[];
  alphaCallers: string[];
  /** Extra free-form search queries (Twitter advanced-search syntax). */
  extraQueries: string[];
  pollIntervalMs: number;
  maxItems: number;
  maxChargeUsd: number;
  /** Skip runs once the month's remaining credit is below this (USD). 0 = no guard. */
  reserveUsd?: number;
}

/** Contract-address "shill" phrasing that tends to accompany new launches. */
const DEFAULT_KEYWORD_QUERIES = ['"CA:" memecoin', 'pump.fun token', 'dexscreener gem', '"contract address" (solana OR base)'];

export function buildSearchTerms(opts: Pick<ApifySourceOptions, 'hashtags' | 'alphaCallers' | 'extraQueries'>): string[] {
  const noRetweets = ' -filter:retweets';
  const terms = [
    ...opts.hashtags.map((h) => `#${h}${noRetweets}`),
    ...(opts.extraQueries.length ? opts.extraQueries : DEFAULT_KEYWORD_QUERIES).map((q) => q + noRetweets),
  ];
  // Group alpha callers 10 per query to keep the number of searches (and cost) down.
  for (let i = 0; i < opts.alphaCallers.length; i += 10) {
    terms.push(`(${opts.alphaCallers.slice(i, i + 10).map((h) => `from:${h}`).join(' OR ')})${noRetweets}`);
  }
  return terms;
}

/** Scweet requires at least this many items per run. */
const SCWEET_MIN_ITEMS = 100;

const isScweet = (actorId: string) => /scweet/i.test(actorId);

/** Items to request: Scweet refuses runs below its minimum. */
export const effectiveMaxItems = (actorId: string, maxItems: number) => (isScweet(actorId) ? Math.max(SCWEET_MIN_ITEMS, maxItems) : maxItems);

/** Actor input. Unknown fields are ignored by most actors. */
function buildActorInput(actorId: string, searchTerms: string[], maxItems: number) {
  if (isScweet(actorId)) {
    return {
      source_mode: 'search',
      // One query per run: "((term 1) OR (term 2) …) -filter:retweets". tweet_type alone still let retweets through.
      search_query: `(${searchTerms.map((t) => `(${t.replace(/\s*-filter:retweets/g, '').trim()})`).join(' OR ')}) -filter:retweets`,
      search_sort: 'Latest',
      tweet_type: 'exclude_retweets',
      max_items: effectiveMaxItems(actorId, maxItems),
      since: new Date(Date.now() - 24 * 3_600_000).toISOString().slice(0, 10),
    };
  }
  return {
    searchTerms,
    maxItems,
    sort: 'Latest',
    tweetLanguage: 'en',
    // Only look back a little: we poll continuously.
    start: new Date(Date.now() - 24 * 3_600_000).toISOString().slice(0, 10),
  };
}

// ── Output normalisation ─────────────────────────────────────

type Item = Record<string, unknown>;

const firstString = (...values: unknown[]): string | null => {
  for (const v of values) if (typeof v === 'string' && v.trim()) return v;
  return null;
};

const firstNumber = (...values: unknown[]): number => {
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v)) return v;
  return 0;
};

/** Accepts ISO strings and Twitter's "Wed Sep 24 10:00:00 +0000 2025" format. */
const toIso = (value: unknown): string | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const ms = typeof value === 'number' ? (value < 1e12 ? value * 1000 : value) : Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

/** Expanded links from the tweet's entities (t.co links resolved), across actor output formats. */
function expandedUrls(item: Item): string[] {
  const entities = (item.entities ?? (item.tweet as Item | undefined)?.entities ?? {}) as Item;
  const lists = [entities.urls, item.urls, item.expandedUrls].filter(Array.isArray) as unknown[][];
  const out = new Set<string>();
  for (const list of lists)
    for (const u of list) {
      const url = typeof u === 'string' ? u : firstString((u as Item)?.expanded_url, (u as Item)?.expandedUrl, (u as Item)?.url);
      if (url && !/^https?:\/\/t\.co\//.test(url)) out.add(url);
    }
  return [...out];
}

export function normalizeApifyItem(item: Item): RawTweet | null {
  // Some actors emit placeholder rows like { noResults: true }.
  if (item.noResults || item.type === 'mock_tweet') return null;

  const author = (item.author ?? item.user ?? {}) as Item;
  const nested = (item.tweet ?? {}) as Item; // Scweet keeps the raw tweet here
  const id = firstString(nested.rest_id, item.id_str, item.tweetId, item.id)?.replace(/^tweet-/, '') ?? null;
  const text = firstString(item.fullText, item.full_text, item.text, nested.text);
  const handle = firstString(author.userName, author.screen_name, author.username, author.handle, item.username, item.handle);
  if (!id || !text || !handle) return null;
  // Retweets repeat someone else's post; some actors still return them.
  if (/^RT @/.test(text)) return null;

  return {
    id,
    text,
    createdAt: toIso(item.createdAt ?? item.created_at) ?? new Date().toISOString(),
    author: {
      id: firstString(author.id, author.id_str, author.userId) ?? handle,
      handle,
      name: firstString(author.name) ?? handle,
      followers: firstNumber(author.followers, author.followers_count, author.followersCount),
      verified: Boolean(author.isBlueVerified ?? author.is_blue_verified ?? author.isVerified ?? author.verified),
      createdAt: toIso(author.createdAt ?? author.created_at),
    },
    urls: expandedUrls(item),
    metrics: {
      likes: firstNumber(item.likeCount, item.favorite_count, item.favoriteCount, item.likes, nested.favorite_count),
      reposts: firstNumber(item.retweetCount, item.retweet_count, item.retweets, nested.retweet_count),
      replies: firstNumber(item.replyCount, item.reply_count, item.replies, nested.reply_count),
      views: firstNumber(item.viewCount, item.views, item.view_count, (item.views as Item | undefined)?.count) || null,
    },
  };
}

/** A cooldown whose message (shown on the dashboard) doesn't name the vendor. */
function neutralLimit(retryAt: number, reason: string): RateLimitedError {
  const err = new RateLimitedError(retryAt, 'https://x.com');
  err.message = `X scanning paused until ${new Date(retryAt).toLocaleTimeString()}: ${reason}`;
  return err;
}

// ── Source ───────────────────────────────────────────────────

export class ApifyXSource implements XSource {
  /** Shown on the dashboard, so it names what it does, not the vendor. */
  readonly name = 'X scan';
  readonly mode = 'live' as const;
  private readonly client: ApifyClient;
  private searchTerms: string[];
  private lastRunAt = 0;
  /** Starts at opts.pollIntervalMs; 0 = paused. */
  private intervalMs: number;

  constructor(private readonly opts: ApifySourceOptions) {
    this.intervalMs = opts.pollIntervalMs;
    this.client = new ApifyClient({ token: opts.token, maxRetries: 5, minDelayBetweenRetriesMillis: 1_000 });
    this.searchTerms = buildSearchTerms(opts);
    log.info(`actor ${opts.actorId}: ${this.searchTerms.length} search terms, runs every ${opts.pollIntervalMs / 1000}s, ≤${opts.maxItems} items/run`);
  }

  /** Switch what the next runs search for (hype queries vs. launch-announcement queries). */
  setSearchTerms(terms: string[]): void {
    this.searchTerms = terms;
    log.info(`search terms switched: ${terms.length} terms`);
  }

  /** The hype-mode search terms built from the config. */
  defaultSearchTerms(): string[] {
    return buildSearchTerms(this.opts);
  }

  getIntervalMs(): number {
    return this.intervalMs;
  }

  /** Takes effect on the next scan cycle. 0 pauses new runs; an in-flight run still delivers its tweets. */
  setIntervalMs(ms: number): void {
    this.intervalMs = ms;
    log.info(ms ? `actor runs every ${ms / 1000}s` : 'actor runs paused');
  }

  /** Tweets from finished runs, waiting to be handed to the next scan cycle. */
  private buffer: RawTweet[] = [];
  private inFlight: Promise<void> | null = null;
  private pendingError: Error | null = null;

  /**
   * Non-blocking: kicks off an actor run when one is due, and returns tweets
   * from runs that have already finished. A slow run therefore never stalls
   * the scan loop (hype metrics keep updating while it scrapes).
   */
  async fetchLatest(): Promise<RawTweet[]> {
    if (this.pendingError) {
      const err = this.pendingError;
      this.pendingError = null;
      throw err;
    }
    if (this.intervalMs > 0 && !this.inFlight && Date.now() - this.lastRunAt >= this.intervalMs) this.startRun();
    const out = this.buffer;
    this.buffer = [];
    return out;
  }

  private startRun(): void {
    this.lastRunAt = Date.now();
    this.inFlight = this.runActor()
      .then((tweets) => void this.buffer.push(...tweets))
      .catch((err: Error) => void (this.pendingError = err))
      .finally(() => (this.inFlight = null));
  }

  /**
   * Manual "Scan now": start an actor run immediately instead of waiting for the interval.
   * The automatic schedule restarts from this run. Works even while the interval is paused.
   */
  scanNow(): 'started' | 'already-running' {
    if (this.inFlight) return 'already-running';
    this.startRun();
    return 'started';
  }

  isScanning(): boolean {
    return this.inFlight !== null;
  }

  lastRunStartedAt(): string | null {
    return this.lastRunAt ? new Date(this.lastRunAt).toISOString() : null;
  }

  /** Resolves once the in-flight run (if any) has finished and its tweets are buffered. Never rejects. */
  async waitForRun(): Promise<void> {
    await this.inFlight;
  }

  private credit: { at: number; leftUsd: number } | null = null;

  /** Remaining credit this billing month (cached 10 min). Null when it can't be read. */
  async creditLeftUsd(): Promise<number | null> {
    if (this.credit && Date.now() - this.credit.at < 10 * 60_000) return this.credit.leftUsd;
    try {
      const res = await fetch('https://api.apify.com/v2/users/me/limits', { headers: { authorization: `Bearer ${this.opts.token}` }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: { limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number } } };
      const max = body.data?.limits?.maxMonthlyUsageUsd;
      const used = body.data?.current?.monthlyUsageUsd;
      if (typeof max !== 'number' || typeof used !== 'number') return null;
      this.credit = { at: Date.now(), leftUsd: max - used };
      return this.credit.leftUsd;
    } catch {
      return null;
    }
  }

  private async runActor(): Promise<RawTweet[]> {
    const reserve = this.opts.reserveUsd ?? 0;
    if (reserve > 0) {
      const left = await this.creditLeftUsd();
      if (left !== null && left - this.opts.maxChargeUsd < reserve) {
        log.warn(`X scan skipped: $${left.toFixed(2)} credit left this month, reserve is $${reserve.toFixed(2)}`);
        throw neutralLimit(Date.now() + 60 * 60_000, 'this month\'s scan budget is used up');
      }
    }
    try {
      const started = Date.now();
      const maxItems = effectiveMaxItems(this.opts.actorId, this.opts.maxItems);
      const run = await this.client.actor(this.opts.actorId).call(buildActorInput(this.opts.actorId, this.searchTerms, this.opts.maxItems), {
        waitSecs: 240,
        maxItems,
        maxTotalChargeUsd: this.opts.maxChargeUsd,
        log: null,
      });

      if (run.status !== 'SUCCEEDED') {
        // Still running after waitSecs, or failed: keep whatever it saved so far.
        log.warn(`actor run ${run.id} ended with status ${run.status}`);
      }

      const { items } = await this.client.dataset(run.defaultDatasetId).listItems({ limit: maxItems });
      const tweets = items.map((i) => normalizeApifyItem(i as Item)).filter((t): t is RawTweet => t !== null);
      log.info(`actor run ${run.id}: ${items.length} items → ${tweets.length} tweets in ${Math.round((Date.now() - started) / 1000)}s`);
      // Every search came back empty: usually the actor's free-plan demo mode. Say so instead of looking idle.
      if (items.length && !tweets.length && items.every((i) => (i as Item).noResults)) {
        // Vendor details go to the server log only; the dashboard gets a neutral message.
        log.error(
          `actor ${this.opts.actorId} returned only empty results${run.statusMessage ? ` ("${run.statusMessage}")` : ''}. ` +
            'On the Apify Free plan some actors only run in demo mode: upgrade or switch APIFY_ACTOR_ID.',
        );
        throw new Error('The X scan returned no posts: every search came back empty. Check the scanning account (plan / credits).');
      }
      return tweets;
    } catch (err) {
      if (err instanceof ApifyApiError) {
        // 429 after client-side retries, or plan/credit limits: back off hard.
        if (err.statusCode === 429) throw neutralLimit(Date.now() + 5 * 60_000, 'too many scans in a short time');
        if (err.statusCode === 402 || err.statusCode === 403) {
          log.error(`Apify refused the run (${err.statusCode}: ${err.message}). Check credits / actor access for ${this.opts.actorId}.`);
          throw neutralLimit(Date.now() + 30 * 60_000, 'the scanning account is out of credits or lacks access');
        }
      }
      // Keep vendor wording out of the dashboard; the full error stays in the server log.
      log.error(`actor run failed: ${(err as Error).message}`);
      if (err instanceof RateLimitedError) throw err;
      throw new Error('The X scan could not run right now. It will retry automatically.');
    }
  }
}
