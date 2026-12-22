/**
 * Board filters per column (round 2, docs/TERMINAL_ROUND2.md section 2): what the user can set, how a row is tested,
 * why a row is hidden (for the counts), chips, sorts, presets, and how a setup is saved and shared. Every field is one
 * the board already sends; fields that need per-trade data are listed in PART_B_FIELDS and built disabled.
 * Pure functions, unit-tested.
 */
import { handleFromUrl, matchesQuery, signalView } from './display';
import type { BoardRow } from '../../../shared/types';
import { activeTier, changeOver, realWarnings, trapReason, type History, type Trades5m } from './coinView';

export type Range = { min: number | null; max: number | null };

/** What a row is tested against besides itself: the clock, its activity, its history, the plan. */
export interface RowContext {
  now: number;
  trades: Trades5m;
  flat: boolean;
  history?: History;
  safetyLocked?: boolean;
}

type Field = {
  key: string;
  label: string;
  unit: string;
  group: 'Market' | 'Trading, last 5 min' | 'Wallets' | 'Safety';
  get: (r: BoardRow, c: RowContext) => number | null;
  /** Which bounds the panel offers. */
  bounds: 'both' | 'min' | 'max';
  hint?: string;
};

/** Numeric fields the user can bound, with plain labels and units. */
export const RANGE_FIELDS = [
  { key: 'mcK', label: 'Market cap', unit: '$K', group: 'Market', bounds: 'both', get: (r: BoardRow) => (r.mcUsd === null ? null : r.mcUsd / 1000) },
  { key: 'ageMin', label: 'Age', unit: 'min', group: 'Market', bounds: 'both', get: (r: BoardRow, c: RowContext) => (r.createdAt ? (c.now - r.createdAt) / 60_000 : null) },
  { key: 'curvePct', label: 'Bonding curve', unit: '%', group: 'Market', bounds: 'both', get: (r: BoardRow) => r.curvePct, hint: 'Not known for graduated coins.' },
  { key: 'change5m', label: '5m change', unit: '%', group: 'Market', bounds: 'both', get: (r: BoardRow) => r.change5m },
  { key: 'dropPct', label: 'Down from peak', unit: '%', group: 'Market', bounds: 'max', get: (r: BoardRow) => r.drawdownPct ?? null, hint: 'From the highest market cap the dashboard has seen. Max 50 hides coins down more than 50%.' },
  { key: 'buys5m', label: 'Buys', unit: 'trades', group: 'Trading, last 5 min', bounds: 'min', get: (r: BoardRow) => r.buys5m, hint: 'Known for DexScreener-priced coins only (until the live trade update).' },
  { key: 'buySell', label: 'Buy / sell ratio', unit: '×', group: 'Trading, last 5 min', bounds: 'min', get: (r: BoardRow) => (r.buys5m === null || r.sells5m === null ? null : r.sells5m === 0 ? (r.buys5m > 0 ? 99 : null) : r.buys5m / r.sells5m), hint: 'Buys divided by sells. 2 = twice as many buys as sells.' },
  { key: 'vol5mK', label: 'Volume', unit: '$K', group: 'Trading, last 5 min', bounds: 'min', get: (r: BoardRow) => (r.vol5mUsd === null ? null : r.vol5mUsd / 1000), hint: 'Known for DexScreener-priced coins only (until the live trade update).' },
  { key: 'buyers', label: 'Unique buyers', unit: 'wallets', group: 'Wallets', bounds: 'min', get: (r: BoardRow) => r.buyers, hint: 'Buyer wallets the trade feed saw since launch (not holders).' },
  { key: 'top3', label: 'Top 3 buyers’ share', unit: '%', group: 'Wallets', bounds: 'max', get: (r: BoardRow) => (r.top3Share === null ? null : r.top3Share * 100) },
  { key: 'sniperSol', label: 'Sniper buys', unit: 'SOL', group: 'Wallets', bounds: 'max', get: (r: BoardRow) => r.sniperSol, hint: 'Buys in the first 3 slots after launch (not the creator).' },
  { key: 'devSold', label: 'Creator sold', unit: 'SOL', group: 'Wallets', bounds: 'max', get: (r: BoardRow) => r.creatorSoldSol },
  { key: 'bots', label: 'Bot buyers', unit: '%', group: 'Wallets', bounds: 'max', get: (r: BoardRow) => (r.botShare === null ? null : r.botShare * 100) },
  { key: 'creatorCoins', label: 'Creator’s coins (24 h)', unit: 'coins', group: 'Wallets', bounds: 'max', get: (r: BoardRow) => r.creatorCoins },
  { key: 'safety', label: 'Safety score', unit: '0–100', group: 'Safety', bounds: 'min', get: (r: BoardRow) => r.safety?.score ?? null },
] as const satisfies readonly Field[];

