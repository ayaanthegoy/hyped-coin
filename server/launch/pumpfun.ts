/**
 * pump.fun: New & Graduating.
 *
 * Polls pump.fun's public frontend API (no key):
 *   - newest coins (sorted by creation time)
 *   - the biggest coins still on their bonding curve; those past
 *     PUMPFUN_GRADUATING_PCT are "graduating": about to list on PumpSwap.
 *
 * Bonding-curve progress = share of the 793.1M sellable curve tokens already
 * bought (pump.fun's own formula). On-chain holder checks go through the
 * existing RugCheck provider, a few coins per cycle, graduating coins first.
 */
import type { Launch, SafetyReport } from '../../shared/types.js';
import type { JsonDb } from '../db/jsonDb.js';
import { fetchJson, RateLimiter } from '../lib/http.js';
import { createLogger } from '../lib/logger.js';
import { scorePumpfun } from '../security/launchSafety.js';
import type { SecurityProvider } from '../security/providers/SecurityProvider.js';
import { scoreSafety } from '../security/safetyScorer.js';
import { sortLinks } from './links.js';

const log = createLogger('pumpfun');

const API = 'https://frontend-api-v3.pump.fun';
/** Tokens sold along the curve before it completes (6 decimals). */
const CURVE_TOKENS = 793_100_000_000_000;
const POLL_MS = 20_000;
const SAFETY_RECHECK_MS = 10 * 60_000;
const SAFETY_CHECKS_PER_CYCLE = 4;
const MAX_TRACKED = 300;

interface PumpCoin {
  mint: string;
  name?: string;
  symbol?: string;
  description?: string;
  image_uri?: string;
  twitter?: string | null;
  telegram?: string | null;
  website?: string | null;
  creator?: string;
  created_timestamp?: number;
  complete?: boolean;
  real_token_reserves?: number;
  usd_market_cap?: number;
  bonding_curve?: string;
  associated_bonding_curve?: string;
  pump_swap_pool?: string | null;
  raydium_pool?: string | null;
  nsfw?: boolean;
  is_banned?: boolean;
  /** Set by the recorder fallback (curve progress already known). */
  progressPct?: number;
}

export class PumpfunTracker {
  private readonly limiter = new RateLimiter(1_500);
  /** creator wallet → mints seen this session */
  private readonly creators = new Map<string, Set<string>>();
  private readonly onChain = new Map<string, { report: SafetyReport | null; at: number }>();
  private readonly curveWallets = new Map<string, string[]>();
  /** mint → X post link used instead of an own account */
  private readonly borrowed = new Map<string, string | null>();
  private lastPoll = 0;
  lastError: string | null = null;
  /** Coins from the research recorder, used when pump.fun's list endpoint fails (it was withdrawn in Dec 2026). */
  private fallback: (() => PumpCoin[]) | null = null;
  setFallback(fn: () => PumpCoin[]): void {
    this.fallback = fn;
  }
  /** Coins called on Telegram: kept on the tab whatever their age (while the source still has them). */
  private pinned: (() => PumpCoin[]) | null = null;
  private pinnedIds = new Set<string>();
  setPinned(fn: () => PumpCoin[]): void {
    this.pinned = fn;
  }
  isPinned(id: string): boolean {
    return this.pinnedIds.has(id);
  }

  constructor(
    private readonly db: JsonDb,
    private readonly security: SecurityProvider | null,
    private readonly graduatingPct: number,
  ) {}

  private url(params: Record<string, string>) {
    return `${API}/coins?${new URLSearchParams({ offset: '0', includeNsfw: 'false', ...params })}`;
  }

