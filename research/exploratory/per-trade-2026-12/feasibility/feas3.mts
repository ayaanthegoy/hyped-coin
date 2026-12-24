/**
 * EXPLORATORY feasibility v2 (Study I coins only, free public RPC, read-only).
 * Per coin: (1) list every transaction signature in signal-2min..signal+24h (counts, failed, timing);
 * (2) at each minute snapshot, fetch the last successful transactions before it until one holds a trade of this coin,
 *     and compare that trade's reserve price (SOL per token x 1e9 tokens) with the snapshot's market cap;
 * (3) find graduation (last curve trade, first PumpSwap trade) by bisection over the ordered signature list;
 * (4) fetch one block of consecutive transactions after entry (signal+60s) to measure trade coverage.
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decodeTradeEvent, base58 } from '/mnt/c/Users/ayaan/hypedcoin-scanner/server/research/pumpTrades.ts';

const RPC = 'https://api.mainnet-beta.solana.com';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const PAMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const WSOL = 'So11111111111111111111111111111111111111112';
const EV_TAG = Buffer.from('e445a52e51cb9a1d', 'hex');
const disc = (n: string) => createHash('sha256').update(`event:${n}`).digest().subarray(0, 8);
const BUY = disc('BuyEvent');
const SELL = disc('SellEvent');
const BLOCK = Number(process.env.BLOCK ?? 150);

let requests = 0;
let limited = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nextAt = 0;
async function rpc(method: string, params: unknown[], minGapMs = 0): Promise<any> {
  for (let i = 0; i < 20; i++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + minGapMs;
    requests++;
    try {
      const res = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      const j: any = await res.json().catch(() => null);
      if (res.status === 429 || (j?.error && /many|rate/i.test(j.error.message))) {
        limited++;
        await sleep(2000 + 1000 * i);
        continue;
      }
      if (j?.error) throw new Error(`${method}: ${j.error.message}`);
      return j?.result;
    } catch (e: any) {
      if (/getTransaction: /.test(e.message)) throw e;
      if (i === 19) throw e;
      await sleep(1500);
    }
  }
}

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

interface T { venue: 'curve' | 'pool'; side: 'buy' | 'sell'; price: number; rSol?: number; poolCheck?: number }
function tradesOf(tx: any, mint: string): T[] {
  const out: T[] = [];
  const logs: string[] = tx.meta?.logMessages ?? [];
  for (const l of logs) {
    if (!l.startsWith('Program data: ')) continue;
    const ev = decodeTradeEvent(l.slice(14));
    if (ev && ev.mint === mint) out.push({ venue: 'curve', side: ev.isBuy ? 'buy' : 'sell', price: ev.vSol / ev.vTok, rSol: ev.rSol });
  }
  const keys: string[] = [...(tx.transaction?.message?.accountKeys ?? []), ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  const bal = (arr: any[], owner: string, m: string) => arr?.find((x: any) => x.owner === owner && x.mint === m)?.uiTokenAmount?.uiAmount ?? null;
  for (const g of tx.meta?.innerInstructions ?? [])
    for (const ix of g.instructions) {
      const prog = keys[ix.programIdIndex];
      if (prog !== PAMM && prog !== PUMP) continue;
      const b = unb58(ix.data);
      if (!b.subarray(0, 8).equals(EV_TAG)) continue;
      if (prog === PUMP) {
        if (out.some((x) => x.venue === 'curve')) continue; // already from logs
        const ev = decodeTradeEvent(b.subarray(8).toString('base64'));
        if (ev && ev.mint === mint) out.push({ venue: 'curve', side: ev.isBuy ? 'buy' : 'sell', price: ev.vSol / ev.vTok, rSol: ev.rSol });
        continue;
      }
      if (b.length < 16 + 14 * 8 + 32) continue;
      const d = b.subarray(8, 16);
      const side = d.equals(BUY) ? 'buy' : d.equals(SELL) ? 'sell' : null;
      if (!side) continue;
      const u = (k: number) => Number(b.readBigUInt64LE(16 + 8 * k));
      const pool = base58(b.subarray(16 + 14 * 8, 16 + 14 * 8 + 32));
      const preB = bal(tx.meta.preTokenBalances, pool, mint);
      if (preB === null) continue; // another coin's pool
      const preQ = bal(tx.meta.preTokenBalances, pool, WSOL);
      const evPreB = u(5) / 1e6;
      const evPreQ = u(6) / 1e9;
      const baseAmt = u(1) / 1e6;
      const quoteAmt = u(7) / 1e9;
      // price after the trade = the pool's own vault balances after the transaction (exact reserves)
      const postB = bal(tx.meta.postTokenBalances, pool, mint);
      const postQ = bal(tx.meta.postTokenBalances, pool, WSOL);
      void baseAmt;
      void quoteAmt;
      if (!postB || postQ === null) continue;
      out.push({ venue: 'pool', side, price: postQ / postB, poolCheck: preQ ? Math.abs(evPreQ / evPreB / (preQ / preB) - 1) : undefined });
    }
  return out;
}

const cache = new Map<string, any>();
async function getTx(sig: string) {
  if (cache.has(sig)) return cache.get(sig);
  let tx: any = null;
  try {
    tx = await rpc('getTransaction', [sig, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'finalized' }], 450);
  } catch (e: any) {
    tx = { error: e.message };
  }
  cache.set(sig, tx);
  return tx;
}


const allSignals = [...JSON.parse(readFileSync('sig14.json', 'utf8')).signals, ...JSON.parse(readFileSync('sig58.json', 'utf8')).signals].filter((s: any) => s.tier === 95);
const REF = { slot: 485382073, t: 1798111794 };
let rate = 2.5; // slots per second, refined as we go
async function anchorAt(t: number): Promise<{ sig: string; bt: number } | null> {
  let slot = Math.round(REF.slot - (REF.t - t) * rate);
  for (let k = 0; k < 14; k++) {
    let b: any = null;
    try {
      b = await rpc('getBlock', [slot, { transactionDetails: 'signatures', rewards: false, maxSupportedTransactionVersion: 1 }], 350);
    } catch {
      slot += 1;
      continue;
    }
    if (!b?.signatures?.length || !b.blockTime) {
      slot += 1;
      continue;
    }
    rate = (REF.slot - slot) / Math.max(1, REF.t - b.blockTime) || rate;
    const d = t - b.blockTime;
    if (d >= -3 && d <= 0) return { sig: b.signatures[0], bt: b.blockTime };
    slot += d > 0 ? Math.max(1, Math.round(d * 2.5)) : Math.min(-1, Math.round(d * 2.5));
  }
  return null;
}
async function sigsBefore(mint: string, anchor: string, limit = 1000) {
  return ((await rpc('getSignaturesForAddress', [mint, { limit, before: anchor }], 250)) ?? []) as any[];
}
const out: any[] = existsSync(process.argv[2]) ? JSON.parse(readFileSync(process.argv[2], 'utf8')).results : [];
for (const mint of process.argv.slice(3)) {
  if (out.some((r) => r.mint === mint)) continue;
  const s = allSignals.find((x: any) => x.mint === mint);
  const sig0 = Math.floor(s.t / 1000);
  const tA = Date.now();
  const rA = requests;
  // A. density: one page of up to 1000 signatures ending at each offset
  const OFFS = [60, 120, 300, 600, 1800, 3600, 7200, 14400, 28800, 57600, 86400];
  const dens: any[] = [];
  for (const o of OFFS) {
    const a = await anchorAt(sig0 + o);
    if (!a) continue;
    const page = await sigsBefore(mint, a.sig);
    if (!page.length) {
      dens.push({ o, perSec: 0, okShare: null, n: 0 });
      continue;
    }
    const span = Math.max(1, a.bt - page[page.length - 1].blockTime);
    dens.push({ o, perSec: page.length < 1000 ? null : page.length / span, n: page.length, oldest: page[page.length - 1].blockTime - sig0, okShare: page.filter((p) => !p.err).length / page.length });
  }
  process.stderr.write(`${mint.slice(0, 6)} density done req ${requests}\n`);
  // B. snapshot check by anchoring at each snapshot
  const snaps: any[] = [];
  for (const [t, mc] of s.path) {
    const a = await anchorAt(Math.floor(t / 1000));
    if (!a) {
      snaps.push({ t, mc, found: false, why: 'no anchor' });
      continue;
    }
    const page = await sigsBefore(mint, a.sig, 60);
    let got: any = null;
    for (const p of page) {
      if (p.err) continue;
      const tx = await getTx(p.signature);
      if (!tx || tx.error) continue;
      const ts = tradesOf(tx, mint);
      if (ts.length) {
        got = { t: ts[ts.length - 1], bt: p.blockTime };
        break;
      }
      if (t / 1000 - p.blockTime > 3600) break;
    }
    if (!got) snaps.push({ t, mc, found: false, why: 'no trade in last 60 txs' });
    else snaps.push({ t, mc, found: true, venue: got.t.venue, tradeMc: got.t.price * 1e9, diff: (got.t.price * 1e9) / mc - 1, ageSec: t / 1000 - got.bt, rSol: got.t.rSol });
  }
  process.stderr.write(`${mint.slice(0, 6)} snapshots done req ${requests}\n`);
  const found = snaps.filter((x) => x.found);
  const q = (a: number[], p: number) => (a.length ? a[Math.floor(p * (a.length - 1))] : null);
  const summ = (v: string) => {
    const a = found.filter((x) => x.venue === v).map((x) => Math.abs(x.diff)).sort((x, y) => x - y);
    return { n: a.length, median: q(a, 0.5), p90: q(a, 0.9), max: a.length ? a[a.length - 1] : null, within2pct: a.filter((x) => x < 0.02).length, within10pct: a.filter((x) => x < 0.1).length };
  };
  // estimated signatures in the window: piecewise density between offsets
  let est = 0;
  let prev = 0;
  for (const d of dens) {
    const width = d.o - prev;
    est += d.perSec === null ? Math.min(d.n, 1000) : d.perSec * width;
    prev = d.o;
  }
  const rec = {
    mint,
    signal: new Date(s.t).toISOString(),
    density: dens,
    estSigsInWindow: Math.round(est),
    snapshots: { rows: s.path.length, found: found.length, notFound: snaps.filter((x) => !x.found).length, curve: summ('curve'), pool: summ('pool'), list: snaps.map((x) => x.found ? [Math.round((x.t / 1000 - sig0) / 60), x.venue[0], +x.mc.toFixed(2), +x.tradeMc.toFixed(2), +(x.diff * 100).toFixed(2), Math.round(x.ageSec)] : [Math.round((x.t / 1000 - sig0) / 60), 'x', +x.mc.toFixed(2), x.why]) },
    requests: requests - rA,
    seconds: (Date.now() - tA) / 1000,
  };
  console.log(JSON.stringify({ ...rec, snapshots: { ...rec.snapshots, list: undefined } }));
  out.push(rec);
  writeFileSync(process.argv[2], JSON.stringify({ requests, limited, results: out }, null, 1));
}
console.error(`done: requests ${requests}, rate-limited ${limited}`);
