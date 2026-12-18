/**
 * Study I analysis (docs/study-protocol.md). Reads the recorder's NDJSON files and reports, per the frozen
 * protocol: hype-score signals vs the base rate, single-input comparisons at matched signal counts, the
 * tradable rule, and rug/dead rates by Safety Score grade.
 *
 *   node --import tsx scripts/study1-analyze.ts --days 1-4      (tuning days: may be run any number of times)
 *   node --import tsx scripts/study1-analyze.ts --days 5-7      (held-out days: run once, at the end)
 *
 * Env: RESEARCH_DIR (default data/research-server). Output: data/analysis/study1-days<range>.{json,md}.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  MIN, HOUR, DAY, MIN_N, activityHit, start, badLines, loadPumpfun, stateAt, wilson, outcome, entryAfter, summarise, bySplit,
  type Row, type Coin, type Outcome, type Summary,
} from './lib/study1Core.js';

const OUT = 'data/analysis';
// Pre-registered thresholds. STUDY1_THRESHOLDS (e.g. "80,90") gives an exploratory run written to separate *-explore files.
const EXPLORE = process.env.STUDY1_THRESHOLDS;
const THRESHOLDS = EXPLORE ? EXPLORE.split(',').map(Number) : [60, 70, 80];
const INPUTS = ['inflow', 'activity', 'velocity', 'bonding', 'socials'] as const;

// ---------- args ----------
const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const [dFrom, dTo] = (arg('--days') ?? '1-4').split('-').map(Number);
// Day 8 is the replacement held-out day recorded after the storage outage (Amendment 6).
if (!(dFrom >= 1 && dTo <= 8 && dFrom <= dTo)) throw new Error('--days must be within 1-8, e.g. 1-4 or 5-8');
const label = `days${dFrom}-${dTo}${EXPLORE ? '-explore' : ''}`;

// ---------- analysis ----------
async function main() {
  const coins = await loadPumpfun(dFrom, dTo);
  const all = [...coins.values()];
  const complete = all.filter((c) => c.complete);

  // Coverage per day.
  const coverage: Record<number, { created: number; complete: number; pct: number }> = {};
  for (let d = dFrom; d <= dTo; d++) {
    const cr = all.filter((c) => c.day === d).length;
    const co = complete.filter((c) => c.day === d).length;
    coverage[d] = { created: cr, complete: co, pct: cr ? co / cr : NaN };
  }

  // Base rate: every complete coin, entering at age 5 min.
  const baseOuts: Outcome[] = [];
  for (const c of complete) {
    const t = c.created + 5 * MIN;
    const st = stateAt(c.rows, t);
    if (!st) continue;
    const o = outcome(c, t, st.mc);
    if (o) baseOuts.push(o);
  }
  const base = bySplit(baseOuts, null);

  // Hype signals.
  const hype: Record<number, Record<string, Summary>> = {};
  const signalCounts: Record<number, number> = {};
  for (const T of THRESHOLDS) {
    const outs: Outcome[] = [];
    for (const c of complete) {
      const sig = c.rows.find((r) => r.hype >= T);
      if (!sig) continue;
      const e = entryAfter(c, sig.t);
      if (!e) continue;
      const o = outcome(c, e.t, e.mc);
      if (o) outs.push(o);
    }
    signalCounts[T] = outs.length;
    hype[T] = bySplit(outs, base);
  }

  // Single inputs at matched signal counts: threshold chosen so that the same number of coins fire.
  const inputs: Record<string, Record<number, any>> = {};
  for (const key of INPUTS) {
    inputs[key] = {};
    const peaks = complete
      .map((c) => ({ c, peak: Math.max(0, ...c.rows.map((r) => r.hc?.[key] ?? 0)) }))
      .filter((x) => x.peak > 0)
      .sort((a, b) => b.peak - a.peak);
    for (const T of THRESHOLDS) {
      const N = signalCounts[T];
      if (!N || peaks.length < N) {
        inputs[key][T] = { matchedN: N, note: 'not enough coins with a non-zero value to match the signal count' };
        continue;
      }
      const thr = peaks[N - 1].peak;
      const outs: Outcome[] = [];
      for (const { c } of peaks.slice(0, N)) {
        const sig = c.rows.find((r) => (r.hc?.[key] ?? 0) >= thr);
        if (!sig) continue;
        const e = entryAfter(c, sig.t);
        if (!e) continue;
        const o = outcome(c, e.t, e.mc);
        if (o) outs.push(o);
      }
      const s = summarise(outs, base.all);
      const h = hype[T].all.rates[2].ci;
      const i = s.rates[2].ci;
      const verdict = h[0] > i[1] ? 'score better' : i[0] > h[1] ? 'input better' : 'no significant difference';
      inputs[key][T] = { matchedN: N, threshold: thr, verdict2x: verdict, ...s };
    }
  }

  // Safety: grade at first scoring; rug or dead within 24 h of creation, counted only after the grade.
  const safety: Record<string, any> = {};
  const gradeOf = (c: Coin) => c.rows.find((r) => r.sg);
  const groups: Record<string, { n: number; rugLiq: number; rugDump: number; rugAny: number; dead: number }> = {};
  for (const c of complete) {
    const g = gradeOf(c);
    if (!g || !g.sg) continue;
    const grade = g.sg;
    groups[grade] ??= { n: 0, rugLiq: 0, rugDump: 0, rugAny: 0, dead: 0 };
    const G = groups[grade];
    G.n++;
    const after = c.rows.filter((r) => r.t >= g.t && r.t <= c.created + DAY);
    // (a) after graduation, DEX liquidity falls more than 90% from its peak.
    // The fall must last to the end of the window: on the tuning days 20 of 186 first falls recovered later,
    // which a removed pool cannot do (Amendment 5).
    const liqRows = after.filter((r) => r.st === 'amm' && r.liq != null) as (Row & { liq: number })[];
    let liqPeak = 0;
    let rugLiq = false;
    for (let i = 0; i < liqRows.length && !rugLiq; i++) {
      const l = liqRows[i].liq;
      if (l > liqPeak) liqPeak = l;
      else if (liqPeak > 0 && l < 0.1 * liqPeak && liqRows.slice(i + 1).every((r) => r.liq < 0.1 * liqPeak)) rugLiq = true;
    }
    // (c) on the curve, value falls more than 90% within 1 h of a peak (dev/holder dump, inferred).
    let rugDump = false;
    for (let i = 0; i < after.length && !rugDump; i++) {
      const p = after[i];
      if (p.st !== 'curve') continue;
      for (let j = i + 1; j < after.length && after[j].t - p.t <= HOUR; j++) {
        if (after[j].st === 'curve' && after[j].mc < 0.1 * p.mc) {
          rugDump = true;
          break;
        }
      }
    }
    // Dead: no changed row for 6 h, with value still below 2x launch.
    const launch = c.launchMc ?? c.createMc;
    let dead = false;
    const changed = c.rows.filter((r) => r.changed);
    for (let i = 0; i < changed.length; i++) {
      const nextT = i + 1 < changed.length ? changed[i + 1].t : c.created + DAY;
      if (nextT - changed[i].t >= 6 * HOUR && changed[i].mc < 2 * launch) {
        dead = true;
        break;
      }
    }
    if (rugLiq) G.rugLiq++;
    if (rugDump) G.rugDump++;
    if (rugLiq || rugDump) G.rugAny++;
    if (dead) G.dead++;
  }
  for (const [g, G] of Object.entries(groups)) {
    safety[g] = {
      ...G,
      reportable: G.n >= MIN_N,
      rugRate: G.rugAny / G.n,
      rugCi: wilson(G.rugAny, G.n),
      deadRate: G.dead / G.n,
      deadCi: wilson(G.dead, G.n),
    };
  }

  const activityAffected = complete.filter((c) => activityHit(c.created)).length;

  const result = {
    label,
    days: [dFrom, dTo],
    generatedAt: new Date().toISOString(),
    studyStart: new Date(start).toISOString(),
    protocol: 'docs/study-protocol.md (frozen 2026-11-17, Amendments 1-4)',
    coverage,
    coins: { created: all.length, complete: complete.length, excludedIncomplete: all.length - complete.length, activityAffected },
    base,
    hype,
    inputs,
    safety,
    notes: [
      'Hype score evaluated: pf-hype-0 (no tuned v1 was deployed).',
      'Coins are complete when tracked to their 24 h checkpoint and not overlapping a documented tracking incident; creation-feed interruptions (gaps.ndjson) affect discovery only and do not exclude tracked coins.',
      'Tracking ends at coin age 24 h; outcomes past that point carry the last value forward.',
      'Rug (b), a red contract finding, is not reported separately: the recorded fields hold the score and grade, not the individual findings.',
      'On the bonding curve the value cannot fall below the starting value, so rug (c) can only occur after at least a 10x rise.',
    ],
  };
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `study1-${label}.json`), JSON.stringify(result, null, 2));
  writeFileSync(join(OUT, `study1-${label}.md`), toMarkdown(result));
  console.log(toMarkdown(result));
  if (badLines) console.log(`Skipped ${badLines} truncated line(s) (storage outage).`);
}

const pct = (x: number) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : 'n/a');
const fx = (x: number) => (Number.isFinite(x) ? `${x.toFixed(2)}x` : 'n/a');

function toMarkdown(r: any): string {
  const L: string[] = [];
  L.push(`# Study I: ${r.label} (generated ${r.generatedAt})`, '');
  L.push(`Coins created: ${r.coins.created}; complete: ${r.coins.complete}; excluded: ${r.coins.excludedIncomplete}.`, '');
  L.push('| Day | Created | Complete | Coverage |', '|---|---|---|---|');
  for (const [d, c] of Object.entries<any>(r.coverage)) L.push(`| ${d} | ${c.created} | ${c.complete} | ${pct(c.pct)} |`);
  const row = (name: string, s: any) => {
    if (!s.reportable) return `| ${name} | ${s.n} | n too small | | | | |`;
    const cell = (k: number) => {
      const x = s.rates[k];
      const lift = x.lift == null ? '' : ` (lift ${x.lift.toFixed(2)}${x.liftClaimed ? ', significant' : ''})`;
      return `${pct(x.rate)} [${pct(x.ci[0])}-${pct(x.ci[1])}]${lift}`;
    };
    return `| ${name} | ${s.n} | ${cell(2)} | ${cell(5)} | ${cell(10)} | ${fx(s.median.max)} | ${pct(s.trade.mean)} / ${pct(s.trade.median)} / ${pct(s.trade.winRate)} |`;
  };
  const head = ['| Group | n | 2x | 5x | 10x | Median max | Trade mean / median / win |', '|---|---|---|---|---|---|---|'];
  for (const split of ['all', 'standard', 'mayhem', 'standardStart', 'customStart', 'entryAtLeast1Sol', 'activityIntact']) {
    L.push('', `## ${split}`, '', ...head);
    L.push(row('Base rate (age 5 min)', r.base[split]));
    for (const T of THRESHOLDS) L.push(row(`Hype >= ${T}`, r.hype[T][split]));
  }
  L.push('', '## Single inputs at matched signal counts (all coins)', '', ...head);
  for (const k of INPUTS) for (const T of THRESHOLDS) {
    const s = r.inputs[k][T];
    L.push(s.n === undefined ? `| ${k} (matched to ${T}) | ${s.matchedN ?? 0} | ${s.note} | | | | |` : row(`${k} (matched to ${T})`, s));
  }
  L.push('', '## Does the score beat each input on its own? (2x rate, matched signal counts)', '', '| Input | 60 | 70 | 80 |', '|---|---|---|---|');
  for (const k of INPUTS) L.push(`| ${k} | ${THRESHOLDS.map((T) => r.inputs[k][T].verdict2x ?? 'n/a').join(' | ')} |`);
  L.push('', '## Safety grade: rug and dead within 24 h, after the first grade', '', '| Grade | n | Rug (any) | Liquidity pull | Dump (inferred) | Dead |', '|---|---|---|---|---|---|');
  for (const [g, s] of Object.entries<any>(r.safety)) {
    L.push(s.reportable ? `| ${g} | ${s.n} | ${pct(s.rugRate)} [${pct(s.rugCi[0])}-${pct(s.rugCi[1])}] | ${s.rugLiq} | ${s.rugDump} | ${pct(s.deadRate)} |` : `| ${g} | ${s.n} | n too small | | | |`);
  }
  L.push('', '## Notes', '', ...r.notes.map((n: string) => `- ${n}`));
  return L.join('\n') + '\n';
}

void main();
