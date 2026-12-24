/**
 * EXPLORATORY per-trade engine: the 28 models x 2 speeds x 2 tiny-trade variants, filled against real trades in
 * on-chain order. Rules: RULES.md sections 4-5. Prices are executed prices before fees (SOL per token).
 * The engine does no fetching itself: it asks a TradeSource for trades and fills.
 */
import type { Trade } from './chain.js';

export const SPEEDS = [2, 30] as const;
export const VARIANTS = ['filter', 'nofilter'] as const;
export type Variant = (typeof VARIANTS)[number];
export const MIN_SOL = 0.05;
export const TPS = [1.5, 2];
export const SLS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
export const ZONE = { min: 70.4, max: 78 };

export type ExitKind = { kind: 'grid'; tp: number; sl: number } | { kind: '1h' } | { kind: 'scale' };
export interface ModelDef {
  name: string;
  entry: 'old' | 'new';
  exit: ExitKind;
}
/** Same 28 models and names as rule-sets-2026-12/sim.ts. */
export function modelDefs(): ModelDef[] {
  const out: ModelDef[] = [];
  for (const entry of ['old', 'new'] as const)
    for (const tp of TPS) for (const sl of SLS) out.push({ name: `${entry}-TP${Math.round((tp - 1) * 100)}-SL${Math.round(sl * 100)}`, entry, exit: { kind: 'grid', tp, sl } });
  out.push({ name: 'A (old entry, sell at 1 h)', entry: 'old', exit: { kind: '1h' } });
  out.push({ name: 'B (new entry, sell at 1 h)', entry: 'new', exit: { kind: '1h' } });
  out.push({ name: 'C (old entry, scale-out)', entry: 'old', exit: { kind: 'scale' } });
  out.push({ name: 'D (new entry, scale-out)', entry: 'new', exit: { kind: 'scale' } });
  return out;
}

export interface Fill {
  f: number;
  m: number;
  why: string;
  t: number;
  approx?: boolean;
}
export interface Position {
  model: ModelDef;
  speed: number;
  variant: Variant;
  status: 'pending' | 'open' | 'done' | 'skip';
  skip?: string;
  entryT?: number;
  entryP?: number;
  fills: Fill[];
  held: number;
  tp1: boolean;
  tp2: boolean;
  peak: number;
  /** market exit triggered, waiting for its fill lookup */
}

/** What the engine needs from the data layer. All times in seconds (block time). */
export interface TradeSource {
  /** First trade at or after t0 (and at or before `until`) matching `pred`, or null. May fetch. */
  firstFrom(t0: number, until: number, pred: (t: Trade) => boolean): Promise<Trade | null>;
  /** Last trade at or before t, or null. May fetch. */
  lastAtOrBefore(t: number): Promise<Trade | null>;
}

export interface EntryInfo {
  old: { t: number; p: number } | string;
  /** per speed */
  neu: Record<number, { t: number; p: number } | string>;
}

const q = (t: Trade, v: Variant) => v === 'nofilter' || t.sol >= MIN_SOL;

/** Market exit fill: the first sell at or after trigger + d; no sell within 10 min -> first trade either side up to
 * `until`; none -> last trade price at or before the trigger time. */
export async function marketFill(src: TradeSource, trigger: number, d: number, until: number): Promise<{ p: number; t: number; how: string } | null> {
  const t0 = trigger + d;
  const s = await src.firstFrom(t0, Math.min(t0 + 600, until), (t) => t.buy === 0);
  if (s) return { p: s.price, t: s.bt, how: 'sell' };
  const a = await src.firstFrom(t0, until, () => true);
  if (a) return { p: a.price, t: a.bt, how: 'any' };
  const l = await src.lastAtOrBefore(t0);
  return l ? { p: l.price, t: t0, how: 'last' } : null;
}

