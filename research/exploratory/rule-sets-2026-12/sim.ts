/**
 * EXPLORATORY trading-rule simulation on recorded snapshots (one price a minute in a coin's first hour, one every
 * 5 minutes after; extra rows when something changed). Rules are exactly as specified on 24 Dec 2026, with the
 * corrections sent the same day (gap filter instead of the slippage cap; stops checked before take-profits;
 * scale-out time exit only until TP1; hard stop from the entry price). No parameter was tuned.
 */
import type { Signal } from './extract.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const COSTS = { low: 0.0125, high: 0.05 } as const;
export type CostName = keyof typeof COSTS;

// ---------- entries ----------
export type Skip = 'outside zone' | 'not filled' | 'gapped past limit' | 'no price';
export interface Entry {
  t: number;
  p: number;
}

/** Old entry: market buy 60 s after the signal, at the first recorded price in (s+60 s, s+60 s+cadence], else the
 * carried-forward price at s+60 s (same rule as study1Core.entryAfter). */
export function entryOld(s: Signal): Entry | Skip {
  const target = s.t + MIN;
  const cadence = (target - s.created) / 1000 < 3600 ? MIN : 5 * MIN;
  const next = s.path.find(([t]) => t >= target && t <= target + cadence);
  if (next) return { t: next[0], p: next[1] };
  let last: [number, number] | null = null;
  for (const r of s.path) if (r[0] <= target) last = r;
  return last && last[1] > 0 ? { t: target, p: last[1] } : 'no price';
}

export const ZONE = { min: 70.4, max: 78 };
export const LIMIT = 0.8; // limit buy 20% below the signal price
export const GAP = 0.65; // a first price more than 35% below the signal = gapped past the limit
export const LIMIT_WINDOW = 4 * MIN;

/** New entry: curve-SOL zone at the signal, limit buy at −20% valid 4 min, gap filter. */
export function entryNew(s: Signal): Entry | Skip {
  if (!(s.rs >= ZONE.min && s.rs <= ZONE.max)) return 'outside zone';
  const limit = s.p0 * LIMIT;
  const first = s.path.find(([t, mc]) => t > s.t && t <= s.t + LIMIT_WINDOW && mc <= limit);
  if (!first) return 'not filled';
  if (first[1] < s.p0 * GAP) return 'gapped past limit';
  return { t: first[0], p: limit };
}

// ---------- exits ----------
export interface Fill {
  /** Fraction of the position sold, and the price multiple (vs the entry price) it was sold at. */
  f: number;
  m: number;
  why: string;
}

/** Rows strictly after the entry, up to entry + 24 h, as multiples of the entry price. */
function after(s: Signal, e: Entry): [number, number][] {
  return s.path.filter(([t]) => t > e.t && t <= e.t + DAY).map(([t, mc]) => [t, mc / e.p]);
}
/** The 24 h exit: the first recorded price at or after entry + 24 h. Tracking ends at a coin's age 24 h, which is
 * a few minutes before that for most entries, so the last recorded price is used instead (carried forward). */
function at24h(s: Signal, e: Entry): number {
  const late = s.path.find(([t]) => t >= e.t + DAY);
  if (late) return late[1] / e.p;
  let last = e.p;
  for (const [t, mc] of s.path) if (t > e.t && t <= e.t + DAY) last = mc;
  return last / e.p;
}

/** Grid exit: take-profit `tp` (multiple, limit fill at exactly that level), stop `sl` (fraction lost, filled at
 * the recorded price that breaches it), else 24 h. Stop checked before take-profit at each snapshot. */
export function exitGrid(s: Signal, e: Entry, tp: number, sl: number): Fill[] {
  for (const [, m] of after(s, e)) {
    if (m <= 1 - sl) return [{ f: 1, m, why: 'stop' }];
    if (m >= tp) return [{ f: 1, m: tp, why: 'take-profit' }];
  }
  return [{ f: 1, m: at24h(s, e), why: '24 h' }];
}

/** Reference: sell everything at the first recorded price at or after entry + 1 h (last price if tracking ended). */
export function exit1h(s: Signal, e: Entry): Fill[] {
  const rows = after(s, e);
  const r = rows.find(([t]) => t >= e.t + HOUR);
  const m = r ? r[1] : rows.length ? rows[rows.length - 1][1] : 1;
  return [{ f: 1, m, why: '1 h' }];
}

