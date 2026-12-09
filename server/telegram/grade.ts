/**
 * Grades one Telegram call against minute candles (Study II; rules follow docs/study-protocol.md).
 * Candles are sparse (minutes without trades are missing), so a price at time t is the close of
 * the last candle that ended at or before t ("carry forward").
 * Pure functions only, so every rule is unit-tested.
 */

/** [startSec, open, high, low, close] — GeckoTerminal's OHLCV order (volume ignored). */
export type Candle = [number, number, number, number, number, ...number[]];

export const ENTRY_DELAY_MS = 60_000;
/** No trade within this long after the entry time → "no price" (counted in coverage, not dropped). */
export const MAX_ENTRY_WAIT_MS = 30 * 60_000;
const HOUR = 3_600_000;

export interface CallGrade {
  status: 'graded' | 'no_price';
  entryT?: number;
  entryPrice?: number;
  /** ms between the intended entry (call + 60 s) and the first trade used for entry. */
  entryLagMs?: number;
  mult1h?: number | null;
  mult6h?: number | null;
  mult24h?: number | null;
  maxMult24h?: number;
  hit2x?: boolean;
  hit5x?: boolean;
  hit10x?: boolean;
  minutesToPeak?: number;
  /** Price change in the hour before the call (late-call measure); null when no earlier trade. */
  preRun1h?: number | null;
  /** Price 24 h after entry is under 10% of entry (a 90%+ loss). */
  collapsed24h?: boolean;
}

/** Close of the last candle that ended at or before tMs, or null. Candles must be sorted by time. */
export function priceAt(candles: Candle[], tMs: number): number | null {
  let p: number | null = null;
  for (const c of candles) {
    if ((c[0] + 60) * 1000 <= tMs) p = c[4];
    else break;
  }
  return p;
}

export function gradeCall(candlesIn: Candle[], callT: number, nowMs = Date.now()): CallGrade {
  const candles = [...candlesIn].sort((a, b) => a[0] - b[0]);
  const want = callT + ENTRY_DELAY_MS;
  // Entry: the price standing at call + 60 s; if the last trade before that is older than the
  // call itself, wait for the first trade after it (a real buyer could not get an older price).
  const before = candles.filter((c) => (c[0] + 60) * 1000 <= want);
  const last = before.at(-1);
  let entryT: number, entryPrice: number;
  if (last && (last[0] + 60) * 1000 > callT - MAX_ENTRY_WAIT_MS) {
    entryT = want;
    entryPrice = last[4];
  } else {
    const next = candles.find((c) => c[0] * 1000 >= want);
    if (!next || next[0] * 1000 - want > MAX_ENTRY_WAIT_MS) return { status: 'no_price' };
    entryT = next[0] * 1000;
    entryPrice = next[1];
  }
  if (!(entryPrice > 0)) return { status: 'no_price' };

  const end = entryT + 24 * HOUR;
  const after = candles.filter((c) => c[0] * 1000 >= entryT && c[0] * 1000 < end);
  let peak = entryPrice, peakT = entryT;
  for (const c of after) if (c[2] > peak) (peak = c[2]), (peakT = c[0] * 1000);
  const at = (h: number) => (entryT + h * HOUR <= nowMs ? (priceAt(candles, entryT + h * HOUR) ?? entryPrice) / entryPrice : null);
  const pre = priceAt(candles, callT - HOUR);
  const atCall = priceAt(candles, callT);
  const maxMult = peak / entryPrice;
  const m24 = at(24);
  return {
    status: 'graded',
    entryT,
    entryPrice,
    entryLagMs: entryT - want,
    mult1h: at(1),
    mult6h: at(6),
    mult24h: m24,
    maxMult24h: maxMult,
    hit2x: maxMult >= 2,
    hit5x: maxMult >= 5,
    hit10x: maxMult >= 10,
    minutesToPeak: Math.round((peakT - entryT) / 60_000),
    preRun1h: pre && atCall ? atCall / pre - 1 : null,
    collapsed24h: m24 !== null && m24 < 0.1,
  };
}
