/**
 * EXPLORATORY per-trade test driver (RULES.md section 3). For each coin: fetch every trade S..S+15 min (cap 30,000
 * txs), then walk the known price points (recorded snapshots + 15-min checkpoints), fetching every trade around any
 * stretch that comes within 10% of, or crosses, a level that still matters (caps 10,000 per stretch, 50,000 per coin).
 * Writes one result file per coin to the cache folder (data, not committed) and one compact summary line.
 *
 *   node --env-file=<repo>/.env --max-old-space-size=1800 --import tsx run.ts --coins pilot|days1-4|days5-8 --tag <run>
 *   Study III check A: PT_SIGNALS=<signals file> PT_CACHE=<own cache> PT_META_DAYS=18-26 ... run.ts --coins study3 --tag study3
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { gtfa, decodeTx, poolFromMigrate, openLedger, totalCredits, creditsLeft, tkey, type Trade, type Liq } from './chain.js';
import { Engine, netReturn, type TradeSource } from './engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RS = path.join(HERE, '../../rule-sets-2026-12');
const REPO = path.join(HERE, '../../../..');
const DATA = process.env.RESEARCH_DIR ?? '/mnt/c/Users/ayaan/hypedcoin-scanner/data/research-server';
export const CACHE = process.env.PT_CACHE ?? '/mnt/c/Users/ayaan/hypedcoin-scanner/data/analysis/per-trade-cache';
const CAP_A = 30_000;
const CAP_STRETCH = 10_000;
const CAP_COIN_C = 50_000;
const PAD = 60;
const CHECK_EVERY = 900;

export interface Sig {
  tier: number;
  mint: string;
  day: number;
  created: number;
  t: number;
  p0: number;
  rs: number;
  path: [number, number][];
}
export function loadStudy1Signals(): Sig[] {
  const a = JSON.parse(readFileSync(path.join(RS, 'signals-days1-4.json'), 'utf8')).signals;
  const b = JSON.parse(readFileSync(path.join(RS, 'signals-days5-8.json'), 'utf8')).signals;
  return [...a, ...b].filter((s: Sig) => s.tier === 95);
}
/** Study I tier-95 signals by default; PT_SIGNALS=<file> (Study III check A) loads that file's tier-95 signals instead. */
export function loadSignals(): Sig[] {
  const f = process.env.PT_SIGNALS;
  return f ? JSON.parse(readFileSync(f, 'utf8')).signals.filter((s: Sig) => s.tier === 95) : loadStudy1Signals();
}
/** Pilot: 10 coins from days 1-4, mulberry32(20261225) draw from the 98 sorted by mint. */
export function pilotMints(sigs: Sig[]): string[] {
  const pool = sigs.filter((s) => s.day <= 4).map((s) => s.mint).sort();
  let a = 20261225 >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: string[] = [];
  while (out.length < 10) {
    const m = pool[Math.floor(r() * pool.length)];
    if (!out.includes(m)) out.push(m);
  }
  return out;
}
/** Curve account per mint (recorder create events) and the first post-graduation recorded row (hint). */
export async function coinMeta(mints: Set<string>): Promise<Map<string, { curve: string | null; gradHint: number | null }>> {
  const meta = new Map<string, { curve: string | null; gradHint: number | null }>();
  for (const m of mints) meta.set(m, { curve: null, gradHint: null });
  // Recorder files read for the curve address and graduation hint: Study I 8-17 Dec unless PT_META_DAYS (Study III: 18-26).
  const [m0, m1] = (process.env.PT_META_DAYS ?? '8-17').split('-').map(Number);
  for (let d = m0; d <= m1; d++) {
    const f = path.join(DATA, `pumpfun-2026-12-${String(d).padStart(2, '0')}.ndjson`);
    if (!existsSync(f)) continue;
    for await (const line of createInterface({ input: createReadStream(f) })) {
      const m = /"mint":"(\w+)"/.exec(line)?.[1];
      if (!m || !mints.has(m)) continue;
      const x = meta.get(m)!;
      if (line.includes('"ev":"create"')) x.curve = /"curve":"(\w+)"/.exec(line)?.[1] ?? x.curve;
      else if (x.gradHint === null && line.includes('"st":"amm"') && !line.includes('"ev":')) x.gradHint = Date.parse(/"t":"([^"]+)"/.exec(line)![1]) / 1000;
    }
  }
  return meta;
}