/**
 * Scale-out plan: 50% at +35% (TP1), 35% at +100% (TP2), the last 15% with a trailing stop 25% below the highest
 * recorded price (active once TP2 has filled), a hard stop at −25% from the ENTRY price on whatever is held, a time
 * exit (sell all at the next price) if TP1 has not filled within 20 min (cancelled once TP1 fills), 24 h exit.
 * Per snapshot, in this order: stop (trailing if TP2 filled, else hard), then time exit (only before TP1), then
 * take-profits (both may fill at one snapshot), then the highest price is updated.
 */
export function exitScale(s: Signal, e: Entry): Fill[] {
  const fills: Fill[] = [];
  let held = 1;
  let tp1 = false;
  let tp2 = false;
  let peak = 1;
  for (const [t, m] of after(s, e)) {
    if (tp2) {
      if (m <= 0.75 * peak) {
        fills.push({ f: held, m, why: 'trailing stop' });
        return fills;
      }
    } else if (m <= 0.75) {
      fills.push({ f: held, m, why: 'hard stop' });
      return fills;
    }
    if (!tp1 && t - e.t > 20 * MIN) {
      fills.push({ f: held, m, why: 'time exit' });
      return fills;
    }
    if (!tp1 && m >= 1.35) {
      fills.push({ f: 0.5, m: 1.35, why: 'TP1' });
      held -= 0.5;
      tp1 = true;
    }
    if (tp1 && !tp2 && m >= 2) {
      fills.push({ f: 0.35, m: 2, why: 'TP2' });
      held -= 0.35;
      tp2 = true;
    }
    peak = Math.max(peak, m);
  }
  fills.push({ f: held, m: at24h(s, e), why: '24 h' });
  return fills;
}

// ---------- models ----------
export interface Model {
  name: string;
  entry: 'old' | 'new';
  exit: (s: Signal, e: Entry) => Fill[];
}
export const TPS = [1.5, 2];
export const SLS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
export function models(): Model[] {
  const out: Model[] = [];
  for (const entry of ['old', 'new'] as const)
    for (const tp of TPS)
      for (const sl of SLS)
        out.push({ name: `${entry}-TP${Math.round((tp - 1) * 100)}-SL${Math.round(sl * 100)}`, entry, exit: (s, e) => exitGrid(s, e, tp, sl) });
  out.push({ name: 'A (old entry, sell at 1 h)', entry: 'old', exit: exit1h });
  out.push({ name: 'B (new entry, sell at 1 h)', entry: 'new', exit: exit1h });
  out.push({ name: 'C (old entry, scale-out)', entry: 'old', exit: exitScale });
  out.push({ name: 'D (new entry, scale-out)', entry: 'new', exit: exitScale });
  return out;
}

/** Net return of a set of fills: each sale pays the cost, the buy pays the cost. */
export const netReturn = (fills: Fill[], c: number) => fills.reduce((a, x) => a + x.f * x.m, 0) * (1 - c) * (1 - c) - 1;

// ---------- statistics ----------
/** Deterministic PRNG (mulberry32) so the bootstrap ranges are reproducible. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
export const median = (a: number[]) => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** Bootstrap 95% range of the mean, 10,000 resamples, fixed seed. */
export function bootMean(a: number[], seed = 1): [number, number] {
  if (a.length < 2) return [NaN, NaN];
  const r = rng(seed);
  const ms: number[] = [];
  for (let k = 0; k < 10_000; k++) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[Math.floor(r() * a.length)];
    ms.push(s / a.length);
  }
  ms.sort((x, y) => x - y);
  return [ms[249], ms[9749]];
}
/** Same stake on every trade, in entry-time order (no compounding; overlapping trades allowed): total P&L in stakes,
 * and the worst peak-to-trough fall of the running total, in stakes. */
export function equalStake(rets: { t: number; r: number }[]) {
  const s = [...rets].sort((a, b) => a.t - b.t);
  let cum = 0;
  let peak = 0;
  let dd = 0;
  for (const x of s) {
    cum += x.r;
    peak = Math.max(peak, cum);
    dd = Math.min(dd, cum - peak);
  }
  return { totalStakes: cum, worstDrawdownStakes: dd };
}
