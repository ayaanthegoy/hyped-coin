/**
 * pump.fun standard bonding curve, used only to sanity-check what the dashboard shows (never to score a coin).
 * Same constants the recorder uses: 1,073,000,000 virtual tokens and 30 virtual SOL at launch, 793,100,000 tokens
 * sold along the curve, 1B supply.
 */
const V_TOK0 = 1_073_000_000;
const V_SOL0 = 30;
const CURVE_TOKENS = 793_100_000;
const SUPPLY = 1_000_000_000;

/** Market cap (SOL) the standard curve gives at a bonding-curve progress (0-100). */
export function expectedStandardMcSol(progressPct: number): number {
  const p = Math.max(0, Math.min(100, progressPct));
  const vTok = V_TOK0 - (p / 100) * CURVE_TOKENS;
  const vSol = (V_SOL0 * V_TOK0) / vTok;
  return (vSol / vTok) * SUPPLY;
}

/** How far (either way) a market cap may sit from the standard curve before the pair is shown as inconsistent. */
export const MC_CURVE_BAND = 3;

/**
 * False when a coin's market cap and curve progress can't both be right under the standard curve (19 Dec 2026:
 * mayhem coins at 77% curve with $7 caps, other launchpads' coins at 0% with $70k caps). Checked 15-18 Dec rows:
 * the median standard coin sits at 1.00× the curve, so a 3× band never flags an ordinary coin.
 */
export function mcMatchesCurve(mcSol: number | null, progressPct: number | null): boolean {
  if (mcSol === null || progressPct === null || !(mcSol > 0)) return true;
  const ratio = mcSol / expectedStandardMcSol(progressPct);
  return ratio >= 1 / MC_CURVE_BAND && ratio <= MC_CURVE_BAND;
}
