/**
 * Coin tiles and pop-up: pure display helpers (unit-tested in tests/coinView.test.ts). Presentation only: state,
 * badge and reason text, the in-browser market-cap history behind the charts, chart paths, the stable tile order
 * and the dead / tier view filters. Nothing here changes a score, signal, grade or filter rule.
 */
import type { BoardRow } from '../../../shared/types';
import { signalView } from './display';

const MIN = 60_000;

// ── Coin state ─────────────────────────────────────────────────────────────
/** Current tier when the signal is current (fresh and not collapsed), else null. Same rule as the board badge. */
export function activeTier(r: BoardRow, now: number): number | null {
  const v = signalView(r, now);
  return v?.tone === 'active' && r.signal && r.signal >= 60 ? r.signal : null;
}
export const redFlag = (r: BoardRow) => r.safety?.grade === 'red';
export const realWarnings = (r: BoardRow) => (r.warnings ?? []).filter((w) => !w.neutral);
export const displayName = (r: { symbol: string | null; name: string | null; mint: string }) => r.symbol || r.name || r.mint.slice(0, 6);

export type CoinState = 'signal' | 'warn' | 'danger' | 'neutral';

/** A red flag or collapse always wins: a flagged coin never looks like a clean signal. */
export function coinState(r: BoardRow, now: number): CoinState {
  if (redFlag(r) || r.collapsed) return 'danger';
  if (realWarnings(r).length) return 'warn';
  if (activeTier(r, now)) return 'signal';
  return 'neutral';
}

/** Tile badge, always with a symbol or word so state never relies on colour. */
export function badgeText(r: BoardRow, now: number): string {
  if (redFlag(r)) return '✕ Red flag';
  if (r.collapsed) return '✕ Collapsed';
  const tier = activeTier(r, now);
  if (tier) return `${realWarnings(r).length ? '! ' : ''}Signal ${tier}`;
  return 'No signal';
}

/** One reason line: the red flag, the collapse, the first untested warning, or the safety result. */
export function reasonLine(r: BoardRow, safetyLocked: boolean): { text: string; tone: CoinState } {
  if (redFlag(r)) return { text: `✕ Red flags · safety ${r.safety!.score} of 100`, tone: 'danger' };
  if (r.collapsed) return { text: `✕ Down ${Math.round(r.drawdownPct ?? 80)}% from its highest seen market cap`, tone: 'danger' };
  const w = realWarnings(r);
  if (w.length) return { text: `! ${w[0].text}${w.length > 1 ? ` (+${w.length - 1} more)` : ''} · untested`, tone: 'warn' };
  if (safetyLocked) return { text: 'Safety score needs Pro', tone: 'neutral' };
  if (r.safety) return { text: `No red flags · safety ${r.safety.score}`, tone: 'neutral' };
  return { text: 'Safety not checked yet', tone: 'neutral' };
}

/** "$25,000" read aloud as "25 thousand dollars". */
export function spokenMoney(usd: number | null): string {
  if (usd === null) return 'market cap unknown';
  const a = Math.abs(usd);
  if (a >= 1e9) return `${+(usd / 1e9).toFixed(1)} billion dollars`;
  if (a >= 1e6) return `${+(usd / 1e6).toFixed(1)} million dollars`;
  if (a >= 1e3) return `${Math.round(usd / 1e3)} thousand dollars`;
  return `${Math.round(usd)} dollars`;
}

/** Extra words after the visible ticker in a tile's accessible name. */
export function tileNameDetail(r: BoardRow, now: number): string {
  const parts: string[] = [];
  const tier = activeTier(r, now);
  if (redFlag(r)) parts.push(`red flags, safety ${r.safety!.score}`);
  if (r.collapsed) parts.push(`collapsed, ${Math.round(r.drawdownPct ?? 80)}% below its peak`);
  if (tier) parts.push(`signal ${tier}`);
  else if (!redFlag(r) && !r.collapsed) parts.push('no signal');
  const w = realWarnings(r).length;
  if (w) parts.push(`${w} untested warning${w === 1 ? '' : 's'}`);
  const mv = mcView(r);
  parts.push(mv === 'hidden' ? 'market cap unreliable' : mv === 'mayhem-not-sent' ? 'market cap not sent yet' : `market cap ${spokenMoney(r.mcUsd)}`);
  parts.push('open details');
  return `, ${parts.join(', ')}`;
}

/** Known dead: the trade feed saw no trades and no volume in 5 minutes. Unknown activity is not "dead". */
export const isDead = (r: BoardRow) => r.vol5mUsd === 0 && (r.buys5m ?? 0) === 0 && (r.sells5m ?? 0) === 0 && r.buys5m !== null;