  /** One refresh; `force` skips the 20s spacing (used by "Scan now"). */
  async poll(force = false): Promise<number> {
    const now = Date.now();
    if (!force && now - this.lastPoll < POLL_MS) return 0;
    this.lastPoll = now;
    const headers = { 'user-agent': 'Mozilla/5.0 (HypedCoin Scanner)' };
    try {
      let fresh: PumpCoin[];
      let top: PumpCoin[];
      try {
        [fresh, top] = await Promise.all([
          fetchJson<PumpCoin[]>(this.url({ limit: '50', sort: 'created_timestamp', order: 'DESC' }), { limiter: this.limiter, headers, retries: 1 }),
          fetchJson<PumpCoin[]>(this.url({ limit: '100', sort: 'market_cap', order: 'DESC', complete: 'false' }), { limiter: this.limiter, headers, retries: 1 }),
        ]);
      } catch (err) {
        if (!this.fallback) throw err;
        // Recorder coins are newest first; "top" = the furthest along the curve, not yet graduated.
        const all = this.fallback();
        fresh = all.slice(0, 50);
        top = all.filter((c) => !c.complete).sort((a, b) => (b.progressPct ?? 0) - (a.progressPct ?? 0)).slice(0, 100);
      }
      let n = 0;
      for (const c of fresh) if (this.upsert(c, now)) n++;
      const pins = this.pinned?.() ?? [];
      this.pinnedIds = new Set(pins.map((c) => `pumpfun:${c.mint}`));
      for (const c of pins) if (this.upsert(c, now)) n++;
      const graduating = new Set<string>();
      for (const c of top) {
        if (progress(c) < this.graduatingPct || graduated(c)) continue;
        graduating.add(`pumpfun:${c.mint}`);
        if (this.upsert(c, now)) n++;
      }
      // Coins that left the graduating list have finished (or fallen back): drop them unless still among the newest.
      const freshIds = new Set(fresh.map((c) => `pumpfun:${c.mint}`));
      for (const l of this.db.listLaunches()) {
        if (l.kind === 'pumpfun' && l.status === 'graduating' && !graduating.has(l.id) && !freshIds.has(l.id)) this.db.deleteLaunch(l.id);
      }
      this.lastError = null;
      // Trim to the cap in the same cycle, so no snapshot ever shows more than MAX_TRACKED (300 → 482 → 300 on 19 Dec).
      this.trimToCap();
      return n;
    } catch (err) {
      this.lastError = `pump.fun feed: ${(err as Error).message}`;
      log.warn(this.lastError);
      return 0;
    }
  }

