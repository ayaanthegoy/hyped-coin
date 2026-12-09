/**
 * Price history for Telegram calls (Study II).
 *   1. classify(): on-chain owner of each posted address → token mint, pump.fun curve, DEX pool or unknown.
 *   2. tokenOf(): a pool or curve address → the token it trades (GeckoTerminal).
 *   3. candlesFor(): every pool of the token (curve + DEX pools), minute candles around the call,
 *      merged into one series so a coin that graduated mid-window keeps a continuous price.
 * GeckoTerminal's free API allows about 30 calls a minute; every response is cached on disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, HttpError, RateLimitedError, RateLimiter, sleep } from '../lib/http.js';
import type { Candle } from './grade.js';

const GT = 'https://api.geckoterminal.com/api/v2/networks/solana';
/** ~20 calls/min: under GeckoTerminal's public limit, which is stricter in practice than the documented 30. */
const gtLimiter = new RateLimiter(3_000);
const rpcLimiter = new RateLimiter(400);
const CACHE = path.resolve('data/telegram/cache');

const TOKEN_PROGRAMS = new Set(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']);
const PUMP_CURVE = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
export type AddressKind = 'mint' | 'curve' | 'pool' | 'unknown';

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const file = path.join(CACHE, `${key.replace(/[^\w.-]/g, '_')}.json`);
  if (fs.existsSync(file)) return Promise.resolve(JSON.parse(fs.readFileSync(file, 'utf8')) as T);
  return load().then((v) => {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(v));
    return v;
  });
}

/** GeckoTerminal GET with its own back-off: 60 s after a 429 (growing), 10 s after other failures; 404 is passed up. */
async function gt<T>(url: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchJson<T>(url, { limiter: gtLimiter, retries: 0, timeoutMs: 30_000 });
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) throw err;
      if (attempt >= 6) throw err;
      const wait = err instanceof RateLimitedError ? 60_000 * (attempt + 1) : 10_000 * (attempt + 1);
      gtLimiter.pauseUntil(Date.now() + wait);
      await sleep(wait);
    }
  }
}

/** Owner program of each address (≤100 per call): mint, curve, pool (any other program) or unknown (no account). */
export async function classify(addresses: string[], rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'): Promise<Map<string, AddressKind>> {
  const out = new Map<string, AddressKind>();
  for (let i = 0; i < addresses.length; i += 100) {
    const batch = addresses.slice(i, i + 100);
    for (let attempt = 0; ; attempt++) {
      await rpcLimiter.acquire();
      const res = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [batch, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] }),
        signal: AbortSignal.timeout(30_000),
      }).catch(() => null);
      // A 200 reply can still carry a JSON-RPC error (e.g. rate limit) and no result: that is a failure, not "no account".
      const body = res?.ok ? ((await res.json().catch(() => null)) as { result?: { value?: ({ owner: string } | null)[] }; error?: { message?: string } } | null) : null;
      const value = body?.result?.value;
      if (value && value.length === batch.length) {
        value.forEach((v, j) => out.set(batch[j], !v ? 'unknown' : TOKEN_PROGRAMS.has(v.owner) ? 'mint' : v.owner === PUMP_CURVE ? 'curve' : 'pool'));
        break;
      }
      if (attempt >= 8) throw new Error(`RPC getMultipleAccounts failed (${res?.status ?? 'network'} ${body?.error?.message ?? ''})`);
      rpcLimiter.pauseUntil(Date.now() + 10_000 * (attempt + 1));
    }
  }
  return out;
}

interface GtPool {
  id: string;
  attributes: { address: string; pool_created_at: string | null; reserve_in_usd: string | null };
  relationships: { dex: { data: { id: string } }; base_token: { data: { id: string } } };
}

