/**
 * EXPLORATORY: Helius (free plan) client for on-chain pump.fun / PumpSwap trades. Read-only, local.
 * - Key from HELIUS_API_KEY (.env, gitignored). Never printed: every message that could contain the URL is redacted.
 * - At most 8 requests/second (plan limit 10). Running request and credit ledger in helius/ledger.json.
 * - Credit costs from Helius billing docs (docs/billing/credits, via search; the site itself is blocked from this
 *   machine): getTransactionsForAddress = 10 credits per 100 full transactions returned (min 10), standard RPC = 1.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeTradeEvent, base58 } from '../../../../server/research/pumpTrades.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KEY = process.env.HELIUS_API_KEY ?? '';
if (!KEY) throw new Error('HELIUS_API_KEY missing');
const URL_ = `https://mainnet.helius-rpc.com/?api-key=${KEY}`;
export const redact = (s: unknown) => String(s).split(KEY).join('***');

export const CREDITS: Record<string, number> = { getTransactionsForAddress: 10, getTransaction: 1, getSignaturesForAddress: 1, getBlock: 1 };
export const BUDGET = 900_000;
const LEDGER = path.join(HERE, 'ledger.json');
const ledger: { requests: Record<string, number>; credits: number; log: { at: string; what: string; credits: number }[] } = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : { requests: {}, credits: 0, log: [] };
export const credits = () => ledger.credits;
export function note(what: string, c: number) {
  ledger.log.push({ at: new Date().toISOString(), what, credits: c });
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 1));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nextAt = 0;
const GAP_MS = 125; // 8 requests a second
export async function rpc(method: string, params: unknown[]): Promise<any> {
  const cost = CREDITS[method] ?? 10;
  if (ledger.credits + cost > BUDGET) throw new Error(`credit budget reached (${ledger.credits})`);
  for (let i = 0; i < 8; i++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + GAP_MS;
    ledger.requests[method] = (ledger.requests[method] ?? 0) + 1;
    ledger.credits += cost; // failed responses are free per docs; counted anyway (over-count is safe)
    let res: Response;
    try {
      res = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(60_000) });
    } catch (e) {
      if (i === 7) throw new Error(redact((e as Error).message));
      await sleep(1000 * (i + 1));
      continue;
    }
    const j: any = await res.json().catch(() => null);
    if (res.status === 429) {
      await sleep(2000 * (i + 1));
      continue;
    }
    if (j?.error) throw new Error(redact(`${method}: ${JSON.stringify(j.error)}`));
    const n = j?.result?.data?.length ?? 0;
    if (method === 'getTransactionsForAddress' && n > 100) ledger.credits += 10 * Math.ceil(n / 100) - cost;
    if (ledger.requests[method] % 25 === 0) writeFileSync(LEDGER, JSON.stringify(ledger, null, 1));
    return j?.result;
  }
  throw new Error(`${method}: retries exhausted`);
}
export const saveLedger = () => writeFileSync(LEDGER, JSON.stringify(ledger, null, 1));

/** All successful transactions touching `address` with gte <= blockTime <= lte, oldest first. */
export async function txsFor(address: string, gte: number, lte: number, maxCalls = Infinity, limit = 100): Promise<{ txs: any[]; calls: number; complete: boolean }> {
  const txs: any[] = [];
  let token: string | undefined;
  let calls = 0;
  for (;;) {
    if (calls >= maxCalls) return { txs, calls, complete: false };
    const r = await rpc('getTransactionsForAddress', [address, { transactionDetails: 'full', sortOrder: 'asc', limit, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { gte, lte }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) }]);
    calls++;
    txs.push(...(r?.data ?? []));
    token = r?.paginationToken ?? undefined;
    if (!token || !r?.data?.length) return { txs, calls, complete: true };
  }
}

// ── decoding ────────────────────────────────────────────────────────────────
export const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
export const PAMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
export const WSOL = 'So11111111111111111111111111111111111111112';
const EV_TAG = Buffer.from('e445a52e51cb9a1d', 'hex');
const disc = (n: string) => createHash('sha256').update(`event:${n}`).digest().subarray(0, 8);
const BUY = disc('BuyEvent');
const SELL = disc('SellEvent');
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function unb58(s: string): Buffer {
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(B58.indexOf(c));
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 255n));
    n >>= 8n;
  }
  for (const c of s) {
    if (c !== '1') break;
    bytes.unshift(0);
  }
  return Buffer.from(bytes);
}

export interface Trade { slot: number; bt: number; ti: number; k: number; venue: 'curve' | 'pool'; side: 'buy' | 'sell'; sol: number; price: number; vaultPrice?: number; rSol?: number; pool?: string; sig: string }
export interface LiqEvent { slot: number; bt: number; kind: string; venue: 'curve' | 'pool'; sig: string; poolSolAfter?: number | null; poolTokAfter?: number | null }

