/**
 * Sonar screen: pure helpers (unit-tested in tests/sonar.test.ts). Everything here is presentation: positions, sizes,
 * colours and event text derived from fields the board already has. Nothing changes a score, signal or grade.
 */
import type { BoardRow, SignalRow } from '../../../shared/types';
import { signalView } from './display';

const MIN = 60_000;
const HOUR = 60 * MIN;
export const RADAR_SPAN_MS = 24 * HOUR;
/** Log-scale knee: ages are spread as log(1 + age / KNEE), so the first minutes aren't crushed into the centre. */
const KNEE_MS = MIN;
/** Blips start this far out, so the NOW label stays readable. */
const R_MIN = 0.07;

/** 0 (centre, now) … 1 (edge, 24 h). Unknown or future ages sit at the centre; older than 24 h at the edge. */
export function ageRadius(ageMs: number | null): number {
  if (ageMs === null || !Number.isFinite(ageMs) || ageMs <= 0) return R_MIN;
  const f = Math.log1p(Math.min(ageMs, RADAR_SPAN_MS) / KNEE_MS) / Math.log1p(RADAR_SPAN_MS / KNEE_MS);
  return R_MIN + (1 - R_MIN) * f;
}

/** Ring positions for the labelled ages. */
export const RINGS: { label: string; r: number }[] = [
  { label: '5m', r: ageRadius(5 * MIN) },
  { label: '1h', r: ageRadius(HOUR) },
  { label: '24h', r: 1 },
];

/** Stable angle (radians) from the mint address (FNV-1a), so a coin keeps its bearing between refreshes. */
export function mintAngle(mint: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < mint.length; i++) {
    h ^= mint.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h / 0x100000000) * Math.PI * 2;
}

export const BLIP_MIN = 2.5;
export const BLIP_MAX = 10;
const MC_LO = Math.log10(3_000);
const MC_HI = Math.log10(1_000_000);

/** Blip radius (px in a 480 px radar) from market cap, log scale. Unknown or inconsistent market cap → minimum. */
export function blipSize(mcUsd: number | null, mcIssue?: 'inconsistent' | null): number {
  if (mcUsd === null || mcIssue || !(mcUsd > 0)) return BLIP_MIN;
  const f = Math.min(1, Math.max(0, (Math.log10(mcUsd) - MC_LO) / (MC_HI - MC_LO)));
  return BLIP_MIN + (BLIP_MAX - BLIP_MIN) * f;
}

export type BlipState = 'signal' | 'danger' | 'warn' | 'neutral';

/** Current tier when the signal is current (fresh and not collapsed), else null. Same rule as the board's badge. */
export function activeTier(r: BoardRow, now: number): number | null {
  const v = signalView(r, now);
  return v?.tone === 'active' && r.signal && r.signal >= 60 ? r.signal : null;
}

export const redFlag = (r: BoardRow) => r.safety?.grade === 'red';
export const realWarnings = (r: BoardRow) => (r.warnings ?? []).filter((w) => !w.neutral);

/**
 * Colour state. A red flag or collapse always wins: a flagged coin never shows as a clean signal. A signal with
 * untested warnings shows as a warning; it keeps its tier in the label.
 */
export function blipState(r: BoardRow, now: number): BlipState {
  if (redFlag(r) || r.collapsed) return 'danger';
  if (realWarnings(r).length) return 'warn';
  if (activeTier(r, now)) return 'signal';
  return 'neutral';
}

export const displayName = (r: { symbol: string | null; name: string | null; mint: string }) => r.symbol || r.name || r.mint.slice(0, 6);

/** Short visible label for a blip, with a symbol so state never relies on colour alone. Null = unlabelled blip. */
export function blipLabel(r: BoardRow, now: number): string | null {
  const name = displayName(r);
  const tier = activeTier(r, now);
  if (redFlag(r)) return `✕ ${name}${tier ? ` ${tier}` : ''}`;
  if (r.collapsed) return `✕ ${name} −${Math.round(r.drawdownPct ?? 80)}%`;
  if (tier) return `${realWarnings(r).length ? '! ' : ''}${name} ${tier}`;
  return null;
}

const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? unit(s, 'second') : s < 3600 ? unit(Math.floor(s / 60), 'minute') : unit(Math.floor(s / 3600), 'hour');
};

