/**
 * Terminal board: pure logic behind the live behaviour (unit-tested in tests/terminal.test.ts). Presentation only:
 * nothing here changes a score, signal, grade, warning, filter or sort rule; it only decides when a value flashes,
 * when a column's order is held, how the existing per-column filters and sorts are applied, and which real board
 * changes become rows in the signals feed.
 */
import type { BoardRow } from '../../../shared/types';
import { type BoardSetup, type ColumnKey, matches, SORTS } from './boardFilters';
import { activeTier, isActive, passesTier, realWarnings, trapReason, type History, type TierFilter } from './coinView';
import { matchesQuery } from './display';

// ── Flash ──────────────────────────────────────────────────────────────────
export type FlashDir = 'up' | 'down' | null;

/**
 * Direction of a real change, or null. No flash on the first value (page load, seeded history, a card that just
 * mounted), when either side is unknown, or when the value didn't change. Never driven by a timer.
 */
export function flashDir(prev: number | null | undefined, next: number | null | undefined): FlashDir {
  if (prev === null || prev === undefined || next === null || next === undefined) return null;
  if (!Number.isFinite(prev) || !Number.isFinite(next) || prev === next) return null;
  return next > prev ? 'up' : 'down';
}

// ── Pause on hover ─────────────────────────────────────────────────────────
/**
 * A column's order. Live (not paused): the freshly sorted order. Paused (pointer over the column, or keyboard focus
 * inside it): the order on screen is kept so cards don't move under the cursor; coins that left the list drop out
 * (cards above them never move down), and coins that joined go to the bottom until the pause ends. Values still
 * update in place either way.
 */
export function holdOrder(prev: readonly string[] | null, sorted: readonly string[], paused: boolean): string[] {
  if (!paused || !prev) return [...sorted];
  const now = new Set(sorted);
  const kept = prev.filter((m) => now.has(m));
  const have = new Set(kept);
  return [...kept, ...sorted.filter((m) => !have.has(m))];
}

// ── Columns ────────────────────────────────────────────────────────────────
export const STAGES: { key: ColumnKey; title: string; hint: string }[] = [
  { key: 'new', title: 'New', hint: 'Newest coins on the bonding curve' },
  { key: 'stretch', title: 'Final stretch', hint: 'Bonding curve 70% or more: close to graduating' },
  { key: 'graduated', title: 'Graduated', hint: 'Moved to PumpSwap; trades like any Solana token' },
];

export interface ViewFlags {
  tier: TierFilter;
  showTraps: boolean;
  activeOnly: boolean;
}
export type TrapCounts = { 'red-flag': number; collapsed: number; dead: number };
export interface ColumnList {
  sorted: BoardRow[];
  total: number;
  traps: TrapCounts;
  quietHidden: number;
  quiet: Set<string>;
}

/**
 * Each column's rows after traps, activity, its own filters, the tier view and search, sorted by its own sort.
 * Active coins always sort above quiet ones. Same rules as the tile board before it (moved here unchanged so they
 * can be tested): sort keys are computed once per row; ties keep the board's order.
 */
export function columnLists(
  rows: readonly BoardRow[],
  setup: BoardSetup,
  view: ViewFlags,
  query: string,
  now: number,
  historyOf: (mint: string) => History | undefined,
): Record<ColumnKey, ColumnList> {
  const out = {} as Record<ColumnKey, ColumnList>;
  const q = query.trim();
  for (const s of STAGES) {
    const inStage = rows.filter((r) => r.stage === s.key);
    const c = setup[s.key];
    const sorter = SORTS.find((x) => x.key === c.sort) ?? SORTS[0];
    const traps: TrapCounts = { 'red-flag': 0, collapsed: 0, dead: 0 };
    const quiet = new Set<string>();
    let quietHidden = 0;
    const kept: { r: BoardRow; k: number; a: number; i: number }[] = [];
    inStage.forEach((r, i) => {
      const trap = view.showTraps ? null : trapReason(r);
      if (trap) {
        traps[trap]++;
        return;
      }
      if (!(matches(r, c.filters, now) && passesTier(r, view.tier, now) && (!q || matchesQuery(q, [r.name, r.symbol, r.mint])))) return;
      const active = isActive(r, historyOf(r.mint), now);
      if (!active) {
        if (view.activeOnly) {
          quietHidden++;
          return;
        }
        quiet.add(r.mint);
      }
      kept.push({ r, k: sorter.get(r), a: active ? 1 : 0, i });
    });
    kept.sort((x, y) => y.a - x.a || y.k - x.k || x.i - y.i);
    out[s.key] = { sorted: kept.map((x) => x.r), total: inStage.length, traps, quietHidden, quiet };
  }
  return out;
}

export const trapTotal = (t: TrapCounts) => t['red-flag'] + t.collapsed + t.dead;