/** The token a pool or curve trades (null when GeckoTerminal does not know the pool). */
export function tokenOf(pool: string): Promise<string | null> {
  return cached(`pool-${pool}`, async () => {
    try {
      const r = await gt<{ data: GtPool }>(`${GT}/pools/${pool}`);
      return r.data.relationships.base_token.data.id.replace(/^solana_/, '');
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) return null;
      throw err;
    }
  });
}

export interface PoolInfo {
  address: string;
  dex: string;
  createdAt: number | null;
  reserveUsd: number;
}

/** Every pool GeckoTerminal lists for a token (first page, top 20 by liquidity). */
export function poolsOf(mint: string): Promise<PoolInfo[]> {
  return cached(`pools-${mint}`, async () => {
    try {
      const r = await gt<{ data: GtPool[] }>(`${GT}/tokens/${mint}/pools?page=1`);
      return r.data
        .filter((p) => p.relationships.base_token.data.id === `solana_${mint}`)
        .map((p) => ({
          address: p.attributes.address,
          dex: p.relationships.dex.data.id,
          createdAt: p.attributes.pool_created_at ? Date.parse(p.attributes.pool_created_at) : null,
          reserveUsd: Number(p.attributes.reserve_in_usd) || 0,
        }));
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) return [];
      throw err;
    }
  });
}

/** Minute candles (USD, base token) for one pool covering [fromMs, toMs], paging backwards. */
async function poolCandles(pool: string, fromMs: number, toMs: number): Promise<Candle[]> {
  const toSec = Math.ceil(toMs / 60_000) * 60;
  return cached(`ohlcv-${pool}-${toSec}-${Math.floor(fromMs / 60_000)}`, async () => {
    const rows: Candle[] = [];
    let before = toSec;
    for (let page = 0; page < 4; page++) {
      let list: Candle[] = [];
      try {
        const r = await gt<{ data: { attributes: { ohlcv_list: Candle[] } } }>(
          `${GT}/pools/${pool}/ohlcv/minute?aggregate=1&before_timestamp=${before}&limit=1000&currency=usd&token=base`,
        );
        list = r.data.attributes.ohlcv_list ?? [];
      } catch (err) {
        if (err instanceof HttpError && err.status === 404) break;
        throw err;
      }
      rows.push(...list);
      const oldest = list.length ? Math.min(...list.map((c) => c[0])) : null;
      if (list.length < 1000 || oldest === null || oldest * 1000 <= fromMs) break;
      before = oldest;
    }
    return rows.filter((c) => c[0] * 1000 >= fromMs - 60_000 && c[0] * 1000 <= toMs).map((c) => [c[0], c[1], c[2], c[3], c[4]] as Candle);
  });
}

/** One series for the token: candles from all its pools; per minute, the pool with the most liquidity wins. */
export async function candlesFor(mint: string, fromMs: number, toMs: number, maxPools = 3): Promise<{ candles: Candle[]; pools: PoolInfo[] }> {
  const all = await poolsOf(mint);
  // pump.fun curve pool (pre-graduation) + the deepest DEX pools (post-graduation).
  const curve = all.filter((p) => p.dex === 'pump-fun').slice(0, 1);
  const dex = all.filter((p) => p.dex !== 'pump-fun').sort((a, b) => b.reserveUsd - a.reserveUsd).slice(0, maxPools - curve.length);
  const use = [...curve, ...dex].filter((p) => !p.createdAt || p.createdAt <= toMs);
  const byMinute = new Map<number, { c: Candle; rank: number }>();
  for (const [rank, p] of use.entries()) {
    for (const c of await poolCandles(p.address, fromMs, toMs)) {
      const prev = byMinute.get(c[0]);
      // DEX pools are listed after the curve; after graduation the curve has no trades, so the
      // deepest pool trading in that minute is the price (lower rank = preferred among DEX pools).
      if (!prev || (rank > 0 && (prev.rank === 0 || rank < prev.rank))) byMinute.set(c[0], { c, rank });
    }
  }
  return { candles: [...byMinute.values()].map((v) => v.c).sort((a, b) => a[0] - b[0]), pools: use };
}
