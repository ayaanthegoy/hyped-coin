/**
 * EXPLORATORY (crash-wallets-2026-12/README.md, "Tomorrow" step 3): the Study III tier-95 signals for checks A and B.
 * Same selection as the pre-registered analysis (scripts/study3-analyze.ts): complete coins created in the window,
 * signal = the first recorded row whose LIVE hype1 is at least the tier. Saved in the format of
 * rule-sets-2026-12/signals-*.json, with `day` = window day 1-7.
 *
 *   RESEARCH_DIR=<abs path to data/research-server> node --max-old-space-size=7000 --import tsx \
 *     research/exploratory/study3-checks-2026-12/extract.ts --window 2026-12-18T06:00:00Z,2026-12-25T06:00:00Z --out <file>
 * Reads local files only. No network.
 */
import { writeFileSync } from 'node:fs';
import { DAY, MIN, start, loadPumpfun } from '../../../scripts/lib/study1Core.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const W = (arg('--window') ?? '').split(',').map((x) => Date.parse(x));
const out = arg('--out');
if (W.length !== 2 || !W.every(Number.isFinite) || !out) throw new Error('--window <start>,<end> and --out required');
const dayOfStudy = (t: number) => Math.floor((t - start) / DAY) + 1;

const coins = [...(await loadPumpfun(dayOfStudy(W[0]), dayOfStudy(W[1] - 1))).values()].filter((c) => c.complete && c.created >= W[0] && c.created < W[1]);
const signals: any[] = [];
for (const c of coins)
  for (const tier of [95, 90]) {
    const idx = c.rows.findIndex((r) => (r.hype1 ?? 0) >= tier);
    if (idx < 0) continue;
    const r = c.rows[idx];
    const end = r.t + DAY + 15 * MIN;
    const path: [number, number][] = c.rows.filter((x, i) => i >= idx && x.t <= end).map((x) => [x.t, x.mc]);
    signals.push({ tier, mint: c.mint, day: Math.floor((c.created - W[0]) / DAY) + 1, created: c.created, t: r.t, p0: r.mc, rs: r.rs, path });
  }
writeFileSync(out, JSON.stringify({ window: W.map((t) => new Date(t).toISOString()), score: 'live hype1', extractedAt: new Date().toISOString(), signals }));
console.error(`${coins.length} complete coins; ${signals.filter((s) => s.tier === 95).length} tier-95 and ${signals.filter((s) => s.tier === 90).length} tier-90 signals -> ${out}`);
