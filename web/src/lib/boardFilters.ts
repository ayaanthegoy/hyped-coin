/**
 * Board filters: what the user can set per column, how a row is tested, and how a setup is saved
 * (named presets in this browser, and the page link). Pure functions, unit-tested.
 */
import { handleFromUrl, matchesQuery, signalView } from './display';
import type { BoardRow } from '../../../shared/types';

export type Range = { min: number | null; max: number | null };

/** Numeric fields the user can set a min / max on, with plain labels and units. */
export const RANGE_FIELDS = [
  { key: 'ageMin', label: 'Age', unit: 'min', group: 'Market', get: (r: BoardRow, now: number) => (r.createdAt ? (now - r.createdAt) / 60_000 : null) },
  { key: 'mcK', label: 'Market cap', unit: '$k', group: 'Market', get: (r: BoardRow) => (r.mcUsd === null ? null : r.mcUsd / 1000) },
  { key: 'change5m', label: '5m change', unit: '%', group: 'Market', get: (r: BoardRow) => r.change5m },
  { key: 'vol5mK', label: '5m volume', unit: '$k', group: 'Market', get: (r: BoardRow) => (r.vol5mUsd === null ? null : r.vol5mUsd / 1000) },
  { key: 'curvePct', label: 'Bonding curve', unit: '%', group: 'Market', get: (r: BoardRow) => r.curvePct },
  { key: 'buyers', label: 'Buyers', unit: 'wallets', group: 'Wallets', get: (r: BoardRow) => r.buyers },
  { key: 'top3', label: 'Top 3 buyers share', unit: '%', group: 'Wallets', get: (r: BoardRow) => (r.top3Share === null ? null : r.top3Share * 100) },
  { key: 'sniperSol', label: 'Sniper buys', unit: 'SOL', group: 'Wallets', get: (r: BoardRow) => r.sniperSol },
  { key: 'devSold', label: 'Creator sold', unit: 'SOL', group: 'Wallets', get: (r: BoardRow) => r.creatorSoldSol },
  { key: 'bots', label: 'Bot buyers', unit: '%', group: 'Wallets', get: (r: BoardRow) => (r.botShare === null ? null : r.botShare * 100) },
  { key: 'creatorCoins', label: "Creator's coins", unit: 'coins', group: 'Wallets', get: (r: BoardRow) => r.creatorCoins },
  { key: 'signal', label: 'Hype signal', unit: '0–95', group: 'Signals', get: (r: BoardRow) => r.signal },
  { key: 'tgChannels', label: 'Telegram channels', unit: 'channels', group: 'Signals', get: (r: BoardRow) => r.telegram?.channels ?? 0 },
  { key: 'trust', label: 'Best channel trust', unit: '0–100', group: 'Signals', get: (r: BoardRow) => r.telegram?.bestTrust ?? null },
  { key: 'safety', label: 'Safety score', unit: '0–100', group: 'Signals', get: (r: BoardRow) => r.safety?.score ?? null },
] as const;

export type RangeKey = (typeof RANGE_FIELDS)[number]['key'];

export interface Filters {
  ranges: Partial<Record<RangeKey, Range>>;
  /** Links the coin must have. */
  need: { x: boolean; telegram: boolean; web: boolean };
  hideMayhem: boolean;
  /** When a filter is set on a value the row doesn't have (e.g. wallet data for older coins): keep the row? */
  includeUnknown: boolean;
  /** Words to match in name / ticker / address (any), and words to hide. */
  include: string;
  exclude: string;
}

export const emptyFilters = (): Filters => ({ ranges: {}, need: { x: false, telegram: false, web: false }, hideMayhem: false, includeUnknown: false, include: '', exclude: '' });

const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);

export function matches(r: BoardRow, f: Filters, now: number): boolean {
  for (const field of RANGE_FIELDS) {
    const rg = f.ranges[field.key];
    if (!rg || (rg.min === null && rg.max === null)) continue;
    const v = field.get(r, now);
    if (v === null) {
      if (!f.includeUnknown) return false;
      continue;
    }
    if (rg.min !== null && v < rg.min) return false;
    if (rg.max !== null && v > rg.max) return false;
  }
  if (f.need.x || f.need.telegram || f.need.web) {
    if (!r.socialsKnown && !f.includeUnknown) return false;
    if (r.socialsKnown && ((f.need.x && !r.socials.x) || (f.need.telegram && !r.socials.telegram) || (f.need.web && !r.socials.web))) return false;
  }
  if (f.hideMayhem && r.mayhem) return false;
  // Any include word may match name, ticker, (partial) address or the X handle; see matchesQuery.
  const fields = [r.name, r.symbol, r.mint, handleFromUrl(r.socials.x)];
  const inc = words(f.include);
  if (inc.length && !inc.some((w) => matchesQuery(w, fields))) return false;
  const exc = words(f.exclude);
  if (exc.some((w) => matchesQuery(w, fields))) return false;
  return true;
}

