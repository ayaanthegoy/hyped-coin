/**
 * Version 2 research: shared definitions (DEFINITIONS.md, commit c9d33b1). Snapshot-data rules, entry, win and trade.
 * Run with STUDY_KEEP_W=1 and RESEARCH_DIR set. Refuses to read any day file dated 27 Dec 2026 or later (locked coins).
 */
import fs from 'node:fs';
import { join } from 'node:path';
import { loadPumpfun, stateAt, entryAfter, outcome, wilson, mean, median, MIN, HOUR, DAY, DIR, start, readNdjson, type Coin, type Row } from '../../../scripts/lib/study1Core.js';
import { featureRows } from '../../../scripts/lib/pfhype1Offline.js';
import type { PfHype1Features } from '../../../server/research/pfHypeV1.js';

export { stateAt, entryAfter, outcome, wilson, mean, median, MIN, HOUR, DAY, DIR, readNdjson, type Coin, type Row };
export const W0 = Date.parse('2026-12-18T06:00:00Z');
export const W1 = Date.parse('2026-12-25T06:00:00Z');
export const SPLIT_AT = Date.parse('2026-12-22T06:00:00Z');
export const LOCKED_FROM = Date.parse('2026-12-27T00:00:00Z');
export const SPLIT_DAYS: Record<number, number> = { 1: 4, 2: 3 };
export const splitOf = (c: Coin) => (c.created < SPLIT_AT ? 1 : 2);
export const COSTS = { low: 0.0125, high: 0.05 };
export const net = (mult: number, c: number) => mult * (1 - c) * (1 - c) - 1;

