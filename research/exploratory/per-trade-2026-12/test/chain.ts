/**
 * EXPLORATORY per-trade test: Helius client, credit counter and trade decoding. Read-only.
 * - Key from HELIUS_API_KEY (.env, gitignored); never printed (every error is redacted).
 * - Credit counter: starts at 146,677 (Helius dashboard, 25 Dec). Append-only file credits.ndjson (one line per call)
 *   plus credits.lock (one run at a time), so runs cannot overwrite each other. Every call checks the 900,000 cap.
 * - At most 8 requests a second (plan limit 10).
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeTradeEvent, base58 } from '../../../../server/research/pumpTrades.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BASE_CREDITS = 146_677;
export const CAP = 900_000;
const LEDGER = path.join(HERE, 'credits.ndjson');
const LOCK = path.join(HERE, 'credits.lock');

const KEY = process.env.HELIUS_API_KEY ?? '';
const URL_ = `https://mainnet.helius-rpc.com/?api-key=${KEY}`;
export const redact = (s: unknown) => (KEY ? String(s).split(KEY).join('***') : String(s));

let used = 0; // credits recorded in the ledger (excluding the base)
let tag = 'run';
export function openLedger(runTag: string) {
  if (!KEY) throw new Error('HELIUS_API_KEY missing');
  if (existsSync(LOCK)) {
    const pid = Number(readFileSync(LOCK, 'utf8'));
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch {}
    if (alive) throw new Error(`another run holds the credit lock (pid ${pid})`);
  }
  writeFileSync(LOCK, String(process.pid));
  const clean = () => {
    try {
      if (readFileSync(LOCK, 'utf8') === String(process.pid)) unlinkSync(LOCK);
    } catch {}
  };
  process.on('exit', clean);
  process.on('SIGINT', () => (clean(), process.exit(130)));
  process.on('SIGTERM', () => (clean(), process.exit(143)));
  used = ledgerTotal();
  tag = runTag;
}
export function ledgerTotal(): number {
  if (!existsSync(LEDGER)) return 0;
  let s = 0;
  for (const l of readFileSync(LEDGER, 'utf8').split('\n')) if (l) s += JSON.parse(l).c;
  return s;
}
export const totalCredits = () => BASE_CREDITS + used;
export const creditsLeft = () => CAP - totalCredits();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nextAt = 0;
const GAP_MS = 125;
let calls = 0;
export const callCount = () => calls;

/** getTransactionsForAddress. Cost: 'full' = 10 per 100 transactions returned (min 10); 'signatures' = 10. */
export async function gtfa(address: string, opts: Record<string, unknown>): Promise<{ data: any[]; token: string | null }> {
  const sigOnly = opts.transactionDetails === 'signatures';
  if (totalCredits() + 10 > CAP) throw new Error(`credit cap reached (${totalCredits()})`);
  for (let i = 0; i < 8; i++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + GAP_MS;
    let res: Response;
    try {
      res = await fetch(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransactionsForAddress', params: [address, { encoding: 'json', maxSupportedTransactionVersion: 1, ...opts }] }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch (e) {
      if (i === 7) throw new Error(redact((e as Error).message));
      await sleep(1000 * (i + 1));
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * (i + 1));
      continue;
    }
    const j: any = await res.json().catch(() => null);
    if (j?.error) throw new Error(redact(`getTransactionsForAddress: ${JSON.stringify(j.error)}`));
    const data = j?.result?.data ?? [];
    const c = sigOnly ? 10 : Math.max(10, 10 * Math.ceil(data.length / 100));
    used += c;
    calls++;
    appendFileSync(LEDGER, JSON.stringify({ t: Date.now(), run: tag, c, n: data.length, sig: sigOnly ? 1 : 0 }) + '\n');
    return { data, token: j?.result?.paginationToken ?? null };
  }
  throw new Error('getTransactionsForAddress: retries exhausted');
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

/** One trade. bt = block time (s). price = executed SOL per token before fees. buy: 1 = buy, 0 = sell. */
export interface Trade {
  slot: number;
  ti: number;
  k: number;
  bt: number;
  buy: 0 | 1;
  sol: number;
  price: number;
  pool: 0 | 1;
  rSol?: number;
}
export interface Liq {
  bt: number;
  slot: number;
  kind: string;
}
export const tkey = (t: Trade) => t.slot * 1e7 + t.ti * 1e3 + t.k;

export function decodeTx(tx: any, mint: string, pool: string | null): { trades: Trade[]; liq: Liq[]; migrate: boolean } {
  const trades: Trade[] = [];
  const liq: Liq[] = [];
  const slot = tx.slot;
  const bt = tx.blockTime;
  const ti = tx.transactionIndex ?? 0;
  const logs: string[] = tx.meta?.logMessages ?? [];
  let k = 0;
  const seen = new Set<string>();
  const pushCurve = (ev: any) => {
    const id = `${ev.vSol}|${ev.vTok}|${ev.sol}`;
    if (seen.has(id) || !(ev.tokens > 0) || !(ev.sol > 0)) return;
    seen.add(id);
    trades.push({ slot, ti, k: k++, bt, buy: ev.isBuy ? 1 : 0, sol: ev.sol, price: ev.sol / ev.tokens, pool: 0, rSol: ev.rSol });
  };
  for (const l of logs) {
    if (!l.startsWith('Program data: ')) continue;
    const ev = decodeTradeEvent(l.slice(14));
    if (ev && ev.mint === mint) pushCurve(ev);
  }
  let migrate = false;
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
      if (prog === PUMP && /^Migrate/i.test(ins[1])) migrate = true;
      if (prog === PAMM && /^(CreatePool|Deposit|Withdraw)$/i.test(ins[1])) liq.push({ bt, slot, kind: ins[1].toLowerCase() });
    }
  }
  if (migrate) liq.push({ bt, slot, kind: 'migrate' });
  const keys: string[] = [...(tx.transaction?.message?.accountKeys ?? []), ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  for (const g of tx.meta?.innerInstructions ?? [])
    for (const ix of g.instructions) {
      const prog = keys[ix.programIdIndex];
      if (prog !== PAMM && prog !== PUMP) continue;
      const b = unb58(ix.data);
      if (b.length < 16 || !b.subarray(0, 8).equals(EV_TAG)) continue;
      if (prog === PUMP) {
        const ev = decodeTradeEvent(b.subarray(8).toString('base64'));
        if (ev && ev.mint === mint) pushCurve(ev);
        continue;
      }
      if (!pool || b.length < 16 + 14 * 8 + 32) continue;
      const d = b.subarray(8, 16);
      const isBuy = d.equals(BUY);
      if (!isBuy && !d.equals(SELL)) continue;
      if (base58(b.subarray(16 + 14 * 8, 16 + 14 * 8 + 32)) !== pool) continue;
      const u = (i: number) => Number(b.readBigUInt64LE(16 + 8 * i));
      const tok = u(1) / 1e6;
      // buy: field 13 = SOL into the pool's pricing (net of LP, protocol and creator fees); sell: field 7 = gross SOL out
      const sol = (isBuy ? u(13) : u(7)) / 1e9;
      if (!(tok > 0) || !(sol > 0)) continue;
      trades.push({ slot, ti, k: k++, bt, buy: isBuy ? 1 : 0, sol, price: sol / tok, pool: 1 });
    }
  return { trades, liq, migrate };
}

/** The PumpSwap pool created by a migrate transaction: the account holding the coin and WSOL after it. */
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
