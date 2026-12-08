/**
 * Live X source backed by TwitterAPIs (twitterapis.com), a pay-per-call X search API.
 *
 * Pricing: $0.0008 per `tweet/advanced_search` call, whatever it returns (~20 tweets a
 * page), so the cost is set by the number of calls, not by how busy X is:
 *   one call a minute ≈ $1.15/day ≈ $35/month.
 *
 * How a scan works:
 *   - All search terms are packed into as few queries as fit X's 511-byte limit
 *     ("(t1) OR (t2) … -filter:retweets since_time:…"). Normally that's one query.
 *     If there are several, each scan runs the next one in turn, so a scan is
 *     always a fixed cost.
 *   - Only tweets since the last one seen for that query are asked for (with a 60 s
 *     overlap; duplicates are dropped downstream).
 *   - Page 1 always. More pages (up to maxPages) only when page 1 was full of new
 *     tweets AND today's spend is under dailyBudgetUsd.
 *   - hardCapUsd is an absolute daily stop: once reached, X scanning pauses until
 *     00:00 UTC. Spend is kept in a small JSON file so restarts don't reset it.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { RawTweet } from '../../../shared/types.js';
import { createLogger } from '../../lib/logger.js';
import { buildSearchTerms, neutralLimit, normalizeApifyItem } from './apifyXSource.js';
import { ScheduledXSource } from './scheduledXSource.js';

const log = createLogger('twitterapis');

export const TWITTERAPIS_BASE_URL = 'https://api.twitterapis.com/twitter';
/** X's search query limit, in UTF-8 bytes. */
export const MAX_QUERY_BYTES = 511;
/** Room kept for " -filter:retweets since_time:1234567890". */
const SUFFIX_RESERVE = 48;
/** A page this full probably has more new tweets behind it. */
const FULL_PAGE = 18;
const OVERLAP_SEC = 60;
const FIRST_LOOKBACK_SEC = 15 * 60;

export interface TwitterApisOptions {
  apiKey: string;
  hashtags: string[];
  alphaCallers: string[];
  extraQueries: string[];
  pollIntervalMs: number;
  /** Most pages per scan (each page is one paid call). */
  maxPages: number;
  /** Extra pages stop once today's spend reaches this (USD). */
  dailyBudgetUsd: number;
  /** Absolute daily stop (USD): scanning pauses until 00:00 UTC. */
  hardCapUsd: number;
  costPerCallUsd: number;
  /** Where today's call count is kept, e.g. data/twitterapis-usage.json. */
  usageFile: string;
  baseUrl?: string;
}

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
const stripRt = (t: string) => t.replace(/\s*-filter:retweets/g, '').trim();

/**
 * Pack terms into as few OR-queries as fit the byte limit (without the suffix).
 * A single term that is too long on its own gets its own query (the API will refuse it; it's logged).
 */
export function packQueries(terms: string[], maxBytes = MAX_QUERY_BYTES - SUFFIX_RESERVE): string[] {
  const out: string[] = [];
  let current: string[] = [];
  const render = (parts: string[]) => (parts.length === 1 ? parts[0] : parts.map((p) => `(${p})`).join(' OR '));
  for (const raw of terms.map(stripRt).filter(Boolean)) {
    const next = [...current, raw];
    if (current.length && bytes(`(${render(next)})`) > maxBytes) {
      out.push(`(${render(current)})`);
      current = [raw];
    } else current = next;
  }
  if (current.length) out.push(`(${render(current)})`);
  return out;
}

export const withSuffix = (packed: string, sinceSec: number) => `${packed} -filter:retweets since_time:${sinceSec}`;

interface Usage {
  /** UTC date, YYYY-MM-DD. */
  day: string;
  calls: number;
}

const utcDay = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
const nextUtcMidnight = () => {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
};

interface SearchPage {
  tweets?: unknown[];
  data?: unknown[];
  results?: unknown[];
  next_cursor?: string | null;
}

export class TwitterApisXSource extends ScheduledXSource {
  readonly provider = 'twitterapis';
  private readonly baseUrl: string;
  private usage: Usage;
  private nextQuery = 0;
  /** Newest tweet time (epoch seconds) seen per packed query. */
  private readonly sinceByQuery = new Map<string, number>();

  constructor(private readonly opts: TwitterApisOptions) {
    super(buildSearchTerms(opts), opts.pollIntervalMs);
    this.baseUrl = (opts.baseUrl ?? TWITTERAPIS_BASE_URL).replace(/\/$/, '');
    this.usage = this.loadUsage();
    const packed = packQueries(this.searchTerms);
    log.info(
      `${this.searchTerms.length} search terms in ${packed.length} quer${packed.length === 1 ? 'y' : 'ies'}, scans every ${opts.pollIntervalMs / 1000}s, ` +
        `≤${opts.maxPages} pages, extra pages under $${opts.dailyBudgetUsd.toFixed(2)}/day, hard stop $${opts.hardCapUsd.toFixed(2)}/day`,
    );
  }

  /** Today's calls and spend (UTC day), for status lines. */
  usageToday(): { day: string; calls: number; spentUsd: number } {
    this.rollDay();
    return { day: this.usage.day, calls: this.usage.calls, spentUsd: +(this.usage.calls * this.opts.costPerCallUsd).toFixed(4) };
  }