/** Day files a script may read: 18 Dec to 26 Dec only. */
export function assertUnlocked(file: string) {
  const m = /(\d{4}-\d{2}-\d{2})\.ndjson$/.exec(file);
  if (m && Date.parse(`${m[1]}T00:00:00Z`) >= LOCKED_FROM) throw new Error(`refusing to read locked file ${file}`);
}
export function dayFiles(prefix: string): string[] {
  return fs
    .readdirSync(DIR)
    .filter((f) => new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.ndjson$`).test(f))
    .filter((f) => {
      const d = Date.parse(`${f.slice(prefix.length + 1, prefix.length + 11)}T00:00:00Z`);
      return d >= Date.parse('2026-12-18T00:00:00Z') && d < LOCKED_FROM;
    })
    .sort()
    .map((f) => (assertUnlocked(f), join(DIR, f)));
}

export async function loadDesign(): Promise<Coin[]> {
  if (process.env.STUDY_KEEP_W !== '1') throw new Error('set STUDY_KEEP_W=1');
  const d = (t: number) => Math.floor((t - start) / DAY) + 1;
  const dFrom = d(W0);
  const dTo = d(W1 - 1);
  // loadPumpfun reads day files [start+(dFrom-1) days, start+(dTo+1) days): must end at or before the locked date
  if (start + (dTo + 1) * DAY > LOCKED_FROM) throw new Error('window would read locked files');
  const m = await loadPumpfun(dFrom, dTo);
  const coins = [...m.values()].filter((c) => c.complete && c.created >= W0 && c.created < W1);
  return EXCLUDE_BAD ? coins.filter((c) => !hasImpossibleRow(c)) : coins;
}
/** Sensitivity check (added after the artefacts were found): V2_EXCLUDE_BAD=1 drops coins whose recorded curve
 *  account was not their bonding curve, seen as impossible snapshot values (SOL in curve > 200 or market cap > 1e6 SOL;
 *  a pump.fun curve graduates at about 85 SOL). Outputs then carry the suffix -clean. */
export const EXCLUDE_BAD = process.env.V2_EXCLUDE_BAD === '1';
export const TAG = EXCLUDE_BAD ? '-clean' : '';
export const hasImpossibleRow = (c: Coin) => c.rows.some((r) => r.rs > 200 || r.mc > 1e6);

export type F = PfHype1Features;
const cc = (f: F) => f.creatorCoins <= 22;
export const RULES: Record<string, { name: string; holds: (f: F) => boolean }> = {
  A: { name: 'A: current tier 95', holds: (f) => f.rs >= 70.4 && f.mr1 >= 2.33 && f.mr5 >= 6.23 && cc(f) },
  B: { name: 'B: A without 2.33x in 1 min', holds: (f) => f.rs >= 70.4 && f.mr5 >= 6.23 && cc(f) },
  C: { name: 'C: A without 6.23x in 5 min', holds: (f) => f.rs >= 70.4 && f.mr1 >= 2.33 && cc(f) },
  D: { name: 'D: A with 50 SOL in curve', holds: (f) => f.rs >= 50 && f.mr1 >= 2.33 && f.mr5 >= 6.23 && cc(f) },
  E: { name: 'E: A with 35 SOL in curve', holds: (f) => f.rs >= 35 && f.mr1 >= 2.33 && f.mr5 >= 6.23 && cc(f) },
  F: { name: 'F: B with 35 SOL in curve', holds: (f) => f.rs >= 35 && f.mr5 >= 6.23 && cc(f) },
};

/** First row index (age <= 24 h) where the rule holds, using the corrected first-minute features. */
export function signalIndex(c: Coin, feats: F[], holds: (f: F) => boolean): number {
  for (let i = 0; i < c.rows.length; i++) {
    if (c.rows[i].t - c.created > DAY) return -1;
    if (holds(feats[i])) return i;
  }
  return -1;
}
export const featsOf = (c: Coin) => featureRows(c);
export const launchMc = (c: Coin) => c.launchMc ?? c.createMc;

export interface Trade {
  sigT: number;
  entryT: number;
  e: number;
  win: boolean;
  loss: boolean;
  mult: number;
}
/** Section 2: entry 60 s after the signal; win = 2x before -60% within 60 min (snapshot rows); trade exits. */
export function tradeAt(c: Coin, sigT: number): Trade | null {
  const en = entryAfter(c, sigT);
  if (!en || !(en.mc > 0)) return null;
  const e = en.mc;
  const end = en.t + HOUR;
  for (const r of c.rows) {
    if (r.t <= en.t) continue;
    if (r.t > end) break;
    if (r.mc >= 2 * e) return { sigT, entryT: en.t, e, win: true, loss: false, mult: 2 };
    if (r.mc <= 0.4 * e) return { sigT, entryT: en.t, e, win: false, loss: true, mult: r.mc / e };
  }
  const st = stateAt(c.rows, end);
  return { sigT, entryT: en.t, e, win: false, loss: false, mult: (st?.mc ?? e) / e };
}
/** The 24-hour high (launch value and snapshots within 24 h of creation) is at or before t. */
export function highBefore(c: Coin, t: number): boolean {
  let best = launchMc(c);
  let bestT = c.created;
  for (const r of c.rows) {
    if (r.t - c.created > DAY) break;
    if (r.mc > best) (best = r.mc), (bestT = r.t);
  }
  return bestT <= t;
}
export const mcAt = (c: Coin, t: number) => stateAt(c.rows, t)?.mc ?? launchMc(c);

export interface Summ {
  n: number;
  perDay: number;
  wins: number;
  winRate: number;
  winCi: [number, number];
  avgLow: number;
  avgLowCi: [number, number];
  avgHigh: number;
  avgHighCi: [number, number];
}
const mci = (xs: number[]): [number, number] => {
  if (xs.length < 2) return [NaN, NaN];
  const m = mean(xs);
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
  const h = (1.96 * sd) / Math.sqrt(xs.length);
  return [m - h, m + h];
};
export function summarise(ts: Trade[], days: number): Summ {
  const wins = ts.filter((t) => t.win).length;
  const lo = ts.map((t) => net(t.mult, COSTS.low));
  const hi = ts.map((t) => net(t.mult, COSTS.high));
  return { n: ts.length, perDay: ts.length / days, wins, winRate: ts.length ? wins / ts.length : NaN, winCi: wilson(wins, ts.length), avgLow: mean(lo), avgLowCi: mci(lo), avgHigh: mean(hi), avgHighCi: mci(hi) };
}

/** pf-hype-0 with (at least) N picks among `coins`: threshold = the N-th highest peak recorded hype; signal = first row >= it. */
export function v0Signals(coins: Coin[], N: number): { threshold: number | null; sigs: Map<Coin, number> } {
  const sigs = new Map<Coin, number>();
  if (!N) return { threshold: null, sigs };
  const ranked = coins.map((c) => ({ c, peak: Math.max(0, ...c.rows.filter((r) => r.t - c.created <= DAY).map((r) => r.hype)) })).sort((a, b) => b.peak - a.peak);
  const thr = ranked[Math.min(N, ranked.length) - 1].peak;
  for (const { c, peak } of ranked) {
    if (peak < thr) break;
    const r = c.rows.find((x) => x.hype >= thr && x.t - c.created <= DAY);
    if (r) sigs.set(c, r.t);
  }
  return { threshold: thr, sigs };
}

export const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${(100 * x).toFixed(d)}%` : '–');
export const sgn = (x: number, d = 1) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${(100 * x).toFixed(d)}%` : '–');
export const rng = (r: [number, number], d = 1) => (Number.isFinite(r[0]) ? `${(100 * r[0]).toFixed(d)} to ${(100 * r[1]).toFixed(d)}` : '');

// ---------- trade-feed summary helpers (Parts 3 and 4) ----------
/** Last row at or before t that carries the trade-feed summary w. */
export function wRowAt(c: Coin, t: number): Row | null {
  let r: Row | null = null;
  for (const x of c.rows) {
    if (x.t > t) break;
    if (x.w) r = x;
  }
  return r;
}
/** Clues 0-8 of DEFINITIONS.md section 7 at time t (same code as part3.ts; Telegram not included). null = missing. */
export function clueAt(c: Coin, t: number, i: number): number | null {
  if (i === 4) return c.creatorCoins;
  if (i === 5) return c.devBuySol;
  const r = wRowAt(c, t);
  if (!r) return i === 0 || i === 1 || i === 6 || i === 7 || i === 8 ? 0 : null;
  if (r.wi) return null;
  const w = r.w as any;
  switch (i) {
    case 0: {
      const p = wRowAt(c, t - MIN);
      if (p?.wi) return null;
      return (w.bSol ?? 0) - ((p?.w as any)?.bSol ?? 0);
    }
    case 1:
      return w.ub ?? null;
    case 2:
      return w.ub > 0 ? w.bSol / w.ub : null;
    case 3:
      return w.top3 ?? null;
    case 6:
      return w.devSold ?? 0;
    case 7:
      return w.bots ?? null;
    case 8:
      return w.snipe ?? null;
  }
  return null;
}
/** Recorder-based flow at t: X = SOL bought - sold so far, Y = buyers - sellers so far (null if the summary is partial). */
function flowAt(c: Coin, t: number): { X: number; Y: number } | null {
  const r = wRowAt(c, t);
  if (!r) return { X: 0, Y: 0 };
  if (r.wi) return null;
  const w = r.w as any;
  return { X: (w.bSol ?? 0) - (w.sSol ?? 0), Y: (w.ub ?? 0) - (w.us ?? 0) };
}
/** Gr / Hr / Ir of DEFINITIONS.md section 8 at time t. */
export function flowCond(c: Coin, t: number, kind: 'Gr' | 'Hr' | 'Ir'): boolean {
  const f0 = flowAt(c, t);
  const f1 = flowAt(c, t - MIN);
  if (!f0 || !f1) return false;
  let g = true;
  let h = true;
  if (kind !== 'Hr') {
    const f2 = flowAt(c, t - 2 * MIN);
    if (!f2) return false;
    const nb = f0.X - f1.X;
    g = nb > 0 && nb >= f1.X - f2.X;
  }
  if (kind !== 'Gr') {
    const f5 = flowAt(c, t - 5 * MIN);
    const f6 = flowAt(c, t - 6 * MIN);
    if (!f5 || !f6) return false;
    const db = f0.Y - f1.Y;
    h = db > 0 && db >= f5.Y - f6.Y;
  }
  return g && h;
}
