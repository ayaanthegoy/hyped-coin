/**
 * Display checks added to board rows after the recorder builds them. Reads only; nothing here changes what the
 * recorder records or how pf-hype-1 or the tested safety score are computed.
 */
import type { BoardRow } from '../../shared/types.js';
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

/**
 * Phase 1.3: signal timing, observed peak, drawdown and the collapsed state. `peakMcSol` is the recorder's
 * highest recorded market cap; the live price can be above it between snapshots, so the peak is at least the current value.
 */
export function addPeakAndSignal(
  row: BoardRow,
  solUsd: number | null,
  peakMcSol: number | null,
  signal: { at: string; peak: { at: string } | null } | null,
): BoardRow {
  const out: BoardRow = { ...row, signalAt: signal?.at ?? null, signalPeakAt: signal?.peak?.at ?? null, peakMcUsd: null, drawdownPct: null, collapsed: false };
  if (row.mcUsd === null || !solUsd || peakMcSol === null || !(peakMcSol > 0)) return out;
  const peakUsd = Math.max(peakMcSol * solUsd, row.mcUsd);
  const dd = Math.max(0, Math.min(100, (1 - row.mcUsd / peakUsd) * 100));
  return { ...out, peakMcUsd: peakUsd, drawdownPct: Math.round(dd * 10) / 10, collapsed: dd >= COLLAPSE_DRAWDOWN_PCT };
}