export type RangeKey = (typeof RANGE_FIELDS)[number]['key'];

/** Filters the brief asks for that need data the app doesn't have yet: shown disabled, never faked. */
export const PART_B_FIELDS = [
  { key: 'devHold', label: 'Creator holding', unit: '%' },
  { key: 'top10', label: 'Top 10 holders', unit: '%' },
  { key: 'holders', label: 'Holders', unit: 'wallets' },
  { key: 'bundles', label: 'Bundled buys', unit: 'buys' },
  { key: 'devHistory', label: 'Creator’s past coins that rugged', unit: '%' },
] as const;
export const PART_B_TIP = 'Needs live trade data (next update)';

export const MC_PRESETS_K = [5, 10, 25, 50, 100] as const;
export const SIGNAL_MINS = [0, 60, 80, 90, 95] as const;
export type SignalMin = (typeof SIGNAL_MINS)[number];
export type Mayhem = 'any' | 'only' | 'hide';

export interface Filters {
  ranges: Partial<Record<RangeKey, Range>>;
  /** Current signal at least this tier (0 = any coin). */
  signalMin: SignalMin;
  /** At least this many Telegram calls, counting only channels with trust ≥ tgTrustMin (null = any channel). */
  tgMin: number | null;
  tgTrustMin: number | null;
  /** Hide coins known to have had no trades in 5 min (on by default). */
  hideNoTrades: boolean;
  /** Also hide coins whose market cap didn't change in 5 min, trades unknown (off by default: may hide traders). */
  hideFlat: boolean;
  /** Hide red-flag and collapsed coins (on by default). */
  hideTraps: boolean;
  /** Hide coins the board sends without a market cap (on by default): they can't be charted or compared. */
  hideNoMcap: boolean;
  hideUntested: boolean;
  /** Hide coins without a safety result (only when the plan includes safety). */
  hideUnchecked: boolean;
  mayhem: Mayhem;
  /** Links the coin must have. */
  need: { x: boolean; telegram: boolean; web: boolean };
  /** When a filter is set on a value the row doesn't have: keep the row? */
  includeUnknown: boolean;
  /** Words to match in name / ticker / address (any), and words to hide. */
  include: string;
  exclude: string;
}

export const emptyFilters = (): Filters => ({
  ranges: {},
  signalMin: 0,
  tgMin: null,
  tgTrustMin: null,
  hideNoTrades: true,
  hideFlat: false,
  hideTraps: true,
  hideNoMcap: true,
  hideUntested: false,
  hideUnchecked: false,
  mayhem: 'any',
  need: { x: false, telegram: false, web: false },
  includeUnknown: false,
  include: '',
  exclude: '',
});

const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);

/** Telegram calls counted by the filter: all calls, or only those from channels with trust ≥ min. */
export function tgCount(r: BoardRow, trustMin: number | null): number {
  const calls = r.telegram?.calls ?? [];
  return trustMin === null ? calls.length : calls.filter((c) => c.trust !== null && c.trust >= trustMin).length;
}

export type HideReason = 'trap' | 'noMcap' | 'noTrades' | 'flat' | 'filter';

/**
 * Why a row is hidden by these filters, or null when it is shown. Order: traps, no market cap, no trades, flat, then
 * the rest, so each hidden coin is counted once, under the first reason.
 */
