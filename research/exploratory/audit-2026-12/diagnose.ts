/**
 * Audit diagnostics (read-only; changes no committed result). Study III window, design days only (no locked files).
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/audit-2026-12/diagnose.ts
 * Writes diagnose.json next to this file. Coin addresses appear only in the five hand-check examples.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDesign, splitOf, tradeAt, stateAt, entryAfter, outcome, launchMc, v0Signals, hasImpossibleRow, MIN, DAY, HOUR, type Coin } from '../v2-2026-12/lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const coins = await loadDesign();
const out: any = { at: new Date().toISOString() };
const mh = (xs: Coin[]) => xs.filter((c) => c.mayhem).length;
const pctS = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(1)}% (${k} of ${n})` : 'n/a');

// 1. population
out.population = { complete: coins.length, mayhem: mh(coins), standard: coins.length - mh(coins), artefact: coins.filter(hasImpossibleRow).length, artefactMayhem: coins.filter((c) => c.mayhem && hasImpossibleRow(c)).length };

// 2. are mayhem prices usable? market cap at 40-60% curve progress, first hour, standard vs mayhem
const mcAtBp = (want: boolean) => {
  const xs: number[] = [];
  for (const c of coins) {
    if (c.mayhem !== want) continue;
    const r = c.rows.find((r) => r.t - c.created <= HOUR && r.bp >= 40 && r.bp <= 60);
    if (r) xs.push(r.mc);
  }
  xs.sort((a, b) => a - b);
  const q = (p: number) => xs[Math.floor(p * (xs.length - 1))];
  return { n: xs.length, p10: q(0.1), median: q(0.5), p90: q(0.9) };
};
out.mcAtHalfCurve = { standard: mcAtBp(false), mayhem: mcAtBp(true) };

// 3. Study III main result pieces: base rate and pf-hype-0 at the live tier-95 count, by coin type
const baseO = (c: Coin) => {
  const st = stateAt(c.rows, c.created + 5 * MIN);
  return st ? outcome(c, c.created + 5 * MIN, st.mc) : null;
};
const base = { standard: [0, 0], mayhem: [0, 0] };
for (const c of coins) {
  const o = baseO(c);
  if (!o) continue;
  const b = c.mayhem ? base.mayhem : base.standard;
  b[1]++;
  if (o.max >= 2) b[0]++;
}
out.baseRate24h = { standard: pctS(base.standard[0], base.standard[1]), mayhem: pctS(base.mayhem[0], base.mayhem[1]) };
const live95 = coins.filter((c) => c.rows.some((r) => (r.hype1 ?? 0) >= 95));
const ranked = coins.map((c) => ({ c, peak: Math.max(0, ...c.rows.map((r) => r.hype)) })).sort((a, b) => b.peak - a.peak);
const v0Study3 = (N: number, pool = ranked) => {
  const thr = pool[Math.min(N, pool.length) - 1].peak;
  const res = { standard: [0, 0], mayhem: [0, 0] };
  for (const { c, peak } of pool) {
    if (peak < thr) break;
    const idx = c.rows.findIndex((r) => r.hype >= thr);
    const e = idx >= 0 ? entryAfter(c, c.rows[idx].t) : null;
    const o = e ? outcome(c, e.t, e.mc) : null;
    if (!o) continue;
    const b = c.mayhem ? res.mayhem : res.standard;
    b[1]++;
    if (o.max >= 2) b[0]++;
  }
  return { threshold: thr, standard: pctS(res.standard[0], res.standard[1]), mayhem: pctS(res.mayhem[0], res.mayhem[1]), all: pctS(res.standard[0] + res.mayhem[0], res.standard[1] + res.mayhem[1]) };
};
out.study3 = {
  live95: { n: live95.length, mayhem: mh(live95) },
  v0AtLive95Count: v0Study3(live95.length),
  v0AtLive95CountStandardOnly: v0Study3(live95.length, ranked.filter((x) => !x.c.mayhem)),
};

// 4. version 2 pf-hype-0 comparators (snapshot trade, 1 h), by coin type, and re-drawn among standard coins only
const v2v0 = (pool: Coin[], N: number) => {
  const { threshold, sigs } = v0Signals(pool, N);
  const r = { standard: [0, 0], mayhem: [0, 0] };
  for (const [c, t] of sigs) {
    const tr = tradeAt(c, t);
    if (!tr) continue;
    const b = c.mayhem ? r.mayhem : r.standard;
    b[1]++;
    if (tr.win) b[0]++;
  }
  return { N, threshold, standard: pctS(r.standard[0], r.standard[1]), mayhem: pctS(r.mayhem[0], r.mayhem[1]), all: pctS(r.standard[0] + r.mayhem[0], r.standard[1] + r.mayhem[1]) };
};
const d57 = coins.filter((c) => splitOf(c) === 2);
out.v2 = {
  part1OldAtA_all7days: v2v0(coins, 150),
  part4_days5to7: [14, 74, 47].map((N) => ({ asCommitted: v2v0(d57, N), standardCoinsOnly: v2v0(d57.filter((c) => !c.mayhem), N) })),
};

// 5. Part 3 runners by coin type (same run rule as part3.ts)
const MAXM = 1440;
function series(c: Coin): Float64Array {
  const P = new Float64Array(MAXM + 1);
  let cur = launchMc(c);
  P[0] = cur;
  let j = 0;
  for (let m = 1; m <= MAXM; m++) {
    const t = c.created + m * MIN;
    while (j < c.rows.length && c.rows[j].t <= t) {
      if (c.rows[j].mc > 0) cur = c.rows[j].mc;
      j++;
    }
    P[m] = cur;
  }
  return P;
}
function findRun(P: Float64Array): number | null {
  const dq: number[] = [];
  for (let d = 1; d <= MAXM; d++) {
    const s0 = d - 1;
    while (dq.length && P[dq[dq.length - 1]] >= P[s0]) dq.pop();
    dq.push(s0);
    while (dq[0] < d - 60) dq.shift();
    if (P[d] < 2 * P[dq[0]]) continue;
    let minBetween = Infinity;
    let best = -1;
    for (let s = d - 1; s >= Math.max(0, d - 60); s--) {
      if (P[d] >= 2 * P[s] && minBetween > 0.4 * P[s] && P[s] > 0) if (best < 0 || P[s] < P[best]) best = s;
      minBetween = Math.min(minBetween, P[s]);
    }
    if (best >= 0) return best;
  }
  return null;
}
const runS = coins.map((c) => ({ c, S: findRun(series(c)) })).filter((x) => x.S !== null) as { c: Coin; S: number }[];
const inRange = runS.filter((x) => x.S >= 2 && x.S <= 120);
out.part3 = { runners: runS.length, runnersMayhem: runS.filter((x) => x.c.mayhem).length, winnersMin2to120: inRange.length, winnersMin2to120Mayhem: inRange.filter((x) => x.c.mayhem).length };

// 6. five random live tier-95 signals for a hand check (seeded, so the pick can be repeated)
let seed = 20261227;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const pool = [...live95].sort((a, b) => a.created - b.created);
const picks: Coin[] = [];
while (picks.length < 5) {
  const c = pool[Math.floor(rnd() * pool.length)];
  if (!picks.includes(c)) picks.push(c);
}
const iso = (t: number) => new Date(t).toISOString().replace('.000Z', 'Z');
out.handCheck = picks.map((c) => {
  const sigRow = c.rows.find((r) => (r.hype1 ?? 0) >= 95)!;
  const en = entryAfter(c, sigRow.t)!;
  const o = outcome(c, en.t, en.mc)!;
  const win = c.rows.filter((r) => r.t > en.t && r.t <= en.t + DAY);
  let peak = en.mc;
  let peakT = en.t;
  for (const r of win) if (r.mc > peak) (peak = r.mc), (peakT = r.t);
  const first2x = win.find((r) => r.mc >= 2 * en.mc);
  const firstHalf = win.find((r) => r.mc <= 0.5 * en.mc);
  const tr = tradeAt(c, sigRow.t)!;
  return {
    mint: c.mint,
    created: iso(c.created),
    mayhem: c.mayhem,
    launchMcSol: launchMc(c),
    signal: { t: iso(sigRow.t), ageSec: Math.round((sigRow.t - c.created) / 1000), mcSol: sigRow.mc, solInCurve: sigRow.rs, curvePct: sigRow.bp, liveScore: sigRow.hype1 },
    buy: { t: iso(en.t), mcSol: en.mc },
    next24h: { peakMcSol: peak, peakT: iso(peakT), peakX: peak / en.mc, first2xAt: first2x ? iso(first2x.t) : null, firstHalfAt: firstHalf ? iso(firstHalf.t) : null, x1h: o.m1h, x6h: o.m6h, x24h: o.m24h, doubledIn24h: o.max >= 2 },
    v2Trade1h: { win: tr.win, stop: tr.loss, exitX: tr.mult },
  };
});
fs.writeFileSync(path.join(HERE, 'diagnose.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, handCheck: out.handCheck.map((h: any) => ({ ...h, mint: h.mint.slice(0, 6) })) }, null, 1));