/** Screen-reader name for a labelled blip ("SONIA, signal 90, fired 38 seconds ago, no red flags"). */
export function blipAriaLabel(r: BoardRow, now: number, firedAt: number | null): string {
  const parts = [displayName(r)];
  const tier = activeTier(r, now);
  if (tier) parts.push(`signal ${tier}${firedAt ? `, fired ${ago(now - firedAt)} ago` : ''}`);
  if (r.collapsed) parts.push(`collapsed, ${Math.round(r.drawdownPct ?? 80)}% below its peak`);
  if (redFlag(r)) parts.push(`red flags, safety ${r.safety!.score}`);
  else if (r.safety) parts.push('no red flags');
  else parts.push('safety not checked');
  const w = realWarnings(r).length;
  if (w) parts.push(`${w} untested warning${w === 1 ? '' : 's'}`);
  return parts.join(', ');
}

/** When the current tier fired: the peak time when the coin is at its peak tier, else when this page saw it rise. */
export function firedAt(r: BoardRow, seen: Map<string, number>, now: number): number | null {
  const tier = activeTier(r, now);
  if (!tier) return null;
  if (r.signalPeak === tier && r.signalPeakAt) return Date.parse(r.signalPeakAt);
  return seen.get(`${r.mint}:${tier}`) ?? null;
}

export const PULSE_MS = 2 * MIN;

export interface Blip {
  mint: string;
  x: number;
  y: number;
  size: number;
  state: BlipState;
  label: string | null;
  priority: number;
  pulse: boolean;
  aria: string | null;
  /** Red safety flag (a bold cross); collapsed-only coins draw a small one. */
  flagged: boolean;
}

/**
 * Order for labels and the blip cap: signals at 80+, then red safety flags (they must stay visible even when many
 * coins sit at 60), then signals at 60, then collapses (bigger first), then the rest by age.
 */
function priority(r: BoardRow, now: number): number {
  const tier = activeTier(r, now);
  if (tier && tier >= 80 && !redFlag(r)) return 4000 + tier;
  if (redFlag(r)) return 3500 + (tier ?? 0);
  if (tier) return 3000 + tier;
  if (r.collapsed) return 2000 + Math.min(999, Math.round(Math.log10(Math.max(1, r.peakMcUsd ?? 1)) * 100));
  return Math.max(0, 1000 - (now - (r.createdAt ?? 0)) / MIN / 2);
}

/**
 * Blips for a square radar of `size` px (centre size/2). Draws at most `cap` coins, always including every signal
 * and flagged coin; the rest are the newest. Labels are placed greedily by priority and dropped on overlap.
 */
export function layoutBlips(rows: BoardRow[], opts: { size: number; now: number; cap?: number; maxLabels?: number; seen?: Map<string, number> }): Blip[] {
  const { size, now, cap = 300, maxLabels = 14, seen = new Map() } = opts;
  const c = size / 2;
  const scale = size / 480;
  const ranked = rows.map((r) => ({ r, p: priority(r, now) })).sort((a, b) => b.p - a.p);
  const must = ranked.filter((x) => x.p >= 2000);
  const rest = ranked.filter((x) => x.p < 2000);
  const chosen = [...must, ...rest.slice(0, Math.max(0, cap - must.length))];
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
  let labels = 0;
  return chosen.map(({ r, p }) => {
    const rad = ageRadius(r.createdAt === null ? null : now - r.createdAt) * (c - 12 * scale);
    const a = mintAngle(r.mint);
    const x = c + Math.cos(a) * rad;
    const y = c + Math.sin(a) * rad;
    const s = blipSize(r.mcUsd, r.mcIssue) * Math.max(0.7, scale);
    let label = p >= 2000 && labels < maxLabels ? blipLabel(r, now) : null;
    if (label) {
      // Rough mono text box: 7.2 px per character at 12 px, to the right of the blip (left if near the right edge).
      const w = label.length * 7.2;
      const right = x + s + 6 + w <= size;
      const box = { x0: right ? x - s : x - s - 6 - w, x1: right ? x + s + 6 + w : x + s, y0: y - 9, y1: y + 9 };
      if (box.x0 < 0 || box.y0 < 0 || box.y1 > size || placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) label = null;
      else {
        placed.push(box);
        labels++;
      }
    }
    const fired = firedAt(r, seen, now);
    return {
      mint: r.mint,
      x,
      y,
      size: s,
      state: blipState(r, now),
      label,
      priority: p,
      pulse: fired !== null && now - fired <= PULSE_MS,
      aria: label ? blipAriaLabel(r, now, fired) : null,
      flagged: redFlag(r),
    };
  });
}

