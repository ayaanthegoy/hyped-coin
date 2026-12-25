/**
 * EXPLORATORY crash-wallet analysis: fetches (rules: RULES.md). Read-only; Study I tier-95 coins only.
 *   --count     signatures-only count of mint transactions from creation to the signal; writes estimate.json
 *   --pre       every mint transaction from creation to the signal (full), per coin
 *   --crash     days 1-4: the crash transaction (who sold)
 *   --accounts  token-account histories: top-5 holders at the signal, and crash sellers
 * Credits: same append-only ledger as the per-trade test; this analysis stops itself at 150,000.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openLedger, gtfa, totalCredits, PUMP } from '../per-trade-2026-12/test/chain.js';
import { decodeTradeEvent } from '../../../server/research/pumpTrades.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = '/mnt/c/Users/ayaan/hypedcoin-scanner/data';
export const PT_CACHE = path.join(ROOT, 'analysis/per-trade-cache');
export const CACHE = path.join(ROOT, 'analysis/crash-wallets-cache');
const REC = path.join(ROOT, 'research-server');
const PT = path.join(HERE, '../per-trade-2026-12/test');
export const START_TOTAL = 413_047; // ledger total (incl. the 146,677 base) when this analysis began
export const BUDGET = 150_000;
const PRE_CAP = 10_000;
const ACC_CAP = 2_000;

export interface Coin {
  mint: string;
  day: number;
  half: '1-4' | '5-8';
  S: number;
  created: number;
  curve: string;
  pool: string | null;
  creator: string | null;
}

export async function loadCoins(): Promise<Coin[]> {
  const out: Coin[] = [];
  const created = new Map<string, number>();
  for (const f of ['signals-days1-4.json', 'signals-days5-8.json'])
    for (const s of JSON.parse(readFileSync(path.join(HERE, '../rule-sets-2026-12', f), 'utf8')).signals) if (s.tier === 95) created.set(s.mint, s.created / 1000);
  for (const [tag, half] of [['days1-4', '1-4'], ['days5-8', '5-8']] as const)
    for (const c of JSON.parse(readFileSync(path.join(PT, `run-${tag}.json`), 'utf8')).coins) {
      const o = JSON.parse(readFileSync(path.join(PT_CACHE, `${c.mint}.json`), 'utf8'));
      out.push({ mint: c.mint, day: c.day, half, S: o.S, created: created.get(c.mint)!, curve: o.curve, pool: o.pool, creator: null });
    }
  // creator from the recorder's create rows (Study I files only: 8-17 Dec)
  const by = new Map(out.map((c) => [c.mint, c]));
  for (let d = 8; d <= 17; d++) {
    const f = path.join(REC, `pumpfun-2026-12-${String(d).padStart(2, '0')}.ndjson`);
    if (!existsSync(f)) continue;
    for await (const line of createInterface({ input: createReadStream(f) })) {
      if (!line.includes('"ev":"create"')) continue;
      const m = /"mint":"(\w+)"/.exec(line)?.[1];
      const c = m ? by.get(m) : undefined;
      if (c) c.creator = /"creator":"(\w+)"/.exec(line)?.[1] ?? null;
    }
  }
  return out;
}

function guard() {
  if (totalCredits() - START_TOTAL + 10 > BUDGET) throw new Error(`crash-wallet budget of ${BUDGET} reached (used ${totalCredits() - START_TOTAL}); stopping to ask`);
}
async function call(addr: string, opts: Record<string, unknown>) {
  guard();
  return gtfa(addr, opts);
}

/** Compact one transaction: token-balance changes for this mint, plus curve trade events. */
export function compact(tx: any, mint: string) {
  const keys: string[] = [...(tx.transaction?.message?.accountKeys ?? []), ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  const pre = new Map<number, any>();
  for (const b of tx.meta?.preTokenBalances ?? []) if (b.mint === mint) pre.set(b.accountIndex, b);
  const ch: [string, string, number, number][] = []; // owner, token account, before, after (raw units)
  const seen = new Set<number>();
  for (const b of tx.meta?.postTokenBalances ?? []) {
    if (b.mint !== mint) continue;
    seen.add(b.accountIndex);
    const p = pre.get(b.accountIndex);
    const a = Number(p?.uiTokenAmount?.amount ?? 0);
    const z = Number(b.uiTokenAmount?.amount ?? 0);
    if (a !== z || !p) ch.push([b.owner ?? p?.owner ?? '?', keys[b.accountIndex], a, z]);
  }
  for (const [i, p] of pre) if (!seen.has(i)) ch.push([p.owner ?? '?', keys[i], Number(p.uiTokenAmount?.amount ?? 0), 0]); // closed account
  const ev: [string, number, number, number][] = []; // user, tokens (raw), SOL, buy=1
  const logs: string[] = tx.meta?.logMessages ?? [];
  const ids = new Set<string>();
  for (const l of logs) {
    if (!l.startsWith('Program data: ')) continue;
    const e = decodeTradeEvent(l.slice(14));
    if (e && e.mint === mint && !ids.has(`${e.vSol}|${e.vTok}`)) ids.add(`${e.vSol}|${e.vTok}`), ev.push([e.user, Math.round(e.tokens * 1e6), e.sol, e.isBuy ? 1 : 0]);
  }
  let create = false;
  const stack: string[] = [];
  for (const l of logs) {
    const inv = /^Program (\w+) invoke/.exec(l);
    if (inv) stack.push(inv[1]);
    else if (/^Program (\w+) (success|failed)/.test(l)) stack.pop();
    else if (stack[stack.length - 1] === PUMP && /^Program log: Instruction: Create(V2)?$/.test(l)) create = true;
  }
  return { slot: tx.slot, ti: tx.transactionIndex ?? 0, bt: tx.blockTime, sig: tx.transaction?.signatures?.[0], signer: keys[0], create, ch, ev };
}
export type CTx = ReturnType<typeof compact>;

async function pageAll(addr: string, a: number, b: number, cap: number, details: 'full' | 'signatures') {
  const out: any[] = [];
  let token: string | null = null;
  do {
    const r = await call(addr, { transactionDetails: details, sortOrder: 'asc', limit: Math.min(1000, cap - out.length), filters: { blockTime: { gte: Math.floor(a), lte: Math.floor(b) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
    out.push(...r.data);
    token = r.data.length ? r.token : null;
  } while (token && out.length < cap);
  return { txs: out, capped: !!token && out.length >= cap };
}

async function main() {
  const mode = process.argv[2];
  mkdirSync(CACHE, { recursive: true });
  const coins = await loadCoins();
  const missing = coins.filter((c) => !c.creator || !c.created);
  if (missing.length) throw new Error(`no creator/creation for ${missing.map((c) => c.mint.slice(0, 6)).join(',')}`);
  openLedger(`crash-${mode.replace('--', '')}`);
  const t0 = totalCredits();

  if (mode === '--count') {
    const counts: Record<string, number> = existsSync(path.join(CACHE, 'counts.json')) ? JSON.parse(readFileSync(path.join(CACHE, 'counts.json'), 'utf8')) : {};
    for (const c of coins) {
      if (counts[c.mint] !== undefined) continue;
      const r = await pageAll(c.mint, c.created - 120, c.S, PRE_CAP, 'signatures');
      counts[c.mint] = r.capped ? PRE_CAP : r.txs.length;
      writeFileSync(path.join(CACHE, 'counts.json'), JSON.stringify(counts));
    }
    const cost = (n: number) => 100 * Math.floor(n / 1000) + (n % 1000 ? Math.max(10, 10 * Math.ceil((n % 1000) / 100)) : n ? 0 : 10);
    const pre = coins.reduce((s, c) => s + cost(counts[c.mint]), 0);
    const crashCoins = 75; // days 1-4 coins with a one-transaction drop (69 among big losers) plus margin
    const crash = crashCoins * 20;
    const accounts = (coins.length * 5 + crashCoins) * 20; // assume ~1-2 calls per token account
    const est = { counts: coins.length, preTxs: Object.values(counts).reduce((a, b) => a + b, 0), capped: Object.values(counts).filter((n) => n >= PRE_CAP).length, credits: { countPass: totalCredits() - t0, pre, crash, accounts }, totalWith5pct: Math.round((pre + crash + accounts) * 1.05), budgetLeft: BUDGET - (totalCredits() - START_TOTAL) };
    writeFileSync(path.join(HERE, 'estimate.json'), JSON.stringify(est, null, 1));
    console.log(JSON.stringify(est, null, 1));
    return;
  }

  if (mode === '--pre') {
    for (const c of coins) {
      const f = path.join(CACHE, `${c.mint}.pre.json`);
      if (existsSync(f)) continue;
      const r = await pageAll(c.mint, c.created - 120, c.S, PRE_CAP, 'full');
      const txs = r.txs.map((tx) => compact(tx, c.mint)).filter((t) => t.ch.length || t.ev.length || t.create);
      writeFileSync(f, JSON.stringify({ ...c, capped: r.capped, fetched: r.txs.length, txs }));
      console.log(`${c.half} ${c.mint.slice(0, 6)} txs=${r.txs.length}${r.capped ? ' CAPPED' : ''} used=${totalCredits() - START_TOTAL}`);
    }
    return;
  }
  if (mode === '--crash') {
    for (const c of coins.filter((x) => x.half === '1-4')) {
      const f = path.join(CACHE, `${c.mint}.crash.json`);
      if (existsSync(f)) continue;
      const x = findCrash(c.mint);
      if (!x) {
        writeFileSync(f, JSON.stringify({ mint: c.mint, crash: null }));
        continue;
      }
      const addr = x.pool ? c.pool! : c.curve;
      const r = await pageAll(addr, x.bt, x.bt, 3000, 'full');
      const tx = r.txs.find((t) => t.slot === x.slot && (t.transactionIndex ?? 0) === x.ti);
      if (!tx) throw new Error(`crash tx not found for ${c.mint} (slot ${x.slot}, index ${x.ti}, ${r.txs.length} txs in that second)`);
      writeFileSync(f, JSON.stringify({ mint: c.mint, crash: { ...x, tx: compact(tx, c.mint) } }));
      console.log(`crash ${c.mint.slice(0, 6)} drop=${x.drop.toFixed(2)}x entry used=${totalCredits() - START_TOTAL}`);
    }
    return;
  }

  if (mode === '--accounts') {
    const want = new Map<string, { mint: string; to: number; created: number }>(); // token account -> fetch window
    for (const c of coins) {
      const pre = JSON.parse(readFileSync(path.join(CACHE, `${c.mint}.pre.json`), 'utf8'));
      const { owners } = balancesAt(pre.txs, c.S, [c.curve, c.pool]);
      for (const [, o] of [...owners].sort((a, b) => b[1].bal - a[1].bal).slice(0, 5)) for (const acc of o.accounts) want.set(acc, { mint: c.mint, to: c.S, created: c.created });
      const cf = path.join(CACHE, `${c.mint}.crash.json`);
      if (c.half !== '1-4' || !existsSync(cf)) continue;
      const cr = JSON.parse(readFileSync(cf, 'utf8')).crash;
      if (!cr) continue;
      const seller = sellerOf(cr.tx, [c.curve, c.pool]);
      for (const ch of cr.tx.ch) if (ch[0] === seller) want.set(ch[1], { mint: c.mint, to: Math.max(cr.bt, want.get(ch[1])?.to ?? 0), created: c.created });
    }
    mkdirSync(path.join(CACHE, 'acc'), { recursive: true });
    let i = 0;
    for (const [acc, w] of want) {
      const f = path.join(CACHE, 'acc', `${acc}.json`);
      i++;
      if (existsSync(f) && JSON.parse(readFileSync(f, 'utf8')).to >= w.to) continue;
      const r = await pageAll(acc, w.created - 120, w.to, ACC_CAP, 'full');
      writeFileSync(f, JSON.stringify({ account: acc, mint: w.mint, to: w.to, capped: r.capped, fetched: r.txs.length, txs: r.txs.map((t) => compact(t, w.mint)) }));
      if (i % 50 === 0) console.log(`accounts ${i}/${want.size} used=${totalCredits() - START_TOTAL}`);
    }
    console.log(`accounts done ${want.size} used=${totalCredits() - START_TOTAL}`);
    return;
  }
  throw new Error(`unknown mode ${mode}`);
}

/** Balances per token account and per owner after the last transaction at or before t. */
export function balancesAt(txs: CTx[], t: number, exclude: (string | null)[]) {
  const acc = new Map<string, { owner: string; bal: number }>();
  for (const x of txs) {
    if (x.bt > t) break;
    for (const [owner, a, , post] of x.ch) acc.set(a, { owner, bal: post });
  }
  const owners = new Map<string, { bal: number; accounts: string[] }>();
  for (const [a, v] of acc) {
    if (exclude.includes(v.owner)) continue;
    const o = owners.get(v.owner) ?? { bal: 0, accounts: [] };
    o.bal += v.bal;
    o.accounts.push(a);
    owners.set(v.owner, o);
  }
  return { acc, owners };
}

/** The owner whose balance fell the most in the transaction (curve and pool excluded). */
export function sellerOf(tx: CTx, exclude: (string | null)[]) {
  const d = new Map<string, number>();
  for (const [owner, , pre, post] of tx.ch) if (!exclude.includes(owner)) d.set(owner, (d.get(owner) ?? 0) + post - pre);
  let best: string | null = null;
  for (const [o, v] of d) if (v < 0 && (best === null || v < d.get(best)!)) best = o;
  return best;
}

/** The crash transaction as defined in the per-trade report (first one after the entry), or null. */
export function findCrash(mint: string) {
  const o = JSON.parse(readFileSync(path.join(PT_CACHE, `${mint}.json`), 'utf8'));
  const e = o.crash?.entry;
  if (!e) return null;
  const tr: number[][] = JSON.parse(readFileSync(path.join(PT_CACHE, `${mint}.trades.json`), 'utf8'));
  const cov: [number, number][] = o.coverage;
  const inCov = (a: number, b: number) => cov.some(([x, y]) => x <= a && y >= b);
  const txs: number[][][] = [];
  for (const t of tr.filter((t) => t[3] >= o.crash.entryT)) {
    const last = txs[txs.length - 1];
    if (last && last[0][0] === t[0] && last[0][1] === t[1]) last.push(t);
    else txs.push([t]);
  }
  for (let i = 1; i + 1 < txs.length; i++) {
    const before = txs[i - 1][txs[i - 1].length - 1];
    const aft = txs[i + 1][0];
    if (!inCov(before[3], aft[3])) continue;
    if ((before[6] - aft[6]) / e >= 0.5 && txs[i].some((t) => t[4] === 0))
      return { slot: txs[i][0][0], ti: txs[i][0][1], bt: txs[i][0][3], pool: txs[i][0][7] === 1, drop: (before[6] - aft[6]) / e, before: before[6] / e, after: aft[6] / e, entry: e, entryT: o.crash.entryT, S: o.S };
  }
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => (console.error(String(e.message ?? e)), process.exit(1)));
