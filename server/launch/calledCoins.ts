/**
 * Coin details for pump.fun coins called on Telegram that the research recorder no longer follows (older than its
 * 24 h window, e.g. coins "trending" channels post), so every called coin can appear on the Pump.fun tab.
 * Source: DexScreener's free token endpoint (up to 30 coins per request), refreshed every REFRESH_MS.
 */
import { fetchJson, RateLimiter } from '../lib/http.js';
import { createLogger } from '../lib/logger.js';

const log = createLogger('called-coins');
const REFRESH_MS = 60_000;
const limiter = new RateLimiter(1_000);

interface DexPair {
  dexId?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  marketCap?: number;
  fdv?: number;
  liquidity?: { usd?: number };
  pairCreatedAt?: number;
  info?: { imageUrl?: string; websites?: { url: string }[]; socials?: { type: string; url: string }[] };
}

/** The pump.fun coin-list shape PumpfunTracker reads. */
export interface CalledCoin {
  mint: string;
  name?: string;
  symbol?: string;
  image_uri?: string;
  twitter: string | null;
  telegram: string | null;
  website: string | null;
  created_timestamp?: number;
  complete: boolean;
  progressPct?: number;
  usd_market_cap?: number;
}

/** Best pair per mint → CalledCoin. A mint whose only pair is the pump.fun curve is still on its curve. Pure. */
export function toCalledCoins(pairs: DexPair[], mints: string[]): CalledCoin[] {
  const out: CalledCoin[] = [];
  for (const mint of mints) {
    const mine = pairs.filter((p) => p.baseToken?.address === mint);
    if (!mine.length) continue;
    const best = mine.reduce((a, b) => ((b.liquidity?.usd ?? 0) > (a.liquidity?.usd ?? 0) ? b : a));
    const onCurve = mine.every((p) => p.dexId === 'pumpfun');
    const social = (t: string) => best.info?.socials?.find((s) => s.type === t)?.url ?? null;
    out.push({
      mint,
      name: best.baseToken?.name,
      symbol: best.baseToken?.symbol,
      image_uri: best.info?.imageUrl,
      twitter: social('twitter'),
      telegram: social('telegram'),
      website: best.info?.websites?.[0]?.url ?? null,
      created_timestamp: Math.min(...mine.map((p) => p.pairCreatedAt ?? Infinity)) || undefined,
      complete: !onCurve,
      progressPct: onCurve ? undefined : 100,
      usd_market_cap: best.marketCap ?? best.fdv,
    });
  }
  return out;
}

export class CalledCoinDetails {
  private readonly cache = new Map<string, CalledCoin>();
  private timer: NodeJS.Timeout | null = null;

  /** `wanted()` = called pump.fun mints the recorder does not follow. */
  constructor(private readonly wanted: () => string[]) {}

  start(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), REFRESH_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  list(): CalledCoin[] {
    const want = new Set(this.wanted());
    return [...this.cache.values()].filter((c) => want.has(c.mint));
  }

  private async refresh(): Promise<void> {
    const mints = this.wanted().filter((m) => m.endsWith('pump'));
    for (const m of this.cache.keys()) if (!mints.includes(m)) this.cache.delete(m);
    for (let i = 0; i < mints.length; i += 30) {
      const batch = mints.slice(i, i + 30);
      try {
        const pairs = await fetchJson<DexPair[]>(`https://api.dexscreener.com/tokens/v1/solana/${batch.join(',')}`, { limiter, retries: 1 });
        for (const c of toCalledCoins(pairs ?? [], batch)) this.cache.set(c.mint, c);
      } catch (err) {
        log.warn(`DexScreener: ${(err as Error).message}`);
      }
    }
  }
}
