/**
 * pump.fun Hype Score v0 (FROZEN for the study — never edit; make pf-hype-1 instead).
 *
 * Uses only on-chain bonding-curve activity seen up to the moment of scoring,
 * so it can be recorded live and tested later without lookahead.
 *
 *   30%  net SOL inflow, last 5 min      (log-scaled, 20 SOL ≈ max)
 *   25%  transactions per minute         (log-scaled, 30/min ≈ max)
 *   20%  market-cap growth, last 5 min   (log-scaled, 3x ≈ max)
 *   15%  bonding-curve speed             (% filled per minute since launch, 2%/min ≈ max)
 *   10%  social links in the metadata    (website, Telegram, X: 3 = max)
 * ×0.6 when the coin is more than 50% below its peak (it is being sold off).
 */
export const PF_HYPE_VERSION = 'pf-hype-0';

export interface PfHypeFeatures {
  /** Net SOL that entered the curve in the last 5 minutes (can be negative). */
  inflowSol5m: number;
  /** Market cap now ÷ market cap 5 minutes ago. */
  mcapRatio5m: number;
  /** Bonding-curve % filled per minute since launch. */
  bondingPctPerMin: number;
  /** Recent transactions per minute; null when not yet measured. */
  txPerMin: number | null;
  /** Number of social links (0–3); null when the metadata hasn't loaded. */
  socials: number | null;
  /** 0–1: how far below its highest market cap the coin is now. */
  drawdownFromPeak: number;
}

export interface PfHypeComponents {
  inflow: number;
  activity: number;
  velocity: number;
  bonding: number;
  socials: number;
  multiplier: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function pfHypeV0(f: PfHypeFeatures): { score: number; components: PfHypeComponents } {
  const inflow = clamp01(Math.log1p(Math.max(0, f.inflowSol5m)) / Math.log1p(20));
  const activity = f.txPerMin === null ? 0 : clamp01(Math.log1p(Math.max(0, f.txPerMin)) / Math.log1p(30));
  const velocity = clamp01(Math.log(Math.max(1, f.mcapRatio5m)) / Math.log(3));
  const bonding = clamp01(f.bondingPctPerMin / 2);
  const socials = f.socials === null ? 0 : clamp01(f.socials / 3);
  const multiplier = f.drawdownFromPeak > 0.5 ? 0.6 : 1;
  const raw = 0.3 * inflow + 0.25 * activity + 0.2 * velocity + 0.15 * bonding + 0.1 * socials;
  return {
    score: Math.round(100 * raw * multiplier),
    components: { inflow: r3(inflow), activity: r3(activity), velocity: r3(velocity), bonding: r3(bonding), socials: r3(socials), multiplier },
  };
}
