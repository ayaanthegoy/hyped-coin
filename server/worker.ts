/**
 * Scanner worker: the pipeline that runs once per scan cycle.
 *
 *   1. ingest      pull tweets → extract CAs/tickers → analyze → mentions
 *   2. discover    register new tokens (dedup by CA), resolve metadata/chain
 *   3. analyze     recompute hype metrics + sparkline for every token
 *   4. evict       drop idle tokens and enforce the tracking cap
 *   5. secure      run safety checks for new/stale tokens (hottest first)
 *   6. persist     save the DB and notify listeners (the SSE stream)
 *
 * Launch modes (Launch Radar) replace steps 1–5 with one launch source:
 * X launch announcements, pump.fun new/graduating coins, or token sales.
 * Each dashboard watches its own mode; a cycle scans only the modes someone is
 * watching (plus any the alert engine needs), so unwatched sources cost nothing.
 * When Hype and Launches are both watched they share one X fetch.
 *
 * Cycles never overlap: the next one is scheduled after the current finishes.
 */
import { EventEmitter } from 'node:events';
import type { FeedSnapshot, Launch, Mention, RawTweet, ScanMode, Token } from '../shared/types.js';
import { MODE_KIND } from '../shared/types.js';
import { computeHype, emptyHype, topCallers } from './analysis/hypeEngine.js';
import type { AppConfig } from './config.js';
import { makeTokenId, type JsonDb } from './db/jsonDb.js';
import type { MetadataProvider, TokenMetadata } from './enrichment/metadata.js';
import type { DiscoveredToken, IngestionService } from './ingestion/ingestionService.js';
import type { PumpfunTracker } from './launch/pumpfun.js';
import type { TokenSalesTracker } from './launch/tokenSales.js';
import type { XLaunchTracker } from './launch/xLaunches.js';
import { createLogger } from './lib/logger.js';
import type { SecurityProvider } from './security/providers/SecurityProvider.js';
import { scoreSafety } from './security/safetyScorer.js';

const log = createLogger('worker');

/** Re-query metadata for unresolved tokens at most this often. */
const METADATA_RETRY_MS = 5 * 60_000;
/** Market data (price, market cap, volume, price change) for active tokens is refreshed this often. */
const MARKET_REFRESH_MS = 3 * 60_000;
/** Launches sent in each snapshot (the full record, with every post, comes from /api/launches/:id). */
const MAX_LAUNCHES_IN_SNAPSHOT = 200;

export interface LaunchSources {
  x: XLaunchTracker;
  pumpfun: PumpfunTracker;
  sales: TokenSalesTracker;
  /** Tweets for the X launch tracker (Apify with launch queries, or the simulator). `prefetched`: this cycle's X tweets, if already fetched. */
  fetchLaunchTweets: (prefetched?: RawTweet[]) => Promise<RawTweet[]>;
  /** Last error of the X source, if any. */
  xError: () => string | null;
}

