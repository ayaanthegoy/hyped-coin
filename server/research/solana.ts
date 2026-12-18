/**
 * Minimal clients for free public data used by the research recorder:
 *   - Solana JSON-RPC (bonding-curve accounts, recent transaction counts)
 *   - DexScreener batch token lookups (graduated coins, SOL price)
 *   - pump.fun coin metadata JSON (social links)
 */
import { fetchJson, RateLimiter } from '../lib/http.js';

/** pump.fun bonding curve: 8-byte discriminator then u64 reserves, supply, complete flag. */
export interface CurveState {
  virtualTokenReserves: number;
  virtualSolReserves: number;
  realTokenReserves: number;
  realSolReserves: number;
  tokenTotalSupply: number;
  complete: boolean;
}

/** Tokens sellable along the curve (6 decimals): pump.fun's standard curve. */
export const CURVE_TOKENS = 793_100_000_000_000;
const LAMPORTS = 1e9;

export function decodeCurve(base64: string): CurveState | null {
  const b = Buffer.from(base64, 'base64');
  if (b.length < 49) return null;
  const u64 = (o: number) => Number(b.readBigUInt64LE(o));
  return {
    virtualTokenReserves: u64(8),
    virtualSolReserves: u64(16),
    realTokenReserves: u64(24),
    realSolReserves: u64(32),
    tokenTotalSupply: u64(40),
    complete: b[48] === 1,
  };
}

/** Market cap in SOL implied by the curve's virtual reserves. */
export function curveMcapSol(c: CurveState): number | null {
  if (c.virtualTokenReserves <= 0) return null;
  return ((c.virtualSolReserves / LAMPORTS) * c.tokenTotalSupply) / c.virtualTokenReserves;
}

/**
 * Share of the curve's sellable tokens already bought. With the starting virtual reserves known
 * (from the creation event) this works for any curve settings, including "mayhem mode";
 * otherwise it falls back to pump.fun's standard 793.1M-token curve.
 */
export function curveProgressPct(c: CurveState, vTok0: number | null = null): number {
  if (c.complete) return 100;
  if (vTok0 && vTok0 > c.virtualTokenReserves) {
    const sold = vTok0 - c.virtualTokenReserves;
    const total = sold + c.realTokenReserves;
    return total > 0 ? Math.max(0, Math.min(100, (100 * sold) / total)) : 0;
  }
  return Math.max(0, Math.min(100, 100 - (c.realTokenReserves * 100) / CURVE_TOKENS));
}

export const realSol = (c: CurveState) => c.realSolReserves / LAMPORTS;

/** pump.fun's standard starting virtual SOL reserves (30 SOL). */
export const STANDARD_VSOL0 = 30 * LAMPORTS;

/** Virtual SOL reserves before any buy: buys add the same SOL to virtual and real reserves. */
export const initialVirtualSol = (c: CurveState) => c.virtualSolReserves - c.realSolReserves;

/**
 * Market cap (SOL) right after the creator's launch buy of `launchSol`, rebuilt from the curve's
 * current state. The curve is constant-product (virtual SOL × virtual tokens is fixed), so
 * mc = vSol² · supply / (k · 1e9) at any point, including launch. Works for custom curves whose
 * starting price differs from the standard one, where the launch feed's own figure is wrong.
 */
export function launchMcapSol(c: CurveState, launchSol: number): number | null {
  const k = c.virtualSolReserves * c.virtualTokenReserves;
  if (!(k > 0)) return null;
  const vSol = initialVirtualSol(c) + launchSol * LAMPORTS;
  return (vSol * vSol * c.tokenTotalSupply) / (k * LAMPORTS);
}

/** True when the curve did not start at pump.fun's standard price (more than 1% off). */
export const isCustomCurve = (c: CurveState) => Math.abs(initialVirtualSol(c) / STANDARD_VSOL0 - 1) > 0.01;

/**
 * A healthy reply takes about a second. When the public endpoint degrades, calls hang until the timeout, and the
 * activity queue is processed one call at a time, so a short timeout keeps a bad spell from stalling every lookup.
 */
const SIG_TIMEOUT_MS = 6_000;

export class SolanaRpc {
  /** The public endpoint allows roughly 40 calls / 10 s per method; stay well under it. */
  private readonly accountsLimiter = new RateLimiter(350);
  private readonly sigLimiter = new RateLimiter(450);

  constructor(private readonly url: string) {}