// ── In-browser history (charts) ────────────────────────────────────────────
/**
 * One sample per refresh. `v`: market cap in USD as received. `p`: the coin's own price measure: market cap in SOL
 * for coins on the bonding curve (it moves only when someone trades), USD for DexScreener rows (graduated coins,
 * priced in USD). Candles and changes use `p`, so a SOL/USD move never draws a candle on a coin nobody traded.
 */
export type Point = { t: number; v: number; p: number };
export const HISTORY_MS = 10 * MIN;

/** Price measure for one board row (see Point). Null when the market cap can't be used. */
export function priceOf(r: BoardRow, solUsd: number | null): { v: number; p: number } | null {
  if (r.mcUsd === null || !(r.mcUsd > 0) || (r.mcIssue && !r.mayhem)) return null;
  if (r.source === 'dexscreener' || !solUsd) return { v: r.mcUsd, p: r.mcUsd };
  // Round to the recorder's own precision so float noise from the USD conversion isn't a "trade".
  return { v: r.mcUsd, p: Math.round((r.mcUsd / solUsd) * 1e4) / 1e4 };
}

/**
 * Adds this refresh's market caps for the coins we keep (visible + watched + open), drops points older than 10
 * minutes and every coin no longer kept. Inconsistent or missing market caps add no point. Mutates and returns `h`.
 */
export function recordHistory(h: Map<string, Point[]>, rows: BoardRow[], keep: Set<string>, now: number, solUsd: number | null = null): Map<string, Point[]> {
  for (const [m, pts] of [...h]) {
    if (!keep.has(m)) h.delete(m);
    else if (pts.length && pts[0].t < now - HISTORY_MS) h.set(m, pts.filter((p) => p.t >= now - HISTORY_MS));
  }
  for (const r of rows) {
    if (!keep.has(r.mint)) continue;
    const q = priceOf(r, solUsd);
    if (!q) continue;
    // A new array each time, so memoised charts see the change.
    const old = h.get(r.mint) ?? [];
    const last = old[old.length - 1];
    const pts = (!last || now > last.t ? [...old, { t: now, ...q }] : old).filter((p) => p.t >= now - HISTORY_MS);
    h.set(r.mint, pts);
  }
  return h;
}

/** Change (%) of the coin's price from the latest point to the last point at least `ms` earlier; null when too short. */
export function changeOver(pts: Point[] | undefined, ms: number): number | null {
  if (!pts || pts.length < 2) return null;
  const last = pts[pts.length - 1];
  let ref: Point | null = null;
  for (const p of pts) if (p.t <= last.t - ms) ref = p;
  return ref && ref.p > 0 ? ((last.p - ref.p) / ref.p) * 100 : null;
}

/** True when the price never moved across the samples (nobody traded while this page watched). */
export const isFlat = (pts: Point[] | undefined) => !pts || pts.length < 2 || pts.every((x) => x.p === pts[0].p);

/**
 * How to show a coin's market cap and curve. Checked 20 Dec against DexScreener: for mayhem coins flagged
 * "inconsistent" the market cap matched (23 of 24) and only the curve % was wrong (standard-curve fallback), so
 * only the curve is unknown. Other flagged coins: the market cap itself is unreliable and stays hidden.
 * The board currently blanks the market cap of every flagged coin; a mayhem coin then says so plainly.
 */
export type McView = 'ok' | 'curve-unknown' | 'mayhem-not-sent' | 'hidden';
export function mcView(r: BoardRow): McView {
  if (!r.mcIssue) return 'ok';
  if (r.mayhem) return r.mcUsd !== null ? 'curve-unknown' : 'mayhem-not-sent';
  return 'hidden';
}

/** Change with sign and arrow, so it never relies on colour: "▲ +2.1%", "▼ −1.3%", "0.0%". */
export function changeText(v: number, digits = 1): string {
  const r = Number(v.toFixed(digits));
  if (r === 0) return `${(0).toFixed(digits)}%`;
  return `${r > 0 ? '▲ +' : '▼ −'}${Math.abs(r).toFixed(digits)}%`;
}

/** Text over a flat chart: no trade moved the price while this page watched. */
export function flatText(r: BoardRow, pts: Point[] | undefined): string | null {
  if (!isFlat(pts) || !pts?.length) return null;
  if (r.source === 'dexscreener') return 'No price change yet · updates about every minute';
  const createdAfterOpen = r.createdAt !== null && r.createdAt >= pts[0].t - 5_000;
  if (createdAfterOpen || (r.buys5m === 0 && r.sells5m === 0)) return 'No trades yet';
  return 'No trades since you opened the page';
}

// ── Candles ────────────────────────────────────────────────────────────────
/** OHLC from the samples in one interval; `n` samples. Open = first sample, close = last (no carried values). */
export type Candle = { t: number; o: number; h: number; l: number; c: number; n: number };
export const MIN_CANDLES = 2;

