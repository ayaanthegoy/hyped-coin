/**
 * Display rules shared by cards, rows and detail panels (pure functions, unit-tested in tests/phase1Display.test.ts).
 * These decide what text and state the user sees; they never change a tested score.
 */
import type { LaunchStatus } from '../../../shared/types';

/** Subtitle under a pump.fun coin's timing, from the same status field as its badge. */
export function pumpfunSubtitle(status: LaunchStatus): string {
  if (status === 'graduated') return 'Trading on PumpSwap';
  if (status === 'graduating') return 'About to list on PumpSwap';
  return 'Trading on the bonding curve';
}

const MIN = 60_000;
/** A signal not re-evaluated for this long is no longer current (the recorder re-scores at least every 5 min). */
export const SIGNAL_FRESH_MS = 10 * MIN;

function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / MIN));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}

export interface SignalView {
  text: string;
  /** active = the coin is at this tier now; muted = lapsed, or the coin has collapsed. */
  tone: 'active' | 'muted';
  title: string;
}

/**
 * Phase 1.3: the badge shows the coin's current tier. A tier that has lapsed shows as "Signal 80 · 2h ago (lapsed)"
 * in muted styling; a collapsed coin never shows an active signal.
 */
export function signalView(
  r: { signal: number | null; signalPeak: number | null; signalAt?: string | null; signalPeakAt?: string | null; collapsed?: boolean; drawdownPct?: number | null },
  now: number,
): SignalView | null {
  const fresh = Boolean(r.signalAt && now - Date.parse(r.signalAt) <= SIGNAL_FRESH_MS);
  if (r.signal && fresh && r.collapsed)
    return { text: `Signal ${r.signal} · collapsed`, tone: 'muted', title: `The rule still gives ${r.signal}, but the coin is ${Math.round(r.drawdownPct ?? 0)}% below its highest seen market cap` };
  if (r.signal && fresh) return { text: `Signal ${r.signal}`, tone: 'active', title: `pf-hype-1 tier ${r.signal}, checked ${ago(r.signalAt!, now)}` };
  const tier = r.signalPeak ?? (r.signal || null);
  const at = r.signalPeak ? r.signalPeakAt : r.signalAt;
  if (!tier) return null;
  return { text: `Signal ${tier}${at ? ` · ${ago(at, now)}` : ''} (lapsed)`, tone: 'muted', title: 'This coin reached this tier earlier but is not at it now' };
}

/**
 * pf-hype-1's peak check passes unless a coin is down more than 99%, so its own wording ("not collapsed from its
 * peak") overstates it. Display wording only; the rule is unchanged.
 */
export function conditionText(text: string): string {
  return text.replace('not collapsed from its peak', 'not down more than 99% from its peak');
}

/** Drawdown from the observed peak is shown in red once the coin is below half its peak. */
export const drawdownWarn = (pct: number | null | undefined) => (pct ?? 0) >= 50;

/**
 * Phase 1.5: lifetime buy and sell totals can't say whether a coin is being bought now, so they never carry a
 * reassuring label ("more buying than selling" showed on collapsing coins). Only the warning direction is labelled.
 */
export function flowNote(w: { boughtSol: number; soldSol: number }): string {
  return w.soldSol > w.boughtSol ? 'more selling than buying since launch' : 'totals since launch (not recent flow)';
}