/** Trades (buys/sells) of `mint` in one transaction, in order, plus liquidity events (migrate, create pool, deposit, withdraw). */
export function decode(tx: any, mint: string, onlyPool?: string): { trades: Trade[]; liq: LiqEvent[] } {
  const trades: Trade[] = [];
  const liq: LiqEvent[] = [];
  const slot = tx.slot;
  const bt = tx.blockTime;
  const ti = tx.transactionIndex ?? tx.indexWithinBlock ?? 0;
  const sig = tx.transaction?.signatures?.[0] ?? '';
  const logs: string[] = tx.meta?.logMessages ?? [];
  let k = 0;
  const curveFromLogs = new Set<string>();
  for (const l of logs) {
    if (!l.startsWith('Program data: ')) continue;
    const ev = decodeTradeEvent(l.slice(14));
    if (ev && ev.mint === mint) {
      trades.push({ slot, bt, ti, k: k++, venue: 'curve', side: ev.isBuy ? 'buy' : 'sell', sol: ev.sol, price: ev.vSol / ev.vTok, rSol: ev.rSol, sig });
      curveFromLogs.add(`${ev.vSol}|${ev.vTok}`);
    }
  }
  // instruction names per program, from logs (for liquidity events)
  const stack: string[] = [];
  for (const l of logs) {
    const inv = /^Program (\w+) invoke/.exec(l);
    if (inv) {
      stack.push(inv[1]);
      continue;
    }
    if (/^Program (\w+) (success|failed)/.test(l)) {
      stack.pop();
      continue;
    }
    const ins = /^Program log: Instruction: (\w+)/.exec(l);
    if (ins) {
      const prog = stack[stack.length - 1];
      if (prog === PUMP && /^Migrate/i.test(ins[1])) liq.push({ slot, bt, kind: 'migrate', venue: 'curve', sig });
      if (prog === PAMM && /^(CreatePool|Deposit|Withdraw)$/i.test(ins[1])) liq.push({ slot, bt, kind: ins[1].toLowerCase(), venue: 'pool', sig });
    }
  }
  const keys: string[] = [...(tx.transaction?.message?.accountKeys ?? []), ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  const bal = (arr: any[], owner: string, m: string) => arr?.find((x: any) => x.owner === owner && x.mint === m)?.uiTokenAmount?.uiAmount ?? null;
  for (const g of tx.meta?.innerInstructions ?? [])
    for (const ix of g.instructions) {
      const prog = keys[ix.programIdIndex];
      if (prog !== PAMM && prog !== PUMP) continue;
      const b = unb58(ix.data);
      if (b.length < 16 || !b.subarray(0, 8).equals(EV_TAG)) continue;
      if (prog === PUMP) {
        const ev = decodeTradeEvent(b.subarray(8).toString('base64'));
        if (ev && ev.mint === mint && !curveFromLogs.has(`${ev.vSol}|${ev.vTok}`)) trades.push({ slot, bt, ti, k: k++, venue: 'curve', side: ev.isBuy ? 'buy' : 'sell', sol: ev.sol, price: ev.vSol / ev.vTok, rSol: ev.rSol, sig });
        continue;
      }
      if (b.length < 16 + 14 * 8 + 32) continue;
      const d = b.subarray(8, 16);
      const side = d.equals(BUY) ? 'buy' : d.equals(SELL) ? 'sell' : null;
      if (!side) continue;
      const pool = base58(b.subarray(16 + 14 * 8, 16 + 14 * 8 + 32));
      if (onlyPool && pool !== onlyPool) continue;
      const postB = bal(tx.meta.postTokenBalances, pool, mint);
      const postQ = bal(tx.meta.postTokenBalances, pool, WSOL);
      if (!postB || postQ === null) continue; // another coin's pool, or not readable
      // Price = what the swap executed at, before fees: quote amount (field 7) / base amount (field 1).
      // NOT the vault ratio (postQ / postB): PumpSwap pays out on different terms from the vault balances (measured
      // 1.13-1.22x the vault ratio on live pools and 14-21x on drained ones; see README), so the vault ratio is kept
      // only for reference.
      const solAmt = Number(b.readBigUInt64LE(16 + 8 * 7)) / 1e9;
      const tokAmt = Number(b.readBigUInt64LE(16 + 8)) / 1e6;
      if (!(tokAmt > 0)) continue;
      trades.push({ slot, bt, ti, k: k++, venue: 'pool', side, sol: solAmt, price: solAmt / tokAmt, vaultPrice: postQ / postB, pool, sig });
    }
  if (liq.length) {
    for (const e of liq) {
      if (e.venue !== 'pool') continue;
      const owners = new Set((tx.meta?.postTokenBalances ?? []).filter((x: any) => x.mint === mint).map((x: any) => x.owner));
      for (const o of owners) {
        const q = bal(tx.meta.postTokenBalances, o as string, WSOL);
        if (q !== null) {
          e.poolSolAfter = q;
          e.poolTokAfter = bal(tx.meta.postTokenBalances, o as string, mint);
        }
      }
    }
  }
  return { trades, liq };
}

/** The PumpSwap pool created when the curve migrated: the account holding the coin and WSOL after the migrate tx. */
export function poolFromMigrate(tx: any, mint: string, curve: string): string | null {
  let best: { owner: string; sol: number } | null = null;
  const pb = tx.meta?.postTokenBalances ?? [];
  for (const b of pb) {
    if (b.mint !== WSOL || b.owner === curve) continue;
    const hasTok = pb.some((x: any) => x.owner === b.owner && x.mint === mint && (x.uiTokenAmount?.uiAmount ?? 0) > 1e7);
    const sol = b.uiTokenAmount?.uiAmount ?? 0;
    if (hasTok && sol > 1 && (!best || sol > best.sol)) best = { owner: b.owner, sol };
  }
  return best?.owner ?? null;
}