export class ScannerWorker extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  /** A forced refresh asked for while a cycle was running (e.g. a tab switch); runs right after it. */
  private rerun = false;
  private stopped = false;

  constructor(
    private readonly db: JsonDb,
    private readonly ingestion: IngestionService,
    private readonly metadata: MetadataProvider,
    private readonly security: SecurityProvider,
    private readonly cfg: AppConfig,
    private readonly launch: LaunchSources,
  ) {
    super();
  }

  /** How many open dashboards watch each mode. */
  private readonly viewers = new Map<ScanMode, number>();
  /** Modes scanned even with no dashboard open (e.g. for Elite users' alerts). */
  private background: () => Iterable<ScanMode> = () => [];
  private modesKey = '';

  setBackgroundModes(fn: () => Iterable<ScanMode>): void {
    this.background = fn;
  }

  /** Modes the next cycle scans. */
  activeModes(): Set<ScanMode> {
    return new Set<ScanMode>([...this.viewers.keys(), ...this.background()]);
  }

  isWatched(mode: ScanMode): boolean {
    return this.activeModes().has(mode);
  }

  /** A dashboard starts showing `mode`. Call the returned function when it stops. */
  watch(mode: ScanMode): () => void {
    this.viewers.set(mode, (this.viewers.get(mode) ?? 0) + 1);
    this.emitModes();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const n = (this.viewers.get(mode) ?? 1) - 1;
      if (n > 0) this.viewers.set(mode, n);
      else this.viewers.delete(mode);
      this.emitModes();
    };
  }

  /** Listeners (e.g. the Apify source's search terms) adjust on the 'modes' event. */
  private emitModes(): void {
    const modes = this.activeModes();
    const key = [...modes].sort().join(',');
    if (key === this.modesKey) return;
    this.modesKey = key;
    log.info(`scanning: ${key || 'nothing (no viewers)'}`);
    this.emit('modes', modes);
  }

  start(): void {
    this.stopped = false;
    const loop = async () => {
      await this.tick();
      if (!this.stopped) this.timer = setTimeout(loop, this.cfg.scanIntervalMs);
    };
    void loop();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  /** Run one full scan cycle. Errors are logged, never thrown, so the loop survives. `force` refreshes launch sources now. */
  async tick(force = false): Promise<void> {
    if (this.running) {
      if (force) this.rerun = true;
      return;
    }
    this.running = true;
    try {
      this.emitModes();
      const modes = this.activeModes();
      let tweets: RawTweet[] | undefined;
      if (modes.has('hype')) {
        await this.safely('hype', async () => {
          tweets = await this.ingestion.collect();
          await this.hypeCycle(tweets);
        });
      }
      for (const m of ['x-launches', 'pumpfun', 'token-sales'] as const) {
        if (modes.has(m)) await this.safely(m, () => this.launchCycle(m, force, tweets));
      }
      this.emit('update');
    } finally {
      this.running = false;
    }
    if (this.rerun) {
      this.rerun = false;
      await this.tick(true);
    }
  }

  /** One mode failing never stops the others (or the loop). */
  private async safely(mode: ScanMode, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      log.error(`${mode} cycle failed: ${(err as Error).stack ?? err}`);
    }
  }

  /** `tweets`: already fetched this cycle for the Hype feed, reused so X is only scraped once. */
  private async launchCycle(mode: Exclude<ScanMode, 'hype'>, force: boolean, tweets?: RawTweet[]): Promise<void> {
    const started = Date.now();
    let found = 0;
    let checks = 0;
    let evicted = 0;
    if (mode === 'x-launches') {
      found = this.launch.x.ingest(await this.launch.fetchLaunchTweets(tweets));
      checks = await this.launch.x.refreshAll();
      evicted = this.launch.x.evict();
    } else if (mode === 'pumpfun') {
      found = await this.launch.pumpfun.poll(force);
      checks = await this.launch.pumpfun.refreshSafety();
      evicted = this.launch.pumpfun.evict();
    } else {
      found = await this.launch.sales.poll(force);
    }
    this.db.lastScanAt = new Date().toISOString();
    this.db.save();
    const kind = MODE_KIND[mode];
    const tracked = this.db.listLaunches().filter((l) => l.kind === kind).length;
    if (found || checks || evicted || force) {
      log.info(`${mode} cycle ${Date.now() - started}ms: ${found} new, ${checks} safety checks, ${evicted} dropped, ${tracked} tracked`);
    }
  }

  private async hypeCycle(tweets: RawTweet[]): Promise<void> {
    const started = Date.now();
    const { mentions, discovered, tweetsFetched } = await this.ingestion.run(tweets);
    const newTokens = await this.registerDiscovered(discovered, mentions);
    const inserted = this.db.addMentions(mentions);
    await this.backfillMetadata();
    await this.refreshMarket();
    this.recomputeHype();
    const evicted = this.evict();
    const checked = await this.runSafetyChecks();

    this.db.pruneMentions(Date.now() - this.cfg.hype.mentionRetentionMin * 60_000);
    this.db.lastScanAt = new Date().toISOString();
    this.db.save();

    log.info(
      `cycle ${Date.now() - started}ms: ${tweetsFetched} tweets, ${inserted} mentions, ${newTokens} new tokens, ` +
        `${checked} safety checks, ${evicted} evicted, ${this.db.listTokens().length} tracked`,
    );
  }

  // ── Step 2: discovery ────────────────────────────────────

  private async resolveMetadata(address: string, chain: Token['chain']): Promise<TokenMetadata | null> {
    try {
      return await this.metadata.resolve(address, chain);
    } catch (err) {
      log.warn(`metadata lookup failed for ${address}: ${(err as Error).message}`);
      return null;
    }
  }

  /**
   * Create Token records for newly seen contract addresses. Metadata is
   * resolved up front (within the per-cycle budget) because it can correct
   * the chain of a bare 0x address, which changes the token id.
   */
  private async registerDiscovered(discovered: Map<string, DiscoveredToken>, mentions: Mention[]): Promise<number> {
    const remap = new Map<string, string>();
    let lookups = 0;
    let created = 0;

    for (const d of discovered.values()) {
      const attempted = lookups++ < this.cfg.security.maxMetadataLookupsPerCycle;
      const meta = attempted ? await this.resolveMetadata(d.address, d.chain) : null;
      const chain = meta?.chain ?? d.chain;
      const id = makeTokenId(chain, d.address);
      if (id !== d.id) remap.set(d.id, id);
      if (this.db.getToken(id)) continue;

      const firstMention = mentions.find((m) => m.tokenId === d.id);
      const now = new Date().toISOString();
      this.db.upsertToken({
        id,
        chain,
        address: chain === 'solana' ? d.address : d.address.toLowerCase(),
        name: meta?.name ?? null,
        symbol: meta?.symbol ?? d.symbolHint,
        projectHandle: meta?.projectHandle ?? null,
        priceUsd: meta?.priceUsd ?? null,
        liquidityUsd: meta?.liquidityUsd ?? null,
        market: meta?.market ?? null,
        social: null,
        firstSeenAt: firstMention?.createdAt ?? now,
        lastMentionAt: firstMention?.createdAt ?? now,
        // null = never looked up, so backfillMetadata picks it up next cycle.
        metadataCheckedAt: attempted ? now : null,
        hype: emptyHype(),
        hypeHistory: [],
        topCallers: [],
        safety: null,
      });
      created++;
    }

    if (remap.size) for (const m of mentions) m.tokenId = remap.get(m.tokenId) ?? m.tokenId;
    return created;
  }

  /** Retry metadata for tokens that still lack a name (e.g. not yet on a DEX). */
  private async backfillMetadata(): Promise<void> {
    const now = Date.now();
    const pending = this.db
      .listTokens()
      .filter((t) => !t.name && (!t.metadataCheckedAt || now - Date.parse(t.metadataCheckedAt) > METADATA_RETRY_MS))
      .sort((a, b) => b.hype.hypeScore - a.hype.hypeScore)
      .slice(0, Math.ceil(this.cfg.security.maxMetadataLookupsPerCycle / 2));

    for (const token of pending) {
      const meta = await this.resolveMetadata(token.address, token.chain);
      token.metadataCheckedAt = new Date().toISOString();
      if (meta) {
        Object.assign(token, {
          name: meta.name,
          symbol: meta.symbol ?? token.symbol,
          projectHandle: meta.projectHandle ?? token.projectHandle,
          priceUsd: meta.priceUsd,
          liquidityUsd: meta.liquidityUsd,
          market: meta.market,
        });
      }
    }
  }

  /** Keep price, market cap, volume and price change fresh for the hottest named tokens. */
  private async refreshMarket(): Promise<void> {
    const now = Date.now();
    const due = this.db
      .listTokens()
      .filter((t) => t.name && t.hype.totalMentions > 0 && (!t.market || now - Date.parse(t.market.updatedAt) > MARKET_REFRESH_MS))
      .sort((a, b) => b.hype.hypeScore - a.hype.hypeScore)
      .slice(0, Math.ceil(this.cfg.security.maxMetadataLookupsPerCycle / 2));
    for (const token of due) {
      const meta = await this.resolveMetadata(token.address, token.chain);
      if (!meta) continue;
      token.priceUsd = meta.priceUsd ?? token.priceUsd;
      token.liquidityUsd = meta.liquidityUsd ?? token.liquidityUsd;
      token.market = meta.market ?? token.market ?? null;
    }
  }

  // ── Step 3: hype ─────────────────────────────────────────

  private recomputeHype(): void {
    const now = Date.now();
    const byToken = new Map<string, Mention[]>();
    for (const m of this.db.mentionsSince(now - this.cfg.hype.mentionRetentionMin * 60_000)) {
      const list = byToken.get(m.tokenId);
      list ? list.push(m) : byToken.set(m.tokenId, [m]);
    }

    const sampleAt = new Date(now).toISOString();
    let allMentions = 0;
    for (const list of byToken.values()) allMentions += list.length;
    for (const token of this.db.listTokens()) {
      const mentions = byToken.get(token.id) ?? [];
      const human = mentions.filter((m) => !m.isBotLike);
      const bullish = human.filter((m) => m.sentimentLabel === 'bullish').length;
      token.social = {
        mentions: mentions.length,
        engagements: mentions.reduce((sum, m) => sum + (m.engagement ?? 0), 0),
        views: mentions.reduce((sum, m) => sum + (m.views ?? 0), 0),
        creators: new Set(mentions.map((m) => m.authorHandle.toLowerCase())).size,
        bullishPct: human.length ? Math.round((100 * bullish) / human.length) : 0,
        bullishPosts: bullish,
        bearishPosts: human.filter((m) => m.sentimentLabel === 'bearish').length,
        socialDominancePct: allMentions ? Math.round((1000 * mentions.length) / allMentions) / 10 : 0,
        topNetwork: 'X',
      };
      token.hype = computeHype(mentions, this.cfg.hype, now);
      token.topCallers = topCallers(mentions.filter((m) => now - Date.parse(m.createdAt) <= this.cfg.hype.reachWindowMin * 60_000));
      if (mentions.length) token.lastMentionAt = mentions[mentions.length - 1].createdAt;
      token.hypeHistory = [...token.hypeHistory, { t: sampleAt, hypeScore: token.hype.hypeScore, velocity: token.hype.velocity }].slice(
        -this.cfg.hype.historyLength,
      );
    }
  }

  // ── Step 4: eviction ─────────────────────────────────────

  private evict(): number {
    const now = Date.now();
    const idleMs = this.cfg.tokens.idleTtlMin * 60_000;
    let evicted = 0;

    for (const t of this.db.listTokens()) {
      if (now - Date.parse(t.lastMentionAt) > idleMs) {
        this.db.deleteToken(t.id);
        evicted++;
      }
    }

    const tokens = this.db.listTokens();
    if (tokens.length > this.cfg.tokens.maxTracked) {
      tokens
        .sort((a, b) => a.hype.hypeScore - b.hype.hypeScore || a.lastMentionAt.localeCompare(b.lastMentionAt))
        .slice(0, tokens.length - this.cfg.tokens.maxTracked)
        .forEach((t) => {
          this.db.deleteToken(t.id);
          evicted++;
        });
    }
    return evicted;
  }

  // ── Step 5: safety ───────────────────────────────────────

  private async runSafetyChecks(): Promise<number> {
    const now = Date.now();
    const due = this.db
      .listTokens()
      .filter((t) => t.hype.totalMentions > 0 && (!t.safety || now - Date.parse(t.safety.checkedAt) > this.cfg.security.recheckMs))
      // Unchecked tokens first, then the hottest.
      .sort((a, b) => Number(Boolean(a.safety)) - Number(Boolean(b.safety)) || b.hype.hypeScore - a.hype.hypeScore)
      .slice(0, this.cfg.security.maxChecksPerCycle);

    for (const token of due) {
      try {
        const facts = await this.security.getFacts(token);
        token.safety = scoreSafety(facts, this.security.mode);
      } catch (err) {
        log.warn(`safety check failed for ${token.id}: ${(err as Error).message}`);
      }
    }
    return due.length;
  }

  // ── Read models for the API ──────────────────────────────

  /** Launches for the active mode, in the order the dashboard shows them. */
  private launchesForMode(mode: ScanMode): Launch[] {
    if (mode === 'hype') return [];
    const kind = MODE_KIND[mode];
    const t = (iso: string | null) => (iso ? Date.parse(iso) : Number.POSITIVE_INFINITY);
    const list = this.db.listLaunches().filter((l) => l.kind === kind);
    if (kind === 'x-launch') {
      // Upcoming (soonest first), then ones without a time, then already live (most recent first).
      list.sort((a, b) => {
        const ua = a.status === 'upcoming' ? 0 : 1;
        const ub = b.status === 'upcoming' ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return ua === 0 ? t(a.launchAt) - t(b.launchAt) : (b.launchAt ?? '').localeCompare(a.launchAt ?? '');
      });
    } else if (kind === 'pumpfun') {
      list.sort(
        (a, b) =>
          Number(b.status === 'graduating') - Number(a.status === 'graduating') ||
          (a.status === 'graduating' ? (b.bondingCurvePct ?? 0) - (a.bondingCurvePct ?? 0) : (b.launchAt ?? '').localeCompare(a.launchAt ?? '')),
      );
    } else {
      // Open sales ending soonest, then upcoming sales starting soonest (undated last).
      list.sort((a, b) => Number(b.status === 'sale-open') - Number(a.status === 'sale-open') || t(a.endsAt ?? a.launchAt) - t(b.endsAt ?? b.launchAt));
    }
    const shown = list.slice(0, MAX_LAUNCHES_IN_SNAPSHOT);
    // Coins called on Telegram are always sent, even past the cap (the "Called on Telegram" filter needs them).
    if (kind === 'pumpfun') {
      const ids = new Set(shown.map((l) => l.id));
      for (const l of list) if (!ids.has(l.id) && this.launch.pumpfun.isPinned(l.id)) shown.push(l);
    }
    return shown.map((l) => ({ ...l, posts: l.posts.slice(0, 2) }));
  }

  private launchError(mode: ScanMode): string | null {
    if (mode === 'pumpfun') return this.launch.pumpfun.lastError;
    if (mode === 'token-sales') return this.launch.sales.lastError;
    if (mode === 'x-launches') return this.launch.xError();
    return null;
  }

  /** What a dashboard watching `mode` sees. */
  snapshot(mode: ScanMode): FeedSnapshot {
    const tokens = this.db
      .listTokens()
      .filter((t) => t.hype.totalMentions > 0)
      .sort((a, b) => b.hype.velocity - a.hype.velocity || b.hype.hypeScore - a.hype.hypeScore);

    const windowMin = this.cfg.hype.velocityWindowMin;
    const recentTweetIds = new Set(this.db.mentionsSince(Date.now() - windowMin * 60_000).map((m) => m.tweetId));

    return {
      generatedAt: new Date().toISOString(),
      stats: {
        trackedTokens: tokens.length,
        highHypeTokens: tokens.filter((t) => t.hype.isHighHype).length,
        mentionsInWindow: tokens.reduce((sum, t) => sum + t.hype.totalMentions, 0),
        tweetsPerMinute: Math.round((recentTweetIds.size / windowMin) * 10) / 10,
        lastScanAt: this.db.lastScanAt,
        scanIntervalSec: this.cfg.scanIntervalMs / 1000,
        sources: this.ingestion.getSourceStatus(),
        securityMode: this.security.mode,
      },
      tokens: mode === 'hype' ? tokens : [],
      mode,
      launches: this.launchesForMode(mode),
      launchSourceError: this.launchError(mode),
    };
  }
}
