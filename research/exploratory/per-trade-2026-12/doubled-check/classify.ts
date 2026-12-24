/**
 * EXPLORATORY sensitivity check (does not change any original result). Local data only.
 * For every Study I pf-hype-1 tier-95 signal: entry (study1Core.entryAfter, signal + 60 s) and the study's "doubled"
 * outcome (any recorded snapshot within 24 h after entry with mc >= 2 x entry mc). Records which price source each
 * depended on: 'curve' rows are on-chain bonding-curve reserves; 'amm' rows (after graduation) came from DexScreener
 * market cap / SOL price.
 *   RESEARCH_DIR=<abs data/research-server> node --max-old-space-size=1800 --import tsx .../classify.ts --days 1-8 --out <file>
 */
import { writeFileSync } from 'node:fs';
import { DAY, loadPumpfun, entryAfter, outcome } from '../../../../scripts/lib/study1Core.js';
import { featureRows } from '../../../../scripts/lib/pfhype1Offline.js';
import { TIERS, holds } from '../../../../server/research/pfHypeV1.js';

const arg = (k: string) => process.argv[process.argv.indexOf(k) + 1];
const [dFrom, dTo] = arg('--days').split('-').map(Number);
const rows: any[] = [];
for (let d = dFrom; d <= dTo; d++) {
  const coins = [...(await loadPumpfun(d, d)).values()].filter((c) => c.complete);
  for (const c of coins) {
    const f = featureRows(c);
    const idx = f.findIndex((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score)) >= 95);
    if (idx < 0) continue;
    const s = c.rows[idx];
    const e = entryAfter(c, s.t);
    if (!e) continue;
    const o = outcome(c, e.t, e.mc);
    if (!o) continue;
    const entryRow = [...c.rows].reverse().find((r) => r.t <= e.t) ?? null;
    const win = c.rows.filter((r) => r.t > e.t && r.t <= e.t + DAY);
    const cross = win.find((r) => r.mc / e.mc >= 2) ?? null;
    const firstAmm = c.rows.find((r) => r.st === 'amm') ?? null;
    const curveMax = Math.max(1, ...win.filter((r) => r.st !== 'amm').map((r) => r.mc / e.mc));
    rows.push({
      mint: c.mint,
      day: d,
      signalT: s.t,
      entryT: e.t,
      entryMc: e.mc,
      entrySource: entryRow?.st === 'amm' ? 'amm' : 'curve',
      doubled: o.hit[2],
      max: o.max,
      curveMax,
      crossT: cross?.t ?? null,
      crossMc: cross?.mc ?? null,
      crossSource: cross ? (cross.st === 'amm' ? 'amm' : 'curve') : null,
      graduatedAt: firstAmm?.t ?? null,
    });
  }
  console.error(`day ${d}: ${rows.length} tier-95 signals so far`);
}
writeFileSync(arg('--out'), JSON.stringify(rows));
const sum = (lo: number, hi: number) => {
  const r = rows.filter((x) => x.day >= lo && x.day <= hi);
  const dbl = r.filter((x) => x.doubled);
  return { signals: r.length, doubled: dbl.length, pct: +((100 * dbl.length) / r.length).toFixed(1), doubledOnCurveOnly: dbl.filter((x) => x.entrySource === 'curve' && x.crossSource === 'curve').length, dependsOnAmmCross: dbl.filter((x) => x.crossSource === 'amm').length, dependsOnAmmEntry: dbl.filter((x) => x.entrySource === 'amm').length };
};
console.log(JSON.stringify({ days1_4: sum(1, 4), days5_8: sum(5, 8) }));