/** Human-readable chips for the active filters (each removable). */
export function activeChips(f: Filters): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  for (const field of RANGE_FIELDS) {
    const rg = f.ranges[field.key];
    if (!rg || (rg.min === null && rg.max === null)) continue;
    const u = field.unit === '$k' ? 'k' : field.unit === '%' ? '%' : '';
    const pre = field.unit === '$k' ? '$' : '';
    const text =
      rg.min !== null && rg.max !== null
        ? `${field.label} ${pre}${rg.min}${u}–${pre}${rg.max}${u}`
        : rg.min !== null
          ? `${field.label} ≥ ${pre}${rg.min}${u}`
          : `${field.label} ≤ ${pre}${rg.max}${u}`;
    out.push({ id: `r:${field.key}`, text });
  }
  if (f.need.x) out.push({ id: 'n:x', text: 'Has X' });
  if (f.need.telegram) out.push({ id: 'n:telegram', text: 'Has Telegram' });
  if (f.need.web) out.push({ id: 'n:web', text: 'Has website' });
  if (f.hideMayhem) out.push({ id: 'mayhem', text: 'No mayhem coins' });
  if (f.include.trim()) out.push({ id: 'inc', text: `Matches "${f.include.trim()}"` });
  if (f.exclude.trim()) out.push({ id: 'exc', text: `Hides "${f.exclude.trim()}"` });
  return out;
}

export function removeChip(f: Filters, id: string): Filters {
  const n: Filters = { ...f, ranges: { ...f.ranges }, need: { ...f.need } };
  if (id.startsWith('r:')) delete n.ranges[id.slice(2) as RangeKey];
  else if (id.startsWith('n:')) n.need[id.slice(2) as keyof Filters['need']] = false;
  else if (id === 'mayhem') n.hideMayhem = false;
  else if (id === 'inc') n.include = '';
  else if (id === 'exc') n.exclude = '';
  return n;
}

export const isEmpty = (f: Filters) => activeChips(f).length === 0;

// ── Sorting ─────────────────────────────────────────────────
/**
 * "Signal, then activity" (default for New): coins with a current signal first (highest tier on top), then coins
 * whose price moved in the last 5 minutes (biggest move first), then the newest; coins without a market cap on the
 * board come after coins with one. Ordering only; it hides nothing.
 */
export function liveRank(r: BoardRow, now = Date.now()): number {
  const v = signalView(r, now);
  const tier = v?.tone === 'active' && r.signal && r.signal >= 60 ? r.signal : 0;
  const moved = Math.min(9_999, Math.round(Math.abs(r.change5m ?? 0) * 10));
  // Coins whose market cap the board can't show (and so can't chart) go after those it can, below any signal.
  const charted = r.mcUsd !== null ? 1 : 0;
  return tier * 1e10 + charted * 1e9 + moved * 1e4 + (r.createdAt ?? 0) / 1e13;
}

export const SORTS = [
  { key: 'live', label: 'Signal, then activity', get: (r: BoardRow) => liveRank(r) },
  { key: 'age', label: 'Newest', get: (r: BoardRow) => r.createdAt ?? 0 },
  { key: 'mc', label: 'Market cap', get: (r: BoardRow) => r.mcUsd ?? -1 },
  { key: 'change', label: '5m change', get: (r: BoardRow) => r.change5m ?? -Infinity },
  { key: 'vol', label: '5m volume', get: (r: BoardRow) => r.vol5mUsd ?? -1 },
  { key: 'curve', label: 'Bonding curve', get: (r: BoardRow) => r.curvePct ?? -1 },
  { key: 'buyers', label: 'Buyers', get: (r: BoardRow) => r.buyers ?? -1 },
  { key: 'signal', label: 'Hype signal', get: (r: BoardRow) => r.signal ?? -1 },
  { key: 'tg', label: 'Latest Telegram call', get: (r: BoardRow) => (r.telegram ? Date.parse(r.telegram.calls[r.telegram.calls.length - 1].at) : 0) },
] as const;
export type SortKey = (typeof SORTS)[number]['key'];

// ── Board setup (all columns) ───────────────────────────────
export type ColumnKey = 'new' | 'stretch' | 'graduated';
export interface ColumnSetup {
  filters: Filters;
  sort: SortKey;
}
export type BoardSetup = Record<ColumnKey, ColumnSetup>;

export const defaultSetup = (): BoardSetup => ({
  new: { filters: emptyFilters(), sort: 'live' },
  stretch: { filters: emptyFilters(), sort: 'curve' },
  // Mayhem-mode coins often graduate with a few dollars of liquidity; a visible, removable default hides that dust.
  graduated: { filters: { ...emptyFilters(), ranges: { mcK: { min: 5, max: null } } }, sort: 'age' },
});

/** Compact, URL-safe encoding of a setup for the page link. */
export function encodeSetup(s: BoardSetup): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetup(text: string): BoardSetup | null {
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const parsed = JSON.parse(decodeURIComponent(escape(atob(b64)))) as Partial<BoardSetup>;
    const base = defaultSetup();
    for (const k of ['new', 'stretch', 'graduated'] as const) {
      const c = parsed[k];
      if (!c) continue;
      base[k] = {
        sort: SORTS.some((s) => s.key === c.sort) ? c.sort : base[k].sort,
        filters: { ...emptyFilters(), ...c.filters, need: { ...emptyFilters().need, ...c.filters?.need }, ranges: { ...c.filters?.ranges } },
      };
    }
    return base;
  } catch {
    return null;
  }
}
