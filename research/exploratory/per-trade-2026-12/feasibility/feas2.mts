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

const sigFile = (m: string) => `sigs-${m.slice(0, 8)}.json`;
const allSignals = [...JSON.parse(readFileSync('sig14.json', 'utf8')).signals, ...JSON.parse(readFileSync('sig58.json', 'utf8')).signals].filter((s: any) => s.tier === 95);
const outFile = process.argv[2];
const results: any[] = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')).results : [];
for (const mint of process.argv.slice(3)) {
  if (results.some((r) => r.mint === mint)) continue;
  const s = allSignals.find((x: any) => x.mint === mint);
  const sig0 = Math.floor(s.t / 1000);
  const from = sig0 - 120;
  const to = sig0 + 86400 + 60;
  const tA = Date.now();
  const rA = requests;
  // (1) signatures
  let list: [string, number, number, number, number][] = []; // sig, slot, txIndex, blockTime, failed
  if (existsSync(sigFile(mint))) list = JSON.parse(readFileSync(sigFile(mint), 'utf8'));
  else {
    let before: string | undefined;
    for (;;) {
      const page: any[] = await rpc('getSignaturesForAddress', [mint, { limit: 1000, ...(before ? { before } : {}) }], 150);
      if (!page?.length) break;
      for (const p of page) if (p.blockTime >= from && p.blockTime <= to) list.push([p.signature, p.slot, p.transactionIndex ?? 0, p.blockTime, p.err ? 1 : 0]);
      before = page[page.length - 1].signature;
      if (page[page.length - 1].blockTime < from) break;
    }
    list.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    writeFileSync(sigFile(mint), JSON.stringify(list));
  }
  const sigSeconds = (Date.now() - tA) / 1000;
  const sigRequests = requests - rA;
  const ok = list.filter((x) => !x[4]);
  const bucket = (a: number, b: number) => list.filter((x) => x[3] - sig0 >= a && x[3] - sig0 < b).length;
  const okBucket = (a: number, b: number) => ok.filter((x) => x[3] - sig0 >= a && x[3] - sig0 < b).length;
  // helper: last trade at or before index i (walk back)
  let walks = 0;
  async function tradeAtOrBefore(i: number, maxBack = 12): Promise<{ idx: number; t: T } | null> {
    for (let j = i; j >= Math.max(0, i - maxBack); j--) {
      walks++;
      const tx = await getTx(ok[j][0]);
      if (!tx || tx.error) continue;
      const ts = tradesOf(tx, mint);
      if (ts.length) return { idx: j, t: ts[ts.length - 1] };
    }
    return null;
  }
  const idxBefore = (sec: number) => {
    let lo = 0,
      hi = ok.length - 1,
      ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ok[mid][3] < sec) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  };
  // (2) snapshot check
  const snaps: any[] = [];
  for (const [t, mc] of s.path) {
    const i = idxBefore(t / 1000);
    if (i < 0) continue;
    const r = await tradeAtOrBefore(i);
    if (!r) {
      snaps.push({ t, mc, found: false });
      continue;
    }
    snaps.push({ t, mc, found: true, venue: r.t.venue, tradeMc: r.t.price * 1e9, diff: (r.t.price * 1e9) / mc - 1, ageSec: t / 1000 - ok[r.idx][3], poolCheck: r.t.poolCheck });
  }
  process.stderr.write(`${mint.slice(0, 6)} snapshots done, req ${requests}, limited ${limited}\n`);
  // (3) graduation by bisection between the last curve snapshot and the first pool snapshot
  let grad: any = null;
  const firstPoolSnap = snaps.findIndex((x) => x.found && x.venue === 'pool');
  if (firstPoolSnap > 0) {
    const lastCurve = [...snaps.slice(0, firstPoolSnap)].reverse().find((x) => x.found && x.venue === 'curve');
    let lo = lastCurve ? idxBefore(lastCurve.t / 1000) : 0;
    let hi = idxBefore(snaps[firstPoolSnap].t / 1000);
    const venueAt = async (i: number) => {
      for (let j = i; j <= Math.min(ok.length - 1, i + 12); j++) {
        const tx = await getTx(ok[j][0]);
        if (!tx || tx.error) continue;
        const ts = tradesOf(tx, mint);
        if (ts.length) return { j, ts };
      }
      return null;
    };
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      const v = await venueAt(mid);
      if (!v || v.j >= hi) {
        hi = mid;
        continue;
      }
      if (v.ts.some((x) => x.venue === 'pool')) hi = v.j;
      else lo = v.j;
    }
    const a = await tradeAtOrBefore(lo);
    const b = await venueAt(hi);
    const pb = b?.ts.find((x) => x.venue === 'pool');
    if (a && pb) grad = { lastCurveRSol: a.t.rSol, lastCurveMc: a.t.price * 1e9, firstPoolMc: pb.price * 1e9, ratio: pb.price / a.t.price, gapSec: ok[b!.j][3] - ok[a.idx][3], at: new Date(ok[b!.j][3] * 1000).toISOString() };
  }
  // (4) consecutive block after entry
  const start = ok.findIndex((x) => x[3] >= sig0 + 60);
  let blockTx = 0,
    withTrade = 0,
    multi = 0,
    trades = 0,
    errs = 0;
  const errMsgs = new Set<string>();
  for (let j = start; j >= 0 && j < Math.min(ok.length, start + BLOCK); j++) {
    const tx = await getTx(ok[j][0]);
    blockTx++;
    if (!tx || tx.error) {
      errs++;
      errMsgs.add(String(tx?.error ?? 'null').slice(0, 90));
      continue;
    }
    const ts = tradesOf(tx, mint);
    if (ts.length) withTrade++;
    if (ts.length > 1) multi++;
    trades += ts.length;
  }
  const found = snaps.filter((x) => x.found);
  const absd = (v: string) => found.filter((x) => x.venue === v).map((x) => Math.abs(x.diff)).sort((a, b) => a - b);
  const q = (a: number[], p: number) => (a.length ? a[Math.floor(p * (a.length - 1))] : null);
  const summ = (v: string) => {
    const a = absd(v);
    return { n: a.length, median: q(a, 0.5), p90: q(a, 0.9), max: a.length ? a[a.length - 1] : null, within2pct: a.filter((x) => x < 0.02).length, within10pct: a.filter((x) => x < 0.1).length };
  };
  const pc = found.map((x) => x.poolCheck).filter((x) => x !== undefined) as number[];
  const rec = {
    mint,
    signal: new Date(s.t).toISOString(),
    sigs: { total: list.length, failed: list.filter((x) => x[4]).length, ok: ok.length, requests: sigRequests, seconds: sigSeconds },
    timing: { all: { pre2min: bucket(-120, 0), m0_5: bucket(0, 300), m5_60: bucket(300, 3600), h1_6: bucket(3600, 21600), h6_24: bucket(21600, 86461) }, ok: { pre2min: okBucket(-120, 0), m0_5: okBucket(0, 300), m5_60: okBucket(300, 3600), h1_6: okBucket(3600, 21600), h6_24: okBucket(21600, 86461) } },
    snapshots: { rows: s.path.length, checked: snaps.length, found: found.length, curve: summ('curve'), pool: summ('pool'), poolEventVsBalances: pc.length ? { n: pc.length, max: Math.max(...pc) } : null, worst: [...found].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 3).map((x) => ({ t: new Date(x.t).toISOString(), venue: x.venue, snapMc: x.mc, tradeMc: x.tradeMc, diff: x.diff, ageSec: x.ageSec })) },
    graduation: grad,
    block: { fetched: blockTx, withTrade, multiTradeTx: multi, trades, errors: errs, errorKinds: [...errMsgs] },
    txRequestsTotal: requests - rA - sigRequests,
    walks,
    seconds: (Date.now() - tA) / 1000,
  };
  console.log(JSON.stringify(rec));
  results.push(rec);
  writeFileSync(outFile, JSON.stringify({ requests, limited, results }, null, 1));
}
console.error(`done: requests ${requests}, rate-limited ${limited}`);