/** All trades of one coin that have been fetched, plus which time spans are fully covered. */
class CoinStore implements TradeSource {
  trades: Trade[] = [];
  private keys = new Set<number>();
  cov: [number, number][] = [];
  liq: Liq[] = [];
  txFetched = 0;
  credits0 = totalCredits();
  constructor(
    public mint: string,
    public curve: string,
    public pool: string | null,
    public G: number | null,
  ) {}
  private add(ts: Trade[]) {
    let added = false;
    for (const t of ts) {
      const k = tkey(t);
      if (this.keys.has(k)) continue;
      this.keys.add(k);
      this.trades.push(t);
      added = true;
    }
    if (added) this.trades.sort((a, b) => tkey(a) - tkey(b));
  }
  private cover(a: number, b: number) {
    if (b < a) return;
    this.cov.push([a, b]);
    this.cov.sort((x, y) => x[0] - y[0]);
    const m: [number, number][] = [];
    for (const c of this.cov) {
      const last = m[m.length - 1];
      if (last && c[0] <= last[1] + 1) last[1] = Math.max(last[1], c[1]);
      else m.push([c[0], c[1]]);
    }
    this.cov = m;
  }
  covered(a: number, b: number) {
    return this.cov.some(([x, y]) => x <= a && y >= b);
  }
  /** Venue address segments for [a, b]. */
  private segs(a: number, b: number): { addr: string; a: number; b: number }[] {
    if (!this.pool || this.G === null) return [{ addr: this.curve, a, b }];
    const out = [];
    if (a < this.G) out.push({ addr: this.curve, a, b: Math.min(b, this.G) });
    if (b >= this.G) out.push({ addr: this.pool, a: Math.max(a, this.G), b });
    return out;
  }
  /** A migration seen in fetched data while no pool is known: the coin must be redone with this pool. */
  migrateSeen: { pool: string | null; G: number } | null = null;
  private dec(txs: any[]) {
    const ts: Trade[] = [];
    for (const tx of txs) {
      const d = decodeTx(tx, this.mint, this.pool);
      if (d.migrate && !this.pool && !this.migrateSeen?.pool) this.migrateSeen = { pool: poolFromMigrate(tx, this.mint, this.curve), G: tx.blockTime };
      ts.push(...d.trades);
      for (const l of d.liq) if (!this.liq.some((x) => x.slot === l.slot && x.kind === l.kind)) this.liq.push(l);
    }
    return ts;
  }
  /** Fetch every trade in [a, b] (seconds), up to `cap` transactions. Returns whether the whole span was covered. */
  async ensure(a: number, b: number, cap: number): Promise<{ complete: boolean; txs: number; end: number }> {
    a = Math.floor(a);
    b = Math.ceil(b);
    if (this.covered(a, b)) return { complete: true, txs: 0, end: b };
    let n = 0;
    for (const s of this.segs(a, b)) {
      let token: string | null = null;
      for (;;) {
        const left = cap - n;
        if (left <= 0) {
          const end = this.trades.length ? Math.max(a, this.lastBt(s.a, s.b)) - 1 : a;
          this.cover(s.a, end);
          return { complete: false, txs: n, end };
        }
        const r = await gtfa(s.addr, { transactionDetails: 'full', sortOrder: 'asc', limit: Math.min(1000, left), filters: { blockTime: { gte: s.a, lte: s.b }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
        n += r.data.length;
        this.txFetched += r.data.length;
        this.add(this.dec(r.data));
        token = r.token;
        if (!token || !r.data.length) break;
        if (n >= cap) {
          const end = (r.data[r.data.length - 1]?.blockTime ?? s.a) - 1;
          this.cover(s.a, end);
          return { complete: false, txs: n, end };
        }
      }
      this.cover(s.a, s.b);
    }
    return { complete: true, txs: n, end: b };
  }
  private lastBt(a: number, b: number) {
    let x = a;
    for (const t of this.trades) if (t.bt >= a && t.bt <= b) x = Math.max(x, t.bt);
    return x;
  }
  async firstFrom(t0: number, until: number, pred: (t: Trade) => boolean): Promise<Trade | null> {
    let cur = Math.floor(t0);
    for (let page = 0; cur <= until; ) {
      // walk covered spans from the store
      const span = this.cov.find(([x, y]) => x <= cur && y >= cur);
      if (span) {
        const hit = this.trades.find((t) => t.bt >= t0 && t.bt >= cur && t.bt <= Math.min(span[1], until) && pred(t));
        if (hit) return hit;
        cur = span[1] + 1;
        continue;
      }
      if (page >= 3) return null;
      // fetch forward: pages of 100 transactions
      const seg = this.segs(cur, until)[0];
      if (!seg) return null;
      const r = await gtfa(seg.addr, { transactionDetails: 'full', sortOrder: 'asc', limit: 100, filters: { blockTime: { gte: Math.floor(seg.a), lte: Math.ceil(seg.b) }, status: 'succeeded' } });
      page++;
      this.txFetched += r.data.length;
      this.add(this.dec(r.data));
      const end = r.token && r.data.length ? r.data[r.data.length - 1].blockTime - 1 : seg.b;
      this.cover(seg.a, Math.max(seg.a, end));
      if (end < seg.a) {
        // a single second held more than 100 transactions: take what was fetched
        const hit = this.trades.find((t) => t.bt >= t0 && t.bt >= cur && t.bt <= until && pred(t));
        return hit ?? null;
      }
    }
    return null;
  }
  async lastAtOrBefore(t: number): Promise<Trade | null> {
    const tt = Math.floor(t);
    const within = this.trades.filter((x) => x.bt <= tt);
    const last = within[within.length - 1];
    if (last && this.covered(last.bt, tt)) return last;
    for (const s of this.segs(0, tt).reverse()) {
      const r = await gtfa(s.addr, { transactionDetails: 'full', sortOrder: 'desc', limit: 100, filters: { blockTime: { lte: Math.min(tt, s.b) }, status: 'succeeded' } });
      this.txFetched += r.data.length;
      const ts = this.dec(r.data);
      this.add(ts);
      if (r.data.length) this.cover(r.data[r.data.length - 1].blockTime + 1, Math.min(tt, s.b));
      const w = this.trades.filter((x) => x.bt <= tt);
      if (ts.length && w.length) return w[w.length - 1];
    }
    return last ?? null;
  }
  credits() {
    return totalCredits() - this.credits0;
  }
  /** First fetched trade with key greater than k (binary search; safe while the array grows). */
  nextAfter(k: number): Trade | null {
    let lo = 0;
    let hi = this.trades.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tkey(this.trades[mid]) <= k) lo = mid + 1;
      else hi = mid;
    }
    return this.trades[lo] ?? null;
  }
}

const POOLS = path.join(CACHE, 'pools.json');
/** Pool lookup, cached (shared by the estimate pass and the run). */
export async function findPoolCached(curve: string, mint: string, hint: number | null, S: number) {
  mkdirSync(CACHE, { recursive: true });
  const cache: Record<string, { pool: string | null; G: number | null; how: string }> = existsSync(POOLS) ? JSON.parse(readFileSync(POOLS, 'utf8')) : {};
  if (cache[mint]) return cache[mint];
  const r = await findPool(curve, mint, hint, S);
  cache[mint] = r;
  writeFileSync(POOLS, JSON.stringify(cache));
  return r;
}
async function findPool(curve: string, mint: string, hint: number | null, S: number): Promise<{ pool: string | null; G: number | null; how: string }> {
  const tryAround = async (lte: number) => {
    let r = await gtfa(curve, { transactionDetails: 'full', sortOrder: 'desc', limit: 100, filters: { blockTime: { lte }, status: 'succeeded' } });
    if (!r.data.some((tx) => decodeTx(tx, mint, null).migrate)) r = await gtfa(curve, { transactionDetails: 'full', sortOrder: 'desc', limit: 1000, filters: { blockTime: { lte }, status: 'succeeded' } });
    for (const tx of [...r.data].reverse()) {
      const d = decodeTx(tx, mint, null);
      if (!d.migrate) continue;
      const p = poolFromMigrate(tx, mint, curve);
      if (p) return { pool: p, G: tx.blockTime as number };
    }
    return null;
  };
  // forward search in pages of 1,000 over a window (busy curves can hold over 1,000 transactions a minute)
  const scan = async (gte: number, lte: number, pages: number) => {
    let token: string | null = null;
    for (let i = 0; i < pages; i++) {
      const r = await gtfa(curve, { transactionDetails: 'full', sortOrder: 'asc', limit: 1000, filters: { blockTime: { gte: Math.floor(gte), lte: Math.ceil(lte) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
      for (const tx of r.data) {
        if (!decodeTx(tx, mint, null).migrate) continue;
        const p = poolFromMigrate(tx, mint, curve);
        if (p) return { pool: p, G: tx.blockTime as number };
      }
      token = r.token;
      if (!token || !r.data.length) break;
    }
    return null;
  };
  if (hint !== null) {
    // the migration always precedes the first post-graduation snapshot: search back from just after it first
    const x = (await tryAround(Math.floor(hint) + 2)) ?? (await scan(hint - 120, hint + 2, 3)) ?? (await tryAround(Math.floor(hint) + 120));
    if (x) return { ...x, how: 'migrate transaction near first post-graduation snapshot' };
  }
  // no post-graduation snapshot: check whether the curve migrated before the 24 h window ended
  const r = await gtfa(curve, { transactionDetails: 'full', sortOrder: 'desc', limit: 100, filters: { blockTime: { lte: Math.floor(S + 86_400 + 600) }, status: 'succeeded' } });
  for (const tx of r.data) {
    const d = decodeTx(tx, mint, null);
    if (d.migrate) {
      const p = poolFromMigrate(tx, mint, curve);
      if (p) return { pool: p, G: tx.blockTime, how: 'migrate transaction found in the curve history' };
      const y = await tryAround(tx.blockTime + 5);
      if (y) return { ...y, how: 'migrate transaction found in the curve history' };
    }
  }
  return { pool: null, G: null, how: 'no migration within the window' };
}

export async function runCoin(s: Sig, meta: { curve: string | null; gradHint: number | null }) {
  const S = s.t / 1000;
  const p0 = s.p0 / 1e9;
  const t0 = Date.now();
  if (!meta.curve) return { mint: s.mint, day: s.day, error: 'no curve address' };
  const c0 = totalCredits();
  const fp = await findPoolCached(meta.curve, s.mint, meta.gradHint, S);
  const store = new CoinStore(s.mint, meta.curve, fp.pool, fp.G);
  const eng = new Engine(store, S, p0, s.rs >= 70.4 && s.rs <= 78);
  const busy: string[] = [];
  // A: every trade S .. S+15 min
  const A = await store.ensure(S, S + 900, CAP_A);
  if (!A.complete) busy.push(`A capped at ${A.txs} txs; covered to S+${Math.round(A.end - S)} s`);
  // old entry: first buy at or after S+60 s (5 min), else first trade either side
  const ob = (await store.firstFrom(S + 60, S + 360, (t) => t.buy === 1)) ?? (await store.firstFrom(S + 60, S + 86_400, () => true));
  eng.setOld(ob ? { t: ob.bt, p: ob.price } : 'no price');
  let processed = -1;
  // feed fetched trades in on-chain order, only those inside fully covered spans
  const feed = async (upTo: number) => {
    for (;;) {
      const t = store.nextAfter(processed);
      if (!t || t.bt > upTo) break;
      processed = tkey(t);
      if (store.covered(t.bt, t.bt)) await eng.trade(t);
    }
  };
  // feed A (trades before S are not traded on)
  for (const t of store.trades) if (t.bt < S) processed = Math.max(processed, tkey(t));
  await feed(A.end);
  let now = A.end;
  // known points: snapshots after A's coverage, plus checkpoints (fetched as reached)
  const snaps = s.path.filter(([t]) => t / 1000 > now).map(([t, mc]) => ({ t: t / 1000, v: mc / 1e9, kind: 'snap' }));
  const checks: number[] = [];
  for (let c = S + 900; c <= S + 86_400 + 900; c += CHECK_EVERY) if (c > now) checks.push(c);
  const pts = [...snaps, ...checks.map((t) => ({ t, v: NaN, kind: 'check' }))].sort((a, b) => a.t - b.t);
  let prev = { t: now, v: store.trades.filter((t) => t.bt <= now).at(-1)?.price ?? p0 };
  let cTx = 0;
  let stretches = 0;
  let approxStretches = 0;
  const end = S + 86_400 + 900;
  for (const pt of pts) {
    if (!eng.anythingOpen(pt.t) && eng.levels(pt.t).length === 0) {
      await eng.fireTimers(end + 7200);
      break;
    }
    if (pt.kind === 'check') {
      const l = await store.lastAtOrBefore(pt.t);
      pt.v = l ? l.price : prev.v;
    }
    const lo = Math.min(prev.v, pt.v) * 0.9;
    const hi = Math.max(prev.v, pt.v) * 1.1;
    const levels = eng.levels(prev.t);
    const flagged = levels.some((L) => L >= lo && L <= hi);
    if (flagged) {
      const room = CAP_COIN_C - cTx;
      if (room > 0) {
        const r = await store.ensure(prev.t - PAD, pt.t + PAD, Math.min(CAP_STRETCH, room));
        cTx += r.txs;
        stretches++;
        await feed(Math.min(pt.t + PAD, r.end));
        if (!r.complete) {
          approxStretches++;
          if (!busy.some((b) => b.startsWith('C'))) busy.push(`C cap hit (stretch ${CAP_STRETCH} / coin ${CAP_COIN_C} txs)`);
          await eng.fireTimers(pt.t);
          await eng.approxAt(pt.t, pt.v);
        }
      } else {
        approxStretches++;
        if (!busy.some((b) => b.startsWith('C'))) busy.push(`C cap hit (stretch ${CAP_STRETCH} / coin ${CAP_COIN_C} txs)`);
        await eng.fireTimers(pt.t);
        await eng.approxAt(pt.t, pt.v);
      }
    }
    await feed(pt.t);
    await eng.fireTimers(pt.t);
    prev = { t: pt.t, v: pt.v };
    now = pt.t;
  }
  await eng.fireTimers(end + 7200);
  // positions still open after the walk (should not happen): close at the last known price
  for (const p of eng.pos) if (p.status === 'open') p.fills.push({ f: p.held, m: prev.v / p.entryP!, why: '24 h (last known)', t: prev.t, approx: true }), (p.status = 'done');
  const out = {
    mint: s.mint,
    day: s.day,
    S,
    p0,
    curve: meta.curve,
    pool: fp.pool,
    poolHow: fp.how,
    G: fp.G,
    busy,
    tradesFetched: store.trades.length,
    txFetched: store.txFetched,
    stretches,
    approxStretches,
    coverage: store.cov,
    liquidity: store.liq,
    crash: eng.crash,
    positions: eng.pos.map((p) => ({ model: p.model.name, speed: p.speed, variant: p.variant, status: p.status, skip: p.skip ?? null, entryT: p.entryT ?? null, entryP: p.entryP ?? null, fills: p.fills })),
    credits: totalCredits() - c0,
    seconds: (Date.now() - t0) / 1000,
  };
  if (!fp.pool && store.migrateSeen) {
    // safety net: the pool lookup missed a migration that the fetched data shows; redo the coin with that pool
    if (!store.migrateSeen.pool) return { mint: s.mint, day: s.day, error: 'migration seen but pool not identified', credits: totalCredits() - c0 };
    const cache = JSON.parse(readFileSync(POOLS, 'utf8'));
    cache[s.mint] = { pool: store.migrateSeen.pool, G: store.migrateSeen.G, how: 'migrate transaction seen in fetched trades (lookup retry)' };
    writeFileSync(POOLS, JSON.stringify(cache));
    const again: any = await runCoin(s, meta);
    again.credits += totalCredits() - c0 - again.credits;
    return again;
  }
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(path.join(CACHE, `${s.mint}.json`), JSON.stringify(out));
  writeFileSync(path.join(CACHE, `${s.mint}.trades.json`), JSON.stringify(store.trades.map((t) => [t.slot, t.ti, t.k, t.bt, t.buy, +t.sol.toFixed(6), t.price, t.pool])));
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('/run.ts')) {
  const arg = (k: string) => process.argv[process.argv.indexOf(k) + 1];
  const which = arg('--coins');
  const tag = arg('--tag') ?? which;
  const sigs = loadSignals();
  let pick: Sig[];
  if (which === 'pilot') {
    const pm = pilotMints(sigs);
    pick = sigs.filter((s) => pm.includes(s.mint));
  } else if (which === 'days1-4') pick = sigs.filter((s) => s.day <= 4);
  else if (which === 'days5-8') {
    // RULES.md 6: days 5-8 only after winner.json is committed and unchanged
    const w = path.join(HERE, 'winner.json');
    if (!existsSync(w)) throw new Error('winner.json missing: pick the winner on days 1-4 first');
    const st = execSync(`git -C "${REPO}" status --porcelain -- "${w}"`).toString().trim();
    const tracked = execSync(`git -C "${REPO}" ls-files -- "${w}"`).toString().trim();
    if (!tracked || st) throw new Error('winner.json must be committed and unchanged before days 5-8');
    pick = sigs.filter((s) => s.day >= 5);
  } else if (which === 'study3') {
    // Study III check A (crash-wallets-2026-12/README.md): every tier-95 signal from PT_SIGNALS, winner unchanged.
    if (!process.env.PT_SIGNALS || !process.env.PT_CACHE) throw new Error('study3 needs PT_SIGNALS and a separate PT_CACHE');
    const w = path.join(HERE, 'winner.json');
    const st = execSync(`git -C "${REPO}" status --porcelain -- "${w}"`).toString().trim();
    const tracked = execSync(`git -C "${REPO}" ls-files -- "${w}"`).toString().trim();
    if (!tracked || st) throw new Error('winner.json must be committed and unchanged');
    pick = sigs;
  } else throw new Error('--coins pilot|days1-4|days5-8|study3');
  openLedger(tag);
  const meta = await coinMeta(new Set(pick.map((s) => s.mint)));
  const summary: any[] = [];
  for (const s of pick) {
    const f = path.join(CACHE, `${s.mint}.json`);
    if (existsSync(f)) {
      const o = JSON.parse(readFileSync(f, 'utf8'));
      summary.push({ mint: s.mint, day: s.day, credits: o.credits, busy: o.busy, cached: true });
      console.log(`${summary.length}/${pick.length} ${s.mint.slice(0, 6)} cached`);
      continue;
    }
    let o: any = null;
    for (let attempt = 1; attempt <= 4 && !o; attempt++) {
      try {
        o = await runCoin(s, meta.get(s.mint)!);
      } catch (e) {
        console.log(`${s.mint.slice(0, 6)} attempt ${attempt} failed: ${String((e as Error).message).slice(0, 200)}`);
        if (String((e as Error).message).includes('credit cap')) throw e;
        await new Promise((r) => setTimeout(r, 30_000 * attempt));
      }
    }
    if (!o) throw new Error(`coin ${s.mint} failed 4 times; stopping so no coin is dropped (rerun resumes from the cache)`);
    summary.push({ mint: s.mint, day: s.day, credits: o.credits, busy: o.busy, trades: o.tradesFetched, txs: o.txFetched, stretches: o.stretches, approx: o.approxStretches, seconds: o.seconds, error: o.error });
    console.log(`${summary.length}/${pick.length} d${s.day} ${s.mint.slice(0, 6)} credits=${o.credits} txs=${o.txFetched} stretches=${o.stretches} busy=${(o.busy ?? []).length ? 'yes' : 'no'} total=${totalCredits()} left=${creditsLeft()}`);
  }
  writeFileSync(path.join(HERE, `run-${tag}.json`), JSON.stringify({ tag, at: new Date().toISOString(), totalCreditsAfter: totalCredits(), coins: summary }, null, 1));
}
