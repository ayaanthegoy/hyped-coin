/**
 * Version 2, Part 1: are the filters too late? (DEFINITIONS.md section 5; snapshot data; corrected first-minute calculation)
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/v2-2026-12/part1.ts
 * Writes results-part1.{json,md} and signals-part1.json (signal times per version, for Parts 2 and 4).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAG, loadDesign, splitOf, SPLIT_DAYS, RULES, featsOf, signalIndex, tradeAt, highBefore, mcAt, launchMc, summarise, v0Signals, median, MIN, pct, sgn, rng, type Coin, type Trade } from './lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const coins = await loadDesign();
const bySplit: Record<string, Coin[]> = { 1: coins.filter((c) => splitOf(c) === 1), 2: coins.filter((c) => splitOf(c) === 2) };
const keys = Object.keys(RULES);
// signal times per version
const sig: Record<string, Map<Coin, number>> = Object.fromEntries(keys.map((k) => [k, new Map()]));
const liveSig = new Map<Coin, number>();
for (const c of coins) {
  const f = featsOf(c);
  for (const k of keys) {
    const i = signalIndex(c, f, RULES[k].holds);
    if (i >= 0) sig[k].set(c, c.rows[i].t);
  }
  const li = c.rows.findIndex((r) => (r.hype1 ?? 0) >= 95);
  if (li >= 0) liveSig.set(c, c.rows[li].t);
}

interface Res {
  key: string;
  name: string;
  split: string;
  summ: ReturnType<typeof summarise>;
  medAgeMin: number;
  vsA: { both: number; medDtSec: number; earlierShare: number; sameShare: number };
  riseFromLaunch: number;
  riseIn5min: number;
  highBeforeEntry: { k: number; n: number };
  v0: { threshold: number | null; summ: ReturnType<typeof summarise> };
}
const rowsOut: Res[] = [];
const tradesOf = (m: Map<Coin, number>, pool: Coin[]) => {
  const set = new Set(pool);
  const out: { c: Coin; t: Trade }[] = [];
  for (const [c, t] of m) if (set.has(c)) {
    const tr = tradeAt(c, t);
    if (tr) out.push({ c, t: tr });
  }
  return out;
};
const describe = (key: string, name: string, splitName: string, pool: Coin[], m: Map<Coin, number>, days: number, v0: { threshold: number | null; sigs: Map<Coin, number> }): Res => {
  const tr = tradesOf(m, pool);
  const ts = tr.map((x) => x.t);
  const aSig = sig.A;
  const dts: number[] = [];
  for (const { c, t } of tr) if (aSig.has(c)) dts.push((t.sigT - aSig.get(c)!) / 1000);
  const v0t = tradesOf(v0.sigs, pool).map((x) => x.t);
  return {
    key,
    name,
    split: splitName,
    summ: summarise(ts, days),
    medAgeMin: median(tr.map(({ c, t }) => (t.sigT - c.created) / MIN)),
    vsA: { both: dts.length, medDtSec: median(dts), earlierShare: dts.length ? dts.filter((x) => x < 0).length / dts.length : NaN, sameShare: dts.length ? dts.filter((x) => x === 0).length / dts.length : NaN },
    riseFromLaunch: median(tr.map(({ c, t }) => t.e / launchMc(c))),
    riseIn5min: median(tr.map(({ c, t }) => t.e / mcAt(c, t.sigT - 5 * MIN))),
    highBeforeEntry: { k: tr.filter(({ c, t }) => highBefore(c, t.entryT)).length, n: tr.length },
    v0: { threshold: v0.threshold, summ: summarise(v0t, days) },
  };
};
const v0BySplit: Record<string, Record<string, ReturnType<typeof v0Signals>>> = {};
for (const s of ['1', '2']) {
  v0BySplit[s] = {};
  for (const k of keys) {
    const n = tradesOf(sig[k], bySplit[s]).length;
    v0BySplit[s][k] = v0Signals(bySplit[s], n);
  }
}
const merge = (a: Map<Coin, number>, b: Map<Coin, number>) => new Map([...a, ...b]);
for (const k of keys) {
  for (const s of ['1', '2']) rowsOut.push(describe(k, RULES[k].name, s === '1' ? 'days 1-4' : 'days 5-7', bySplit[s], sig[k], SPLIT_DAYS[+s], v0BySplit[s][k]));
  rowsOut.push(describe(k, RULES[k].name, 'all 7 days', coins, sig[k], 7, { threshold: null, sigs: merge(v0BySplit['1'][k].sigs, v0BySplit['2'][k].sigs) }));
}
// Old: pf-hype-0 at A's count, as its own row
for (const s of ['1', '2']) rowsOut.push(describe('Old', 'Old: pf-hype-0, same picks as A', s === '1' ? 'days 1-4' : 'days 5-7', bySplit[s], v0BySplit[s].A.sigs, SPLIT_DAYS[+s], { threshold: null, sigs: new Map() }));
rowsOut.push(describe('Old', 'Old: pf-hype-0, same picks as A', 'all 7 days', coins, merge(v0BySplit['1'].A.sigs, v0BySplit['2'].A.sigs), 7, { threshold: null, sigs: new Map() }));

// best version for Part 2 (section 5): highest average trade at high cost on days 1-4, at least 30 trades; tie -> more trades
const cand = rowsOut.filter((r) => r.split === 'days 1-4' && keys.includes(r.key) && r.summ.n >= 30).sort((a, b) => b.summ.avgHigh - a.summ.avgHigh || b.summ.n - a.summ.n);
const best = cand[0]?.key ?? 'A';
const liveTr = tradesOf(liveSig, coins);
const liveHigh = { k: liveTr.filter(({ c, t }) => highBefore(c, t.entryT)).length, n: liveTr.length };

// signals for later parts
const sigOut: Record<string, { mint: string; split: number; created: number; t: number }[]> = {};
for (const k of keys) sigOut[k] = [...sig[k]].map(([c, t]) => ({ mint: c.mint, split: splitOf(c), created: c.created, t }));
fs.writeFileSync(path.join(HERE, `signals-part1${TAG}.json`), JSON.stringify(sigOut));
fs.writeFileSync(path.join(HERE, `results-part1${TAG}.json`), JSON.stringify({ at: new Date().toISOString(), coins: { all: coins.length, d14: bySplit['1'].length, d57: bySplit['2'].length }, best, liveTier95HighBeforeEntry: liveHigh, rows: rowsOut.map((r) => ({ ...r })) }, null, 1));

const L: string[] = ['# Version 2, Part 1: are the filters too late? (exploratory)', ''];
L.push(`Study III week, complete coins: ${coins.length} (days 1-4: ${bySplit['1'].length}; days 5-7: ${bySplit['2'].length}). Corrected first-minute calculation for every pf-hype-1 version. Win = 2x before falling 60%, within 1 hour, buying 60 s after the signal (snapshot data). Trade: sell at 2x, at the first snapshot at or below -60%, or at 1 h; cost 1.25% (low) or 5% (high) per side. Days 5-7 have been partly seen before (Study III results), so they are not a clean check.`, '');
const A7 = rowsOut.find((r) => r.key === 'A' && r.split === 'all 7 days')!;
L.push(`**24-hour high before entry.** Of the ${A7.highBeforeEntry.n} tier-95 signals (corrected calculation), **${A7.highBeforeEntry.k} (${pct(A7.highBeforeEntry.k / A7.highBeforeEntry.n)})** had already reached their 24-hour high at or before the entry point. For the ${liveHigh.n} signals of the live score it was ${liveHigh.k} (${pct(liveHigh.k / liveHigh.n)}).`, '');
for (const sp of ['days 1-4', 'days 5-7', 'all 7 days']) {
  L.push(`## ${sp}`, '', '| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rowsOut.filter((x) => x.split === sp)) {
    const s = r.summ;
    const vs = r.key === 'A' ? 'reference' : r.vsA.both ? `${r.vsA.medDtSec >= 0 ? '+' : ''}${Math.round(r.vsA.medDtSec)} s, ${pct(r.vsA.earlierShare, 0)} earlier (n ${r.vsA.both})` : 'none in common';
    const v0 = r.key === 'Old' ? '' : `${pct(r.v0.summ.winRate)} (n ${r.v0.summ.n})`;
    const v0t = r.key === 'Old' ? '' : sgn(r.v0.summ.avgHigh);
    L.push(`| ${r.name} | ${s.n} | ${s.perDay.toFixed(1)} | ${vs} | ${r.medAgeMin.toFixed(1)} min | ${r.riseFromLaunch.toFixed(1)}x | ${r.riseIn5min.toFixed(2)}x | ${pct(r.highBeforeEntry.k / r.highBeforeEntry.n, 0)} (${r.highBeforeEntry.k}) | ${pct(s.winRate)} | ${rng(s.winCi)} | ${sgn(s.avgLow)} | ${sgn(s.avgHigh)} | ${rng(s.avgHighCi)} | ${v0} | ${v0t} |`);
  }
  L.push('');
}
L.push(`**Best version for Part 2** (highest average trade at high cost on days 1-4, at least 30 trades): **${best}**${best === 'A' ? ' (Part 2 runs on A alone)' : ''}.`);
fs.writeFileSync(path.join(HERE, `results-part1${TAG}.md`), L.join('\n') + '\n');
console.log(L.join('\n'));