export function buildCandles(pts: Point[], intervalMs: number): Candle[] {
  const out: Candle[] = [];
  for (const x of pts) {
    const t = Math.floor(x.t / intervalMs) * intervalMs;
    const c = out[out.length - 1];
    if (c && c.t === t) {
      c.h = Math.max(c.h, x.p);
      c.l = Math.min(c.l, x.p);
      c.c = x.p;
      c.n++;
    } else out.push({ t, o: x.p, h: x.p, l: x.p, c: x.p, n: 1 });
  }
  return out;
}

/** Smallest visible price range: 1% of the price, so float-level wiggles draw flat and a flat series sits centred. */
export const MIN_RANGE = 0.01;

export interface CandleGeom {
  x: number;
  w: number;
  bodyTop: number;
  bodyH: number;
  wickTop: number;
  wickBottom: number;
  up: boolean;
  single: boolean;
}

/**
 * Candle shapes for a w×h box. Candles are placed by time (gaps stay gaps), newest at the right edge; the box holds
 * `slots` intervals. A one-sample candle is a thin bar. Prices are scaled with at least a 1% range, centred.
 */
export function candleGeometry(candles: Candle[], intervalMs: number, w: number, h: number, slots: number, pad = 6): { bars: CandleGeom[]; lastY: number; lo: number; hi: number } | null {
  if (candles.length < MIN_CANDLES) return null;
  let lo = Math.min(...candles.map((c) => c.l));
  let hi = Math.max(...candles.map((c) => c.h));
  const mid = (lo + hi) / 2;
  const minSpan = mid * MIN_RANGE;
  if (hi - lo < minSpan) {
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (h - 2 * pad);
  const slotW = w / slots;
  const tEnd = candles[candles.length - 1].t;
  const bars: CandleGeom[] = [];
  for (const c of candles) {
    const i = slots - 1 - Math.round((tEnd - c.t) / intervalMs);
    if (i < 0) continue;
    const bw = Math.max(1, slotW * 0.64);
    const top = y(Math.max(c.o, c.c));
    const bot = y(Math.min(c.o, c.c));
    bars.push({ x: i * slotW + (slotW - bw) / 2, w: bw, bodyTop: top, bodyH: Math.max(2.5, bot - top), wickTop: y(c.h), wickBottom: y(c.l), up: c.c >= c.o, single: c.n < 2 });
  }
  return { bars, lastY: y(candles[candles.length - 1].c), lo, hi };
}

/** Events with real timestamps for the pop-up chart: tier reached (peak time) and Telegram calls. */
export function chartEvents(r: BoardRow): { t: number; label: string; kind: 'signal' | 'telegram' }[] {
  const out: { t: number; label: string; kind: 'signal' | 'telegram' }[] = [];
  if (r.signalPeak && r.signalPeak >= 60 && r.signalPeakAt) out.push({ t: Date.parse(r.signalPeakAt), label: `Signal ${r.signalPeak} reached`, kind: 'signal' });
  for (const c of r.telegram?.calls ?? []) out.push({ t: Date.parse(c.at), label: `${c.channel} called`, kind: 'telegram' });
  return out.sort((a, b) => a.t - b.t);
}

// ── Stable order ───────────────────────────────────────────────────────────
/**
 * The tiles never reorder under the reader. The shown order is kept; coins already shown keep their place (with
 * their latest values, or their last values if they left the board); new matching coins wait as `pending` until
 * "show" (or a sort / filter change) rebuilds the order from `sorted`.
 */
export function stableOrder(prev: string[] | null, sorted: string[], rebuild: boolean): { order: string[]; pending: string[] } {
  // Nothing shown yet (first load, or an empty result): nothing to keep stable, so fill straight in.
  if (!prev || !prev.length || rebuild) return { order: sorted, pending: [] };
  const have = new Set(prev);
  return { order: prev, pending: sorted.filter((m) => !have.has(m)) };
}

/**
 * Traps, hidden by default so the first screen shows live coins: red flags, collapsed coins and known-dead coins.
 * Returns why, or null. "Show traps" brings them back; nothing is removed from the data.
 */
export function trapReason(r: BoardRow): 'red-flag' | 'collapsed' | 'dead' | null {
  if (redFlag(r)) return 'red-flag';
  if (r.collapsed) return 'collapsed';
  if (isDead(r)) return 'dead';
  return null;
}

/** Tier view filter: 0 = any coin, else only coins whose current signal is at least that tier. */
export const TIER_OPTIONS = [0, 80, 90, 95] as const;
export type TierFilter = (typeof TIER_OPTIONS)[number];
export const passesTier = (r: BoardRow, tier: TierFilter, now: number) => tier === 0 || (activeTier(r, now) ?? 0) >= tier;
