/**
 * Backtest pf-hype-1 on recorded coins with the Study I conventions (scripts/lib/study1Core.ts):
 * signal = first snapshot with v1 score >= T; entry 60 s later; outcomes over 24 h. Compared with the base rate and
 * with pf-hype-0 at matched signal counts (the v0 threshold that makes the same number of coins fire).
 *
 *   node --max-old-space-size=6000 --import tsx scripts/pfhype1-backtest.ts --days 5-8
 *   Live-recorded rows (Study III): add --live to use the recorder's own hype1 field instead of recomputing.
 * Output: data/analysis/pfhype1-days<range>[-live].{json,md}
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAY, start, loadPumpfun, entryAfter, outcome, summarise, bySplit, stateAt, MIN, type Coin, type Outcome, type Summary } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import { TIERS, holds } from '../server/research/pfHypeV1.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const LIVE = process.argv.includes('--live');
/** Study III: --window <ISO start>,<ISO end> selects coins created in that window (overrides --days). */
const WINDOW = arg('--window')?.split(',').map((x) => Date.parse(x));
const dayOf = (t: number) => Math.floor((t - start) / DAY) + 1;
const [dFrom, dTo] = WINDOW ? [dayOf(WINDOW[0]), dayOf(WINDOW[1] - 1)] : (arg('--days') ?? '1-4').split('-').map(Number);
const label = WINDOW ? `study3${LIVE ? '-live' : ''}` : `days${dFrom}-${dTo}${LIVE ? '-live' : ''}`;
const THRESHOLDS = [60, 80, 90, 95];

