/**
 * Version 2, Parts 2 and 2a on real trades (DEFINITIONS.md sections 6, 6a, 6b).
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/v2-2026-12/part2.ts
 * Reads the v2 trade cache (fetch2.ts) and the snapshot rows; writes results-part2.{json,md} and results-part2a.{json,md}.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDesign, splitOf, stateAt, wilson, mean, median, COSTS, net, pct, sgn, rng, launchMc, type Coin } from './lib.js';
import type { WT } from './trades.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE = '/mnt/c/Users/ayaan/hypedcoin-scanner/data/analysis/v2-trades-cache';
const LEDGER = path.join(HERE, '../per-trade-2026-12/test/credits.ndjson');
const sig = JSON.parse(fs.readFileSync(path.join(HERE, 'signals-part1.json'), 'utf8')) as Record<string, { mint: string; t: number }[]>;
const runInfo = JSON.parse(fs.readFileSync(path.join(HERE, 'run-part2.json'), 'utf8'));
const coins = await loadDesign();
const byMint = new Map(coins.map((c) => [c.mint, c]));
const MINSOL = 0.05;
const K = 30 * 1_073_000_000;
const RS_MIN: Record<string, number> = { A: 70.4, D: 50 };

interface Out {
  split: number;
  win: boolean;
  loss: boolean;
  mult: number;
  delay: number; // signal time - S (s)
  rise: number; // entry market cap / launch market cap
  how: string;
}
interface Best {
  tFirst: number;
  earlier: number;
  late: boolean;
  unconfirmed: boolean;
  outs: Record<string, Out | null>; // best5, best60, min5, min60
}
interface Eval {
  mint: string;
  split: number;
  inV: Record<string, boolean>;
  variants: Record<string, Out | null>;
  incomplete: string | null;
  crash: { bt: number; G: boolean; H: boolean } | null;
  best: Record<string, Best | null>;
  mcCheck: number | null;
}

/** Post-trade virtual SOL on the constant-product curve, from the trade's SOL, executed price and side. */
const vPost = (sol: number, price: number, buy: number) => {
  const v = buy ? (-sol + Math.sqrt(sol * sol + 4 * K * price)) / 2 : (sol + Math.sqrt(sol * sol + 4 * K * price)) / 2;
  return buy ? v + sol : v - sol;
};

