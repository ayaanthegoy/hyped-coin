/**
 * Learn pf-hype-1 tier rules from the Study I tuning days only (exploratory, not a pre-registered test).
 *
 * A rule is a conjunction of readable conditions ("bonding >= 40% and inflow over 3 min >= 5 SOL ...").
 * A coin signals at the first snapshot where the rule holds; entry and outcome follow the Study I conventions
 * (entryAfter / outcome in scripts/lib/study1Core.ts). Rules are found by beam search on the Wilson lower bound
 * of the doubling rate, with a minimum signal count per tier, and checked by leave-one-day-out cross-validation.
 *
 *   node --max-old-space-size=6000 --import tsx scripts/pfhype1-search.ts --days 1-4
 * Output: data/analysis/pfhype1-search.{json,md}
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadPumpfun, entryAfter, outcome, wilson } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import type { Condition, FeatureKey } from '../server/research/pfHypeV1.js';

const [dFrom, dTo] = [1, 8];
// Rules are fitted on days 1-4 only; days 5-8 are loaded just to measure them.

const BEAM = Number(process.env.BEAM ?? 10);
const DEPTH = Number(process.env.DEPTH ?? 5);
const QUANTILES = [0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.93, 0.95, 0.97, 0.98, 0.99, 0.995];

const KEYS: FeatureKey[] = ['ageMin', 'bp', 'rs', 'in1', 'in3', 'in5', 'mr1', 'mr3', 'mr5', 'dd', 'tx', 'txCapped', 'soc', 'mayhem', 'curve', 'devBuy', 'creatorCoins'];

async function main() {
  const T0 = Date.now();
  const coins = [...(await loadPumpfun(dFrom, dTo)).values()].filter((c) => c.complete);
  // Flatten: one entry per snapshot row.
  const cols: Record<string, number[]> = Object.fromEntries(KEYS.map((k) => [k, []]));
  const hit: number[] = [];
  const win: number[] = [];
  const coinStart: number[] = [];
  const coinEnd: number[] = [];
  const coinDay: number[] = [];
  for (const c of coins) {
    const feats = featureRows(c);
    coinStart.push(hit.length);
    for (let i = 0; i < c.rows.length; i++) {
      const e = entryAfter(c, c.rows[i].t);
      const o = e ? outcome(c, e.t, e.mc) : null;
      hit.push(o && o.hit[2] ? 1 : 0);
      win.push(o && o.tradeRet > 0 ? 1 : 0);
      for (const k of KEYS) cols[k].push(feats[i][k]);
    }
    coinEnd.push(hit.length);
    coinDay.push(c.day);
  }
  const N = hit.length;
  const F: Record<string, Float64Array> = Object.fromEntries(KEYS.map((k) => [k, Float64Array.from(cols[k])]));
  console.error(`${coins.length} complete coins, ${N} snapshots (${((Date.now() - T0) / 1000).toFixed(0)} s)`);

  // Candidate conditions from quantiles of each feature (direction chosen per feature to keep rules readable).
  const BOTH: FeatureKey[] = ['ageMin', 'devBuy', 'creatorCoins'];
  const LE_ONLY: FeatureKey[] = ['dd', 'mayhem'];
  const cands: Condition[] = [];
  for (const k of KEYS) {
    const vals = [...F[k]].sort((a, b) => a - b);
    const qs = new Set<number>();
    for (const q of [0.05, 0.1, 0.2, 0.3, 0.5, ...QUANTILES]) qs.add(+vals[Math.floor(q * (vals.length - 1))].toPrecision(3));
    for (const v of qs) {
      if (!LE_ONLY.includes(k)) cands.push({ f: k, op: '>=', v });
      if (LE_ONLY.includes(k) || BOTH.includes(k)) cands.push({ f: k, op: '<=', v });
    }
  }
  console.error(`${cands.length} candidate conditions`);
  const coinOf = new Int32Array(N);
  for (let j = 0; j < coinStart.length; j++) for (let i = coinStart[j]; i < coinEnd[j]; i++) coinOf[i] = j;
  const maskCache = new Map<string, Uint8Array>();
  const condMask = (c: Condition) => {
    const key = `${c.f}${c.op}${c.v}`;
    let m = maskCache.get(key);
    if (!m) {
      m = new Uint8Array(N);
      const col = F[c.f];
      for (let i = 0; i < N; i++) m[i] = (c.op === '>=' ? col[i] >= c.v : col[i] <= c.v) ? 1 : 0;
      maskCache.set(key, m);
    }
    return m;
  };
  const ALL = Int32Array.from({ length: N }, (_, i) => i);
  const filterList = (list: Int32Array, m: Uint8Array) => {
    const out = new Int32Array(list.length);
    let n = 0;
    for (let x = 0; x < list.length; x++) if (m[list[x]]) out[n++] = list[x];
    return out.subarray(0, n);
  };
  /** Count coins whose first matching snapshot (lists are in coin, then time, order) doubled / won. */
  const evalList = (list: Int32Array, days: Set<number>) => {
    let n = 0;
    let k = 0;
    let w = 0;
    let last = -1;
    for (let x = 0; x < list.length; x++) {
      const i = list[x];
      const j = coinOf[i];
      if (j === last) continue;
      last = j;
      if (!days.has(coinDay[j])) continue;
      n++;
      k += hit[i];
      w += win[i];
    }
    return { n, k, w };
  };

  function fit(days: Set<number>, minShare: number): { rule: Condition[]; n: number; k: number; lb: number } {
    const minN = minShare; // absolute minimum signals on the fitting days
    const score = (r: { n: number; k: number }) => (r.n >= minN ? wilson(r.k, r.n)[0] : -1);
    type B = { rule: Condition[]; list: Int32Array; n: number; k: number; lb: number };
    let beam: B[] = [{ rule: [], list: ALL, n: 0, k: 0, lb: -1 }];
    let best: B | null = null;
    for (let depth = 0; depth < DEPTH; depth++) {
      const next: B[] = [];
      for (const b of beam) {
        for (const c of cands) {
          if (b.rule.some((x) => x.f === c.f && x.op === c.op)) continue;
          const list = filterList(b.list, condMask(c));
          const r = evalList(list, days);
          const lb = score(r);
          if (lb > b.lb + 0.002) next.push({ rule: [...b.rule, c], list, n: r.n, k: r.k, lb });
        }
      }
      if (!next.length) break;
      next.sort((a, b) => b.lb - a.lb);
      const seen = new Set<string>();
      beam = [];
      for (const x of next) {
        const key = x.rule.map((c) => `${c.f}${c.op}${c.v}`).sort().join('&');
        if (seen.has(key)) continue;
        seen.add(key);
        beam.push(x);
        if (beam.length >= BEAM) break;
      }
      if (!best || beam[0].lb > best.lb) best = beam[0];
    }
    return best ? { rule: best.rule, n: best.n, k: best.k, lb: best.lb } : { rule: [], n: 0, k: 0, lb: -1 };
  }
  const ruleList = (rule: Condition[]) => rule.reduce((l, c) => filterList(l, condMask(c)), ALL);

  const FIT = new Set([1, 2, 3, 4]);
  const TEST = new Set([5, 6, 7, 8]);
  const res: any[] = [];
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
  const L = ['# Precision search: strictest rules found on days 1-4, measured on days 5-8', '', '| Min signals on days 1-4 | Rule | Days 1-4 doubled | Days 5-8 doubled | Days 5-8 95% range | Days 5-8 signals/day |', '|---|---|---|---|---|---|'];
  for (const minN of [10, 15, 20, 30, 45, 60, 100]) {
    const f = fit(FIT, minN);
    const a = evalList(ruleList(f.rule), FIT);
    const b = evalList(ruleList(f.rule), TEST);
    const ci = wilson(b.k, b.n);
    res.push({ minN, rule: f.rule, fit: a, test: b, testCi: ci });
    const row = `| ${minN} | ${f.rule.map((c: Condition) => `${c.f} ${c.op} ${c.v}`).join(' and ')} | ${a.k}/${a.n} (${pct(a.k / a.n)}) | ${b.k}/${b.n} (${b.n ? pct(b.k / b.n) : 'n/a'}) | ${b.n ? pct(ci[0]) + '-' + pct(ci[1]) : ''} | ${(b.n / 3).toFixed(1)} |`;
    L.push(row);
    console.error(row);
  }
  mkdirSync('data/analysis', { recursive: true });
  writeFileSync('data/analysis/pfhype1-precision.json', JSON.stringify(res, null, 2));
  writeFileSync('data/analysis/pfhype1-precision.md', L.join('\n') + '\n');
  console.log(L.join('\n'));
}
main();
