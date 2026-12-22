/**
 * Terminal board: pure logic behind the live behaviour (unit-tested in tests/terminal.test.ts). Presentation only:
 * nothing here changes a score, signal, grade, warning, filter or sort rule; it only decides when a value flashes,
 * when a column's order is held, how the existing per-column filters and sorts are applied, and which real board
 * changes become rows in the signals feed.
 */
import type { BoardRow } from '../../../shared/types';
import { type BoardSetup, type ColumnKey, hiddenBy, type HideReason, type RowContext, SORTS } from './boardFilters';
import { activeTier, flat5m, realWarnings, trades5m, trapReason, type History } from './coinView';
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
  { key: 'new', title: 'On the curve', hint: 'Coins on the bonding curve under 70%, any age' },
  { key: 'stretch', title: 'Final stretch', hint: 'Bonding curve 70% or more: close to graduating' },
  { key: 'graduated', title: 'Graduated', hint: 'Moved to PumpSwap; trades like any Solana token' },
];

export type TrapCounts = { 'red-flag': number; collapsed: number };
export type HiddenCounts = Record<HideReason, number>;
export interface ColumnList {
  sorted: BoardRow[];
  /** Coins at this stage on the board (before any filter). */
  total: number;
  traps: TrapCounts;
  /** Coins hidden, by the first reason (see hiddenBy). */
  hidden: HiddenCounts;
  /** Coins shown that are known to have had no trades in 5 min (shown as quiet). */
  quiet: Set<string>;
}

export interface ListOptions {
  /** Trade feed connected (board.tradeFeed). */
  feedUp: boolean | null;
  /** Longest refresh pause that still counts as unbroken history (lib/scan gapMs). */
  gap: number;
  safetyLocked?: boolean;
  /** Coins the user hid (never shown). */
  hiddenCoins?: ReadonlySet<string>;
  /** Watchlist view: only these coins. */
  only?: ReadonlySet<string> | null;
}

/**
 * Each column's rows after the user's hidden coins, the watchlist view, the column's own filters (traps, activity,
 * ranges…) and search, sorted by its own sort and direction. Coins with no value for the sort go last either way.
 * Sort keys are computed once per row; ties keep the board's order.
 */
export function columnLists(
  rows: readonly BoardRow[],
  setup: BoardSetup,
  query: string,
  now: number,
  historyOf: (mint: string) => History | undefined,
  o: ListOptions,
): Record<ColumnKey, ColumnList> {
  const out = {} as Record<ColumnKey, ColumnList>;
  const q = query.trim();
  for (const s of STAGES) {
    const inStage = rows.filter((r) => r.stage === s.key && !o.hiddenCoins?.has(r.mint) && (!o.only || o.only.has(r.mint)));
    const c = setup[s.key];
    const sorter = SORTS.find((x) => x.key === c.sort) ?? SORTS[0];
    const sign = c.dir === 'asc' ? -1 : 1;
    const traps: TrapCounts = { 'red-flag': 0, collapsed: 0 };
    const hidden: HiddenCounts = { trap: 0, noMcap: 0, noTrades: 0, flat: 0, filter: 0 };
    const quiet = new Set<string>();
    const kept: { r: BoardRow; k: number | null; i: number; noMc: number }[] = [];
    inStage.forEach((r, i) => {
      const h = historyOf(r.mint);
      const ctx: RowContext = { now, trades: trades5m(r, h, now, o.feedUp, o.gap), flat: flat5m(h, now, o.gap), history: h, safetyLocked: o.safetyLocked };
      const why = hiddenBy(r, c.filters, ctx);
      if (why) {
        hidden[why]++;
        const t = trapReason(r);
        if (why === 'trap' && t) traps[t]++;
        return;
      }
      if (q && !matchesQuery(q, [r.name, r.symbol, r.mint])) return;
      if (ctx.trades === 'no') quiet.add(r.mint);
      kept.push({ r, k: sorter.get(r, ctx), i, noMc: r.mcUsd === null ? 1 : 0 });
    });
    // Coins without a market cap always go after every coin with one (any sort, either direction); then no value last.
    kept.sort((x, y) => x.noMc - y.noMc || (x.k === null ? (y.k === null ? x.i - y.i : 1) : y.k === null ? -1 : sign * (y.k - x.k) || x.i - y.i));
    out[s.key] = { sorted: kept.map((x) => x.r), total: inStage.length, traps, hidden, quiet };
  }
  return out;
}

export const trapTotal = (t: TrapCounts) => t['red-flag'] + t.collapsed;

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

/**
 * How many chips fit in `lines` rows (round 3): all of them if they do; otherwise as many as fit with a "+N more"
 * button of width `moreW` after them on the last row (zero is allowed when even one doesn't fit).
 */
export function chipsThatFit(widths: readonly number[], avail: number, gap: number, moreW: number, lines = 1): number {
  // Pack chips into rows; `extra` reserves room at the end of the last row.
  const pack = (n: number, extra: number) => {
    let row = 1;
    let x = 0;
    for (let i = 0; i < n; i++) {
      const w = widths[i];
      if (w > avail) return false; // never fits, even alone on a row
      const need = x === 0 ? w : x + gap + w;
      if (need <= avail) x = need;
      else {
        row++;
        x = w;
      }
      if (row > lines) return false;
    }
    if (extra) {
      const need = x === 0 ? extra : x + gap + extra;
      if (need > avail && ++row > lines) return false;
    }
    return true;
  };
  if (pack(widths.length, 0)) return widths.length;
  let k = widths.length - 1;
  while (k > 0 && !pack(k, moreW)) k--;
  return k;
}