export function hiddenBy(r: BoardRow, f: Filters, c: RowContext): HideReason | null {
  if (f.hideTraps && trapReason(r)) return 'trap';
  if (f.hideNoMcap && r.mcUsd === null) return 'noMcap';
  if (f.hideNoTrades && c.trades === 'no') return 'noTrades';
  if (f.hideFlat && c.trades === 'unknown' && c.flat) return 'flat';
  return passesRest(r, f, c) ? null : 'filter';
}

export const matches = (r: BoardRow, f: Filters, c: RowContext) => hiddenBy(r, f, c) === null;

function passesRest(r: BoardRow, f: Filters, c: RowContext): boolean {
  for (const field of RANGE_FIELDS) {
    const rg = f.ranges[field.key];
    if (!rg || (rg.min === null && rg.max === null)) continue;
    if (field.key === 'safety' && c.safetyLocked) continue;
    const v = field.get(r, c);
    if (v === null) {
      if (!f.includeUnknown) return false;
      continue;
    }
    if (rg.min !== null && v < rg.min) return false;
    // Age max is "younger than" (age < 1h); every other maximum includes its value.
    if (rg.max !== null && (field.key === 'ageMin' ? v >= rg.max : v > rg.max)) return false;
  }
  if (f.signalMin > 0 && (activeTier(r, c.now) ?? 0) < f.signalMin) return false;
  if (f.tgMin !== null && tgCount(r, f.tgTrustMin) < f.tgMin) return false;
  if (f.hideUntested && realWarnings(r).length) return false;
  if (f.hideUnchecked && !c.safetyLocked && !r.safety) return false;
  if (f.mayhem === 'only' && !r.mayhem) return false;
  if (f.mayhem === 'hide' && r.mayhem) return false;
  if (f.need.x || f.need.telegram || f.need.web) {
    if (!r.socialsKnown && !f.includeUnknown) return false;
    if (r.socialsKnown && ((f.need.x && !r.socials.x) || (f.need.telegram && !r.socials.telegram) || (f.need.web && !r.socials.web))) return false;
  }
  // Any include word may match name, ticker, (partial) address or the X handle; see matchesQuery.
  const fields = [r.name, r.symbol, r.mint, handleFromUrl(r.socials.x)];
  const inc = words(f.include);
  if (inc.length && !inc.some((w) => matchesQuery(w, fields))) return false;
  const exc = words(f.exclude);
  if (exc.some((w) => matchesQuery(w, fields))) return false;
  return true;
}

const fmtK = (k: number) => (k >= 1000 ? `$${+(k / 1000).toFixed(2)}M` : `$${+k.toFixed(2)}K`);
function boundText(key: RangeKey, v: number): string {
  if (key === 'mcK' || key === 'vol5mK') return fmtK(v);
  if (key === 'ageMin') return v >= 60 && v % 60 === 0 ? `${v / 60}h` : `${v} min`;
  const f = RANGE_FIELDS.find((x) => x.key === key)!;
  return f.unit === '%' ? `${v}%` : f.unit === '×' ? `${v}×` : f.unit === 'SOL' ? `${v} SOL` : String(v);
}
const SHORT: Partial<Record<RangeKey, string>> = { mcK: 'mcap', ageMin: 'age', curvePct: 'curve', change5m: '5m change', dropPct: 'down from peak', buys5m: 'buys 5m', buySell: 'buy/sell', vol5mK: 'vol 5m', buyers: 'buyers', top3: 'top 3 buyers', sniperSol: 'sniper buys', devSold: 'creator sold', bots: 'bot buyers', creatorCoins: 'creator’s coins', safety: 'safety' };

/**
 * The active filters as chips that read like settings ("Filter: mcap ≥ $5K"), each removable, each pointing at the
 * panel field it came from (`field`, for scrolling the panel there). Defaults that hide coins are chips too.
 */