// ── Signals feed ───────────────────────────────────────────────────────────
export type FeedKind = 'signal' | 'warning' | 'trap';
export interface FeedEvent {
  id: string;
  kind: FeedKind;
  mint: string;
  name: string;
  /** Signal tier for 'signal' events. */
  tier?: number;
  /** What happened, in the board's own words (warning text, trap reason). */
  text: string;
  /** When it happened: the server's signal time for signals; when this page saw it for warnings and traps. */
  t: number;
  /** True when `t` is when this page noticed it, not when the server recorded it. */
  seen: boolean;
}

/** What this page last knew per coin, to tell real changes from the first look. */
export type FeedMemory = Map<string, { trap: string | null; warn: string | null }>;

const TRAP_TEXT: Record<'red-flag' | 'collapsed' | 'dead', (r: BoardRow) => string> = {
  'red-flag': (r) => `Red flags · safety ${r.safety?.score ?? '–'} of 100`,
  collapsed: (r) => `Collapsed: ${Math.round(r.drawdownPct ?? 80)}% from its highest seen market cap`,
  dead: () => 'No trades and no volume in 5 min',
};

/**
 * Feed events from one board refresh.
 * - Signals: every coin at a current tier, timed by the server's own signal time (so they are real even for signals
 *   that fired before the page opened), newest first.
 * - Warnings and traps: only changes this page saw happen (a coin that gained an untested warning, or became a trap,
 *   between two refreshes), timed when seen. The first refresh only records state, so opening the page doesn't
 *   flood the feed with old traps.
 * `memory` is updated in place.
 */
export function feedEvents(rows: readonly BoardRow[], now: number, memory: FeedMemory, first: boolean, displayName: (r: BoardRow) => string): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const r of rows) {
    const name = displayName(r);
    const tier = activeTier(r, now);
    if (tier && r.signalPeakAt && r.signalPeak === tier) {
      const t = Date.parse(r.signalPeakAt);
      if (Number.isFinite(t)) out.push({ id: `s:${r.mint}:${tier}:${t}`, kind: 'signal', mint: r.mint, name, tier, text: 'fired', t, seen: false });
    }
    const trap = trapReason(r);
    const w = realWarnings(r)[0]?.text ?? null;
    const before = memory.get(r.mint);
    if (!first && before) {
      if (trap && before.trap !== trap) out.push({ id: `t:${r.mint}:${trap}:${now}`, kind: 'trap', mint: r.mint, name, text: TRAP_TEXT[trap](r), t: now, seen: true });
      else if (w && before.warn !== w && !trap) out.push({ id: `w:${r.mint}:${now}`, kind: 'warning', mint: r.mint, name, text: w, t: now, seen: true });
    }
    memory.set(r.mint, { trap, warn: w });
  }
  return out.sort((a, b) => b.t - a.t);
}

/** Merge new events into the feed (newest first, no duplicates), capped. */
export function mergeFeed(feed: readonly FeedEvent[], fresh: readonly FeedEvent[], cap = 40): FeedEvent[] {
  const ids = new Set(feed.map((e) => e.id));
  const add = fresh.filter((e) => !ids.has(e.id));
  if (!add.length) return feed as FeedEvent[];
  return [...add, ...feed].sort((a, b) => b.t - a.t).slice(0, cap);
}

/** Relative time that counts up: 38s, 4m, 2h. */
export function since(t: number, now: number): string {
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/** Signed percent for the cards: the sign always shows (+0.0% when flat), with a real minus. */
export function signedPct(v: number | null, digits = 1): string {
  if (v === null || !Number.isFinite(v)) return '–';
  const r = Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v;
  const a = Math.abs(r);
  const n = a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a >= 100 ? a.toFixed(0) : a.toFixed(digits);
  return `${r < 0 ? '−' : '+'}${n}%`;
}

/** Throttle for the screen-reader announcer: at most one message per `gapMs`, the latest one wins. */
export function nextAnnouncement(lastAt: number, now: number, queued: string | null, gapMs = 5_000): { say: string | null; lastAt: number } {
  if (!queued || now - lastAt < gapMs) return { say: null, lastAt };
  return { say: queued, lastAt: now };
}

/**
 * The chart's "SIG n" line: the coin's current signal, at the market cap (chart units) where that signal fired.
 * The board only records when the highest tier was reached (signalPeakAt; signalAt is when the signal was last
 * checked), so the firing moment is known only while the current signal equals the peak. Otherwise, or when the
 * chart has no sample within 2 minutes before that moment, there is no line (never a guessed one).
 */
export function signalLineFor(
  row: Pick<BoardRow, 'signal' | 'signalPeak' | 'signalPeakAt'>,
  runs: readonly { t0: number; t1: number; p: number }[] | undefined,
): { p: number; label: string } | null {
  const sig = row.signal;
  if (!sig || sig < 60 || sig !== row.signalPeak || !row.signalPeakAt || !runs?.length) return null;
  const t = Date.parse(row.signalPeakAt);
  if (!Number.isFinite(t)) return null;
  const at = runs.find((r) => r.t0 <= t && t <= r.t1) ?? [...runs].reverse().find((r) => r.t1 <= t && t - r.t1 <= 120_000);
  return at ? { p: at.p, label: `SIG ${sig}` } : null;
}
