/**
 * Terminal settings (round 2, section 6), kept in this browser: density, columns (shown and order), the right rail,
 * the card candle size, currency, sound, flash animations, and the coins the user hid. Parsing never throws and
 * falls back to the defaults for anything missing or invalid. Pure, unit-tested.
 */
import type { ColumnKey } from './boardFilters';

export type Density = 'comfortable' | 'compact';
/** 0 = per coin (round 4 default): the smallest size whose history fills the chart. */
export type CardCandle = 0 | 15_000 | 30_000 | 60_000 | 300_000;
export interface HiddenCoin {
  mint: string;
  name: string;
  at: number;
}
export interface Settings {
  density: Density;
  /** Column order, and which are hidden. */
  columns: ColumnKey[];
  hiddenColumns: ColumnKey[];
  rail: boolean;
  cardCandleMs: CardCandle;
  unit: 'usd' | 'sol';
  sound: { on: boolean; volume: number };
  flash: boolean;
  /** Cards stop re-sorting while the mouse is over a column (on by default). */
  holdOnHover: boolean;
  hiddenCoins: HiddenCoin[];
}

export const SETTINGS_KEY = 'hc-terminal-settings-v1';
const COLS: ColumnKey[] = ['new', 'stretch', 'graduated'];
export const CANDLES: CardCandle[] = [0, 15_000, 30_000, 60_000, 300_000];

export const defaultSettings = (): Settings => ({
  density: 'comfortable',
  columns: [...COLS],
  hiddenColumns: [],
  rail: true,
  cardCandleMs: 0,
  unit: 'usd',
  sound: { on: true, volume: 0.5 },
  flash: true,
  holdOnHover: true,
  hiddenCoins: [],
});

export function parseSettings(text: string | null, legacyUnit: string | null = null): Settings {
  const d = defaultSettings();
  if (legacyUnit === 'sol') d.unit = 'sol';
  if (!text) return d;
  try {
    const v = JSON.parse(text) as Partial<Settings> & { cardCandleV?: number };
    const order = Array.isArray(v.columns) ? v.columns.filter((c): c is ColumnKey => COLS.includes(c as ColumnKey)) : [];
    const columns = order.length === 3 && new Set(order).size === 3 ? order : d.columns;
    const hiddenColumns = Array.isArray(v.hiddenColumns) ? [...new Set(v.hiddenColumns.filter((c): c is ColumnKey => COLS.includes(c as ColumnKey)))].slice(0, 2) : [];
    const vol = typeof v.sound?.volume === 'number' && Number.isFinite(v.sound.volume) ? Math.min(1, Math.max(0, v.sound.volume)) : d.sound.volume;
    return {
      density: v.density === 'compact' ? 'compact' : 'comfortable',
      columns,
      hiddenColumns,
      rail: typeof v.rail === 'boolean' ? v.rail : true,
      // Round 4: saved fixed sizes from before "Auto" existed were the old default, not a choice; v2 marks a choice.
      cardCandleMs: v.cardCandleV === 2 && CANDLES.includes(v.cardCandleMs as CardCandle) ? (v.cardCandleMs as CardCandle) : d.cardCandleMs,
      unit: v.unit === 'sol' ? 'sol' : v.unit === 'usd' ? 'usd' : d.unit,
      sound: { on: typeof v.sound?.on === 'boolean' ? v.sound.on : true, volume: vol },
      flash: typeof v.flash === 'boolean' ? v.flash : true,
      holdOnHover: typeof v.holdOnHover === 'boolean' ? v.holdOnHover : true,
      hiddenCoins: Array.isArray(v.hiddenCoins)
        ? v.hiddenCoins.filter((h): h is HiddenCoin => Boolean(h) && typeof h.mint === 'string' && typeof h.name === 'string').slice(-500)
        : [],
    };
  } catch {
    return d;
  }
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY), localStorage.getItem('hc-board-unit'));
  } catch {
    return defaultSettings();
  }
}
export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...s, cardCandleV: 2 }));
  } catch {
    /* storage blocked: settings last for this visit only */
  }
}

export const hideCoin = (s: Settings, mint: string, name: string, now = Date.now()): Settings =>
  s.hiddenCoins.some((h) => h.mint === mint) ? s : { ...s, hiddenCoins: [...s.hiddenCoins, { mint, name, at: now }].slice(-500) };
export const unhideCoin = (s: Settings, mint: string): Settings => ({ ...s, hiddenCoins: s.hiddenCoins.filter((h) => h.mint !== mint) });

/** Columns to draw, in order. At least one column always stays. */
export function visibleColumns(s: Settings): ColumnKey[] {
  const v = s.columns.filter((c) => !s.hiddenColumns.includes(c));
  return v.length ? v : [s.columns[0]];
}
export function moveColumn(s: Settings, k: ColumnKey, by: -1 | 1): Settings {
  const i = s.columns.indexOf(k);
  const j = i + by;
  if (i < 0 || j < 0 || j >= s.columns.length) return s;
  const columns = [...s.columns];
  [columns[i], columns[j]] = [columns[j], columns[i]];
  return { ...s, columns };
}
export function toggleColumn(s: Settings, k: ColumnKey, shown: boolean): Settings {
  const hidden = shown ? s.hiddenColumns.filter((c) => c !== k) : [...new Set([...s.hiddenColumns, k])];
  return hidden.length >= 3 ? s : { ...s, hiddenColumns: hidden };
}

/** Keyboard shortcuts, for the settings list (the screen handles them). */
export const SHORTCUTS: [string, string][] = [
  ['/', 'Search coins'],
  ['R', 'Scan now'],
  ['Space', 'Freeze or resume updates'],
  ['↑ ↓', 'Move between cards in a column'],
  ['← →', 'Move to the next column'],
  ['Home / End', 'First or last card in a column'],
  ['Enter', 'Open the coin'],
  ['.', 'Actions for the focused card (also right-click)'],
  ['Esc', 'Close a panel or the coin page'],
];