async function main() {
  const coins = [...(await loadPumpfun(dFrom, dTo)).values()].filter((c) => c.complete && (!WINDOW || (c.created >= WINDOW[0] && c.created < WINDOW[1])));
  const days = WINDOW ? (WINDOW[1] - WINDOW[0]) / DAY : new Set(coins.map((c) => c.day)).size;

  const base: Outcome[] = [];
  for (const c of coins) {
    const st = stateAt(c.rows, c.created + 5 * MIN);
    const o = st ? outcome(c, c.created + 5 * MIN, st.mc) : null;
    if (o) base.push(o);
  }
  const baseS = bySplit(base, null);

  // v1 score per row: recomputed from recorded rows, or (Study III) the value the recorder wrote live.
  const v1 = new Map<Coin, number[]>();
  for (const c of coins) {
    if (LIVE) v1.set(c, c.rows.map((r: any) => r.hype1 ?? 0));
    else {
      const f = featureRows(c);
      v1.set(c, f.map((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score))));
    }
  }
  const signalOutcome = (c: Coin, idx: number) => {
    const e = entryAfter(c, c.rows[idx].t);
    return e ? outcome(c, e.t, e.mc) : null;
  };
  const dip = (c: Coin, idx: number) => {
    const e = entryAfter(c, c.rows[idx].t);
    if (!e) return null;
    let low = 1;
    for (const r of c.rows) {
      if (r.t <= e.t || r.t > e.t + DAY) continue;
      const m = r.mc / e.mc;
      if (m >= 2) return low - 1;
      low = Math.min(low, m);
    }
    return null;
  };

  const res: any = { label, days: [dFrom, dTo], window: WINDOW?.map((t) => new Date(t).toISOString()) ?? null, completeCoins: coins.length, base: baseS, tiers: {} };
  for (const T of THRESHOLDS) {
    const outs: Outcome[] = [];
    const dips: number[] = [];
    for (const c of coins) {
      const idx = v1.get(c)!.findIndex((s) => s >= T);
      if (idx < 0) continue;
      const o = signalOutcome(c, idx);
      if (!o) continue;
      outs.push(o);
      const d = dip(c, idx);
      if (d !== null) dips.push(d);
    }
    const s = bySplit(outs, baseS);
    // pf-hype-0 at the matched count: the coins with the highest peak v0 score, as many as v1 signalled.
    const N = outs.length;
    const ranked = coins.map((c) => ({ c, peak: Math.max(0, ...c.rows.map((r) => r.hype)) })).sort((a, b) => b.peak - a.peak);
    const thr = N ? ranked[Math.min(N, ranked.length) - 1].peak : Infinity;
    const v0outs: Outcome[] = [];
    for (const { c, peak } of ranked) {
      if (peak < thr) break;
      const idx = c.rows.findIndex((r) => r.hype >= thr);
      const o = idx >= 0 ? signalOutcome(c, idx) : null;
      if (o) v0outs.push(o);
    }
    const v0 = summarise(v0outs, baseS.all);
    const a = s.all.rates[2].ci;
    const b = v0.rates[2].ci;
    const verdict = a[0] > b[1] ? 'v1 better' : b[0] > a[1] ? 'v0 better' : 'no significant difference';
    const nd = dips.length;
    res.tiers[T] = {
      ...s,
      perDay: N / days,
      v0Matched: { threshold: thr, ...v0 },
      verdictVsV0: verdict,
      dipBeforeDouble: nd
        ? { doubled: nd, neverBelowEntry: dips.filter((d) => d >= 0).length / nd, fell10: dips.filter((d) => d <= -0.1).length / nd, fell25: dips.filter((d) => d <= -0.25).length / nd, fell50: dips.filter((d) => d <= -0.5).length / nd }
        : null,
    };
  }
  mkdirSync('data/analysis', { recursive: true });
  writeFileSync(`data/analysis/pfhype1-${label}.json`, JSON.stringify(res, null, 2));
  const pct = (x: number) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : 'n/a');
  const r2 = (s: Summary) => `${pct(s.rates[2].rate)} [${pct(s.rates[2].ci[0])}-${pct(s.rates[2].ci[1])}]`;
  const L = [
    `# pf-hype-1 backtest: ${label}${LIVE ? ' (live-recorded scores)' : ' (scores recomputed from recorded rows)'}`,
    '',
    `Complete coins: ${coins.length} over ${days} day(s). Base rate (every coin at age 5 min): ${r2(baseS.all)} doubled within 24 h.`,
    '',
    '| v1 score | Signals | Per day | Doubled within 24 h | Lift | 2x before -50% (trade win) | Trade median | v0 at same count: doubled | v1 vs v0 |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const T of THRESHOLDS) {
    const t = res.tiers[T];
    L.push(`| >= ${T} | ${t.all.n} | ${t.perDay.toFixed(0)} | ${r2(t.all)} | ${t.all.rates[2].lift?.toFixed(1) ?? 'n/a'}${t.all.rates[2].liftClaimed ? ' (significant)' : ''} | ${pct(t.all.trade.winRate)} | ${pct(t.all.trade.median)} | ${r2(t.v0Matched)} | ${t.verdictVsV0} |`);
  }
  L.push('', '| v1 score | Doublers | Never below entry first | Fell 10%+ first | Fell 25%+ first | Fell 50%+ first |', '|---|---|---|---|---|---|');
  for (const T of THRESHOLDS) {
    const d = res.tiers[T].dipBeforeDouble;
    if (d) L.push(`| >= ${T} | ${d.doubled} | ${pct(d.neverBelowEntry)} | ${pct(d.fell10)} | ${pct(d.fell25)} | ${pct(d.fell50)} |`);
  }
  L.push('', '| v1 score | Standard coins doubled | n | Mayhem coins doubled | n |', '|---|---|---|---|---|');
  for (const T of THRESHOLDS) {
    const t = res.tiers[T];
    L.push(`| >= ${T} | ${pct(t.standard.rates[2].rate)} | ${t.standard.n} | ${pct(t.mayhem.rates[2].rate)} | ${t.mayhem.n} |`);
  }
  writeFileSync(`data/analysis/pfhype1-${label}.md`, L.join('\n') + '\n');
  console.log(L.join('\n'));
}
main();
