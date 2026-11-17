/**
 * X-hype research cohort: every token the hype engine scores is followed for
 * 24 hours from first sight. Each minute it records the live hype score (with
 * its inputs) and the latest price; tokens the dashboard has dropped keep
 * getting DexScreener prices every 5 minutes until their 24 hours are up.
 */
import type { Chain } from '../../shared/types.js';
import type { JsonDb } from '../db/jsonDb.js';
import { createLogger } from '../lib/logger.js';
import { dexQuotes } from './solana.js';
import type { ResearchStore } from './store.js';

const log = createLogger('research:x');

const MIN = 60_000;
const TRACK_MS = 24 * 60 * MIN;
const CHAIN_IDS: Record<Chain, string> = { solana: 'solana', ethereum: 'ethereum', base: 'base' };

interface Tracked {
  id: string;
  chain: Chain;
  address: string;
  firstSeen: number;
  nextPriceAt: number;
}

export class XCohort {
  private readonly tracked = new Map<string, Tracked>();
  private lastSnap = 0;
  private busy = false;
  readonly stats = { tokens: 0, rows: 0, errors: 0, lastError: null as string | null };

  constructor(
    private readonly db: JsonDb,
    private readonly store: ResearchStore,
  ) {
    const saved = store.readState<Tracked[]>('x-cohort.json');
    const now = Date.now();
    for (const t of saved ?? []) if (now - t.firstSeen < TRACK_MS) this.tracked.set(t.id, t);
  }

  size(): number {
    return this.tracked.size;
  }

  /** Call after every scan cycle; records at most once a minute. */
  async onUpdate(): Promise<void> {
    const now = Date.now();
    if (this.busy || now - this.lastSnap < MIN) return;
    this.busy = true;
    this.lastSnap = now;
    try {
      const live = new Set<string>();
      for (const t of this.db.listTokens()) {
        if (!t.hype.totalMentions) continue;
        live.add(t.id);
        if (!this.tracked.has(t.id)) {
          this.tracked.set(t.id, { id: t.id, chain: t.chain, address: t.address, firstSeen: Date.parse(t.firstSeenAt) || now, nextPriceAt: now });
          this.stats.tokens++;
        }
        this.store.append('x', {
          t: new Date(now).toISOString(),
          id: t.id,
          chain: t.chain,
          symbol: t.symbol,
          hype: t.hype.hypeScore,
          hc: t.hype.components ?? null,
          vel: t.hype.velocity,
          authors: t.hype.uniqueAuthors,
          reach: t.hype.weightedReach,
          bots: t.hype.botRatio,
          alpha: t.hype.alphaCallerMentions,
          high: t.hype.isHighHype,
          price: t.priceUsd,
          mcUsd: t.market?.marketCapUsd ?? null,
          liq: t.liquidityUsd,
          priceAt: t.market?.updatedAt ?? null,
          sf: t.safety?.score ?? null,
          sg: t.safety?.grade ?? null,
        });
        this.stats.rows++;
      }
      await this.priceDropped(live, now);
      for (const [id, t] of this.tracked) if (now - t.firstSeen >= TRACK_MS) this.tracked.delete(id);
      this.store.writeState('x-cohort.json', [...this.tracked.values()]);
    } catch (err) {
      this.stats.errors++;
      this.stats.lastError = (err as Error).message;
      log.warn(this.stats.lastError);
    } finally {
      this.busy = false;
    }
  }

  /** Tokens no longer on the dashboard: price only, every 5 minutes (score 0 = nobody is posting). */
  private async priceDropped(live: Set<string>, now: number): Promise<void> {
    const due = [...this.tracked.values()].filter((t) => !live.has(t.id) && t.nextPriceAt <= now);
    const byChain = new Map<Chain, Tracked[]>();
    for (const t of due) byChain.set(t.chain, [...(byChain.get(t.chain) ?? []), t]);
    for (const [chain, list] of byChain) {
      for (let i = 0; i < list.length; i += 30) {
        const batch = list.slice(i, i + 30);
        const quotes = await dexQuotes(CHAIN_IDS[chain], batch.map((t) => t.address));
        for (const t of batch) {
          const q = quotes.get(t.address);
          t.nextPriceAt = now + 5 * MIN;
          this.store.append('x', {
            t: new Date(now).toISOString(),
            id: t.id,
            chain: t.chain,
            hype: 0,
            dropped: true,
            price: q?.priceUsd ?? null,
            mcUsd: q?.marketCapUsd ?? null,
            liq: q?.liquidityUsd ?? null,
          });
          this.stats.rows++;
        }
      }
    }
  }
}
