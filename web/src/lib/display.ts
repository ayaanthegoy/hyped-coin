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

// ── Phase 1.6: one safety label, used everywhere ─────────────────────────────
type Grade = 'green' | 'yellow' | 'red';

/** The only score-to-label mapping (grade comes from the score in the scorer). Study I: only red is a supported warning. */
export const SAFETY_LABEL: Record<Grade, string> = { green: 'No red flags', yellow: 'No red flags', red: 'Red flags' };

/** Chip text: says what the number is. A collapsed coin shows the bare score, never a reassuring label. */
export function safetyChip(s: { score: number; grade: Grade }, collapsed = false): string {
  return collapsed ? `Safety ${s.score}` : `Safety ${s.score} · ${SAFETY_LABEL[s.grade]}`;
}

/**
 * Headline under the score, built from the same grade as the chip (the scorers' own "LOWER / MODERATE / HIGH RISK"
 * headlines contradicted it). The contract-trap message is kept as written.
 */
export function safetyHeadline(s: { grade: Grade; headline: string; factors: { status: string }[]; unknownCount?: number }, collapsed = false): string {
  if (/blocks or heavily taxes selling/.test(s.headline)) return s.headline;
  const failed = s.factors.filter((f) => f.status === 'fail').length;
  const unknown = s.unknownCount ?? s.factors.filter((f) => f.status === 'unknown').length;
  const checks = (n: number) => `${n} check${n === 1 ? '' : 's'}`;
  if (collapsed) return 'Collapsed: the coin is 80%+ below its highest seen market cap. The checks below describe the contract, not the price.';
  if (s.grade === 'red') {
    const why = [failed ? `${checks(failed)} failed` : '', unknown ? `${checks(unknown)} could not be verified` : ''].filter(Boolean).join(', ');
    return `Red flags: ${why || 'the score is below the red line'}. Shown so you can see it, not because it looks safe.`;
  }
  if (failed) return `No red flags overall, but ${checks(failed)} failed (see below).`;
  if (unknown) return `No red flags found; ${checks(unknown)} could not be verified.`;
  return 'No red flags found by these checks. That is not a sign of safety: most new coins still go to zero.';
}

// ── Phase 1.8: one search matcher for every tab ────────────────────────────
/** Cyrillic and Greek letters that look like Latin ones (common in pump.fun tickers). */
const CONFUSABLE: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd',
  α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
};

/** Case, width (full-width digits), invisible characters, lookalike letters and $ / @ / # prefixes don't matter. */
export function normalizeSearch(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFKC')
    .replace(/[​-‍⁠﻿]/g, '')
    .toLowerCase()
    .replace(/./gu, (ch) => CONFUSABLE[ch] ?? ch)
    .replace(/(^|\s)[$@#]+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * True when the query matches any field: name, ticker, full or partial contract address, @handle. The whole query
 * may match one field ("the trench"), or every word may match some field ("trench t100").
 */
export function matchesQuery(query: string, fields: (string | null | undefined)[]): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = fields.map(normalizeSearch).filter(Boolean);
  if (hay.some((h) => h.includes(q))) return true;
  const words = q.split(' ');
  return words.length > 1 && words.every((w) => hay.some((h) => h.includes(w)));
}

/** "@name" from an x.com / twitter.com link, for handle search. */
export function handleFromUrl(url: string | null | undefined): string | null {
  const m = /(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/.exec(url ?? '');
  return m ? m[1] : null;
}

/** Phase 1.9: the board's cap, stated plainly ("300 of 300" then "482 of 482" gave no idea what was left out). */
export function capNote(newestCap: number | undefined, tracked: number | undefined): string | null {
  if (!newestCap || !tracked) return null;
  return `From the newest ${Math.min(newestCap, tracked).toLocaleString('en-US')} of ${tracked.toLocaleString('en-US')} coins tracked in the last 24 h`;
}

/** Phase 1.10: tier rates from the methodology page (first test), per selected tier. */
export const TIER_RATE_PER_DAY: Record<number, number> = { 95: 34, 90: 81, 80: 201, 60: 480 };

export function noSignalText(min: number): string {
  const rate = TIER_RATE_PER_DAY[min];
  return `No coin is at ${min}+ right now. In testing about ${rate ?? '?'} coins a day reached ${min}, and most stay there only a minute or two, so this list is often empty.`;
}

// ── Phase 1.11: data age, stale marks and check time-outs ──────────────────
const HOUR = 60 * MIN;

/** Older than this, a card's data is marked stale (the sale list refreshes every 30 min; X launches on each scan). */
export const STALE_AFTER_MS: Record<'token-sale' | 'x-launch' | 'pumpfun', number> = { 'token-sale': 2 * HOUR, 'x-launch': 6 * HOUR, pumpfun: 15 * MIN };

/** A safety check still missing this long after the coin appeared has failed rather than "Scanning…". */
export const CHECK_TIMEOUT_MS = HOUR;

/** An X scan that hasn't finished after this long is shown as failed. */
export const SCAN_TIMEOUT_MS = 4 * MIN;

export function dataAge(updatedAt: string | null | undefined, kind: keyof typeof STALE_AFTER_MS, now: number): { text: string; stale: boolean } | null {
  if (!updatedAt) return null;
  const ms = now - Date.parse(updatedAt);
  return { text: `Data as of ${ago(updatedAt, now)}`, stale: ms > STALE_AFTER_MS[kind] };
}

export function checkState(hasResult: boolean, since: string | null | undefined, now: number): 'done' | 'checking' | 'failed' {
  if (hasResult) return 'done';
  return since && now - Date.parse(since) > CHECK_TIMEOUT_MS ? 'failed' : 'checking';
}