  protected async scan(terms: string[]): Promise<RawTweet[]> {
    this.rollDay();
    const spent = () => this.usage.calls * this.opts.costPerCallUsd;
    if (spent() + this.opts.costPerCallUsd > this.opts.hardCapUsd) {
      log.warn(`daily hard cap reached ($${spent().toFixed(2)} of $${this.opts.hardCapUsd.toFixed(2)}): X scanning paused until 00:00 UTC`);
      throw neutralLimit(nextUtcMidnight(), "today's scan budget is used up");
    }

    const queries = packQueries(terms);
    if (!queries.length) return [];
    const packed = queries[this.nextQuery++ % queries.length];
    const nowSec = Math.floor(Date.now() / 1000);
    const since = Math.max(0, (this.sinceByQuery.get(packed) ?? nowSec - FIRST_LOOKBACK_SEC) - OVERLAP_SEC);
    const query = withSuffix(packed, since);
    if (bytes(query) > MAX_QUERY_BYTES) log.warn(`query is ${bytes(query)} bytes (limit ${MAX_QUERY_BYTES}); X may refuse it: ${query.slice(0, 80)}…`);

    const started = Date.now();
    const seen = new Set<string>();
    const tweets: RawTweet[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let newest = this.sinceByQuery.get(packed) ?? 0;

    while (pages < Math.max(1, this.opts.maxPages)) {
      // Extra pages only while under the soft daily budget.
      if (pages > 0 && spent() + this.opts.costPerCallUsd > this.opts.dailyBudgetUsd) break;
      const page = await this.search(query, cursor);
      pages++;
      const items = (page.tweets ?? page.data ?? page.results ?? []) as Record<string, unknown>[];
      let fresh = 0;
      let oldestSec = Infinity;
      for (const item of items) {
        const t = normalizeApifyItem(item);
        if (!t || seen.has(t.id)) continue;
        seen.add(t.id);
        tweets.push(t);
        const sec = Math.floor(Date.parse(t.createdAt) / 1000);
        if (Number.isFinite(sec)) {
          newest = Math.max(newest, sec);
          oldestSec = Math.min(oldestSec, sec);
          if (sec >= since) fresh++;
        }
      }
      cursor = page.next_cursor ?? null;
      // Stop when the page wasn't full, ran into tweets we've already covered, or there's no next page.
      if (!items.length || fresh < FULL_PAGE || oldestSec <= since || !cursor) break;
    }

    if (newest) this.sinceByQuery.set(packed, newest);
    log.info(
      `${pages} page${pages === 1 ? '' : 's'} → ${tweets.length} tweets in ${Math.round((Date.now() - started) / 1000)}s · ` +
        `today ${this.usage.calls} calls ≈ $${spent().toFixed(2)}`,
    );
    return tweets;
  }

  /** One paid call. Maps API errors to cooldowns with vendor-neutral messages (the details go to the log). */
  private async search(query: string, cursor: string | null): Promise<SearchPage> {
    const url = new URL(`${this.baseUrl}/tweet/advanced_search`);
    url.searchParams.set('query', query);
    url.searchParams.set('product', 'Latest');
    if (cursor) url.searchParams.set('cursor', cursor);

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, { headers: { authorization: `Bearer ${this.opts.apiKey}`, accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
      } catch (err) {
        if (attempt < 1) {
          await new Promise((r) => setTimeout(r, 2_000));
          continue;
        }
        log.error(`request failed: ${(err as Error).message}`);
        throw new Error('The X scan could not run right now. It will retry automatically.');
      }

      if (res.ok) {
        this.countCall();
        return (await res.json()) as SearchPage;
      }

      const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; retry_after_seconds?: number };
      const retryAfter = Number(res.headers.get('retry-after') ?? body.retry_after_seconds);
      const detail = `${res.status} ${body.error ?? ''}${body.message ? `: ${body.message}` : ''}`;
      // Upstream hiccups aren't billed: retry once, then back off.
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < 1) {
        await new Promise((r) => setTimeout(r, Math.min(10, Number.isFinite(retryAfter) ? retryAfter : 2) * 1000));
        continue;
      }
      log.error(`search refused (${detail})`);
      if (res.status === 401) throw neutralLimit(Date.now() + 30 * 60_000, 'the scanning key is missing or invalid');
      if (res.status === 402) throw neutralLimit(Date.now() + 30 * 60_000, 'the scanning account is out of credits');
      if (res.status === 429) throw neutralLimit(Date.now() + (Number.isFinite(retryAfter) ? retryAfter * 1000 : 2 * 60_000), 'too many scans in a short time');
      if (res.status >= 500) throw neutralLimit(Date.now() + (Number.isFinite(retryAfter) ? retryAfter * 1000 : 60_000), 'X is not answering right now');
      throw new Error('The X scan could not run right now. It will retry automatically.');
    }
  }

  private rollDay(): void {
    const today = utcDay();
    if (this.usage.day !== today) {
      this.usage = { day: today, calls: 0 };
      this.saveUsage();
    }
  }

  private countCall(): void {
    this.rollDay();
    this.usage.calls++;
    this.saveUsage();
  }

  private loadUsage(): Usage {
    try {
      const saved = JSON.parse(fs.readFileSync(this.opts.usageFile, 'utf8')) as Usage;
      if (saved.day === utcDay() && Number.isFinite(saved.calls)) return saved;
    } catch {
      /* first run */
    }
    return { day: utcDay(), calls: 0 };
  }

  private saveUsage(): void {
    try {
      fs.mkdirSync(path.dirname(this.opts.usageFile), { recursive: true });
      fs.writeFileSync(this.opts.usageFile, JSON.stringify(this.usage));
    } catch (err) {
      log.warn(`could not save usage: ${(err as Error).message}`);
    }
  }
}
