/**
 * Export one row per complete pump.fun coin (Study I days 1-8) for the analyst workbook.
 *   node --max-old-space-size=7000 --import tsx scripts/export-pumpfun-sheet.ts > <out.ndjson>
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DIR, MIN, DAY, loadPumpfun, readNdjson, stateAt, outcome, entryAfter } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import { TIERS, holds } from '../server/research/pfHypeV1.js';

const CP = [1, 5, 15, 30, 60, 120, 240, 360, 720, 1440];
const names = new Map<string, [string, string, number | null]>();
for (const f of readdirSync(DIR).filter((f) => /^pumpfun-.*\.ndjson$/.test(f)).sort()) {
  await readNdjson(join(DIR, f), (r) => {
    if (r.ev === 'create') names.set(r.mint, [String(r.name ?? ''), String(r.symbol ?? ''), null]);
    else if (r.solUsd && names.has(r.mint) && names.get(r.mint)![2] === null) names.get(r.mint)![2] = r.solUsd;
  });
}
const coins = [...(await loadPumpfun(1, 8)).values()].filter((c) => c.complete);
const r4 = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
for (const c of coins) {
  const [name, symbol, solUsd] = names.get(c.mint) ?? ['', '', null];
  const s5 = stateAt(c.rows, c.created + 5 * MIN);
  const e5 = c.created + 5 * MIN;
  const o5 = s5 ? outcome(c, e5, s5.mc) : null;
  const win = c.rows.filter((r) => r.t > e5 && r.t <= e5 + DAY);
  let peak = s5?.mc ?? 0, peakT = e5, low = s5?.mc ?? 0;
  for (const r of win) if (r.mc > peak) { peak = r.mc; peakT = r.t; }
  for (const r of win) if (r.t <= peakT) low = Math.min(low, r.mc);
  const grad = c.rows.find((r) => r.st === 'amm');
  const sg = c.rows.find((r) => r.sg)?.sg ?? null;
  const sig = (idx: number) => {
    if (idx < 0) return [null, null, null, null];
    const e = entryAfter(c, c.rows[idx].t);
    const o = e ? outcome(c, e.t, e.mc) : null;
    return [r4((c.rows[idx].t - c.created) / MIN), r4(e?.mc), o ? (o.hit[2] ? 1 : 0) : null, r4(o?.tradeRet)];
  };
  const v0peak = Math.max(0, ...c.rows.map((r) => r.hype));
  const v0s = sig(c.rows.findIndex((r) => r.hype >= 70));
  const f = featureRows(c);
  const v1 = f.map((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score)));
  const v1max = Math.max(0, ...v1);
  const v1s = sig(v1max > 0 ? v1.findIndex((s) => s >= v1max) : -1);
  const row = [
    c.mint, name, symbol, c.day, new Date(c.created).toISOString().replace('T', ' ').slice(0, 19), new Date(c.created).getUTCHours(),
    c.mayhem ? 1 : 0, c.creatorCoins, r4(c.devBuySol), r4(solUsd), r4(c.launchMc ?? c.createMc),
    ...CP.map((m) => r4(stateAt(c.rows, c.created + m * MIN)?.mc)),
    r4(peak), r4((peakT - c.created) / MIN), r4(low),
    o5 ? (o5.hit[2] ? 1 : 0) : null, o5 ? (o5.hit[5] ? 1 : 0) : null, o5 ? (o5.hit[10] ? 1 : 0) : null, r4(o5?.tradeRet),
    grad ? 1 : 0, grad ? r4((grad.t - c.created) / MIN) : null,
    r4(s5?.bp), r4(s5?.rs), r4(s5?.tx), s5?.soc ?? null, sg,
    v0peak, ...v0s, v1max, ...v1s,
  ];
  process.stdout.write(JSON.stringify(row) + '\n');
}
console.error(`${coins.length} coins`);