function evaluate(o: any, c: Coin, inV: Record<string, boolean>): Eval {
  const tr: WT[] = o.trades;
  const a: number = o.a;
  const b: number = o.b;
  const S: number = o.S;
  const covEnd: number = o.coverEnd;
  const tEnd = Math.min(covEnd, b);
  const n = b - a + 1;
  const L0 = launchMc(c);
  const flow = new Float64Array(n + 1);
  const perSec: [string, 0 | 1][][] = Array.from({ length: n }, () => []);
  for (const t of tr) {
    const i = t[3] - a;
    if (i < 0 || i >= n) continue;
    flow[i + 1] += t[4] ? t[5] : -t[5];
    perSec[i].push([t[8], t[4]]);
  }
  for (let i = 1; i <= n; i++) flow[i] += flow[i - 1];
  const NB = (t: number) => {
    const hi = Math.min(Math.max(t - a + 1, 0), n);
    const lo = Math.min(Math.max(t - 60 - a + 1, 0), n);
    return flow[hi] - flow[lo];
  };
  const DBarr = new Float64Array(n);
  const bw = new Map<string, number>();
  const sw = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, d: number) => {
    const v = (m.get(k) ?? 0) + d;
    if (v <= 0) m.delete(k);
    else m.set(k, v);
  };
  for (let i = 0; i < n; i++) {
    for (const [w, buy] of perSec[i]) add(buy ? bw : sw, w, 1);
    if (i - 60 >= 0) for (const [w, buy] of perSec[i - 60]) add(buy ? bw : sw, w, -1);
    DBarr[i] = bw.size - sw.size;
  }
  const DB = (t: number) => (t < a ? 0 : DBarr[Math.min(t - a, n - 1)]);
  const G = (t: number) => NB(t) > 0 && NB(t) >= NB(t - 60);
  const H = (t: number) => DB(t) > 0 && DB(t) >= DB(t - 300);
  const rows = c.rows;
  /** Real-trade outcome for a signal at t0, buying `wait` s later (section 6). */
  const trade = (t0: number, wait: number): Out | null | 'incomplete' => {
    let ei = tr.findIndex((x) => x[3] >= t0 + wait && x[4] === 1 && x[3] <= t0 + wait + 300);
    if (ei < 0) ei = tr.findIndex((x) => x[3] >= t0 + wait);
    if (ei < 0 || tr[ei][3] > tEnd) return t0 + wait + 300 > tEnd ? 'incomplete' : null;
    const e = tr[ei];
    const pe = e[6];
    const lim = e[3] + 3600;
    const base = { split: splitOf(c), delay: t0 - S, rise: (pe * 1e9) / L0 };
    for (let j = ei + 1; j < tr.length; j++) {
      const x = tr[j];
      if (x[3] > tEnd || x[3] > lim) break;
      if (x[5] >= MINSOL && x[6] >= 2 * pe) return { ...base, win: true, loss: false, mult: 2, how: 'take-profit (trades)' };
      if (x[5] >= MINSOL && x[6] <= 0.4 * pe) {
        let f: WT | undefined;
        for (let k = j + 1; k < tr.length && tr[k][3] <= tEnd; k++)
          if (tr[k][4] === 0 && tr[k][3] >= x[3] + 2) {
            f = tr[k];
            break;
          }
        if (f) return { ...base, win: false, loss: true, mult: f[6] / pe, how: 'stop (trades)' };
        const r = rows.find((r) => r.t >= (x[3] + 2) * 1000);
        return { ...base, win: false, loss: true, mult: (r?.mc ?? 0.4 * pe * 1e9) / (pe * 1e9), how: 'stop (fill from snapshot)' };
      }
    }
    const emc = pe * 1e9;
    for (const r of rows) {
      if (r.t <= tEnd * 1000) continue;
      if (r.t > lim * 1000) break;
      if (r.mc >= 2 * emc) return { ...base, win: true, loss: false, mult: 2, how: 'take-profit (snapshot)' };
      if (r.mc <= 0.4 * emc) return { ...base, win: false, loss: true, mult: r.mc / emc, how: 'stop (snapshot)' };
    }
    const st = stateAt(rows, lim * 1000);
    return { ...base, win: false, loss: false, mult: (st?.mc ?? emc) / emc, how: '1 hour' };
  };

  // ---- Part 2: G, H, I checked every second in [S, S + 300] ----
  const conds: Record<string, (t: number) => boolean> = { base: () => true, G, H, I: (t) => G(t) && H(t) };
  const out: Record<string, Out | null> = {};
  let incomplete: string | null = null;
  for (const [k, f] of Object.entries(conds)) {
    let t0: number | null = null;
    for (let t = S; t <= S + 300; t++) {
      if (t > tEnd) {
        incomplete = `coverage ends at S+${tEnd - S}s`;
        break;
      }
      if (f(t)) {
        t0 = t;
        break;
      }
    }
    if (t0 === null) {
      out[k] = null;
      continue;
    }
    const r = trade(t0, 60);
    if (r === 'incomplete') {
      incomplete = `coverage ends at S+${tEnd - S}s`;
      out[k] = null;
    } else out[k] = r;
  }

  // ---- Part 2a: first second each rule holds on real trades, from launch ----
  const createdS = Math.floor(c.created / 1000);
  const late = a > createdS - 5;
  const lo = a;
  const hi = Math.min(S + 60, tEnd);
  const len = Math.max(0, hi - lo + 1);
  const mcS = new Float64Array(len);
  const rsS = new Float64Array(len);
  let curMc = L0;
  let curRs = c.devBuySol;
  if (late) {
    const st = stateAt(rows, lo * 1000);
    curMc = st?.mc ?? L0;
    curRs = st?.rs ?? c.devBuySol;
  }
  let j = 0;
  for (let t = lo; t <= hi; t++) {
    while (j < tr.length && tr[j][3] <= t) {
      const x = tr[j++];
      if (x[7] === 0) {
        const v = vPost(x[5], x[6], x[4]);
        curRs = v - 30;
        curMc = ((v * v) / K) * 1e9;
      } else {
        curRs = Infinity;
        curMc = x[6] * 1e9;
      }
    }
    mcS[t - lo] = curMc;
    rsS[t - lo] = curRs;
  }
  const mcAt = (x: number) => (x < createdS ? L0 : x < lo ? NaN : mcS[Math.min(x - lo, len - 1)]);
  const best: Record<string, Best | null> = {};
  for (const V of ['A', 'D']) {
    if (!inV[V]) {
      best[V] = null;
      continue;
    }
    let tFirst: number | null = null;
    if (c.creatorCoins <= 22)
      for (let t = late ? S - 60 : createdS; t <= hi; t++) {
        const m = mcAt(t);
        const rs = t < createdS ? c.devBuySol : rsS[t - lo];
        if (rs >= RS_MIN[V] && m / mcAt(t - 60) >= 2.33 && m / mcAt(t - 300) >= 6.23) {
          tFirst = t;
          break;
        }
      }
    const unconfirmed = tFirst === null;
    const tf = tFirst ?? S;
    const pick = (t0: number, w: number) => {
      const r = trade(t0, w);
      return r === 'incomplete' ? null : r;
    };
    best[V] = { tFirst: tf, earlier: S - tf, late, unconfirmed, outs: { best5: pick(tf, 5), best60: pick(tf, 60), min5: pick(S, 5), min60: pick(S, 60) } };
  }

  // one-transaction crash after the base entry (RULES.md section 7), inside the real-trade data
  let crash: Eval['crash'] = null;
  if (out.base) {
    let ei = tr.findIndex((x) => x[3] >= S + 60 && x[4] === 1 && x[3] <= S + 360);
    if (ei < 0) ei = tr.findIndex((x) => x[3] >= S + 60);
    const pe = tr[ei][6];
    const txs: WT[][] = [];
    for (const x of tr.slice(ei)) {
      if (x[3] > tEnd) break;
      const last = txs[txs.length - 1];
      if (last && last[0][0] === x[0] && last[0][1] === x[1]) last.push(x);
      else txs.push([x]);
    }
    for (let i = 1; i + 1 < txs.length; i++) {
      const before = txs[i - 1][txs[i - 1].length - 1];
      const aft = txs[i + 1][0];
      if (before[6] - aft[6] >= 0.5 * pe && txs[i].some((x) => x[4] === 0)) {
        const bt = txs[i][0][3];
        crash = { bt, G: G(bt - 1), H: H(bt - 1) };
        break;
      }
    }
  }
  const lastAt = [...tr].reverse().find((x) => x[3] <= S);
  const st = stateAt(rows, S * 1000 + 999); // the signal row (S = whole seconds of the signal time)
  const mcCheck = lastAt && st ? st.mc / (lastAt[6] * 1e9) : null;
  return { mint: o.mint, split: splitOf(c), inV, variants: out, incomplete, crash, best, mcCheck };
}

