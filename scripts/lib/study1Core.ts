/**
 * Shared Study I machinery: loading recorded pump.fun coins, completeness, entry and outcome conventions,
 * and Wilson-interval summaries (docs/study-protocol.md, Amendments 5-6). Used by study1-analyze.ts and the
 * pf-hype-1 scripts so every analysis applies exactly the same rules.
 */
import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

export const DIR = process.env.RESEARCH_DIR ?? 'data/research-server';
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const MULTS = [2, 5, 10];
export const MIN_N = 100;
export const COST = 0.02;
/**
 * Incidents that affected tracking of coins already being followed but are not in gaps.ndjson (which logs only
 * creation-feed interruptions). Documented in the report's daily log.
 */
export const INCIDENTS: { from: string; to: string; what: string }[] = [
  { from: '2026-12-09T20:16:00Z', to: '2026-12-09T21:09:00Z', what: 'Day 1 snapshot slowdown (DexScreener outage blocked the loop)' },
  { from: '2026-12-15T16:03:00Z', to: '2026-12-15T22:16:00Z', what: 'Recorder stopped: server storage full (Amendment 6)' },
  { from: '2026-12-16T06:36:00Z', to: '2026-12-16T06:58:00Z', what: 'Day 8 snapshot slowdown (logged snapshot-lag, 21 min)' },
  // Study III restarts (docs/study-protocol.md, Study III incidents 1-4: "handled by the existing incident rule").
  // Added 26 Dec before any Study III outcome was examined. Start times are the protocol's "about" times, to the minute.
  { from: '2026-12-18T08:12:00Z', to: '2026-12-18T08:13:24Z', what: 'Study III incident 1: dashboard deploy restart' },
  { from: '2026-12-18T08:47:00Z', to: '2026-12-18T08:48:05Z', what: 'Study III incident 2: dashboard fix restart' },
  { from: '2026-12-18T09:15:00Z', to: '2026-12-18T09:16:21Z', what: 'Study III incident 3: Telegram fix restart' },
  { from: '2026-12-18T23:28:00Z', to: '2026-12-18T23:29:26Z', what: 'Study III incident 4: wording-fix restart' },
];
/** Periods where the activity input was unavailable (Day 3 stall). Used only to qualify activity-based results. */
export const ACTIVITY_OUTAGES = [
  { from: '2026-12-11T14:00:00Z', to: '2026-12-12T00:40:00Z' }, // Day 3 queue stall (tuning period)
  { from: '2026-12-15T02:00:00Z', to: '2026-12-15T04:00:00Z' }, // Day 7 public-endpoint rate limiting (about half missing)
];
export const activityHit = (created: number) => ACTIVITY_OUTAGES.some((o) => created < Date.parse(o.to) && created + HOUR > Date.parse(o.from));

// ---------- types ----------
export interface Row {
  t: number;
  age: number;
  st: string;
  mc: number;
  rs: number;
  bp: number;
  liq: number | null;
  hype: number;
  hc: Record<string, number> | null;
  sf: number | null;
  sg: string | null;
  tx: number | null;
  txc: boolean;
  soc: number | null;
  /** pf-hype-1 score written live by the recorder (rows from Study III on). */
  hype1?: number;
  /** Study III buyer-wallet summary on the row (kept only when STUDY_KEEP_W=1; wi = partial trade data). */
  w?: Record<string, number> | null;
  wi?: number;
  cp?: string;
  changed: boolean; // a non-checkpoint row (written because something changed)
}
export interface Coin {
  mint: string;
  created: number;
  day: number;
  mayhem: boolean;
  createMc: number;
  devBuySol: number;
  creatorCoins: number;
  launchMc: number | null;
  custom: boolean | null;
  rows: Row[];
  complete: boolean;
}

// ---------- load ----------
const KEEP_W = process.env.STUDY_KEEP_W === '1';
export const start = Date.parse(JSON.parse(readFileSync(join(DIR, 'study-start.json'), 'utf8')).start);

