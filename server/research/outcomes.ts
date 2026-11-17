/**
 * Outcome maths for the backtest (see docs/study-protocol.md). Pure functions
 * only, so every rule is unit-tested.
 *
 * Series are a coin's snapshots in time order. Snapshots are written when the
 * coin's state changes (plus fixed checkpoints), so the value at any moment is
 * the last snapshot at or before it ("carry forward").
 */

export interface Point {
  /** Epoch ms. */
  t: number;
  /** Market cap in SOL (SOL-denominated so SOL's own price moves don't count). */
  mcap: number;
  /** Score recorded live at this snapshot (null when not scored). */
  score?: number | null;
}

export interface Signal {
  threshold: number;
  signalT: number;
  entryT: number;
  entryMcap: number;
}

export const HOUR = 3_600_000;
export const MIN_ENTRY_DELAY_MS = 60_000;

/** Wilson score interval for k successes out of n (95% by default). */
export function wilson(k: number, n: number, z = 1.96): { p: number; lo: number; hi: number } {
  if (n <= 0) return { p: 0, lo: 0, hi: 0 };
  const p = k / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

/** Value at time t: the last point at or before t (null if t is before the first point). */
export function valueAt(series: Point[], t: number): number | null {
  let v: number | null = null;
  for (const p of series) {
    if (p.t > t) break;
    v = p.mcap;
  }
  return v;
}

/**
 * First time the live score reached `threshold` (once per coin per threshold).
 * Entry is the first snapshot at least `delayMs` later, so no trade uses the
 * snapshot that produced the signal. If no snapshot follows, the entry is the
 * carried-forward value at signalT + delay (the coin went quiet).
 */
export function firstSignal(series: Point[], threshold: number, delayMs = MIN_ENTRY_DELAY_MS): Signal | null {
  const i = series.findIndex((p) => typeof p.score === 'number' && p.score >= threshold);
  if (i < 0) return null;
  const signalT = series[i].t;
  const entryT = signalT + delayMs;
  const after = series.find((p) => p.t >= entryT);
  const entryMcap = after ? after.mcap : valueAt(series, entryT);
  if (entryMcap === null || entryMcap <= 0) return null;
  return { threshold, signalT, entryT: after ? after.t : entryT, entryMcap };
}

export interface Outcome {
  /** Multiple of entry at each horizon (carry-forward). */
  at1h: number;
  at6h: number;
  at24h: number;
  /** Highest multiple seen within 24h after entry (snapshot resolution, so conservative). */
  max24h: number;
  hit2x: boolean;
  hit5x: boolean;
  hit10x: boolean;
}

export function outcomeOf(series: Point[], entryT: number, entryMcap: number): Outcome {
  const end = entryT + 24 * HOUR;
  let max = 1;
  for (const p of series) if (p.t > entryT && p.t <= end) max = Math.max(max, p.mcap / entryMcap);
  const at = (h: number) => (valueAt(series, entryT + h * HOUR) ?? entryMcap) / entryMcap;
  return { at1h: at(1), at6h: at(6), at24h: at(24), max24h: max, hit2x: max >= 2, hit5x: max >= 5, hit10x: max >= 10 };
}

export interface ExitRule {
  takeProfit: number; // e.g. 1 = +100%
  stopLoss: number; // e.g. -0.5 = -50%
  /** Round-trip cost per side (slippage + fees), e.g. 0.02. */
  costPerSide: number;
  horizonMs: number;
}

export const DEFAULT_EXIT: ExitRule = { takeProfit: 1, stopLoss: -0.5, costPerSide: 0.02, horizonMs: 24 * HOUR };

/**
 * Net return of a simple, tradable rule: exit at the first snapshot that reaches
 * take-profit or stop-loss (at that snapshot's actual value, which may gap past
 * the level), otherwise at the horizon. Costs are charged on entry and exit.
 */
export function simulateExit(series: Point[], entryT: number, entryMcap: number, rule: ExitRule = DEFAULT_EXIT): { ret: number; reason: 'tp' | 'sl' | 'time' } {
  const end = entryT + rule.horizonMs;
  let mult: number | null = null;
  let reason: 'tp' | 'sl' | 'time' = 'time';
  for (const p of series) {
    if (p.t <= entryT || p.t > end) continue;
    const m = p.mcap / entryMcap;
    if (m - 1 >= rule.takeProfit) {
      mult = m;
      reason = 'tp';
      break;
    }
    if (m - 1 <= rule.stopLoss) {
      mult = m;
      reason = 'sl';
      break;
    }
  }
  if (mult === null) mult = (valueAt(series, end) ?? entryMcap) / entryMcap;
  const net = mult * (1 - rule.costPerSide) * (1 - rule.costPerSide) - 1;
  return { ret: net, reason };
}