  private upsert(c: PumpCoin, now: number): boolean {
    if (!c.mint || c.is_banned) return false;
    const id = `pumpfun:${c.mint}`;
    const existing = this.db.getLaunch(id);
    const pct = progress(c);
    const isGrad = graduated(c);

    if (c.creator) {
      const set = this.creators.get(c.creator) ?? new Set<string>();
      set.add(c.mint);
      this.creators.set(c.creator, set);
    }
    this.curveWallets.set(c.mint, [c.bonding_curve, c.associated_bonding_curve].filter(Boolean) as string[]);

    const sorted = sortLinks([c.website, c.telegram, c.twitter].filter(Boolean) as string[]);
    const xPost = sorted.xPost ? sorted.xPost.replace(/^https?:\/\/(?:www\.)?/, '') : null;
    this.borrowed.set(c.mint, xPost);
    const links = [...sorted.links, ...(sorted.xPost ? [{ label: 'X post (not the coin\'s own account)', url: sorted.xPost }] : [])];
    const pumpUrl = `https://pump.fun/coin/${c.mint}`;

    const launch: Launch = {
      id,
      kind: 'pumpfun',
      name: c.name?.trim() || null,
      ticker: c.symbol?.trim() || null,
      chain: 'solana',
      imageUrl: c.image_uri ?? null,
      description: c.description?.trim() || null,
      status: isGrad ? 'graduated' : pct >= this.graduatingPct ? 'graduating' : 'live',
      launchAt: c.created_timestamp ? new Date(c.created_timestamp).toISOString() : existing?.launchAt ?? null,
      endsAt: null,
      launchTimeText: null,
      launchTimeConfidence: 'exact',
      platform: isGrad ? 'PumpSwap' : 'pump.fun',
      whereToBuy: [
        { label: isGrad ? 'pump.fun / PumpSwap' : 'pump.fun (bonding curve)', url: pumpUrl },
        { label: 'Jupiter', url: `https://jup.ag/swap/SOL-${c.mint}` },
        { label: 'DexScreener', url: `https://dexscreener.com/solana/${c.mint}` },
      ],
      links,
      owner: {
        summary: c.creator ? `Creator wallet ${c.creator.slice(0, 4)}…${c.creator.slice(-4)}` : 'Creator unknown',
        handle: sorted.xHandle,
        wallet: c.creator ?? null,
        walletUrl: c.creator ? `https://solscan.io/account/${c.creator}` : null,
        followers: null,
        verified: false,
        accountAgeDays: null,
        coinsCreated: c.creator ? this.creators.get(c.creator)!.size : null,
      },
      backers: [],
      ca: c.mint,
      bondingCurvePct: Math.round(pct * 10) / 10,
      marketCapUsd: c.usd_market_cap ?? null,
      sale: null,
      hype: null,
      topCallers: [],
      posts: [],
      safety: null,
      sources: [{ label: 'pump.fun', url: pumpUrl }],
      firstSeenAt: existing?.firstSeenAt ?? new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    launch.safety = scorePumpfun(
      {
        graduated: isGrad,
        hasWebsite: links.some((l) => l.label === 'Website'),
        hasTelegram: links.some((l) => l.label === 'Telegram'),
        hasOwnX: Boolean(sorted.xHandle),
        borrowedTweet: xPost,
        coinsByCreator: launch.owner.coinsCreated ?? 1,
      },
      this.onChain.get(c.mint)?.report ?? null,
    );
    this.db.upsertLaunch(launch);
    return !existing;
  }

  /** On-chain (RugCheck) checks for a few coins per cycle: graduating first, then the newest with socials. */
  async refreshSafety(): Promise<number> {
    if (!this.security || this.security.mode !== 'live') return 0;
    const now = Date.now();
    const due = this.db
      .listLaunches()
      .filter((l) => l.kind === 'pumpfun' && l.ca && now - (this.onChain.get(l.ca)?.at ?? 0) > SAFETY_RECHECK_MS)
      .sort(
        (a, b) =>
          Number(b.status === 'graduating') - Number(a.status === 'graduating') ||
          b.links.length - a.links.length ||
          (b.launchAt ?? '').localeCompare(a.launchAt ?? ''),
      )
      .slice(0, SAFETY_CHECKS_PER_CYCLE);

    for (const l of due) {
      try {
        const facts = await this.security.getFacts({
          id: l.id,
          chain: 'solana',
          address: l.ca!,
          projectHandle: l.owner.handle,
          excludeHolders: this.curveWallets.get(l.ca!) ?? [],
        });
        const report = scoreSafety(facts, 'live');
        this.onChain.set(l.ca!, { report, at: now });
        l.safety = scorePumpfun(
          {
            graduated: l.status === 'graduated',
            hasWebsite: l.links.some((x) => x.label === 'Website'),
            hasTelegram: l.links.some((x) => x.label === 'Telegram'),
            hasOwnX: Boolean(l.owner.handle),
            borrowedTweet: this.borrowed.get(l.ca!) ?? null,
            coinsByCreator: l.owner.coinsCreated ?? 1,
          },
          report,
        );
      } catch (err) {
        // Retry in ~5 min, keeping any earlier result.
        this.onChain.set(l.ca!, { report: this.onChain.get(l.ca!)?.report ?? null, at: now - SAFETY_RECHECK_MS / 2 });
        log.warn(`RugCheck for ${l.ticker ?? l.ca}: ${(err as Error).message}`);
      }
    }
    return due.length;
  }

  /** Drop coins that went quiet: not refreshed for 30 min, or older than 3 h unless still graduating. */
  evict(): number {
    const now = Date.now();
    const mine = this.db.listLaunches().filter((l) => l.kind === 'pumpfun');
    let n = 0;
    for (const l of mine) {
      const stale = now - Date.parse(l.updatedAt) > 30 * 60_000;
      const old = l.status !== 'graduating' && !this.pinnedIds.has(l.id) && l.launchAt && now - Date.parse(l.launchAt) > 3 * 3_600_000;
      if (stale || old) {
        this.db.deleteLaunch(l.id);
        n++;
      }
    }
    return n + this.trimToCap();
  }

  private trimToCap(): number {
    const drop = overCap(this.db.listLaunches().filter((l) => l.kind === 'pumpfun'), MAX_TRACKED, this.pinnedIds);
    for (const id of drop) this.db.deleteLaunch(id);
    return drop.length;
  }
}

/**
 * Launches to drop so at most `max` remain: the least recently updated first, keeping graduating and Telegram-pinned
 * coins as long as possible.
 */
export function overCap(list: Pick<Launch, 'id' | 'status' | 'updatedAt'>[], max: number, pinned: Set<string> = new Set()): string[] {
  if (list.length <= max) return [];
  const keep = (l: Pick<Launch, 'id' | 'status'>) => Number(l.status === 'graduating') + Number(pinned.has(l.id));
  return [...list]
    .sort((a, b) => keep(a) - keep(b) || a.updatedAt.localeCompare(b.updatedAt))
    .slice(0, list.length - max)
    .map((l) => l.id);
}

function rawProgress(c: PumpCoin): number {
  if (typeof c.progressPct === 'number') return Math.max(0, Math.min(100, c.progressPct));
  if (typeof c.real_token_reserves !== 'number') return 0;
  return Math.max(0, Math.min(100, 100 - (c.real_token_reserves * 100) / CURVE_TOKENS));
}

function progress(c: PumpCoin): number {
  return graduated(c) ? 100 : rawProgress(c);
}

/** Complete, has a DEX pool, or sits at ≥99.5% (the API lags behind migrations; such coins already trade on PumpSwap). */
function graduated(c: PumpCoin): boolean {
  return Boolean(c.complete || c.pump_swap_pool || c.raydium_pool || rawProgress(c) >= 99.5);
}
