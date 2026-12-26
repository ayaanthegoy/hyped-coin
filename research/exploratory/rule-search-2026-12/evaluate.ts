/**
 * Final rule search, days 5-7: the comparison fixed in PLAN.md section B and RULE.md. Run once, after the rule.
 *   RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx evaluate.ts <rule-trades.csv> <id-map-days5-7.csv> <manifest-days5-7.json>
 * Same coins as the days 5-7 file (standard, complete, no impossible values). Writes results-days5-7.{json,md} here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPumpfun, stateAt, start, MIN, HOUR, DAY, type Coin } from '../../../scripts/lib/study1Core.js';
import { SPLIT_AT, W1, LOCKED_FROM, COSTS, net, tradeAt, hasImpossibleRow, RULES, signalIndex, featsOf, summarise, v0Signals, pct, sgn, rng, type Trade, type Summ } from '../v2-2026-12/lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [tradesCsv, idMapCsv, manifestPath] = process.argv.slice(2);
const csvRows = (p: string) => {
  const [h, ...ls] = fs.readFileSync(p, 'utf8').trim().split('\n');
  const k = h.split(',');
  return ls.map((l) => Object.fromEntries(l.split(',').map((v, i) => [k[i], v])) as Record<string, string>);
};
const ruleRows = csvRows(tradesCsv);
const idMap = new Map(csvRows(idMapCsv).map((r) => [r.id, r.mint]));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// ---------- the same coins as the days 5-7 file ----------
const day = (t: number) => Math.floor((t - start) / DAY) + 1;
const dTo = day(W1 - 1);
if (start + (dTo + 1) * DAY > LOCKED_FROM) throw new Error('would read locked files');
const loaded = await loadPumpfun(day(SPLIT_AT), dTo);
const coins = [...loaded.values()].filter((c) => c.created >= SPLIT_AT && c.created < W1 && c.complete && !hasImpossibleRow(c) && !c.mayhem);
if (coins.length !== manifest.summary.keptCoins) throw new Error(`coin count ${coins.length} != build ${manifest.summary.keptCoins}`);
const byMint = new Map(coins.map((c) => [c.mint, c]));
const studyDay = (c: Coin) => Math.floor((c.created - Date.parse('2026-12-18T06:00:00Z')) / DAY) + 1; // 5, 6, 7

// ---------- the rule's trades, recomputed from the raw rows as a check on the file ----------
interface T2 extends Trade { c: Coin }
const rule: T2[] = [];
let mismatch = 0;
for (const r of ruleRows) {
  const c = byMint.get(idMap.get(r.id) ?? '');
  if (!c) throw new Error(`id ${r.id} not among the days 5-7 coins`);
  const tr = tradeAt(c, c.created + Number(r.age_min) * MIN + 20_000);
  if (!tr) throw new Error(`no trade for ${r.id}`);
  if ((tr.win ? '1' : '0') !== r.win_1h || Math.abs(net(tr.mult, COSTS.low) - Number(r.net_low)) > 5e-4 * Math.max(1, Math.abs(Number(r.net_low)))) mismatch++;
  rule.push({ ...tr, c });
}
// ---------- A: tier 95, corrected first-minute calculation, first snapshot within 24 h ----------
const A: T2[] = [];
for (const c of coins) {
  const i = signalIndex(c, featsOf(c), RULES.A.holds);
  if (i < 0) continue;
  const tr = tradeAt(c, c.rows[i].t);
  if (tr) A.push({ ...tr, c });
}
// ---------- pf-hype-0 at exactly N: highest 24 h peak; ties at the threshold broken by the first to reach it ----------
const N = rule.length;
const ranked = coins
  .map((c) => {
    const rows = c.rows.filter((r) => r.t - c.created <= DAY);
    return { c, rows, peak: Math.max(0, ...rows.map((r) => r.hype)) };
  })
  .sort((a, b) => b.peak - a.peak);
const thr = ranked[N - 1].peak;
const firstAt = (x: (typeof ranked)[number]) => x.rows.find((r) => r.hype >= thr)?.t ?? Infinity;
const above = ranked.filter((x) => x.peak > thr);
const tied = ranked.filter((x) => x.peak === thr).sort((a, b) => firstAt(a) - firstAt(b));
const picks = [...above, ...tied.slice(0, N - above.length)];
const V0: T2[] = [];
for (const x of picks) {
  const t = firstAt(x);
  const tr = Number.isFinite(t) ? tradeAt(x.c, t) : null;
  if (tr) V0.push({ ...tr, c: x.c });
}
const v0all = v0Signals(coins, N);
const V0all: T2[] = [];
for (const [c, t] of v0all.sigs) {
  const tr = tradeAt(c, t);
  if (tr) V0all.push({ ...tr, c });
}
// ---------- report ----------
const sum = (ts: T2[]) => summarise(ts, 3);
const perDay = (ts: T2[]) => Object.fromEntries([5, 6, 7].map((d) => [d, summarise(ts.filter((t) => studyDay(t.c) === d), 1)]));
const R = sum(rule), SA = sum(A), S0 = sum(V0), S0all = sum(V0all);
const checks = {
  atLeast30Trades: R.n >= 30,
  winRateAboveA: R.winRate > SA.winRate,
  winRateAbovePfHype0SameCount: R.winRate > S0.winRate,
  avgNetLowAboveZero: R.avgLow > 0,
};
const pass = Object.values(checks).every(Boolean);
const D = pass ? Math.min(14, Math.max(7, Math.ceil(60 / (R.n / 3)))) : null;
// information only: the buy price was already at most half (or 0.4x) of the highest market cap in the 60 s before the buy
const crashed = (t: T2, k: number) => {
  let hi = stateAt(t.c.rows, t.entryT - MIN)?.mc ?? 0;
  for (const r of t.c.rows) if (r.t > t.entryT - MIN && r.t < t.entryT) hi = Math.max(hi, r.mc);
  return hi > 0 && t.e <= k * hi;
};
const info = {
  crashedHalfIn60sBeforeBuy: rule.filter((t) => crashed(t, 0.5)).length,
  crashed04In60sBeforeBuy: rule.filter((t) => crashed(t, 0.4)).length,
  fellBetweenRowAndBuy: rule.filter((t) => t.e < (stateAt(t.c.rows, t.sigT)?.mc ?? 0)).length,
  winsAmongCrashedHalf: rule.filter((t) => crashed(t, 0.5) && t.win).length,
};
// rough one-sided p-values (reported, not deciding; the groups share coins, so the comparisons are not independent)
const phi = (z: number) => 0.5 * (1 + Math.sign(z) * Math.sqrt(1 - Math.exp((-2 * z * z) / Math.PI))); // approx normal cdf
const pTwo = (a: Summ, b: Summ) => {
  const p = (a.wins + b.wins) / (a.n + b.n);
  const se = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n));
  return se > 0 ? 1 - phi((a.winRate - b.winRate) / se) : NaN;
};
const lo = rule.map((t) => net(t.mult, COSTS.low));
const sd = Math.sqrt(lo.reduce((s, x) => s + (x - R.avgLow) ** 2, 0) / (lo.length - 1));
const pAvg = 1 - phi(R.avgLow / (sd / Math.sqrt(lo.length)));
const out = {
  verdict: pass ? 'PASS' : 'FAIL',
  checks,
  coins: coins.length,
  rule: { ...R, perDay: perDay(rule), recomputeMismatches: mismatch },
  A: { ...SA, perDay: perDay(A) },
  pfHype0SameCount: { threshold: thr, aboveThreshold: above.length, tiedAtThreshold: tied.length, tiedTaken: N - above.length, ...S0, perDay: perDay(V0) },
  pfHype0AllTied: { threshold: v0all.threshold, ...S0all },
  pValuesOneSided: { winVsA: pTwo(R, SA), winVsPfHype0: pTwo(R, S0), avgNetLowAboveZero: pAvg },
  infoOnly: info,
  cleanTestDays: D,
};
fs.writeFileSync(path.join(HERE, 'results-days5-7.json'), JSON.stringify(out, null, 1) + '\n');
const line = (name: string, s: Summ) => `| ${name} | ${s.n} | ${pct(s.winRate)} (${rng(s.winCi)}) | ${sgn(s.avgLow)} (${rng(s.avgLowCi)}) | ${sgn(s.avgHigh)} (${rng(s.avgHighCi)}) |`;
const md = [
  `# Final rule, days 5-7: ${out.verdict}`,
  '',
  `Coins: ${coins.length} (standard, complete, no impossible values, created 22 Dec 06:00 to 25 Dec 06:00 UTC).`,
  '',
  '| Group | Trades | Win rate (95% range) | Average, low cost (95% range) | Average, high cost (95% range) |',
  '|---|---|---|---|---|',
  line('Locked rule', R),
  ...[5, 6, 7].map((d) => line(`  day ${d}`, out.rule.perDay[d])),
  line('A (tier 95)', SA),
  line(`pf-hype-0 at exactly ${N} (threshold ${thr}; ${N - above.length} of ${tied.length} tied coins taken)`, S0),
  line(`pf-hype-0 with every tied coin (threshold ${v0all.threshold}; not deciding)`, S0all),
  '',
  `Checks: ${Object.entries(checks).map(([k, v]) => `${k} ${v ? 'yes' : 'NO'}`).join('; ')}.`,
  '',
  `Information only: ${info.crashedHalfIn60sBeforeBuy} of ${R.n} trades bought at or below half of the highest market cap in the 60 s before the buy (${info.crashed04In60sBeforeBuy} at or below 0.4x); ${info.fellBetweenRowAndBuy} bought below the price at the rule's row.`,
  pass ? `Clean test length: ${D} days.` : '',
].join('\n');
fs.writeFileSync(path.join(HERE, 'results-days5-7.md'), md + '\n');
console.log(md);