export function activeChips(f: Filters): { id: string; text: string; field: string }[] {
  const out: { id: string; text: string; field: string }[] = [];
  if (f.hideNoTrades) out.push({ id: 'noTrades', text: 'Hide: no trades 5m', field: 'activity' });
  if (f.hideFlat) out.push({ id: 'flat', text: 'Hide: flat mcap 5m', field: 'activity' });
  if (f.hideTraps) out.push({ id: 'traps', text: 'Hide: traps', field: 'traps' });
  if (f.hideNoMcap) out.push({ id: 'noMcap', text: 'Hide: no market cap', field: 'traps' });
  if (f.signalMin) out.push({ id: 'signal', text: `Filter: signal ≥ ${f.signalMin}`, field: 'signal' });
  for (const field of RANGE_FIELDS) {
    const rg = f.ranges[field.key];
    if (!rg || (rg.min === null && rg.max === null)) continue;
    const n = SHORT[field.key] ?? field.label;
    const text =
      rg.min !== null && rg.max !== null
        ? `${n} ${boundText(field.key, rg.min)}–${boundText(field.key, rg.max)}`
        : rg.min !== null
          ? `${n} ≥ ${boundText(field.key, rg.min)}`
          : `${n} ${field.key === 'ageMin' ? '<' : '≤'} ${boundText(field.key, rg.max!)}`;
    out.push({ id: `r:${field.key}`, text: `Filter: ${text}`, field: field.key });
  }
  if (f.tgMin !== null) out.push({ id: 'tg', text: `Filter: TG calls ≥ ${f.tgMin}${f.tgTrustMin !== null ? ` (trust ≥ ${f.tgTrustMin})` : ''}`, field: 'telegram' });
  if (f.hideUntested) out.push({ id: 'untested', text: 'Hide: untested warnings', field: 'checks' });
  if (f.hideUnchecked) out.push({ id: 'unchecked', text: 'Hide: safety not checked', field: 'checks' });
  if (f.mayhem === 'only') out.push({ id: 'mayhem', text: 'Filter: mayhem only', field: 'checks' });
  if (f.mayhem === 'hide') out.push({ id: 'mayhem', text: 'Hide: mayhem coins', field: 'checks' });
  if (f.need.x) out.push({ id: 'n:x', text: 'Filter: has X', field: 'links' });
  if (f.need.telegram) out.push({ id: 'n:telegram', text: 'Filter: has Telegram', field: 'links' });
  if (f.need.web) out.push({ id: 'n:web', text: 'Filter: has website', field: 'links' });
  if (f.include.trim()) out.push({ id: 'inc', text: `Filter: name has “${f.include.trim()}”`, field: 'words' });
  if (f.exclude.trim()) out.push({ id: 'exc', text: `Hide: “${f.exclude.trim()}”`, field: 'words' });
  return out;
}

export function removeChip(f: Filters, id: string): Filters {
  const n: Filters = { ...f, ranges: { ...f.ranges }, need: { ...f.need } };
  if (id.startsWith('r:')) delete n.ranges[id.slice(2) as RangeKey];
  else if (id.startsWith('n:')) n.need[id.slice(2) as keyof Filters['need']] = false;
  else if (id === 'noTrades') n.hideNoTrades = false;
  else if (id === 'flat') n.hideFlat = false;
  else if (id === 'traps') n.hideTraps = false;
  else if (id === 'noMcap') n.hideNoMcap = false;
  else if (id === 'signal') n.signalMin = 0;
  else if (id === 'tg') {
    n.tgMin = null;
    n.tgTrustMin = null;
  } else if (id === 'untested') n.hideUntested = false;
  else if (id === 'unchecked') n.hideUnchecked = false;
  else if (id === 'mayhem') n.mayhem = 'any';
  else if (id === 'inc') n.include = '';
  else if (id === 'exc') n.exclude = '';
  return n;
}

export const activeCount = (f: Filters) => activeChips(f).length;

// ── Sorting ─────────────────────────────────────────────────
/**
 * "Signal, then activity" (default): coins with a current signal first (highest tier on top), then coins whose
 * price moved in the last 5 minutes (biggest move first), then the newest; coins without a market cap on the board
 * come after coins with one. Ordering only; it hides nothing.
 */
export function liveRank(r: BoardRow, now = Date.now()): number {
  const v = signalView(r, now);
  const tier = v?.tone === 'active' && r.signal && r.signal >= 60 ? r.signal : 0;
  const moved = Math.min(9_999, Math.round(Math.abs(r.change5m ?? 0) * 10));
  // Coins whose market cap the board can't show (and so can't chart) go after those it can, below any signal.
  const charted = r.mcUsd !== null ? 1 : 0;
  return tier * 1e10 + charted * 1e9 + moved * 1e4 + (r.createdAt ?? 0) / 1e13;
}