export class Engine {
  pos: Position[] = [];
  /** timers: [time, position index, kind] */
  private timers: { at: number; i: number; kind: '20m' | '1h' | '24h' }[] = [];
  crash: { entry: number | null; entryT: number | null; t20: number | null; t75: number | null } = { entry: null, entryT: null, t20: null, t75: null };
  newExpiry: number;
  constructor(
    private src: TradeSource,
    private S: number,
    private p0: number,
    zoneOk: boolean,
  ) {
    this.newExpiry = S + 240;
    for (const model of modelDefs())
      for (const speed of SPEEDS)
        for (const variant of VARIANTS) {
          const p: Position = { model, speed, variant, status: 'pending', fills: [], held: 1, tp1: false, tp2: false, peak: 0 };
          if (model.entry === 'new' && !zoneOk) (p.status = 'skip'), (p.skip = 'outside zone');
          this.pos.push(p);
        }
  }
  /** Old entry, found by the driver (same for both speeds). */
  setOld(e: { t: number; p: number } | string) {
    for (const [i, p] of this.pos.entries()) if (p.model.entry === 'old' && p.status === 'pending') typeof e === 'string' ? ((p.status = 'skip'), (p.skip = e)) : this.open(i, e.t, e.p);
    if (typeof e !== 'string') (this.crash.entry = e.p), (this.crash.entryT = e.t);
  }
  private open(i: number, t: number, price: number) {
    const p = this.pos[i];
    p.status = 'open';
    p.entryT = t;
    p.entryP = price;
    p.peak = price;
    this.timers.push({ at: t + 86_400, i, kind: '24h' });
    if (p.model.exit.kind === '1h') this.timers.push({ at: t + 3600, i, kind: '1h' });
    if (p.model.exit.kind === 'scale') this.timers.push({ at: t + 1200, i, kind: '20m' });
    this.timers.sort((a, b) => a.at - b.at);
  }
  private async marketExit(i: number, trigger: number, why: string, approxP?: number) {
    const p = this.pos[i];
    if (approxP !== undefined) {
      p.fills.push({ f: p.held, m: approxP / p.entryP!, why, t: trigger, approx: true });
    } else {
      const f = await marketFill(this.src, trigger, p.speed, p.entryT! + 86_400 + 3600);
      p.fills.push({ f: p.held, m: f ? f.p / p.entryP! : 1, why: f ? why : `${why} (no price)`, t: f?.t ?? trigger });
    }
    p.held = 0;
    p.status = 'done';
  }
  /** Fire every timer due at or before t (timers in an unobserved stretch fire too: fills are looked up). */
  async fireTimers(t: number) {
    while (this.timers.length && this.timers[0].at <= t) {
      const tm = this.timers.shift()!;
      const p = this.pos[tm.i];
      if (p.status !== 'open') continue;
      if (tm.kind === '20m' && p.tp1) continue;
      if (tm.kind === '1h' || tm.kind === '24h' || tm.kind === '20m') await this.marketExit(tm.i, tm.at, tm.kind === '20m' ? 'time exit' : tm.kind === '1h' ? '1 h' : '24 h');
    }
    if (t > this.newExpiry) for (const p of this.pos) if (p.model.entry === 'new' && p.status === 'pending') (p.status = 'skip'), (p.skip = 'not filled');
  }
  /** Process one trade (trades must arrive in on-chain order; trades in unobserved stretches are never passed). */
  async trade(t: Trade) {
    await this.fireTimers(t.bt - 1e-9);
    // new entry limit orders
    for (const [i, p] of this.pos.entries()) {
      if (p.status !== 'pending' || p.model.entry !== 'new') continue;
      if (t.bt < this.S + p.speed || t.bt > this.newExpiry) continue;
      if (t.price <= this.p0 * 0.8) {
        if (t.price < this.p0 * 0.65) (p.status = 'skip'), (p.skip = 'gapped past limit');
        else this.open(i, t.bt, this.p0 * 0.8);
      }
    }
    // crash tracking (old entry, qualifying trades)
    const ce = this.crash.entry;
    if (ce && t.sol >= MIN_SOL && t.bt >= this.crash.entryT!) {
      if (this.crash.t20 === null && t.price <= 0.8 * ce) this.crash.t20 = t.bt;
      if (this.crash.t75 === null && t.price <= 0.25 * ce) this.crash.t75 = t.bt;
    }
    for (const [i, p] of this.pos.entries()) {
      if (p.status !== 'open' || t.bt < p.entryT! + p.speed) continue;
      const ok = q(t, p.variant);
      const e = p.entryP!;
      const x = p.model.exit;
      if (x.kind === 'grid') {
        if (ok && t.price <= e * (1 - x.sl)) await this.marketExit(i, t.bt, 'stop');
        else if (ok && t.price >= e * x.tp) p.fills.push({ f: 1, m: x.tp, why: 'take-profit', t: t.bt }), (p.held = 0), (p.status = 'done');
        continue;
      }
      if (x.kind === 'scale') {
        if (p.tp2 ? ok && t.price <= 0.75 * p.peak : ok && t.price <= 0.75 * e) {
          await this.marketExit(i, t.bt, p.tp2 ? 'trailing stop' : 'hard stop');
          continue;
        }
        if (ok && !p.tp1 && t.price >= 1.35 * e) p.fills.push({ f: 0.5, m: 1.35, why: 'TP1', t: t.bt }), (p.held -= 0.5), (p.tp1 = true);
        if (ok && p.tp1 && !p.tp2 && t.price >= 2 * e) p.fills.push({ f: 0.35, m: 2, why: 'TP2', t: t.bt }), (p.held -= 0.35), (p.tp2 = true);
      }
      if (ok && t.price > p.peak) p.peak = t.price;
    }
    // peak for positions not yet live still tracks qualifying prices since entry
    for (const p of this.pos) if (p.status === 'open' && t.bt >= p.entryT! && t.bt < p.entryT! + p.speed && q(t, p.variant) && t.price > p.peak) p.peak = t.price;
  }
  /** Price levels (SOL per token) that matter now: open positions' stops/TPs/trailing, pending new-entry limit,
   * crash-tracking levels. Used by the driver to decide which unobserved stretches to fetch. */
  levels(now: number): number[] {
    const L: number[] = [];
    for (const p of this.pos) {
      if (p.status === 'pending' && p.model.entry === 'new' && now <= this.newExpiry) L.push(this.p0 * 0.8);
      if (p.status !== 'open') continue;
      const e = p.entryP!;
      const x = p.model.exit;
      if (x.kind === 'grid') L.push(e * (1 - x.sl), e * x.tp);
      if (x.kind === 'scale') {
        if (p.tp2) L.push(0.75 * p.peak);
        else L.push(0.75 * e, p.tp1 ? 2 * e : 1.35 * e);
      }
    }
    if (this.crash.entry) {
      if (this.crash.t20 === null) L.push(0.8 * this.crash.entry);
      if (this.crash.t75 === null) L.push(0.25 * this.crash.entry);
    }
    return [...new Set(L.map((x) => +x.toPrecision(10)))];
  }
  /** After a capped (truncated) stretch: a known price point beyond a level counts as passed, filled approximately. */
  async approxAt(t: number, v: number) {
    for (const [i, p] of this.pos.entries()) {
      if (p.status === 'pending' && p.model.entry === 'new' && t >= this.S + p.speed && t <= this.newExpiry && v <= this.p0 * 0.8) {
        if (v < this.p0 * 0.65) (p.status = 'skip'), (p.skip = 'gapped past limit');
        else this.open(i, t, this.p0 * 0.8), (p.fills = []);
        continue;
      }
      if (p.status !== 'open' || t < p.entryT! + p.speed) continue;
      const e = p.entryP!;
      const x = p.model.exit;
      if (x.kind === 'grid') {
        if (v <= e * (1 - x.sl)) await this.marketExit(i, t, 'stop', v);
        else if (v >= e * x.tp) p.fills.push({ f: 1, m: x.tp, why: 'take-profit', t, approx: true }), (p.held = 0), (p.status = 'done');
      } else if (x.kind === 'scale') {
        if (p.tp2 ? v <= 0.75 * p.peak : v <= 0.75 * e) await this.marketExit(i, t, p.tp2 ? 'trailing stop' : 'hard stop', v);
        else {
          if (!p.tp1 && v >= 1.35 * e) p.fills.push({ f: 0.5, m: 1.35, why: 'TP1', t, approx: true }), (p.held -= 0.5), (p.tp1 = true);
          if (p.tp1 && !p.tp2 && v >= 2 * e) p.fills.push({ f: 0.35, m: 2, why: 'TP2', t, approx: true }), (p.held -= 0.35), (p.tp2 = true);
        }
      }
    }
  }
  anythingOpen(now: number) {
    return this.pos.some((p) => p.status === 'open' || (p.status === 'pending' && (p.model.entry === 'old' || now <= this.newExpiry)));
  }
  pendingTimers() {
    return this.timers.length;
  }
}

/** Net return: each sale pays the cost, the buy pays the cost (same formula as rule-sets-2026-12). */
export const netReturn = (fills: { f: number; m: number }[], c: number) => fills.reduce((a, x) => a + x.f * x.m, 0) * (1 - c) * (1 - c) - 1;
