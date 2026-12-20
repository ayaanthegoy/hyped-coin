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

/** Axis money: 3 significant figures, so neighbouring ticks don't print the same label. */
export function axisMoney(usd: number, unit: 'usd' | 'sol', solUsd: number | null): string {
  if (!Number.isFinite(usd)) return '';
  const sig = (v: number) => {
    const a = Math.abs(v);
    return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toPrecision(3);
  };
  if (unit === 'sol' && solUsd) return `${sig(usd / solUsd)} SOL`;
  const a = Math.abs(usd);
  if (a >= 1e9) return `$${sig(usd / 1e9)}B`;
  if (a >= 1e6) return `$${sig(usd / 1e6)}M`;
  if (a >= 1e3) return `$${sig(usd / 1e3)}K`;
  return `$${sig(usd)}`;
}

/**
 * The price range to show for the bars in [from, to] (logical indices): the robust body-based range (one reversing
 * spike can't flatten the rest; it is drawn clipped). Returns prices (not logs) and which candles are clipped big moves.
 */
export function visibleRange(candles: Candle[], index: number[], from: number, to: number, log: boolean): { min: number; max: number; big: Set<number> } | null {
  const ids: number[] = [];
  for (let i = Math.max(0, Math.floor(from)); i <= Math.min(index.length - 1, Math.ceil(to)); i++) if (index[i] >= 0) ids.push(index[i]);
  if (!ids.length) return null;
  const cs = ids.map((i) => candles[i]);
  const { range, big } = robustRange(cs, log);
  const min = log ? Math.exp(range.lo) : range.lo;
  const max = log ? Math.exp(range.hi) : range.hi;
  const clipped = new Set<number>();
  for (const j of big) {
    const c = cs[j];
    if (c.h > max || c.l < min) clipped.add(ids[j]);
  }
  return { min, max, big: clipped };
}
