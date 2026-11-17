/**
 * Network fee snapshot for the header chip, from free public RPC endpoints,
 * cached for 30 s so page loads never hit the RPCs directly.
 *   Ethereum / Base  eth_gasPrice → gwei and the cost of a ~150k-gas swap
 *   Solana           getRecentPrioritizationFees on the pump.fun program: share of
 *                    recent blocks that needed a priority fee, and the typical fee then
 */
import type { GasInfo } from '../shared/types.js';
import { createLogger } from './lib/logger.js';

const log = createLogger('gas');

const RPC = {
  ethereum: 'https://ethereum-rpc.publicnode.com',
  base: 'https://mainnet.base.org',
  solana: 'https://api.mainnet-beta.solana.com',
};
const PUMPFUN_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const SWAP_GAS = 150_000;
const SOL_SWAP_CU = 200_000;
const CACHE_MS = 30_000;

async function rpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(8_000),
  });
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error || body.result === undefined) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return body.result;
}

const round = (n: number, sig = 3) => Number(n.toPrecision(sig));

async function evm(url: string): Promise<{ gwei: number; swapEth: number } | null> {
  try {
    const wei = Number(BigInt(await rpc<string>(url, 'eth_gasPrice')));
    return { gwei: round(wei / 1e9), swapEth: round((wei * SWAP_GAS) / 1e18, 2) };
  } catch (err) {
    log.warn(`gas price from ${new URL(url).host}: ${(err as Error).message}`);
    return null;
  }
}

async function solana(): Promise<{ busy: number; prioritySol: number } | null> {
  try {
    const fees = (await rpc<{ prioritizationFee: number }[]>(RPC.solana, 'getRecentPrioritizationFees', [[PUMPFUN_PROGRAM]])).map((f) => f.prioritizationFee);
    if (!fees.length) return null;
    const paid = fees.filter((f) => f > 0).sort((a, b) => a - b);
    const typical = paid.length ? paid[Math.floor(paid.length / 2)] : 0; // micro-lamports per compute unit
    return { busy: round(paid.length / fees.length, 2), prioritySol: round((typical * SOL_SWAP_CU) / 1e6 / 1e9, 2) };
  } catch (err) {
    log.warn(`solana priority fees: ${(err as Error).message}`);
    return null;
  }
}

let cache: { at: number; value: GasInfo } | null = null;
let inFlight: Promise<GasInfo> | null = null;

export async function getGas(): Promise<GasInfo> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  inFlight ??= (async () => {
    const [eth, base, sol] = await Promise.all([evm(RPC.ethereum), evm(RPC.base), solana()]);
    const value: GasInfo = {
      ethGwei: eth?.gwei ?? null,
      baseGwei: base?.gwei ?? null,
      ethSwapEth: eth?.swapEth ?? null,
      baseSwapEth: base?.swapEth ?? null,
      solBusyShare: sol?.busy ?? null,
      solPrioritySol: sol?.prioritySol ?? null,
      updatedAt: new Date().toISOString(),
    };
    cache = { at: Date.now(), value };
    return value;
  })().finally(() => (inFlight = null));
  return inFlight;
}