/** Sort keys; null = no value (always last, either direction). */
export const SORTS = [
  { key: 'live', label: 'Signal, then activity', get: (r: BoardRow, c: RowContext): number | null => liveRank(r, c.now) },
  { key: 'age', label: 'Newest', get: (r: BoardRow): number | null => r.createdAt },
  { key: 'mc', label: 'Market cap', get: (r: BoardRow): number | null => r.mcUsd },
  { key: 'change1m', label: '1m change', get: (_r: BoardRow, c: RowContext): number | null => changeOver(c.history, 60_000) },
  { key: 'change', label: '5m change', get: (r: BoardRow): number | null => r.change5m },
  { key: 'vol', label: '5m volume', get: (r: BoardRow): number | null => r.vol5mUsd },
  { key: 'buyers', label: 'Unique buyers', get: (r: BoardRow): number | null => r.buyers },
  { key: 'curve', label: 'Bonding curve', get: (r: BoardRow): number | null => r.curvePct },
  { key: 'tg', label: 'Latest Telegram call', get: (r: BoardRow): number | null => (r.telegram?.calls.length ? Date.parse(r.telegram.calls[r.telegram.calls.length - 1].at) : null) },
] as const;
export type SortKey = (typeof SORTS)[number]['key'];
export type SortDir = 'desc' | 'asc';

// ── Board setup (all columns) ───────────────────────────────
export type ColumnKey = 'new' | 'stretch' | 'graduated';
export interface ColumnSetup {
  filters: Filters;
  sort: SortKey;
  dir: SortDir;
}
export type BoardSetup = Record<ColumnKey, ColumnSetup>;

export const defaultColumn = (k: ColumnKey): ColumnSetup =>
  k === 'graduated'
    ? // Mayhem-mode coins often graduate with a few dollars of liquidity; a visible, removable default hides that dust.
      { filters: { ...emptyFilters(), ranges: { mcK: { min: 5, max: null } } }, sort: 'live', dir: 'desc' }
    : // "On the curve" (key 'new') = on the bonding curve under 70%, at any age. No default age filter (round 4):
      // "Hide: no trades 5m" already clears dead coins, and an age cut hid high-signal coins aged 1–6 h.
      { filters: emptyFilters(), sort: 'live', dir: 'desc' };

export const defaultSetup = (): BoardSetup => ({ new: defaultColumn('new'), stretch: defaultColumn('stretch'), graduated: defaultColumn('graduated') });

/** Fills in anything missing or invalid (saved setups and links from older versions, hand-edited links). */
export function normaliseColumn(c: Partial<ColumnSetup> | undefined, k: ColumnKey): ColumnSetup {
  const d = defaultColumn(k);
  if (!c) return d;
  const f = (c.filters ?? {}) as Partial<Filters>;
  const e = emptyFilters();
  const ranges: Partial<Record<RangeKey, Range>> = {};
  for (const field of RANGE_FIELDS) {
    const rg = f.ranges?.[field.key];
    if (!rg) continue;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const r = { min: num(rg.min), max: num(rg.max) };
    if (r.min !== null || r.max !== null) ranges[field.key] = r;
  }
  const bool = (v: unknown, dv: boolean) => (typeof v === 'boolean' ? v : dv);
  return {
    sort: SORTS.some((s) => s.key === c.sort) ? (c.sort as SortKey) : d.sort,
    dir: c.dir === 'asc' ? 'asc' : 'desc',
    filters: {
      ranges,
      signalMin: (SIGNAL_MINS as readonly number[]).includes(f.signalMin as number) ? (f.signalMin as SignalMin) : 0,
      tgMin: typeof f.tgMin === 'number' ? f.tgMin : null,
      tgTrustMin: typeof f.tgTrustMin === 'number' ? f.tgTrustMin : null,
      hideNoTrades: bool(f.hideNoTrades, e.hideNoTrades),
      hideFlat: bool(f.hideFlat, e.hideFlat),
      hideTraps: bool(f.hideTraps, e.hideTraps),
      hideNoMcap: bool(f.hideNoMcap, e.hideNoMcap),
      hideUntested: bool(f.hideUntested, false),
      hideUnchecked: bool(f.hideUnchecked, false),
      mayhem: f.mayhem === 'only' || f.mayhem === 'hide' ? f.mayhem : 'any',
      need: { x: bool(f.need?.x, false), telegram: bool(f.need?.telegram, false), web: bool(f.need?.web, false) },
      includeUnknown: bool(f.includeUnknown, false),
      include: typeof f.include === 'string' ? f.include : '',
      exclude: typeof f.exclude === 'string' ? f.exclude : '',
    },
  };
}