  private async call<T>(method: string, params: unknown[], limiter: RateLimiter, timeoutMs = 20_000): Promise<T> {
    await limiter.acquire();
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 429) {
      limiter.pauseUntil(Date.now() + 10_000);
      throw new Error(`RPC rate limited (${method})`);
    }
    if (!res.ok) throw new Error(`RPC HTTP ${res.status} (${method})`);
    const body = (await res.json()) as { result?: T; error?: { message: string } };
    if (body.error) throw new Error(`RPC ${method}: ${body.error.message}`);
    return body.result as T;
  }

  /** Up to 100 accounts per call. Missing accounts come back as null. */
  async curves(keys: string[]): Promise<(CurveState | null)[]> {
    const r = await this.call<{ value: ({ data: [string, string] } | null)[] }>(
      'getMultipleAccounts',
      [keys, { encoding: 'base64', commitment: 'confirmed' }],
      this.accountsLimiter,
    );
    return r.value.map((v) => (v ? decodeCurve(v.data[0]) : null));
  }

  /**
   * Transactions on an account within the last `windowSec`. One call returns at most 1,000; when all
   * 1,000 fall inside the window the true count is higher, so the result is flagged as capped.
   */
  async recentTxCount(account: string, windowSec: number): Promise<{ count: number; capped: boolean }> {
    const sigs = await this.call<{ blockTime: number | null }[]>('getSignaturesForAddress', [account, { limit: 1000 }], this.sigLimiter, SIG_TIMEOUT_MS);
    const cutoff = Date.now() / 1000 - windowSec;
    const count = sigs.filter((s) => (s.blockTime ?? 0) >= cutoff).length;
    return { count, capped: sigs.length >= 1000 && count >= 1000 };
  }
}

interface DexPair {
  chainId: string;
  baseToken: { address: string };
  priceUsd?: string;
  marketCap?: number;
  fdv?: number;
  liquidity?: { usd?: number };
  url?: string;
}

export interface DexQuote {
  priceUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null;
  pairUrl: string | null;
}

const dexLimiter = new RateLimiter(400);

/** Best (most liquid) pair per token, up to 30 addresses per call. */
export async function dexQuotes(chainId: string, addresses: string[]): Promise<Map<string, DexQuote>> {
  const out = new Map<string, DexQuote>();
  if (!addresses.length) return out;
  const pairs = await fetchJson<DexPair[]>(`https://api.dexscreener.com/tokens/v1/${chainId}/${addresses.join(',')}`, { limiter: dexLimiter, retries: 2 });
  const want = new Set(addresses.map((a) => a.toLowerCase()));
  const best = new Map<string, DexPair>();
  for (const p of pairs ?? []) {
    const key = p.baseToken?.address?.toLowerCase();
    if (!key || !want.has(key)) continue;
    const cur = best.get(key);
    if (!cur || (p.liquidity?.usd ?? 0) > (cur.liquidity?.usd ?? 0)) best.set(key, p);
  }
  for (const a of addresses) {
    const p = best.get(a.toLowerCase());
    if (!p) continue;
    out.set(a, {
      priceUsd: p.priceUsd ? Number(p.priceUsd) : null,
      marketCapUsd: p.marketCap ?? p.fdv ?? null,
      liquidityUsd: p.liquidity?.usd ?? null,
      pairUrl: p.url ?? null,
    });
  }
  return out;
}

const WSOL = 'So11111111111111111111111111111111111111112';

export async function solUsd(): Promise<number | null> {
  const q = await dexQuotes('solana', [WSOL]);
  return q.get(WSOL)?.priceUsd ?? null;
}

export interface CoinMetadata {
  website: string | null;
  telegram: string | null;
  twitter: string | null;
  /** Display only (dashboard). */
  image?: string | null;
  description?: string | null;
}

const metaLimiter = new RateLimiter(300);

/** Social links from the coin's metadata JSON (usually on IPFS). */
/** ipfs.io and dweb.link no longer serve plain HTTP requests (429), so try a public gateway that does first. */
const IPFS_GATEWAYS = ['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/'];

export async function coinMetadata(uri: string): Promise<CoinMetadata> {
  const cid = uri.match(/\/ipfs\/([^/?#]+)/)?.[1];
  const urls = cid ? IPFS_GATEWAYS.map((g) => g + cid) : [uri];
  let m: Record<string, unknown> | null = null;
  let lastErr: unknown = null;
  for (const u of urls) {
    try {
      m = await fetchJson<Record<string, unknown>>(u, { limiter: metaLimiter, retries: 0, timeoutMs: 12_000 });
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!m) throw lastErr;
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const img = s(m.image);
  const imgCid = img?.match(/\/ipfs\/([^/?#]+)/)?.[1];
  return {
    website: s(m.website),
    telegram: s(m.telegram),
    twitter: s(m.twitter),
    image: imgCid ? IPFS_GATEWAYS[0] + imgCid : img,
    description: s(m.description)?.slice(0, 500) ?? null,
  };
}
