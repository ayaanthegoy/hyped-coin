/**
 * pump.fun Hype Score v1 (pf-hype-1): tiered, readable rules learned from the coins that doubled on the
 * Study I tuning days (1–4), chosen by leave-one-day-out cross-validation (scripts/pfhype1-search.ts).
 *
 * The score is a tier, not a sum: 95 / 90 / 80 / 60 when that tier's rule holds at this moment, otherwise 0.
 * A higher tier is a stricter rule that doubled more often on the days it was learned from. It is not a
 * probability: see the Study III results in the report for how often each tier actually doubled.
 *
 * Uses only what the recorder knows at the moment of scoring (no lookahead), and the same code runs live in
 * the recorder and offline on recorded rows, so a backtest and a live test score coins identically.
 */
export const PF_HYPE1_VERSION = 'pf-hype-1';

/** Inputs at one moment. `at(msAgo)` returns the coin's SOL-in-curve and market cap that long ago. */
export interface PfHype1Input {
  ageMs: number;
  /** SOL in the bonding curve now. */
  rs: number;
  /** Market cap now, in SOL. */
  mc: number;
  /** Highest market cap seen so far, including now. */
  peak: number;
  /** Bonding-curve progress, 0–100. */
  progress: number;
  status: string;
  txPerMin: number | null;
  txCapped: boolean;
  socials: number | null;
  mayhem: boolean;
  /** SOL the creator bought at launch. */
  devBuySol: number;
  /** Coins this creator has launched while the recorder was running, including this one. */
  creatorCoins: number;
  at: (msAgo: number) => { rs: number; mc: number };
}

export interface PfHype1Features {
  ageMin: number;
  bp: number;
  rs: number;
  in1: number;
  in3: number;
  in5: number;
  mr1: number;
  mr3: number;
  mr5: number;
  dd: number;
  tx: number;
  txCapped: number;
  soc: number;
  mayhem: number;
  curve: number;
  devBuy: number;
  creatorCoins: number;
}

const MIN = 60_000;
const ratio = (a: number, b: number) => (b > 0 ? a / b : 1);

export function pfHype1Features(x: PfHype1Input): PfHype1Features {
  const a1 = x.at(MIN);
  const a3 = x.at(3 * MIN);
  const a5 = x.at(5 * MIN);
  return {
    ageMin: x.ageMs / MIN,
    bp: x.progress,
    rs: x.rs,
    in1: x.rs - a1.rs,
    in3: x.rs - a3.rs,
    in5: x.rs - a5.rs,
    mr1: ratio(x.mc, a1.mc),
    mr3: ratio(x.mc, a3.mc),
    mr5: ratio(x.mc, a5.mc),
    dd: x.peak > 0 ? 1 - x.mc / x.peak : 0,
    tx: x.txPerMin ?? -1,
    txCapped: x.txCapped ? 1 : 0,
    soc: x.socials ?? -1,
    mayhem: x.mayhem ? 1 : 0,
    curve: x.status === 'curve' ? 1 : 0,
    devBuy: x.devBuySol,
    creatorCoins: x.creatorCoins,
  };
}

export type FeatureKey = keyof PfHype1Features;
export interface Condition {
  f: FeatureKey;
  op: '>=' | '<=';
  v: number;
}
export interface Tier {
  score: number;
  rule: Condition[];
}

export const holds = (rule: Condition[], f: PfHype1Features) => rule.every((c) => (c.op === '>=' ? f[c.f] >= c.v : f[c.f] <= c.v));

/**
 * Frozen rules from scripts/pfhype1-search.ts on tuning days 1-4 (data/analysis/pfhype1-search.md). Never edit after
 * the Study III freeze: make pf-hype-2 instead. In words:
 *   95  SOL in curve >= 70.4, price up >= 2.33x in the last minute and >= 6.23x in 5 min, creator has <= 22 coins
 *   90  price up >= 6.23x in 5 min, >= 51.4 SOL in over 5 min and >= 15.7 SOL in over 1 min, creator <= 22 coins
 *   80  SOL in curve >= 34.9, price up >= 2.12x in 5 min and >= 1.18x in 1 min, creator's launch buy <= 10.3 SOL
 *   60  bonding curve >= 59% full, price not down more than 14% over 5 min, not collapsed from its peak
 */
export const TIERS: Tier[] = [
  { score: 95, rule: [{ f: 'rs', op: '>=', v: 70.4 }, { f: 'mr1', op: '>=', v: 2.33 }, { f: 'mr5', op: '>=', v: 6.23 }, { f: 'creatorCoins', op: '<=', v: 22 }] },
  { score: 90, rule: [{ f: 'mr5', op: '>=', v: 6.23 }, { f: 'in5', op: '>=', v: 51.4 }, { f: 'in1', op: '>=', v: 15.7 }, { f: 'creatorCoins', op: '<=', v: 22 }] },
  { score: 80, rule: [{ f: 'rs', op: '>=', v: 34.9 }, { f: 'mr5', op: '>=', v: 2.12 }, { f: 'devBuy', op: '<=', v: 10.3 }, { f: 'mr1', op: '>=', v: 1.18 }] },
  { score: 60, rule: [{ f: 'bp', op: '>=', v: 59 }, { f: 'mr5', op: '>=', v: 0.859 }, { f: 'dd', op: '<=', v: 0.995 }] },
];

export function pfHypeV1(x: PfHype1Input, tiers: Tier[] = TIERS): { score: number; features: PfHype1Features } {
  const features = pfHype1Features(x);
  let score = 0;
  for (const t of tiers) if (t.score > score && holds(t.rule, features)) score = t.score;
  return { score, features };
}
