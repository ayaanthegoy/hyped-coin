/**
 * Alert rules that run in this browser on each board refresh (round 2, section 4). A rule reads as a sentence:
 * "Notify me when <scope> <condition> [and has no red flags]". It fires when its condition becomes true for a coin
 * (coins that already match when the page opens don't fire), at most once per coin and rule every 10 minutes.
 * Only board data the page already has; no server. Pure, unit-tested.
 */
import type { BoardRow } from '../../../shared/types';
import { activeTier, changeOver, displayName, redFlag, type History } from './coinView';

export type Scope = 'any' | 'new' | 'watched' | 'coin';
export type Condition =
  | { kind: 'signal'; min: 60 | 80 | 90 | 95 }
  | { kind: 'mcap'; dir: 'above' | 'below'; usd: number }
  | { kind: 'move'; dir: 'up' | 'down' | 'either'; pct: number; mins: 1 | 5 | 15 | 30 | 60 }
  | { kind: 'call'; trustMin: number }
  | { kind: 'risk' };
export interface Delivery {
  toast: boolean;
  sound: boolean;
  browser: boolean;
}
export interface AlertRule {
  id: string;
  on: boolean;
  scope: Scope;
  /** For scope 'coin'. */
  mint?: string;
  coinName?: string;
  cond: Condition;
  noRedFlags: boolean;
  deliver: Delivery;
  lastFiredAt: number | null;
}
export interface FiredAlert {
  id: string;
  ruleId: string;
  mint: string;
  name: string;
  text: string;
  at: number;
}

export const RATE_MS = 10 * 60_000;
export const HISTORY_CAP = 50;

export const SCOPE_TEXT: Record<Scope, string> = { any: 'any coin', new: 'any coin on the curve', watched: 'a watched coin', coin: 'this coin' };
export const MOVE_MINS = [1, 5, 15, 30, 60] as const;

export function conditionText(c: Condition): string {
  switch (c.kind) {
    case 'signal':
      return `reaches signal ≥ ${c.min}`;
    case 'mcap':
      return `market cap crosses ${c.dir} $${c.usd >= 1e6 ? `${+(c.usd / 1e6).toFixed(2)}M` : `${+(c.usd / 1e3).toFixed(1)}K`}`;
    case 'move':
      return `moves ${c.dir === 'up' ? 'up' : c.dir === 'down' ? 'down' : '±'}${c.pct}% in ${c.mins} min`;
    case 'call':
      return `is called by a channel with trust ≥ ${c.trustMin}`;
    case 'risk':
      return 'gets a red flag or collapses';
  }
}

export function ruleSentence(r: AlertRule): string {
  const who = r.scope === 'coin' ? (r.coinName ?? 'this coin') : SCOPE_TEXT[r.scope];
  return `Notify me when ${who} ${conditionText(r.cond)}${r.noRedFlags && r.cond.kind !== 'risk' ? ' and has no red flags' : ''}.`;
}

