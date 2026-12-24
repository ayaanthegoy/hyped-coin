/**
 * EXPLORATORY (not part of the pre-registered Study III analysis).
 * Extracts every pf-hype-1 tier signal (tier 95, and tier 90+) from LOCAL recorded data and saves the price path
 * the trading models need. Signal selection is the same as scripts/pfhype1-backtest.ts: the first recorded row whose
 * recomputed pf-hype-1 score is at least the tier; complete coins only (study1Core's completeness + incident rules).
 *
 *   RESEARCH_DIR=<abs path to data/research-server> node --max-old-space-size=1800 --import tsx \
 *     research/exploratory/rule-sets-2026-12/extract.ts --days 1-4 --out <file>
 *
 * Reads local files only. No network.
 */
import { writeFileSync } from 'node:fs';
import { DAY, MIN, loadPumpfun } from '../../../scripts/lib/study1Core.js';
import { featureRows } from '../../../scripts/lib/pfhype1Offline.js';
import { TIERS, holds } from '../../../server/research/pfHypeV1.js';

export interface Signal {
  tier: 95 | 90;
  mint: string;
  day: number;
  created: number;
  /** Signal row: time, market cap (SOL), real SOL in the bonding curve (recorded, not derived). */
  t: number;
  p0: number;
  rs: number;
  /** Recorded rows from the signal row on, up to signal + 24 h + 15 min: [t, mc]. Index 0 is the signal row. */
  path: [number, number][];
}

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const [dFrom, dTo] = (arg('--days') ?? '1-4').split('-').map(Number);
const out = arg('--out');
if (!out) throw new Error('--out required');

const signals: Signal[] = [];
for (let d = dFrom; d <= dTo; d++) {
  const coins = [...(await loadPumpfun(d, d)).values()].filter((c) => c.complete);
  for (const c of coins) {
    const f = featureRows(c);
    const v1 = f.map((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score)));
    for (const tier of [95, 90] as const) {
      const idx = v1.findIndex((s) => s >= tier);
      if (idx < 0) continue;
      const r = c.rows[idx];
      const end = r.t + DAY + 15 * MIN;
      const path: [number, number][] = c.rows.filter((x, i) => i >= idx && x.t <= end).map((x) => [x.t, x.mc]);
      signals.push({ tier, mint: c.mint, day: c.day, created: c.created, t: r.t, p0: r.mc, rs: r.rs, path });
    }
  }
  console.error(`day ${d}: ${coins.length} complete coins; ${signals.length} signals so far`);
}
writeFileSync(out, JSON.stringify({ days: [dFrom, dTo], extractedAt: new Date().toISOString(), signals }));
console.error(`wrote ${signals.length} signals to ${out}`);
