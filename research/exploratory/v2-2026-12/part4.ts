/**
 * Version 2, Part 4: choose and check (DEFINITIONS.md sections 8-10).
 *   --select  days 1-4 only: evaluates every candidate, writes candidates-days1-4.{json,md} and selected.json (commit it)
 *   --check   days 5-7: the selected rules over every complete coin, next to A and pf-hype-0; the decision rule;
 *             the size of the clean test. Refuses to run unless selected.json is committed and unchanged.
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/v2-2026-12/part4.ts --select
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TAG, loadDesign, splitOf, RULES, featsOf, signalIndex, tradeAt, summarise, v0Signals, clueAt, flowCond, wilson, MIN, pct, sgn, rng, type Coin, type Trade } from './lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODE = process.argv[2];
if (MODE !== '--select' && MODE !== '--check') throw new Error('--select or --check');
const SEL = path.join(HERE, `selected${TAG}.json`);
if (MODE === '--check') {
  execSync(`git ls-files --error-unmatch "${SEL}"`, { stdio: 'ignore', cwd: HERE });
  execSync(`git diff --quiet HEAD -- "${SEL}"`, { cwd: HERE });
}
const P3 = JSON.parse(fs.readFileSync(path.join(HERE, `results-part3${TAG}.json`), 'utf8'));
const CLUE_NAMES: string[] = [];
for (const x of P3.clues) CLUE_NAMES[x.idx] = x.clue; // by clue index (P3.clues is in rank order)
const all = await loadDesign();
const split = MODE === '--select' ? 1 : 2;
const coins = all.filter((c) => splitOf(c) === split);
const DAYS = split === 1 ? 4 : 3;
const bases = Object.keys(RULES);
// base signal index per coin per base
const baseIdx = new Map<Coin, Record<string, number>>();
for (const c of coins) {
  const f = featsOf(c);
  const m: Record<string, number> = {};
  for (const k of bases) m[k] = signalIndex(c, f, RULES[k].holds);
  baseIdx.set(c, m);
}
interface Cand {
  id: string;
  base: string;
  flow?: 'Gr' | 'Hr' | 'Ir';
  clue?: { idx: number; name: string; dir: '>=' | '<='; q: number; cut: number };
}
function signals(cand: Cand): Map<Coin, number> {
  const out = new Map<Coin, number>();
  for (const c of coins) {
    const i = baseIdx.get(c)![cand.base];
    if (i < 0) continue;
    const t0 = c.rows[i].t;
    if (cand.flow) {
      for (let j = i; j < c.rows.length && c.rows[j].t <= t0 + 300_000; j++)
        if (flowCond(c, c.rows[j].t, cand.flow)) {
          out.set(c, c.rows[j].t);
          break;
        }
    } else if (cand.clue) {
      const v = clueAt(c, t0, cand.clue.idx);
      if (v !== null && (cand.clue.dir === '>=' ? v >= cand.clue.cut : v <= cand.clue.cut)) out.set(c, t0);
    } else out.set(c, t0);
  }
  return out;
}
const tradesOf = (m: Map<Coin, number>) => [...m].map(([c, t]) => tradeAt(c, t)).filter((x): x is Trade => !!x);

if (MODE === '--select') {
  const cands: Cand[] = [];
  for (const b of bases) cands.push({ id: b, base: b });
  for (const b of bases) for (const f of ['Gr', 'Hr', 'Ir'] as const) cands.push({ id: `${b}+${f}`, base: b, flow: f });
  // clues that passed on days 1-4 in Part 3; direction from the strongest passing entry
  const passing = new Map<number, { dir: '>=' | '<='; strength: number }>();
  for (const x of P3.clues) {
    if (!x.pass14 || x.idx === 9) continue;
    const s = Math.abs(x.d14.auc - 0.5);
    if (!passing.has(x.idx) || s > passing.get(x.idx)!.strength) passing.set(x.idx, { dir: x.d14.auc > 0.5 ? '>=' : '<=', strength: s });
  }
  const best = (JSON.parse(fs.readFileSync(path.join(HERE, `results-part1${TAG}.json`), 'utf8')).best as string) ?? 'A';
  for (const b of [...new Set(['A', best])])
    for (const [idx, p] of [...passing].sort((x, y) => x[0] - y[0])) {
      const vals = coins.map((c) => baseIdx.get(c)![b]).map((i, j) => (i >= 0 ? clueAt(coins[j], coins[j].rows[i].t, idx) : null)).filter((v): v is number => v !== null).sort((x, y) => x - y);
      for (const q of [0.2, 0.4, 0.6, 0.8]) {
        const cut = vals[Math.min(vals.length - 1, Math.floor(q * vals.length))];
        cands.push({ id: `${b}+${CLUE_NAMES[idx]} ${p.dir} q${q * 100}`, base: b, clue: { idx, name: CLUE_NAMES[idx], dir: p.dir, q, cut } });
      }
    }
  const rows = cands.map((c) => {
    const ts = tradesOf(signals(c));
    return { ...c, summ: summarise(ts, DAYS) };
  });
  const eligible = rows.filter((r) => r.summ.n >= 30).sort((x, y) => y.summ.avgHigh - x.summ.avgHigh || y.summ.n - x.summ.n);
  const selected = eligible.slice(0, 3);
  const triedPart1 = 6;
  const triedPart2 = 6; // A and D with real-trade G, H, I
  const sel = {
    at: new Date().toISOString(),
    rule: 'at most 3 candidates with the highest average trade at high cost on days 1-4, at least 30 trades; tie: more trades (DEFINITIONS.md section 8)',
    candidates: cands.length,
    versionsTried: { part1: triedPart1, part2RealTrade: triedPart2, part4Pool: cands.length, totalDistinct: cands.length + triedPart2, note: 'Part 1 versions A-F are part of the Part 4 pool; pf-hype-0 comparisons not counted' },
    selected: selected.map((r) => ({ id: r.id, base: r.base, flow: r.flow ?? null, clue: r.clue ?? null, days1to4: r.summ })),
  };
  fs.writeFileSync(SEL, JSON.stringify(sel, null, 1));
  fs.writeFileSync(path.join(HERE, `candidates-days1-4${TAG}.json`), JSON.stringify(rows.map((r) => ({ id: r.id, summ: r.summ })), null, 1));
  const L = ['# Version 2, Part 4: candidates on days 1-4 (exploratory)', '', `${cands.length} candidates evaluated on days 1-4 only (${coins.length} coins). Selected (highest average trade at high cost, at least 30 trades): ${selected.map((r) => `**${r.id}**`).join(', ') || 'none'}.`, '', '| Candidate | Trades | Per day | Win rate | 95% range | Avg trade, low | Avg trade, high | 95% range (high) |', '|---|---|---|---|---|---|---|---|'];
  for (const r of [...rows].sort((x, y) => y.summ.avgHigh - x.summ.avgHigh)) L.push(`| ${r.id}${selected.includes(r) ? ' (selected)' : r.summ.n < 30 ? ' (under 30)' : ''} | ${r.summ.n} | ${r.summ.perDay.toFixed(1)} | ${pct(r.summ.winRate)} | ${rng(r.summ.winCi)} | ${sgn(r.summ.avgLow)} | ${sgn(r.summ.avgHigh)} | ${rng(r.summ.avgHighCi)} |`);
  fs.writeFileSync(path.join(HERE, `candidates-days1-4${TAG}.md`), L.join('\n') + '\n');
  console.log(JSON.stringify(sel, null, 1));
  process.exit(0);
}

// ---------- check on days 5-7 ----------
const sel = JSON.parse(fs.readFileSync(SEL, 'utf8'));
const z2 = (k1: number, n1: number, k2: number, n2: number) => {
  const p = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  const z = se > 0 ? (k1 / n1 - k2 / n2) / se : 0;
  const erf = (x: number) => {
    // Abramowitz-Stegun 7.1.26 (error < 1.5e-7)
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return x >= 0 ? y : -y;
  };
  const phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
  return { z, p: 2 * (1 - phi(Math.abs(z))) };
};
const sdOf = (ts: Trade[], c: number) => {
  const v = ts.map((t) => t.mult * (1 - c) * (1 - c) - 1);
  const m = v.reduce((a, x) => a + x, 0) / v.length;
  return { m, sd: Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)) };
};
const daysFor = (p1: number, p2: number, perDay: number) => {
  if (!(p1 > p2) || !(perDay > 0)) return null;
  const pb = (p1 + p2) / 2;
  const n = (1.96 * Math.sqrt(2 * pb * (1 - pb)) + 0.8416 * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (p1 - p2) ** 2;
  return { perGroup: Math.ceil(n), days: Math.ceil(n / perDay) };
};
const aTr = tradesOf(signals({ id: 'A', base: 'A' }));
const aS = summarise(aTr, DAYS);
const results = sel.selected.map((s: any) => {
  const cand: Cand = { id: s.id, base: s.base, ...(s.flow ? { flow: s.flow } : {}), ...(s.clue ? { clue: s.clue } : {}) };
  const ts = tradesOf(signals(cand));
  const r = summarise(ts, DAYS);
  const v0 = v0Signals(coins, ts.length);
  const v0t = tradesOf(v0.sigs);
  const o = summarise(v0t, DAYS);
  const beatsA = r.winRate > aS.winRate;
  const beatsV0 = r.winRate > o.winRate;
  const posLow = r.avgLow > 0;
  const strict = r.winCi[0] > aS.winCi[1] && r.winCi[0] > o.winCi[1];
  const lo = sdOf(ts, 0.0125);
  return {
    id: s.id,
    days1to4: s.days1to4,
    days5to7: r,
    A: aS,
    v0: { threshold: v0.threshold, ...o },
    tests: { vsA: z2(r.wins, r.n, aS.wins, aS.n), vsV0: z2(r.wins, r.n, o.wins, o.n) },
    beatsA,
    beatsV0,
    positiveAtLowCost: posLow,
    passes: beatsA && beatsV0 && posLow,
    strictAlsoPasses: strict && posLow,
    cleanTest: { winVsV0: daysFor(r.winRate, o.winRate, r.perDay), avgAboveZeroDays: lo.m > 0 ? Math.ceil(((1.96 * lo.sd) / lo.m) ** 2 / r.perDay) : null },
  };
});
const anyPass = results.some((x: any) => x.passes);
const v0A = summarise(tradesOf(v0Signals(coins, aTr.length).sigs), DAYS);
const ref = { A: aS, v0AtA: v0A, cleanTestAvsV0: daysFor(aS.winRate, v0A.winRate, aS.perDay), cleanTestV0vsA: daysFor(v0A.winRate, aS.winRate, v0A.perDay) };
const out = { at: new Date().toISOString(), coins: coins.length, selected: sel.selected.map((s: any) => s.id), results, anyPass, reference: ref };
fs.writeFileSync(path.join(HERE, `results-part4${TAG}.json`), JSON.stringify(out, null, 1));
const L = ['# Version 2, Part 4: the selected rules on days 5-7 (exploratory; days 5-7 partly seen before)', ''];
L.push(`Every complete coin created on days 5-7 (${coins.length}). Rules fixed on days 1-4 and committed before this run (selected.json). Decision rule: a rule goes on to the clean test only if its win rate beats both A and pf-hype-0 (same number of picks) on days 5-7 **and** its average trade at low cost is above zero.`, '');
L.push('| Rule | Trades | Per day | Win rate | 95% range | Avg trade, low | 95% range (low) | Avg trade, high | A: win rate | pf-hype-0 (same picks): win rate | vs A (p) | vs pf-hype-0 (p) | Beats A | Beats pf-hype-0 | Low cost > 0 | **Passes** |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of results) L.push(`| ${r.id} | ${r.days5to7.n} | ${r.days5to7.perDay.toFixed(1)} | ${pct(r.days5to7.winRate)} | ${rng(r.days5to7.winCi)} | ${sgn(r.days5to7.avgLow)} | ${rng(r.days5to7.avgLowCi)} | ${sgn(r.days5to7.avgHigh)} | ${pct(r.A.winRate)} (n ${r.A.n}) | ${pct(r.v0.winRate)} (n ${r.v0.n}) | ${r.tests.vsA.p.toFixed(2)} | ${r.tests.vsV0.p.toFixed(2)} | ${r.beatsA ? 'yes' : 'no'} | ${r.beatsV0 ? 'yes' : 'no'} | ${r.positiveAtLowCost ? 'yes' : 'no'} | **${r.passes ? 'YES' : 'no'}** |`);
L.push('', anyPass ? `**At least one rule passes the screening gate** (strict reading with non-overlapping ranges: ${results.filter((r: any) => r.strictAlsoPasses).map((r: any) => r.id).join(', ') || 'none'}).` : '**No rule passes.** Under the decision rule fixed in advance, the trading signal should stop, and Section 4.6 of the protocol applies.');
fs.writeFileSync(path.join(HERE, `results-part4${TAG}.md`), L.join('\n') + '\n');
console.log(L.join('\n'));
console.log(JSON.stringify({ reference: ref, cleanTests: results.map((r: any) => ({ id: r.id, ...r.cleanTest })) }, null, 1));
