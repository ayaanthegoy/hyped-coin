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
  parts.push(r.mcIssue ? 'market cap data inconsistent' : `market cap ${spokenMoney(r.mcUsd)}`);
  parts.push('open details');
  return `, ${parts.join(', ')}`;
}

/** Known dead: the trade feed saw no trades and no volume in 5 minutes. Unknown activity is not "dead". */
export const isDead = (r: BoardRow) => r.vol5mUsd === 0 && (r.buys5m ?? 0) === 0 && (r.sells5m ?? 0) === 0 && r.buys5m !== null;

// ── In-browser history (charts) ────────────────────────────────────────────
export type Point = { t: number; v: number };
export const HISTORY_MS = 10 * MIN;

/**
 * Adds this refresh's market caps for the coins we keep (visible + watched + open), drops points older than 10
 * minutes and every coin no longer kept. Inconsistent or missing market caps add no point. Mutates and returns `h`.
 */
export function recordHistory(h: Map<string, Point[]>, rows: BoardRow[], keep: Set<string>, now: number): Map<string, Point[]> {
  for (const [m, pts] of [...h]) {
    if (!keep.has(m)) h.delete(m);
    else if (pts.length && pts[0].t < now - HISTORY_MS) h.set(m, pts.filter((p) => p.t >= now - HISTORY_MS));
  }
  for (const r of rows) {
    if (!keep.has(r.mint) || r.mcUsd === null || r.mcIssue || !(r.mcUsd > 0)) continue;
    // A new array each time, so memoised charts see the change.
    const old = h.get(r.mint) ?? [];
    const last = old[old.length - 1];
    const pts = (!last || now > last.t ? [...old, { t: now, v: r.mcUsd }] : old).filter((p) => p.t >= now - HISTORY_MS);
    h.set(r.mint, pts);
  }
  return h;
}

/** Change (%) from the latest point to the last point at least `ms` earlier; null when history is too short. */
export function changeOver(pts: Point[] | undefined, ms: number): number | null {
  if (!pts || pts.length < 2) return null;
  const last = pts[pts.length - 1];
  let ref: Point | null = null;
  for (const p of pts) if (p.t <= last.t - ms) ref = p;
  return ref && ref.v > 0 ? ((last.v - ref.v) / ref.v) * 100 : null;
}

export const MIN_POINTS = 3;

/** SVG paths for an area chart in a w×h box (y grows down), with the last point's position. */
export function chartPaths(pts: Point[], w: number, h: number, pad = 4): { line: string; area: string; last: { x: number; y: number }; min: number; max: number } | null {
  if (pts.length < MIN_POINTS) return null;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  let lo = Math.min(...pts.map((p) => p.v));
  let hi = Math.max(...pts.map((p) => p.v));
  if (hi === lo) {
    lo *= 0.99;
    hi *= 1.01;
  }
  const x = (t: number) => (t1 === t0 ? w : ((t - t0) / (t1 - t0)) * w);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (h - 2 * pad);
  const xy = pts.map((p) => [x(p.t), y(p.v)] as const);
  const line = xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('');
  const area = `${line}L${w},${h}L0,${h}Z`;
  const [lx, ly] = xy[xy.length - 1];
  return { line, area, last: { x: lx, y: ly }, min: Math.min(...pts.map((p) => p.v)), max: Math.max(...pts.map((p) => p.v)) };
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

/** Tier view filter: 0 = any coin, else only coins whose current signal is at least that tier. */
export const TIER_OPTIONS = [0, 80, 90, 95] as const;
export type TierFilter = (typeof TIER_OPTIONS)[number];
export const passesTier = (r: BoardRow, tier: TierFilter, now: number) => tier === 0 || (activeTier(r, now) ?? 0) >= tier;