const evals: Eval[] = [];
const noTrades: { mint: string; impossibleRows: boolean }[] = [];
const inSet: Record<string, Set<string>> = { A: new Set(sig.A.map((s) => s.mint)), D: new Set(sig.D.map((s) => s.mint)) };
for (const f of fs.readdirSync(CACHE)) {
  if (!f.endsWith('.json') || f === 'pools.json' || f === 'counts.json') continue;
  const o = JSON.parse(fs.readFileSync(path.join(CACHE, f), 'utf8'));
  const c = byMint.get(o.mint);
  if (!c) throw new Error(`cache coin ${o.mint} not in the design set`);
  if (!o.trades.length) {
    // recorded curve address was not the coin's bonding curve: no trade could be fetched
    noTrades.push({ mint: o.mint.slice(0, 6), impossibleRows: c.rows.some((r) => r.rs > 200 || r.mc > 1e6) });
    continue;
  }
  evals.push(evaluate(o, c, { A: inSet.A.has(o.mint), D: inSet.D.has(o.mint) }));
}
// credits of the Part 2 fetch, from the ledger
let fetchCredits = 0;
let countCredits = 0;
for (const l of fs.readFileSync(LEDGER, 'utf8').split('\n')) {
  if (!l) continue;
  const x = JSON.parse(l);
  if (x.run === 'v2-part2') fetchCredits += x.c;
  if (x.run === 'v2-part2-count') countCredits += x.c;
}
let ledgerTotal = 146_677;
for (const l of fs.readFileSync(LEDGER, 'utf8').split('\n')) if (l) ledgerTotal += JSON.parse(l).c;
const sample = {
  coinsAorD: inSet.D.size,
  fetched: evals.length + noTrades.length,
  evaluated: evals.length,
  noDecodableTrades: noTrades,
  fetchedA: evals.filter((e) => e.inV.A).length + noTrades.filter((x) => [...inSet.A].some((m) => m.startsWith(x.mint))).length,
  evaluatedA: evals.filter((e) => e.inV.A).length,
  coinsA: inSet.A.size,
  bySplit: { d14: evals.filter((e) => e.split === 1).length, d57: evals.filter((e) => e.split === 2).length },
  fetchCredits,
  countCredits,
  ledgerTotal,
  stopped: runInfo.stopped,
};