export let badLines = 0;
export async function readNdjson(file: string, fn: (r: any) => void) {
  const rl = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  // A write cut off by the 15 Dec storage outage leaves a truncated line: skip and count it.
  for await (const line of rl) {
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { badLines++; continue; }
    fn(row);
  }
}

export async function loadPumpfun(dFrom: number, dTo: number): Promise<Map<string, Coin>> {
  const coins = new Map<string, Coin>();
  const launches = new Map<string, { launchMc: number; custom: boolean }>();
  // Days needed: the requested creation days plus one more for their 24 h follow-up.
  const files = readdirSync(DIR)
    .filter((f) => /^pumpfun-\d{4}-\d{2}-\d{2}\.ndjson$/.test(f))
    .sort()
    .filter((f) => {
      const d = Date.parse(f.slice(8, 18) + 'T00:00:00Z');
      return d >= start + (dFrom - 1) * DAY && d < start + (dTo + 1) * DAY;
    });
  for (const f of files) {
    await readNdjson(join(DIR, f), (r) => {
      if (r.ev === 'create') {
        const created = Date.parse(r.t);
        const day = Math.floor((created - start) / DAY) + 1;
        if (day < dFrom || day > dTo) return;
        coins.set(r.mint, { mint: r.mint, created, day, mayhem: !!r.mayhem, createMc: r.mc, devBuySol: r.devBuySol ?? 0, creatorCoins: r.creatorCoins ?? 1, launchMc: null, custom: null, rows: [], complete: false });
        return;
      }
      if (r.ev === 'launch') {
        launches.set(r.mint, { launchMc: r.launchMc, custom: !!r.custom });
        return;
      }
      if (r.ev) return;
      const c = coins.get(r.mint);
      if (!c) return;
      c.rows.push({
        t: Date.parse(r.t),
        age: r.age,
        st: r.st,
        mc: r.mc,
        rs: r.rs ?? 0,
        bp: r.bp ?? 0,
        liq: r.liq ?? null,
        hype: r.hype ?? 0,
        hc: r.hc ?? null,
        sf: r.sf ?? null,
        sg: r.sg ?? null,
        tx: r.tx ?? null,
        txc: !!r.txc,
        soc: r.soc ?? null,
        ...(r.hype1 !== undefined ? { hype1: r.hype1 } : {}),
        ...(KEEP_W && r.w !== undefined ? { w: r.w, ...(r.wi ? { wi: r.wi } : {}) } : {}),
        ...(r.cp ? { cp: r.cp } : {}),
        changed: !r.cp,
      });
    });
  }
  const incidents = INCIDENTS.map((i) => [Date.parse(i.from), Date.parse(i.to)]);
  for (const c of coins.values()) {
    const l = launches.get(c.mint);
    if (l) {
      c.launchMc = l.launchMc;
      c.custom = l.custom;
    }
    c.rows.sort((a, b) => a.t - b.t);
    const has24 = c.rows.some((r) => r.cp === '24h');
    const hitsIncident = incidents.some(([a, b]) => c.created < b && c.created + DAY > a);
    c.complete = has24 && !hitsIncident;
  }
  return coins;
}

// ---------- helpers ----------
/** State at time t: the last row at or before t (rows are written on change, so this is the carried-forward value). */
export function stateAt(rows: Row[], t: number): Row | null {
  let lo = 0;
  let hi = rows.length - 1;
  let best: Row | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].t <= t) {
      best = rows[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}

export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}

export const median = (a: number[]) => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

export interface Outcome {
  mint: string;
  m1h: number;
  m6h: number;
  m24h: number;
  max: number;
  hit: Record<number, boolean>;
  graduated: boolean;
  tradeRet: number;
  mayhem: boolean;
  custom: boolean | null;
  m0: number;
  activityIntact: boolean;
}

/**
 * Outcomes from an entry at time `entryT` with value `m0`, over the next 24 h (bounded by the end of tracking at
 * age 24 h, after which the last value is carried forward).
 */
