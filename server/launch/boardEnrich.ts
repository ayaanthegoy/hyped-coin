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