export const newRule = (p: Partial<AlertRule> = {}): AlertRule => ({
  id: `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  on: true,
  scope: 'new',
  cond: { kind: 'signal', min: 90 },
  noRedFlags: true,
  deliver: { toast: true, sound: true, browser: false },
  lastFiredAt: null,
  ...p,
});

export interface AlertContext {
  now: number;
  watched: ReadonlySet<string>;
  historyOf: (mint: string) => History | undefined;
}

function inScope(r: AlertRule, row: BoardRow, ctx: AlertContext): boolean {
  if (r.scope === 'new') return row.stage === 'new';
  if (r.scope === 'watched') return ctx.watched.has(row.mint);
  if (r.scope === 'coin') return row.mint === r.mint;
  return true;
}

const qualifyingCalls = (row: BoardRow, trustMin: number) => (row.telegram?.calls ?? []).filter((c) => c.trust !== null && c.trust >= trustMin).length;

/** The condition's value for this coin now: true / false, or a count for "called by" (fires when it grows). */
export function conditionValue(c: Condition, row: BoardRow, ctx: AlertContext): number {
  switch (c.kind) {
    case 'signal':
      return (activeTier(row, ctx.now) ?? 0) >= c.min ? 1 : 0;
    case 'mcap':
      if (row.mcUsd === null) return 0;
      return (c.dir === 'above' ? row.mcUsd >= c.usd : row.mcUsd <= c.usd) ? 1 : 0;
    case 'move': {
      const ch = changeOver(ctx.historyOf(row.mint), c.mins * 60_000);
      if (ch === null) return 0;
      return (c.dir === 'up' ? ch >= c.pct : c.dir === 'down' ? ch <= -c.pct : Math.abs(ch) >= c.pct) ? 1 : 0;
    }
    case 'call':
      return qualifyingCalls(row, c.trustMin);
    case 'risk':
      return redFlag(row) || row.collapsed ? 1 : 0;
  }
}

function firedText(r: AlertRule, row: BoardRow, ctx: AlertContext): string {
  const c = r.cond;
  if (c.kind === 'signal') return `signal ${activeTier(row, ctx.now)}`;
  if (c.kind === 'mcap') return `market cap ${c.dir} $${Math.round((row.mcUsd ?? 0) / 100) / 10}K`;
  if (c.kind === 'move') {
    const ch = changeOver(ctx.historyOf(row.mint), c.mins * 60_000) ?? 0;
    return `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}% in ${c.mins} min`;
  }
  if (c.kind === 'call') {
    const last = [...(row.telegram?.calls ?? [])].reverse().find((x) => x.trust !== null && x.trust >= c.trustMin);
    return `called by ${last?.channel ?? 'a channel'} (trust ${last?.trust ?? '–'})`;
  }
  return redFlag(row) ? 'red flag' : 'collapsed';
}

/** Per rule and coin: the last condition value seen, and when it last fired. */
export interface AlertState {
  primed: Set<string>;
  last: Map<string, number>;
  fired: Map<string, number>;
}
export const newAlertState = (): AlertState => ({ primed: new Set(), last: new Map(), fired: new Map() });

/**
 * One board refresh: which rules fire for which coins. A rule's first refresh only records the current values (no
 * alerts for coins that already match). Mutates `state`; returns the alerts to deliver.
 */
export function runAlerts(rules: readonly AlertRule[], rows: readonly BoardRow[], state: AlertState, ctx: AlertContext): FiredAlert[] {
  const out: FiredAlert[] = [];
  for (const rule of rules) {
    if (!rule.on) continue;
    const first = !state.primed.has(rule.id);
    state.primed.add(rule.id);
    for (const row of rows) {
      if (!inScope(rule, row, ctx)) continue;
      const key = `${rule.id}|${row.mint}`;
      const v = conditionValue(rule.cond, row, ctx);
      const before = state.last.get(key);
      state.last.set(key, v);
      if (first || before === undefined) {
        // A coin seen for the first time by this rule: record only, unless it is a brand-new coin on a rule that
        // was already running (a new coin arriving at signal 90 should alert).
        if (first || rule.cond.kind === 'call' || v === 0) continue;
      } else if (!(v > before)) continue;
      if (v === 0) continue;
      if (rule.noRedFlags && rule.cond.kind !== 'risk' && redFlag(row)) continue;
      const lastFired = state.fired.get(key);
      if (lastFired !== undefined && ctx.now - lastFired < RATE_MS) continue;
      state.fired.set(key, ctx.now);
      out.push({ id: `${key}|${ctx.now}`, ruleId: rule.id, mint: row.mint, name: displayName(row), text: firedText(rule, row, ctx), at: ctx.now });
    }
  }
  return out;
}

export const pushHistory = (h: readonly FiredAlert[], fresh: readonly FiredAlert[]): FiredAlert[] => [...fresh.slice().reverse(), ...h].slice(0, HISTORY_CAP);

// ── Storage ─────────────────────────────────────────────────
export const RULES_KEY = 'hc-alert-rules-v1';
export const FIRED_KEY = 'hc-alert-history-v1';

export function parseRules(text: string | null): AlertRule[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((r): r is AlertRule => Boolean(r) && typeof (r as AlertRule).id === 'string' && Boolean((r as AlertRule).cond)).map((r) => ({ ...newRule(), ...r, deliver: { ...newRule().deliver, ...r.deliver } }));
  } catch {
    return [];
  }
}
export function parseFired(text: string | null): FiredAlert[] {
  try {
    const v = JSON.parse(text ?? '[]') as unknown;
    return Array.isArray(v) ? (v.filter((x) => x && typeof (x as FiredAlert).mint === 'string') as FiredAlert[]).slice(0, HISTORY_CAP) : [];
  } catch {
    return [];
  }
}
