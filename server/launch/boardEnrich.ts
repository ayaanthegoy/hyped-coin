/**
 * Display checks added to board rows after the recorder builds them. Reads only; nothing here changes what the
 * recorder records or how pf-hype-1 or the tested safety score are computed.
 */
import fs from 'node:fs';
import type { BoardRow, UntestedWarning } from '../../shared/types.js';
import { mcMatchesCurve } from '../../shared/curve.js';

/**
 * Phase 1.2: a market cap that the curve progress makes impossible is hidden (both numbers), and the coin is kept
 * out of "Graduating soon", since its progress can't be trusted either.
 */
export function checkMarketCap(row: BoardRow, solUsd: number | null): BoardRow {
  if (row.stage === 'graduated' || row.mcUsd === null || row.curvePct === null || !solUsd) return { ...row, mcIssue: null };
  if (mcMatchesCurve(row.mcUsd / solUsd, row.curvePct)) return { ...row, mcIssue: null };
  return { ...row, mcIssue: 'inconsistent', mcUsd: null, curvePct: null, stage: row.stage === 'stretch' ? 'new' : row.stage };
}

/** A coin this far below its highest observed market cap is shown as collapsed (Phase 1.3). */
export const COLLAPSE_DRAWDOWN_PCT = 80;

/** Highest market cap (USD) the board itself has seen per coin, kept 25 h. */
export class ObservedPeaks {
  private peaks = new Map<string, { usd: number; seen: number }>();
  update(mint: string, mcUsd: number | null, now = Date.now()): number | null {
    const p = this.peaks.get(mint);
    if (mcUsd === null || !(mcUsd > 0)) return p?.usd ?? null;
    const usd = Math.max(p?.usd ?? 0, mcUsd);
    this.peaks.set(mint, { usd, seen: now });
    return usd;
  }
  prune(now = Date.now()): void {
    for (const [m, p] of this.peaks) if (now - p.seen > 25 * 3_600_000) this.peaks.delete(m);
  }
  get size(): number {
    return this.peaks.size;
  }
}

/**
 * Phase 1.3: signal timing, observed peak, drawdown and the collapsed state. `peakUsd` is the highest market cap
 * known for the coin (recorder and board observations); the live price can be above it, so the peak is at least the
 * current value. Mayhem coins pass only the board's own observations: the recorder seeds their peak with the
 * feed's assumed standard launch price, which is too high for mayhem curves.
 */
export function addPeakAndSignal(
  row: BoardRow,
  peakUsdKnown: number | null,
  signal: { at: string; peak: { at: string } | null } | null,
): BoardRow {
  const out: BoardRow = { ...row, signalAt: signal?.at ?? null, signalPeakAt: signal?.peak?.at ?? null, peakMcUsd: null, drawdownPct: null, collapsed: false };
  if (row.mcUsd === null || peakUsdKnown === null || !(peakUsdKnown > 0)) return out;
  const peakUsd = Math.max(peakUsdKnown, row.mcUsd);
  const dd = Math.max(0, Math.min(100, (1 - row.mcUsd / peakUsd) * 100));
  return { ...out, peakMcUsd: peakUsd, drawdownPct: Math.round(dd * 10) / 10, collapsed: dd >= COLLAPSE_DRAWDOWN_PCT };
}

// ── Phase 1.4: untested warnings ───────────────────────────────────────────

export interface WarningConfig {
  serialCreatorMin: number;
  relaunchMaxPer24h: number;
  sellersPerBuyerMin: number;
  minBuyersForSellRatio: number;
  botShareMin: number;
  impersonationWords: string[];
}

export function loadWarningConfig(file = new URL('./untestedWarnings.json', import.meta.url)): WarningConfig {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as WarningConfig;
}

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Same-creator launches with the same name or ticker, from the coins the recorder follows (last 24 h). */
export class RelaunchIndex {
  private counts = new Map<string, number>();
  private creatorOf = new Map<string, string>();
  build(coins: { mint: string; creator: string; name?: string; symbol?: string; created_timestamp: number }[], now = Date.now()): void {
    this.counts.clear();
    this.creatorOf.clear();
    for (const c of coins) {
      this.creatorOf.set(c.mint, c.creator);
      if (now - c.created_timestamp > 24 * 3_600_000) continue;
      for (const k of new Set([norm(c.name), norm(c.symbol)].filter(Boolean))) {
        const key = `${c.creator}|${k}`;
        this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
      }
    }
  }
  creator(mint: string): string | null {
    return this.creatorOf.get(mint) ?? null;
  }
  /** Highest same-name or same-ticker count for this coin's creator. */
  launches(creator: string, name: string | null, symbol: string | null): number {
    return Math.max(0, ...[norm(name), norm(symbol)].filter(Boolean).map((k) => this.counts.get(`${creator}|${k}`) ?? 0));
  }
}

export function impersonationHits(name: string | null, symbol: string | null, words: string[]): string[] {
  const hay = `${name ?? ''} ${symbol ?? ''}`.toLowerCase();
  return words.filter((w) => new RegExp(`(^|[^a-z0-9])${w}($|[^a-z0-9])`).test(hay));
}

export function untestedWarnings(
  row: BoardRow,
  ctx: { creator: string | null; relaunches: number; sellers: number | null; buyers: number | null },
  cfg: WarningConfig,
): UntestedWarning[] {
  const out: UntestedWarning[] = [];
  if (row.creatorCoins === null) out.push({ key: 'creator-unknown', text: 'Creator history unknown: the scanner has no launch count for this wallet', neutral: true });
  else if (row.creatorCoins >= cfg.serialCreatorMin) out.push({ key: 'serial-creator', text: `Serial creator: this wallet has launched ${row.creatorCoins} coins` });
  if (ctx.creator && ctx.relaunches > cfg.relaunchMaxPer24h)
    out.push({ key: 'relaunch', text: `Relaunch spam: same creator launched this name or ticker ${ctx.relaunches} times in 24 h` });
  const hits = impersonationHits(row.name, row.symbol, cfg.impersonationWords);
  if (hits.length) out.push({ key: 'impersonation', text: `Possible impersonation: name uses "${hits.join('", "')}"` });
  if (ctx.sellers !== null && ctx.buyers !== null && ctx.buyers >= cfg.minBuyersForSellRatio && ctx.sellers / ctx.buyers >= cfg.sellersPerBuyerMin)
    out.push({ key: 'sellers', text: `Most buyers already sold: ${ctx.sellers} sellers for ${ctx.buyers} buyers` });
  if (row.botShare !== null && row.botShare >= cfg.botShareMin) out.push({ key: 'bots', text: `High bot share: ${Math.round(row.botShare * 100)}% of buyers are bots (20+ coins an hour)` });
  return out;
}