/** Compact, URL-safe encoding of a setup for the page link. */
/**
 * Version of saved setups and #board= links. A setup from an older version is not reused (it falls back to the
 * current defaults), so a column's defaults always match what its header shows (round 4: an old link had dropped
 * a default range).
 */
export const SETUP_VERSION = 5;

export function encodeSetup(s: BoardSetup): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify({ v: SETUP_VERSION, ...s })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetup(text: string): BoardSetup | null {
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const parsed = JSON.parse(decodeURIComponent(escape(atob(b64)))) as Partial<Record<ColumnKey, Partial<ColumnSetup>>> & { v?: unknown };
    if (!parsed || typeof parsed !== 'object' || parsed.v !== SETUP_VERSION) return null;
    return { new: normaliseColumn(parsed.new, 'new'), stretch: normaliseColumn(parsed.stretch, 'stretch'), graduated: normaliseColumn(parsed.graduated, 'graduated') };
  } catch {
    return null;
  }
}

// ── Presets (one column's filters and sort) ─────────────────
export interface Preset {
  id: string;
  name: string;
  setup: ColumnSetup;
  /** Shipped with the app (built from real fields only); can still be renamed or deleted. */
  starter?: boolean;
}

/** Three starter presets; why each makes sense is in docs/TERMINAL_ROUND2.md. */
export function starterPresets(): Preset[] {
  const f = emptyFilters;
  return [
    { id: 'starter-early', name: 'Early movers', starter: true, setup: { sort: 'change', dir: 'desc', filters: { ...f(), ranges: { ageMin: { min: null, max: 15 }, buyers: { min: 20, max: null } } } } },
    { id: 'starter-grad', name: 'Near graduation', starter: true, setup: { sort: 'curve', dir: 'desc', filters: { ...f(), signalMin: 60, ranges: { curvePct: { min: 85, max: null } } } } },
    { id: 'starter-safer', name: 'Safer graduates', starter: true, setup: { sort: 'mc', dir: 'desc', filters: { ...f(), hideUntested: true, ranges: { mcK: { min: 25, max: null }, safety: { min: 70, max: null }, dropPct: { min: null, max: 50 } } } } },
  ];
}

export function parsePresets(text: string | null): Preset[] {
  if (text === null) return starterPresets();
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return starterPresets();
    return v
      .filter((p): p is Preset => Boolean(p) && typeof (p as Preset).name === 'string' && typeof (p as Preset).id === 'string')
      .map((p) => ({ id: p.id, name: p.name.slice(0, 40), starter: Boolean(p.starter), setup: normaliseColumn(p.setup, 'new') }));
  } catch {
    return starterPresets();
  }
}

export function savePreset(list: Preset[], name: string, setup: ColumnSetup, id = `p-${Date.now().toString(36)}`): Preset[] {
  const n = name.trim().slice(0, 40);
  if (!n) return list;
  const same = list.find((p) => p.name.toLowerCase() === n.toLowerCase());
  if (same) return list.map((p) => (p === same ? { ...p, setup: structuredCloneSafe(setup) } : p));
  return [...list, { id, name: n, setup: structuredCloneSafe(setup) }];
}
export const renamePreset = (list: Preset[], id: string, name: string): Preset[] => {
  const n = name.trim().slice(0, 40);
  if (!n || list.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase())) return list;
  return list.map((p) => (p.id === id ? { ...p, name: n } : p));
};
export const deletePreset = (list: Preset[], id: string): Preset[] => list.filter((p) => p.id !== id);

const structuredCloneSafe = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