/** One-line text summary of the radar for screen readers and the header. */
export function radarSummary(rows: BoardRow[], now: number, tracked?: number): string {
  const sig = rows.filter((r) => activeTier(r, now)).length;
  const flagged = rows.filter((r) => redFlag(r) || r.collapsed).length;
  const total = tracked ?? rows.length;
  return `Radar: ${sig} signal${sig === 1 ? '' : 's'} firing, ${flagged} flagged or collapsed, ${total.toLocaleString('en-US')} coins in the last 24 hours`;
}

// ── Events (ticker and signal feed) ─────────────────────────────────────────
export type EventKind = 'signal' | 'flag' | 'collapse' | 'telegram';
export type EventTone = 'signal' | 'danger' | 'warn' | 'neutral';

export interface SonarEvent {
  id: string;
  at: number;
  kind: EventKind;
  mint: string;
  name: string;
  text: string;
  detail: string;
  tone: EventTone;
  /** Signal tier, for the "announce only ≥ 80" rule. */
  tier?: number;
  /** True when the time is when this page noticed it, not when it happened. */
  observed?: boolean;
}

const SEED_WINDOW_MS = 6 * HOUR;

function signalEvent(r: BoardRow, tier: number, at: number, observed: boolean): SonarEvent {
  const flags = redFlag(r) ? `red flags (safety ${r.safety!.score})` : r.safety ? 'no red flags' : 'safety not checked';
  const w = realWarnings(r).length;
  return {
    id: `signal:${r.mint}:${tier}:${at}`,
    at,
    kind: 'signal',
    mint: r.mint,
    name: displayName(r),
    text: `▲ ${displayName(r)} → ${tier}`,
    detail: [flags, w ? `${w} untested warning${w === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '),
    tone: redFlag(r) ? 'danger' : w ? 'warn' : 'signal',
    tier,
    observed,
  };
}

function telegramEvents(r: BoardRow, since: number): SonarEvent[] {
  return (r.telegram?.calls ?? [])
    .map((c) => ({ c, at: Date.parse(c.at) }))
    .filter(({ at }) => at >= since)
    .map(({ c, at }) => ({
      id: `tg:${r.mint}:${c.channel}:${c.at}`,
      at,
      kind: 'telegram' as const,
      mint: r.mint,
      name: displayName(r),
      text: `${c.channel} called ${displayName(r)}`,
      detail: c.trust !== null ? `channel trust ${c.trust}` : 'channel trust not rated',
      tone: 'neutral' as const,
    }));
}

/** Events with real timestamps already in the data: tiers reached (peak time) and Telegram calls, last 6 h. */
export function seedEvents(rows: BoardRow[], now: number): SonarEvent[] {
  const since = now - SEED_WINDOW_MS;
  const out: SonarEvent[] = [];
  for (const r of rows) {
    if (r.signalPeak && r.signalPeak >= 60 && r.signalPeakAt) {
      const at = Date.parse(r.signalPeakAt);
      if (at >= since) out.push(signalEvent(r, r.signalPeak, at, false));
    }
    out.push(...telegramEvents(r, since));
  }
  return sortEvents(out);
}

/** Changes between two refreshes: a tier rising, a red flag appearing, a collapse, a new Telegram call. */
export function diffEvents(prev: Map<string, BoardRow>, next: BoardRow[], now: number): SonarEvent[] {
  const out: SonarEvent[] = [];
  for (const r of next) {
    const p = prev.get(r.mint);
    if (!p) continue;
    const tier = activeTier(r, now);
    const before = activeTier(p, now) ?? 0;
    if (tier && tier > before) {
      const peakAt = r.signalPeak === tier && r.signalPeakAt ? Date.parse(r.signalPeakAt) : null;
      out.push(signalEvent(r, tier, peakAt ?? now, peakAt === null));
    }
    if (redFlag(r) && !redFlag(p))
      out.push({ id: `flag:${r.mint}:${now}`, at: now, kind: 'flag', mint: r.mint, name: displayName(r), text: `✕ ${displayName(r)} red flags`, detail: `safety ${r.safety!.score}`, tone: 'danger', observed: true });
    if (r.collapsed && !p.collapsed)
      out.push({
        id: `collapse:${r.mint}:${now}`,
        at: now,
        kind: 'collapse',
        mint: r.mint,
        name: displayName(r),
        text: `✕ ${displayName(r)} collapsed`,
        detail: `−${Math.round(r.drawdownPct ?? 80)}% from peak`,
        tone: 'danger',
        observed: true,
      });
    const known = new Set((p.telegram?.calls ?? []).map((c) => `${c.channel}:${c.at}`));
    out.push(...telegramEvents(r, 0).filter((e) => !known.has(e.id.split(':').slice(2).join(':'))));
  }
  return out;
}

export function sortEvents(e: SonarEvent[]): SonarEvent[] {
  return [...e].sort((a, b) => b.at - a.at);
}

/** Newest first, de-duplicated, at most `max`. */
export function mergeEvents(old: SonarEvent[], add: SonarEvent[], max = 60): SonarEvent[] {
  const seen = new Set<string>();
  const out: SonarEvent[] = [];
  for (const e of sortEvents([...add, ...old])) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
    if (out.length >= max) break;
  }
  return out;
}

/** Meaningful enough to announce: a signal at 80+, or a new red flag / collapse on a watched coin. Never timers. */
export function announceable(e: SonarEvent, watched: Set<string>): boolean {
  if (e.kind === 'signal') return (e.tier ?? 0) >= 80;
  if (e.kind === 'flag' || e.kind === 'collapse') return watched.has(`pumpfun:${e.mint}`);
  return false;
}

// ── Contact (strongest signal) ───────────────────────────────────────────────
export interface Contact {
  mint: string;
  tier: number;
  row: BoardRow | null;
  sig: SignalRow | null;
  firedAt: number | null;
}

/**
 * Strongest current signal: highest tier, then most recently fired. Board rows carry safety and warnings; coins with
 * a signal that aren't on the board come from /api/signals. Sticky: keeps the current contact while it is still at
 * the top tier, so the panel doesn't flick between equal coins.
 */
export function strongest(rows: BoardRow[], signals: SignalRow[], now: number, seen: Map<string, number>, current: string | null): Contact | null {
  const byMint = new Map<string, Contact>();
  for (const r of rows) {
    const tier = activeTier(r, now);
    if (tier) byMint.set(r.mint, { mint: r.mint, tier, row: r, sig: null, firedAt: firedAt(r, seen, now) });
  }
  for (const s of signals) {
    if (s.signal.score < 60 || now - Date.parse(s.signal.at) > 10 * MIN) continue;
    const have = byMint.get(s.mint);
    if (have) have.sig = s;
    else if (!rows.some((r) => r.mint === s.mint))
      byMint.set(s.mint, { mint: s.mint, tier: s.signal.score, row: null, sig: s, firedAt: s.signal.peak?.score === s.signal.score ? Date.parse(s.signal.peak.at) : null });
  }
  const list = [...byMint.values()].sort((a, b) => b.tier - a.tier || (b.firedAt ?? 0) - (a.firedAt ?? 0));
  if (!list.length) return null;
  const cur = current ? byMint.get(current) : undefined;
  return cur && cur.tier >= list[0].tier ? cur : list[0];
}

/** The most recent signal event, for the empty state ("Last: OBLO 60, 11 min ago"). */
export function lastSignal(events: SonarEvent[]): SonarEvent | null {
  return events.find((e) => e.kind === 'signal') ?? null;
}

// ── List buffering ─────────────────────────────────────────────────────────
/** Rows the list may show: coins already shown keep updating; new coins wait behind "N new coins — show". */
export function bufferRows(rows: BoardRow[], shown: Set<string> | null): { rows: BoardRow[]; pending: string[] } {
  if (!shown) return { rows, pending: [] };
  const pending = rows.filter((r) => !shown.has(r.mint)).map((r) => r.mint);
  return { rows: rows.filter((r) => shown.has(r.mint)), pending };
}
