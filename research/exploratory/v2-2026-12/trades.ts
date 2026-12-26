/**
 * Version 2, Part 2: trades with the trader's wallet (DEFINITIONS.md section 6).
 * Same decoding as per-trade-2026-12/test/chain.ts decodeTx (prices, order, 0.05 SOL rule unchanged), plus the wallet:
 *  - curve: the pump.fun TradeEvent's user;
 *  - pool: the PumpSwap Buy/SellEvent's user field (the 32 bytes after the pool), else the fee payer.
 */
import { decodeTradeEvent, base58 } from '../../../server/research/pumpTrades.js';
import { PUMP, PAMM } from '../per-trade-2026-12/test/chain.js';
import { createHash } from 'node:crypto';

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

/** [slot, ti, k, bt, buy (1/0), sol, price (SOL per token), pool (1/0), wallet] */
export type WT = [number, number, number, number, 0 | 1, number, number, 0 | 1, string];

export function decodeW(tx: any, mint: string, pool: string | null): { trades: WT[]; migrate: boolean } {
  const trades: WT[] = [];
  const slot = tx.slot;
  const bt = tx.blockTime;
  const ti = tx.transactionIndex ?? 0;
  const logs: string[] = tx.meta?.logMessages ?? [];
  const keys: string[] = [...(tx.transaction?.message?.accountKeys ?? []), ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  const payer = keys[0] ?? '';
  let k = 0;
  const seen = new Set<string>();
  const pushCurve = (ev: any) => {
    const id = `${ev.vSol}|${ev.vTok}|${ev.sol}`;
    if (seen.has(id) || !(ev.tokens > 0) || !(ev.sol > 0)) return;
    seen.add(id);
    trades.push([slot, ti, k++, bt, ev.isBuy ? 1 : 0, ev.sol, ev.sol / ev.tokens, 0, ev.user || payer]);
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
    if (ins && stack[stack.length - 1] === PUMP && /^Migrate/i.test(ins[1])) migrate = true;
  }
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
      const sol = (isBuy ? u(13) : u(7)) / 1e9;
      if (!(tok > 0) || !(sol > 0)) continue;
      const user = b.length >= 16 + 14 * 8 + 64 ? base58(b.subarray(16 + 14 * 8 + 32, 16 + 14 * 8 + 64)) : payer;
      trades.push([slot, ti, k++, bt, isBuy ? 1 : 0, sol, sol / tok, 1, user]);
    }
  return { trades, migrate };
}
export const wkey = (t: WT) => t[0] * 1e7 + t[1] * 1e3 + t[2];