export function outcome(c: Coin, entryT: number, m0: number): Outcome | null {
  if (!(m0 > 0)) return null;
  const end = entryT + DAY;
  const win = c.rows.filter((r) => r.t > entryT && r.t <= end);
  const at = (dt: number) => (stateAt(c.rows, entryT + dt)?.mc ?? m0) / m0;
  let max = 1;
  let graduated = false;
  let exit: number | null = null;
  for (const r of win) {
    const m = r.mc / m0;
    if (m > max) max = m;
    if (r.st === 'amm' || r.bp >= 100) graduated = true;
    if (exit === null && (m >= 2 || m <= 0.5)) exit = m;
  }
  const last = at(DAY);
  const exitMult = exit ?? last;
  return {
    mint: c.mint,
    m1h: at(HOUR),
    m6h: at(6 * HOUR),
    m24h: last,
    max,
    hit: Object.fromEntries(MULTS.map((k) => [k, max >= k])),
    graduated,
    tradeRet: exitMult * (1 - COST) * (1 - COST) - 1,
    mayhem: c.mayhem,
    custom: c.custom,
    m0,
    activityIntact: !activityHit(c.created),
  };
}

/** Entry for a signal at time s: first row in (s+60 s, s+60 s+cadence], else the carried-forward value at s+60 s. */
export function entryAfter(c: Coin, s: number): { t: number; mc: number } | null {
  const target = s + MIN;
  const age = (target - c.created) / 1000;
  const cadence = age < 3600 ? MIN : 5 * MIN;
  const next = c.rows.find((r) => r.t >= target && r.t <= target + cadence);
  if (next) return { t: next.t, mc: next.mc };
  const st = stateAt(c.rows, target);
  return st ? { t: target, mc: st.mc } : null;
}

export interface Rate {
  hits: number;
  rate: number;
  ci: [number, number];
  lift: number | null;
  liftClaimed: boolean;
}
export interface Summary {
  n: number;
  reportable: boolean;
  rates: Record<number, Rate>;
  graduatedRate: number;
  median: { m1h: number; m6h: number; m24h: number; max: number };
  trade: { mean: number; median: number; winRate: number };
}

export function summarise(outs: Outcome[], base?: Summary): Summary {
  const n = outs.length;
  const rates = Object.fromEntries(
    MULTS.map((k) => {
      const hits = outs.filter((o) => o.hit[k]).length;
      const ci = wilson(hits, n);
      let lift: number | null = null;
      let liftClaimed = false;
      if (base && base.n > 0) {
        const b = base.rates[k];
        lift = b.rate > 0 ? hits / n / b.rate : null;
        liftClaimed = n >= MIN_N && ci[0] > b.ci[1];
      }
      return [k, { hits, rate: n ? hits / n : NaN, ci, lift, liftClaimed }];
    }),
  ) as Record<number, Rate>;
  const rets = outs.map((o) => o.tradeRet);
  return {
    n,
    reportable: n >= MIN_N,
    rates,
    graduatedRate: n ? outs.filter((o) => o.graduated).length / n : NaN,
    median: { m1h: median(outs.map((o) => o.m1h)), m6h: median(outs.map((o) => o.m6h)), m24h: median(outs.map((o) => o.m24h)), max: median(outs.map((o) => o.max)) },
    trade: { mean: mean(rets), median: median(rets), winRate: n ? rets.filter((r) => r > 0).length / n : NaN },
  };
}

/** Entry value of at least 1 SOL (about $57): a sensitivity split that drops micro-value custom curves (Amendment 5). */
export const MIN_ENTRY_SOL = 1;

export function bySplit(outs: Outcome[], base: Record<string, Summary> | null): Record<string, Summary> {
  const groups: Record<string, Outcome[]> = {
    all: outs,
    standard: outs.filter((o) => !o.mayhem),
    mayhem: outs.filter((o) => o.mayhem),
    standardStart: outs.filter((o) => o.custom === false),
    customStart: outs.filter((o) => o.custom === true),
    entryAtLeast1Sol: outs.filter((o) => o.m0 >= MIN_ENTRY_SOL),
    activityIntact: outs.filter((o) => o.activityIntact),
  };
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, summarise(v, base?.[k])]));
}

