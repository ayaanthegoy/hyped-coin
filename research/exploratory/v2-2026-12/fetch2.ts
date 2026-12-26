/**
 * Version 2, Part 2 fetch (DEFINITIONS.md section 6): every curve and pool trade, with the trader's wallet, in
 * [S - 360 s, S + 900 s] for each Part 1 signal of A and D (one window per coin: D fires at A's moment on A's coins).
 *   --estimate  no Helius calls. Transactions per coin window from the recorder's trade-feed volume (w.bSol + w.sSol),
 *               calibrated on check A's measured 15-minute counts (Study III cache, uncapped coins); credits x1.05.
 *   --run       fetch in a seeded (20261226), split-stratified random order. Stops before V2_BUDGET credits could be
 *               passed (it never starts a coin unless the per-coin maximum still fits), so the coins fetched are a
 *               random sample. Cache: PT_CACHE (one file per coin), resumable.
 * env: HELIUS_API_KEY (--run only), STUDY_KEEP_W=1, RESEARCH_DIR, PT_CACHE=<v2 cache dir>, PT_META_DAYS=18-25
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDesign, stateAt, splitOf, type Coin } from './lib.js';
import { decodeW, wkey, type WT } from './trades.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODE = process.argv[2];
const CACHE = process.env.PT_CACHE!;
if (!CACHE || !CACHE.includes('v2-trades-cache')) throw new Error('set PT_CACHE to the v2 cache');
if (process.env.PT_META_DAYS !== '18-25') throw new Error('set PT_META_DAYS=18-25');
fs.mkdirSync(CACHE, { recursive: true });
const TX_CAP = 40_000;
const BUDGET = Number(process.env.V2_BUDGET ?? 0);
const PER_COIN_MAX = 10 * Math.ceil(TX_CAP / 100) + 400; // full fetch at the cap plus a pool lookup

const sig = JSON.parse(fs.readFileSync(path.join(HERE, 'signals-part1.json'), 'utf8')) as Record<string, { mint: string; split: number; created: number; t: number }[]>;
const win = new Map<string, { mint: string; split: number; created: number; S: number; inA: boolean }>();
for (const k of ['A', 'D'])
  for (const s of sig[k]) {
    const S = Math.floor(s.t / 1000);
    const x = win.get(s.mint);
    if (!x) win.set(s.mint, { mint: s.mint, split: s.split, created: s.created, S, inA: k === 'A' });
    else if (S !== x.S) throw new Error(`A and D signal times differ for ${s.mint}`);
    else if (k === 'A') x.inA = true;
  }
const coinsW = [...win.values()];
const wOf = (S: number, created: number) => ({ a: Math.max(S - 360, Math.floor(created / 1000) - 5), b: S + 900 });

// seeded split-stratified order
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry(20261226);
const shuffle = <T>(xs: T[]) => {
  const a = [...xs].sort((p: any, q: any) => (p.mint < q.mint ? -1 : 1));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const s1 = shuffle(coinsW.filter((c) => c.split === 1));
const s2 = shuffle(coinsW.filter((c) => c.split === 2));
const order: typeof coinsW = [];
for (let i1 = 0, i2 = 0; i1 < s1.length || i2 < s2.length; ) {
  const behind1 = i1 / s1.length <= i2 / s2.length;
  if ((behind1 && i1 < s1.length) || i2 >= s2.length) order.push(s1[i1++]);
  else order.push(s2[i2++]);
}

if (MODE === '--estimate') {
  const coins = await loadDesign();
  const byMint = new Map(coins.map((c) => [c.mint, c]));
  const vol = (c: Coin, t: number) => {
    const r = stateAt(c.rows.filter((x) => x.w), t);
    return r?.w ? (r.w.bSol ?? 0) + (r.w.sSol ?? 0) : 0;
  };
  // calibration on check A's measured window counts (live S, [S, S + 900])
  const PT3 = '/mnt/c/Users/ayaan/hypedcoin-scanner/data/analysis/per-trade-cache-study3';
  const counts = JSON.parse(fs.readFileSync(path.join(PT3, 'counts-A.json'), 'utf8')) as Record<string, { n: number; capped: boolean }>;
  const live = JSON.parse(fs.readFileSync(path.join(HERE, '../study3-checks-2026-12/signals-study3.json'), 'utf8')).signals.filter((s: any) => s.tier === 95);
  let sn = 0;
  let sv = 0;
  const ratios: number[] = [];
  for (const s of live) {
    const k = counts[s.mint];
    const c = byMint.get(s.mint);
    if (!k || k.capped || !c) continue;
    const v = vol(c, s.t + 900_000) - vol(c, s.t);
    if (!(v > 0)) continue;
    sn += k.n;
    sv += v;
    ratios.push(k.n / v);
  }
  ratios.sort((a, b) => a - b);
  const kv = sn / sv;
  const q = (p: number) => ratios[Math.floor(p * (ratios.length - 1))];
  const pools3 = JSON.parse(fs.readFileSync(path.join(PT3, 'pools.json'), 'utf8')) as Record<string, any>;
  let tx = 0;
  let pools = 0;
  let noW = 0;
  let maxTx = 0;
  const perCoin: number[] = [];
  for (const w of coinsW) {
    const c = byMint.get(w.mint)!;
    const { a, b } = wOf(w.S, w.created);
    const v = vol(c, b * 1000) - vol(c, a * 1000);
    if (!c.rows.some((r) => r.w)) noW++;
    const n = Math.min(TX_CAP, Math.round(kv * Math.max(v, 0)));
    tx += n;
    maxTx = Math.max(maxTx, n);
    perCoin.push(10 * Math.ceil(Math.max(n, 1) / 100));
    const grad = c.rows.find((r) => r.st === 'amm');
    if (grad && grad.t / 1000 <= b + 120 && !pools3[w.mint]) pools++;
  }
  const fetchCr = perCoin.reduce((x, y) => x + y, 0);
  const est = Math.round((fetchCr + pools * 150) * 1.05);
  // the same with the calibration's 90th-percentile ratio, as a high case
  const hiCr = Math.round(coinsW.reduce((x, w) => {
    const c = byMint.get(w.mint)!;
    const { a, b } = wOf(w.S, w.created);
    const n = Math.min(TX_CAP, Math.round(q(0.9) * Math.max(vol(c, b * 1000) - vol(c, a * 1000), 0)));
    return x + 10 * Math.ceil(Math.max(n, 1) / 100);
  }, 0) * 1.05 + pools * 150);
  const out = {
    at: new Date().toISOString(),
    coins: coinsW.length,
    inA: coinsW.filter((c) => c.inA).length,
    split: { d14: s1.length, d57: s2.length },
    calibration: { coins: ratios.length, txPerSolTraded: kv, ratioP10: q(0.1), ratioMedian: q(0.5), ratioP90: q(0.9) },
    estTx: tx,
    maxTxOneCoin: maxTx,
    coinsWithoutWalletRows: noW,
    poolLookups: pools,
    estimateCredits: est,
    highCaseCredits: hiCr,
    note: 'estimate = (full fetch at 10 credits per 100 transactions + 150 per pool lookup) x 1.05; no Helius call made',
  };
  fs.writeFileSync(path.join(HERE, 'estimate-part2-free.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}

if (MODE !== '--run' && MODE !== '--count') throw new Error('use --estimate, --count or --run');
if (MODE === '--run' && !(BUDGET > 0)) throw new Error('set V2_BUDGET');
const { gtfa, openLedger, totalCredits, creditsLeft } = await import('../per-trade-2026-12/test/chain.js');
const { coinMeta, findPoolCached } = await import('../per-trade-2026-12/test/run.js');
openLedger(MODE === '--count' ? 'v2-part2-count' : 'v2-part2');
const c0 = totalCredits();
// pools already found by check A (same coins, same method): reuse
const PT3 = '/mnt/c/Users/ayaan/hypedcoin-scanner/data/analysis/per-trade-cache-study3';
const POOLS = path.join(CACHE, 'pools.json');
const pc = fs.existsSync(POOLS) ? JSON.parse(fs.readFileSync(POOLS, 'utf8')) : {};
for (const [m, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(PT3, 'pools.json'), 'utf8')))) if (win.has(m) && !pc[m]) pc[m] = v;
fs.writeFileSync(POOLS, JSON.stringify(pc));
const meta = await coinMeta(new Set(coinsW.map((c) => c.mint)));
if (MODE === '--count') {
  // signatures-only count (10 credits per call of up to 1,000) on the first N coins of the fetch order: the estimate's sample
  const N = Number(process.env.V2_COUNT_N ?? 30);
  const CNT = path.join(CACHE, 'counts.json');
  const counts: Record<string, { n: number; capped: boolean; pool: boolean; lookupCredits: number }> = fs.existsSync(CNT) ? JSON.parse(fs.readFileSync(CNT, 'utf8')) : {};
  for (const w of order.slice(0, N)) {
    if (counts[w.mint]) continue;
    const m = meta.get(w.mint)!;
    const { a, b } = wOf(w.S, w.created);
    const l0 = totalCredits();
    let fp: { pool: string | null; G: number | null } = { pool: null, G: null };
    if (m.gradHint !== null && m.gradHint <= b + 120) fp = await findPoolCached(m.curve!, w.mint, m.gradHint, w.S);
    const lookupCredits = totalCredits() - l0;
    const segs: [string, number, number][] = fp.pool && fp.G !== null && fp.G <= b ? [...(a < fp.G ? [[m.curve!, a, fp.G] as [string, number, number]] : []), [fp.pool, Math.max(a, fp.G), b]] : [[m.curve!, a, b]];
    let n = 0;
    for (const [addr, lo, hi] of segs) {
      let token: string | null = null;
      while (n < TX_CAP) {
        const r = await gtfa(addr, { transactionDetails: 'signatures', sortOrder: 'asc', limit: 1000, filters: { blockTime: { gte: Math.floor(lo), lte: Math.ceil(hi) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
        n += r.data.length;
        token = r.token;
        if (!token || !r.data.length) break;
      }
    }
    counts[w.mint] = { n: Math.min(n, TX_CAP), capped: n >= TX_CAP, pool: !!fp.pool && fp.G !== null && fp.G <= b, lookupCredits };
    fs.writeFileSync(CNT, JSON.stringify(counts));
  }
  const xs = order.slice(0, N).map((w) => counts[w.mint]);
  const cost = (c: { n: number; lookupCredits: number }) => 10 * Math.ceil(Math.max(c.n, 1) / 100) + c.lookupCredits;
  const per = xs.map(cost);
  const meanPer = per.reduce((x, y) => x + y, 0) / per.length;
  const r2 = mulberry(7);
  const boots: number[] = [];
  for (let i = 0; i < 2000; i++) {
    let s = 0;
    for (let j = 0; j < per.length; j++) s += per[Math.floor(r2() * per.length)];
    boots.push(s / per.length);
  }
  boots.sort((x, y) => x - y);
  const left = order.length - N;
  const out = {
    at: new Date().toISOString(),
    sample: N,
    sampleTx: xs.map((c) => c.n),
    sampleCapped: xs.filter((c) => c.capped).length,
    meanCreditsPerCoin: Math.round(meanPer),
    countPassCredits: totalCredits() - c0,
    estimateAllCoins: Math.round(meanPer * order.length * 1.05),
    range90: [Math.round(boots[100] * order.length * 1.05), Math.round(boots[1899] * order.length * 1.05)],
    creditsLeftNow: creditsLeft(),
    note: `estimate = mean over the ${N} sampled coins of (full fetch at 10 credits per 100 transactions + measured pool lookup) x ${order.length} coins x 1.05; range = bootstrap 5th-95th percentile; ${left} coins not counted`,
  };
  fs.writeFileSync(path.join(HERE, 'estimate-part2.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
console.log(`coins ${order.length}; credits before ${c0}; budget ${BUDGET}`);
let done = 0;
let stopped: string | null = null;
for (const w of order) {
  const f = path.join(CACHE, `${w.mint}.json`);
  if (fs.existsSync(f)) {
    done++;
    continue;
  }
  if (totalCredits() - c0 + PER_COIN_MAX > BUDGET) {
    stopped = `budget: ${totalCredits() - c0} used, the next coin could need ${PER_COIN_MAX}`;
    break;
  }
  if (creditsLeft() < PER_COIN_MAX + 1000) {
    stopped = 'cap margin';
    break;
  }
  const m = meta.get(w.mint)!;
  if (!m.curve) throw new Error(`no curve address for ${w.mint}`);
  const { a, b } = wOf(w.S, w.created);
  const cr0 = totalCredits();
  let pool: string | null = null;
  let G: number | null = null;
  const lookup = async (hint: number) => {
    const r = await findPoolCached(m.curve!, w.mint, hint, w.S);
    pool = r.pool;
    G = r.G;
  };
  if (m.gradHint !== null && m.gradHint <= b + 120) await lookup(m.gradHint);
  const trades = new Map<number, WT>();
  let txs = 0;
  let capped = false;
  let coverEnd = b;
  const page = async (addr: string, lo: number, hi: number, isPool: boolean) => {
    let token: string | null = null;
    let sawMigrate: number | null = null;
    for (;;) {
      if (txs >= TX_CAP) {
        capped = true;
        return sawMigrate;
      }
      const r = await gtfa(addr, { transactionDetails: 'full', sortOrder: 'asc', limit: Math.min(1000, TX_CAP - txs), filters: { blockTime: { gte: Math.floor(lo), lte: Math.ceil(hi) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
      txs += r.data.length;
      for (const tx of r.data) {
        const d = decodeW(tx, w.mint, isPool ? addr : null);
        for (const t of d.trades) trades.set(wkey(t), t);
        if (d.migrate && sawMigrate === null) sawMigrate = tx.blockTime;
      }
      token = r.token;
      if (!token || !r.data.length) return sawMigrate;
      if (txs >= TX_CAP) {
        capped = true;
        coverEnd = Math.min(coverEnd, (r.data[r.data.length - 1]?.blockTime ?? lo) - 1);
        return sawMigrate;
      }
    }
  };
  const segs: [string, number, number][] = [];
  if (pool && G !== null && G <= b) {
    if (a < G) segs.push(['curve', a, G]);
    segs.push(['pool', Math.max(a, G), b]);
    if (a < G) await page(m.curve, a, G, false);
    if (!capped) await page(pool, Math.max(a, G), b, true);
  } else {
    segs.push(['curve', a, b]);
    const mig = await page(m.curve, a, b, false);
    if (mig !== null && !capped) {
      // migrated inside the window without a snapshot hint: find the pool, fetch from the migration on
      await lookup(mig);
      if (pool && G !== null && G <= b) {
        segs.push(['pool', Math.max(a, G), b]);
        await page(pool, Math.max(a, G), b, true);
      }
    }
  }
  const list = [...trades.values()].sort((x, y) => wkey(x) - wkey(y));
  fs.writeFileSync(f, JSON.stringify({ mint: w.mint, split: w.split, inA: w.inA, S: w.S, a, b, segs, pool, G, txs, capped, coverEnd: capped ? coverEnd : b, credits: totalCredits() - cr0, trades: list }));
  done++;
  if (done % 10 === 0) console.log(`coin ${done}/${order.length} used ${totalCredits() - c0} total ${totalCredits()}`);
}
const fetched = order.filter((w) => fs.existsSync(path.join(CACHE, `${w.mint}.json`)));
const run = {
  at: new Date().toISOString(),
  coins: order.length,
  fetched: fetched.length,
  fetchedInA: fetched.filter((w) => w.inA).length,
  fetchedBySplit: { d14: fetched.filter((w) => w.split === 1).length, d57: fetched.filter((w) => w.split === 2).length },
  stopped,
  creditsThisRun: totalCredits() - c0,
  totalCreditsAfter: totalCredits(),
  sample: stopped ? 'random sample: coins fetched in a seeded split-stratified random order until the budget' : 'all coins',
};
fs.writeFileSync(path.join(HERE, 'run-part2.json'), JSON.stringify(run, null, 1));
console.log(JSON.stringify(run, null, 1));
