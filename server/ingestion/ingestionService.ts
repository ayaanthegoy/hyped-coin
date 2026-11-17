/**
 * Ingestion service: pulls tweets from every configured source, extracts
 * contract addresses / tickers, runs sentiment + bot analysis, and returns
 * per-token Mention records ready for storage.
 *
 * Token resolution rules:
 *   - A contract address always identifies a token (this is the dedup key).
 *   - A bare $TICKER is attributed only if it matches exactly one tracked
 *     token. Tickers are not unique, so an unknown ticker is ignored rather
 *     than guessed.
 */
import type { Chain, Mention, RawTweet, SourceStatus } from '../../shared/types.js';
import { analyzeTweet, DuplicateTracker } from '../analysis/sentiment.js';
import { makeTokenId, type JsonDb } from '../db/jsonDb.js';
import { RateLimitedError } from '../lib/http.js';
import { createLogger } from '../lib/logger.js';
import { extractSignals } from './patterns.js';
import type { XSource } from './sources/XSource.js';

const log = createLogger('ingest');

export interface DiscoveredToken {
  id: string;
  chain: Chain;
  address: string;
  /** First cashtag seen next to the address; a provisional ticker until metadata loads. */
  symbolHint: string | null;
}

export interface IngestResult {
  mentions: Mention[];
  discovered: Map<string, DiscoveredToken>;
  tweetsFetched: number;
}

export class IngestionService {
  private readonly duplicates = new DuplicateTracker();
  private readonly status = new Map<string, SourceStatus>();

  constructor(
    private readonly sources: XSource[],
    private readonly db: JsonDb,
    private readonly alphaCallers: Set<string>,
    /** Tweets older than this are ignored (scrapers can return day-old posts). */
    private readonly maxTweetAgeMs: number,
  ) {
    for (const s of sources) {
      this.status.set(s.name, { name: s.name, mode: s.mode, lastRunAt: null, lastError: null, cooldownUntil: null, tweetsLastRun: 0 });
    }
  }

  getSourceStatus(): SourceStatus[] {
    return [...this.status.values()];
  }

  /** Poll every source that isn't cooling down after a rate limit. Launch mode reads the raw tweets directly. */
  async collect(): Promise<RawTweet[]> {
    const all: RawTweet[] = [];
    for (const source of this.sources) {
      const st = this.status.get(source.name)!;
      if (st.cooldownUntil && Date.parse(st.cooldownUntil) > Date.now()) continue;

      try {
        const tweets = await source.fetchLatest();
        all.push(...tweets);
        Object.assign(st, { lastRunAt: new Date().toISOString(), lastError: null, cooldownUntil: null, tweetsLastRun: tweets.length });
      } catch (err) {
        st.lastRunAt = new Date().toISOString();
        st.tweetsLastRun = 0;
        st.lastError = (err as Error).message;
        if (err instanceof RateLimitedError) {
          st.cooldownUntil = new Date(err.retryAt).toISOString();
          log.warn(`${source.name} rate limited; cooling down until ${st.cooldownUntil}`);
        } else {
          // Unknown failure: short cooldown so one bad call doesn't hammer the API.
          st.cooldownUntil = new Date(Date.now() + 60_000).toISOString();
          log.error(`${source.name} failed: ${st.lastError}`);
        }
      }
    }
    return all;
  }

  /** `prefetched`: tweets already collected this cycle (shared with the launch scan). */
  async run(prefetched?: RawTweet[]): Promise<IngestResult> {
    const tweets = prefetched ?? (await this.collect());
    const now = Date.now();
    const mentions: Mention[] = [];
    const discovered = new Map<string, DiscoveredToken>();

    for (const tweet of tweets) {
      if (now - Date.parse(tweet.createdAt) > this.maxTweetAgeMs) continue;
      const signals = extractSignals(tweet.text);
      const tokenIds = new Set<string>();

      for (const { address, chain } of signals.addresses) {
        const id = makeTokenId(chain, address);
        tokenIds.add(id);
        if (!this.db.getToken(id) && !discovered.has(id)) {
          discovered.set(id, { id, chain, address, symbolHint: signals.cashtags[0] ?? null });
        }
      }

      // Ticker-only mentions count toward an already-tracked token when unambiguous.
      for (const tag of signals.cashtags) {
        const match = this.db.findBySymbol(tag);
        if (match) tokenIds.add(match.id);
      }

      if (!tokenIds.size) continue;

      const analysis = analyzeTweet(tweet, now);
      const coordinated = this.duplicates.record(tweet.text, tweet.author.id, Date.parse(tweet.createdAt));
      const botScore = coordinated ? Math.min(1, analysis.botScore + 0.4) : analysis.botScore;
      const isAlphaCaller = this.alphaCallers.has(tweet.author.handle.toLowerCase());

      for (const tokenId of tokenIds) {
        mentions.push({
          tweetId: tweet.id,
          tokenId,
          createdAt: tweet.createdAt,
          text: tweet.text,
          authorHandle: tweet.author.handle,
          authorFollowers: tweet.author.followers,
          authorVerified: tweet.author.verified,
          sentiment: analysis.sentiment,
          sentimentLabel: analysis.label,
          botScore,
          // Known alpha callers are never classed as bots.
          isBotLike: !isAlphaCaller && botScore >= 0.5,
          isAlphaCaller,
          engagement: tweet.metrics ? tweet.metrics.likes + tweet.metrics.reposts + tweet.metrics.replies : 0,
          views: tweet.metrics?.views ?? null,
          botSignals: coordinated ? [...analysis.botSignals, 'same text posted by other accounts'] : analysis.botSignals,
        });
      }
    }

    this.duplicates.prune(now);
    return { mentions, discovered, tweetsFetched: tweets.length };
  }
}
