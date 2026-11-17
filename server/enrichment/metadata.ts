/**
 * Token metadata enrichment: resolves name, ticker, the real chain (for bare
 * 0x addresses), price/liquidity and the project's X handle.
 *
 *  - MockMetadataProvider  reads the simulated universe
 *  - DexScreenerProvider   uses the public DexScreener API (no key needed)
 */
import type { Chain } from '../../shared/types.js';
import { fetchJson, RateLimiter } from '../lib/http.js';
import type { MockUniverse } from '../mock/universe.js';
import type { MarketData } from '../../shared/types.js';

export interface TokenMetadata {
  chain: Chain;
  name: string | null;
  symbol: string | null;
  projectHandle: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  market: MarketData | null;
}

export interface MetadataProvider {
  resolve(address: string, guessedChain: Chain): Promise<TokenMetadata | null>;
}

export class MockMetadataProvider implements MetadataProvider {
  constructor(private readonly universe: MockUniverse) {}

  async resolve(address: string): Promise<TokenMetadata | null> {
    const t = this.universe.get(address);
    if (!t) return null;
    // Simulated market numbers that drift a little on every refresh.
    const r = () => Math.random();
    const liq = t.liquidityUsd ?? 20_000;
    const mcap = liq * (3 + r() * 12);
    const ch = (scale: number) => Math.round((r() - 0.42) * scale * 10) / 10;
    return {
      chain: t.chain,
      name: t.name,
      symbol: t.symbol,
      projectHandle: t.projectHandle,
      priceUsd: t.priceUsd,
      liquidityUsd: t.liquidityUsd,
      market: {
        marketCapUsd: Math.round(mcap),
        fdvUsd: Math.round(mcap * (1 + r() * 0.3)),
        volume24hUsd: Math.round(mcap * (0.4 + r() * 2.5)),
        priceChange: { m5: ch(6), h1: ch(18), h6: ch(60), h24: ch(140) },
        buys24h: Math.round(200 + r() * 4_000),
        sells24h: Math.round(150 + r() * 3_000),
        pairCreatedAt: new Date(Date.now() - (1 + r() * 72) * 3_600_000).toISOString(),
        pairUrl: null,
        updatedAt: new Date().toISOString(),
      },
    };
  }
}

interface DexPair {
  chainId: string;
  baseToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  volume?: { h24?: number };
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  txns?: { h24?: { buys?: number; sells?: number } };
  pairCreatedAt?: number;
  url?: string;
  info?: { socials?: { type?: string; platform?: string; url?: string; handle?: string }[] };
}

const DEX_CHAINS: Record<string, Chain> = { solana: 'solana', base: 'base', ethereum: 'ethereum' };

/** Extract "handle" from https://x.com/handle or https://twitter.com/handle. */
export function handleFromUrl(url: string | undefined): string | null {
  const m = url?.match(/(?:twitter\.com|x\.com)\/(?:#!\/)?@?([A-Za-z0-9_]{1,15})/i);
  return m ? m[1] : null;
}

export class DexScreenerProvider implements MetadataProvider {
  /** DexScreener allows ~300 req/min on this endpoint; stay far below. */
  private readonly limiter = new RateLimiter(400);

  async resolve(address: string, guessedChain: Chain): Promise<TokenMetadata | null> {
    const res = await fetchJson<{ pairs?: DexPair[] | null }>(`https://api.dexscreener.com/latest/dex/tokens/${address}`, {
      limiter: this.limiter,
      retries: 3,
    });

    const pairs = (res.pairs ?? []).filter(
      (p) => DEX_CHAINS[p.chainId] && p.baseToken.address.toLowerCase() === address.toLowerCase(),
    );
    if (!pairs.length) return null;

    // Prefer the guessed chain, then the most liquid pool.
    pairs.sort(
      (a, b) =>
        Number(DEX_CHAINS[b.chainId] === guessedChain) - Number(DEX_CHAINS[a.chainId] === guessedChain) ||
        (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0),
    );
    const best = pairs[0];
    const twitter = best.info?.socials?.find((s) => (s.type ?? s.platform) === 'twitter');

    return {
      chain: DEX_CHAINS[best.chainId],
      name: best.baseToken.name,
      symbol: best.baseToken.symbol,
      projectHandle: twitter?.handle ?? handleFromUrl(twitter?.url),
      priceUsd: best.priceUsd ? Number(best.priceUsd) : null,
      liquidityUsd: best.liquidity?.usd ?? null,
      market: {
        marketCapUsd: best.marketCap ?? null,
        fdvUsd: best.fdv ?? null,
        // Volume across every pool of this token, not just the main one.
        volume24hUsd: pairs.reduce((sum, p) => sum + (p.volume?.h24 ?? 0), 0) || null,
        priceChange: { m5: best.priceChange?.m5 ?? null, h1: best.priceChange?.h1 ?? null, h6: best.priceChange?.h6 ?? null, h24: best.priceChange?.h24 ?? null },
        buys24h: best.txns?.h24?.buys ?? null,
        sells24h: best.txns?.h24?.sells ?? null,
        pairCreatedAt: best.pairCreatedAt ? new Date(best.pairCreatedAt).toISOString() : null,
        pairUrl: best.url ?? null,
        updatedAt: new Date().toISOString(),
      },
    };
  }
}
