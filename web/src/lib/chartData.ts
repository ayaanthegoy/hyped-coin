/**
 * Pure helpers for the pop-up's TradingView Lightweight Charts view (kept apart from the component so they can be
 * tested without a browser).
 */
import { robustRange, type Candle } from './coinView';

/** One chart slot: a candle, or an empty slot for an interval with no data (keeps the time axis honest). */
export type ChartBar = { time: number; open: number; high: number; low: number; close: number } | { time: number };

/**
 * Candles to chart bars, time in seconds. Missing intervals between candles become empty slots, so a gap (page
 * hidden, coin quiet on snapshots) shows as space rather than candles pressed together. `index[i]` is the candle
 * behind bar i, or -1 for an empty slot. Very long gaps are capped at `maxFill` empty slots each.
 */
export function toChartBars(candles: Candle[], intervalMs: number, maxFill = 2_000): { bars: ChartBar[]; index: number[] } {
  const bars: ChartBar[] = [];
  const index: number[] = [];
  let prev: number | null = null;
  candles.forEach((c, i) => {
    if (prev !== null) {
      const missing = Math.round((c.t - prev) / intervalMs) - 1;
      const fill = Math.min(missing, maxFill);
      // When capped, keep the most recent empty slots before this candle.
      for (let k = missing - fill + 1; k <= missing; k++) {
        bars.push({ time: (prev + k * intervalMs) / 1000 });
        index.push(-1);
      }
    }
    bars.push({ time: c.t / 1000, open: c.o, high: c.h, low: c.l, close: c.c });
    index.push(i);
    prev = c.t;
  });
  return { bars, index };
}

/**
 * Axis money: 3 significant figures, so neighbouring ticks don't print the same label; with `spanUsd` (the visible
 * range) more decimals when the range is narrow, so ticks about a tenth of it apart still differ.
 */
export function axisMoney(usd: number, unit: 'usd' | 'sol', solUsd: number | null, spanUsd?: number): string {
  if (!Number.isFinite(usd)) return '';
  const fmt = (v: number, div: number) => {
    const a = Math.abs(v);
    let d = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : -1;
    if (spanUsd && spanUsd > 0) {
      const step = spanUsd / div / 10;
      const need = Math.min(6, Math.max(0, Math.ceil(-Math.log10(step))));
      d = Math.max(d, need);
    }
    return d < 0 ? v.toPrecision(3) : v.toFixed(d);
  };
  if (unit === 'sol' && solUsd) return `${fmt(usd / solUsd, solUsd)} SOL`;
  const a = Math.abs(usd);
  if (a >= 1e9) return `$${fmt(usd / 1e9, 1e9)}B`;
  if (a >= 1e6) return `$${fmt(usd / 1e6, 1e6)}M`;
  if (a >= 1e3) return `$${fmt(usd / 1e3, 1e3)}K`;
  return `$${fmt(usd, 1)}`;
}

/**
 * The price range to show for the bars in [from, to] (logical indices): the robust body-based range (one reversing
 * spike can't flatten the rest; it is drawn clipped), then fitted to where most candles in view are: with 8 or more
 * candles in view, a few far-off levels (under 10% of them, e.g. sparse snapshots from before a jump) may widen the
 * range only by 3× the span of the middle 80%, so a coin that barely moved isn't drawn as a flat line. Those candles
 * are drawn clipped and counted for the note; values are never changed. Returns prices (not logs).
 */
export function visibleRange(candles: Candle[], index: number[], from: number, to: number, log: boolean): { min: number; max: number; big: Set<number> } | null {
  const ids: number[] = [];
  for (let i = Math.max(0, Math.floor(from)); i <= Math.min(index.length - 1, Math.ceil(to)); i++) if (index[i] >= 0) ids.push(index[i]);
  if (!ids.length) return null;
  const cs = ids.map((i) => candles[i]);
  const { range, big } = robustRange(cs, log);
  let { lo, hi } = range;
  const f = log ? Math.log : (v: number) => v;
  if (cs.length >= 8) {
    const closes = cs.map((c) => f(c.c)).sort((a, b) => a - b);
    const k = Math.max(1, Math.floor(cs.length * 0.1));
    const qlo = closes[k];
    const qhi = closes[closes.length - 1 - k];
    const mid = (qlo + qhi) / 2;
    const span = Math.max(qhi - qlo, log ? Math.log(1.02) : Math.abs(mid) * 0.02);
    lo = Math.max(lo, qlo - 3 * span);
    hi = Math.min(hi, qhi + 3 * span);
  }
  const min = log ? Math.exp(lo) : lo;
  const max = log ? Math.exp(hi) : hi;
  const clipped = new Set<number>();
  cs.forEach((c, j) => {
    const body = [Math.min(c.o, c.c), Math.max(c.o, c.c)];
    if ((big.has(j) && (c.h > max || c.l < min)) || body[1] > max || body[0] < min) clipped.add(ids[j]);
  });
  return { min, max, big: clipped };
}

// ── Pop-up chart extras (round 2) ───────────────────────────
/** Range buttons. `null` = All. */
export const CHART_RANGES: { label: string; ms: number | null }[] = [
  { label: '15m', ms: 15 * 60_000 },
  { label: '1h', ms: 60 * 60_000 },
  { label: '6h', ms: 6 * 60 * 60_000 },
  { label: '24h', ms: 24 * 60 * 60_000 },
  { label: 'All', ms: null },
];

/** A range is offered only when the candles reach back (nearly) that far: at least 90% of it. */
export function rangeAvailable(candles: readonly Candle[], ms: number | null): boolean {
  if (!candles.length) return false;
  if (ms === null) return true;
  return candles[candles.length - 1].t - candles[0].t >= ms * 0.9;
}

/** Simple moving average of the closes over `n` candles (only where `n` candles exist). */
export function sma(candles: readonly Candle[], n: number): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].c;
    if (i >= n) sum -= candles[i - n].c;
    if (i >= n - 1) out.push({ t: candles[i].t, v: sum / n });
  }
  return out;
}

/**
 * Where a collapse shows on the chart: the first candle after the highest high that closes at or below 20% of it.
 * Null when the drawn candles never fall 80% from their high (the board's flag may come from data before the chart).
 */
export function collapseAt(candles: readonly Candle[]): number | null {
  if (candles.length < 2) return null;
  let hiI = 0;
  for (let i = 1; i < candles.length; i++) if (candles[i].h > candles[hiI].h) hiI = i;
  const limit = candles[hiI].h * 0.2;
  for (let i = hiI + 1; i < candles.length; i++) if (candles[i].c <= limit) return candles[i].t;
  return null;
}