const summ = (xs: Out[]) => {
  const wins = xs.filter((x) => x.win).length;
  const lo = xs.map((x) => net(x.mult, COSTS.low));
  const hi = xs.map((x) => net(x.mult, COSTS.high));
  const ci = (v: number[]): [number, number] => {
    if (v.length < 2) return [NaN, NaN];
    const m = mean(v);
    const sd = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1));
    return [m - (1.96 * sd) / Math.sqrt(v.length), m + (1.96 * sd) / Math.sqrt(v.length)];
  };
  return { n: xs.length, wins, winRate: xs.length ? wins / xs.length : NaN, winCi: wilson(wins, xs.length), avgLow: mean(lo), avgLowCi: ci(lo), avgHigh: mean(hi), avgHighCi: ci(hi), medDelay: median(xs.map((x) => x.delay)), medRise: median(xs.map((x) => x.rise)) };
};
const SPL: [number, string][] = [
  [1, 'days 1-4'],
  [2, 'days 5-7'],
  [0, 'all 7 days'],
];

// ---------- Part 2 ----------
const table: any[] = [];
for (const V of ['A', 'D']) {
  const ev = evals.filter((e) => e.inV[V] && !e.incomplete);
  for (const [sp, name] of SPL) {
    const pool = ev.filter((e) => !sp || e.split === sp);
    for (const k of ['base', 'G', 'H', 'I']) {
      const fired = pool.filter((e) => e.variants[k]);
      table.push({ V, split: name, variant: k, coins: pool.length, fired: fired.length, s: summ(fired.map((e) => e.variants[k]!)), baseSameCoins: summ(fired.map((e) => e.variants.base).filter((x): x is Out => !!x)) });
    }
  }
}
const crashOf = (V: string) => {
  const xs = evals.filter((e) => e.inV[V] && !e.incomplete && e.crash);
  return { n: xs.length, strongBuyingG: xs.filter((e) => e.crash!.G).length, buyersAheadH: xs.filter((e) => e.crash!.H).length, both: xs.filter((e) => e.crash!.G && e.crash!.H).length, ofBase: evals.filter((e) => e.inV[V] && !e.incomplete && e.variants.base).length };
};
const mcr = evals.map((e) => e.mcCheck).filter((x): x is number => x !== null && Number.isFinite(x)).sort((x, y) => x - y);
const res = { at: new Date().toISOString(), sample, incomplete: evals.filter((e) => e.incomplete).map((e) => ({ mint: e.mint.slice(0, 6), why: e.incomplete })), crashes: { A: crashOf('A'), D: crashOf('D') }, snapshotVsTradeMc: { n: mcr.length, median: median(mcr), p10: mcr[Math.floor(0.1 * mcr.length)], p90: mcr[Math.floor(0.9 * mcr.length)] }, table };
fs.writeFileSync(path.join(HERE, 'results-part2.json'), JSON.stringify(res, null, 1));
const sampleLine = `**Sample.** ${sample.fetched} of the ${sample.coinsAorD} coins signalled by A or D (${sample.fetchedA} of A's ${sample.coinsA}), a random sample: coins were fetched in a seeded random order until the credit ceiling (Part 2 fetch ${sample.fetchCredits.toLocaleString('en-US')} credits plus ${sample.countCredits.toLocaleString('en-US')} for the count; ledger total ${sample.ledgerTotal.toLocaleString('en-US')} of 900,000). **${noTrades.length} of them had no decodable trade** because the recorder's curve address for them was not their bonding curve (${noTrades.filter((x) => x.impossibleRows).length} of these also show impossible snapshot values: recorder artefacts); they are left out. Evaluated: ${sample.evaluated} coins (${sample.evaluatedA} of A's), days 1-4: ${sample.bySplit.d14}, days 5-7: ${sample.bySplit.d57}.`;
const L: string[] = ['# Version 2, Part 2: buyers vs sellers, checked every second on real trades (exploratory)', ''];
L.push(sampleLine + ` ${res.incomplete.length} coin(s) left out of Part 2 because the 40,000-transaction cap ended their data before the conditions or entry could be checked.`, '');
L.push('G: over the last 60 s, SOL bought minus SOL sold is positive and not lower than in the 60 s before. H: over the last 60 s, distinct buyers minus distinct sellers is positive and not lower than 5 minutes earlier. I: both. Checked every second from the signal to 5 minutes after; buy 60 s after the first second it holds (first buy). Win = 2x before falling 60% within 1 hour, on real trades to 15 minutes after the signal and snapshots after that. Costs 1.25% / 5% per side.', '');
for (const [, name] of SPL) {
  L.push(`## ${name}`, '', '| Version | Filter | Coins | Fired | Median wait after signal | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | Same coins without the filter: win rate | avg high |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of table.filter((x) => x.split === name)) L.push(`| ${r.V} | ${r.variant === 'base' ? 'none' : r.variant} | ${r.coins} | ${r.fired} | ${r.variant === 'base' ? '0 s' : `${Math.round(r.s.medDelay)} s`} | ${pct(r.s.winRate)} | ${rng(r.s.winCi)} | ${sgn(r.s.avgLow)} | ${sgn(r.s.avgHigh)} | ${rng(r.s.avgHighCi)} | ${r.variant === 'base' ? '' : pct(r.baseSameCoins.winRate)} | ${r.variant === 'base' ? '' : sgn(r.baseSameCoins.avgHigh)} |`);
  L.push('');
}
const cD = res.crashes.D;
const cA = res.crashes.A;
L.push('## Crashes with strong buying right up to the big sell', '', `A one-transaction crash (one transaction with a sell that cuts the price by at least half the entry price, RULES.md section 7) happened after the entry, inside the real-trade data, in ${cD.n} of ${cD.ofBase} D trades and ${cA.n} of ${cA.ofBase} A trades. **In ${cD.strongBuyingG} of the ${cD.n} D crashes (${pct(cD.strongBuyingG / cD.n)}), net buying (G) held in the minute right before the big sell**; buyers outnumbering sellers (H) held in ${cD.buyersAheadH} (${pct(cD.buyersAheadH / cD.n)}); both in ${cD.both}. A: G ${cA.strongBuyingG} of ${cA.n} (${pct(cA.strongBuyingG / cA.n)}), H ${cA.buyersAheadH}, both ${cA.both}.`, '');
L.push(`Check: snapshot market cap ÷ last trade price x 1e9 at the signal: median ${res.snapshotVsTradeMc.median.toFixed(3)} (10th-90th percentile ${res.snapshotVsTradeMc.p10.toFixed(3)}-${res.snapshotVsTradeMc.p90.toFixed(3)}, ${res.snapshotVsTradeMc.n} coins).`);
fs.writeFileSync(path.join(HERE, 'results-part2.md'), L.join('\n') + '\n');
console.log(L.join('\n'));

// ---------- Part 2a ----------
const t2a: any[] = [];
for (const V of ['A', 'D']) {
  const ev = evals.filter((e) => e.best[V]);
  for (const [sp, name] of SPL) {
    const pool = ev.filter((e) => !sp || e.split === sp);
    const bs = pool.map((e) => e.best[V]!);
    const row: any = { V, split: name, coins: pool.length, medEarlier: median(bs.map((x) => x.earlier)), meanEarlier: mean(bs.map((x) => x.earlier)), shareEarlier: bs.length ? bs.filter((x) => x.earlier > 0).length / bs.length : NaN, unconfirmed: bs.filter((x) => x.unconfirmed).length, late: bs.filter((x) => x.late).length, v: {} };
    for (const k of ['best5', 'best60', 'min5', 'min60']) row.v[k] = summ(bs.map((x) => x.outs[k]).filter((x): x is Out => !!x));
    t2a.push(row);
  }
}
const all7 = t2a.filter((r) => r.split === 'all 7 days');
const bothLose = all7.every((r) => r.v.best5.avgLow < 0 && r.v.best60.avgLow < 0);
fs.writeFileSync(path.join(HERE, 'results-part2a.json'), JSON.stringify({ at: new Date().toISOString(), label: 'best case, not a real result', sample, table: t2a, bestCaseLosesAtLowCostBothSpeeds: bothLose }, null, 1));
const M: string[] = ['# Version 2, Part 2a: the best case for an earlier signal — BEST CASE, NOT A REAL RESULT', ''];
M.push('**Best case, not a real result.** Only coins the minute data already caught are included, and coins that passed the rule for a few seconds and then failed are missed, so this flatters the earlier signal. It cannot be picked as a final rule in Part 4.', '');
M.push(sampleLine, '');
M.push('Each rule (A, D) checked every second from launch on real trades (SOL in curve and market cap from the curve maths, checked against the recorder: median difference 0.00 SOL, ratio 1.000). Buy 5 s after the first second it holds (a bot) or 60 s after (a person); the minute signal with the same two speeds on the same coins is shown beside it. Win = 2x before falling 60% within 1 hour. Costs 1.25% / 5% per side.', '');
for (const [, name] of SPL) {
  M.push(`## ${name}`, '', '| Version | Coins | Seconds earlier than the minute signal (median; share earlier) | Signal | Buy after | Trades | Rise from launch at entry (median) | Win rate | 95% range | Avg trade, low cost | 95% range (low) | Avg trade, high cost |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of t2a.filter((x) => x.split === name))
    for (const [k, sigName, wait] of [
      ['best5', 'first second (best case)', '5 s'],
      ['best60', 'first second (best case)', '60 s'],
      ['min5', 'minute signal', '5 s'],
      ['min60', 'minute signal', '60 s'],
    ] as const) {
      const s = r.v[k];
      M.push(`| ${r.V} | ${r.coins} | ${k === 'best5' ? `${Math.round(r.medEarlier)} s; ${pct(r.shareEarlier, 0)}` : ''} | ${sigName} | ${wait} | ${s.n} | ${Number.isFinite(s.medRise) ? s.medRise.toFixed(1) + 'x' : '–'} | ${pct(s.winRate)} | ${rng(s.winCi)} | ${sgn(s.avgLow)} | ${rng(s.avgLowCi)} | ${sgn(s.avgHigh)} |`);
    }
  M.push('');
}
const fl = t2a.find((r) => r.V === 'D' && r.split === 'all 7 days');
M.push(`Flags (D, all 7 days): ${fl?.unconfirmed ?? 0} coin(s) where the rule never held on the trades (minute signal used); ${fl?.late ?? 0} coin(s) whose fetched window did not start at launch (checked from 60 s before the minute signal).`, '');
M.push(bothLose ? '**Even this best case loses money at low cost at both speeds, for A and for D. Firing earlier with these rules does not rescue the signal.**' : '**The best case does not lose money at low cost at every speed for both rules** (see the table); it is still a best case, not a real result.');
fs.writeFileSync(path.join(HERE, 'results-part2a.md'), M.join('\n') + '\n');
console.log(M.join('\n'));
