/**
 * Study III pre-registered analysis (docs/study-protocol.md: Study III protocol + amendment 1). Written and committed
 * on 26 Dec 2026 before any Study III outcome was examined; it only gathers the protocol's measures into one run.
 *
 *   node --max-old-space-size=7000 --import tsx scripts/study3-analyze.ts --window 2026-12-18T06:00:00Z,2026-12-25T06:00:00Z
 *
 * Primary (all 7 days): pf-hype-1 tiers 95/90/80 from the score the recorder wrote live (`hype1`), C1 and C2 (frozen
 * 18 Dec). Signal = first snapshot where the rule holds (C2: the 5-minute mark); entry 60 s later (entryAfter);
 * outcomes over 24 h; complete coins only (24 h checkpoint, no overlap with a documented incident). Metrics: reached
 * 2x and +50% within 24 h, Wilson 95% intervals, against the base rate (every coin at age 5 min) and pf-hype-0 at the
 * same signal count. Success rule (95 tier): 2x lower bound above the base's upper bound AND significantly above
 * pf-hype-0 at the same count (non-overlapping intervals).
 * Secondary (reported, not decisive): signals per day per tier; the simple trade (2x or -50%, else 24 h, 2% cost per
 * side); falls before doubling; standard vs mayhem; days 1-4 vs 5-7; parity of the live score with the score
 * recomputed from the same rows.
 * Output: data/analysis/study3-primary.{json,md}
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAY, MIN, start, loadPumpfun, entryAfter, outcome, stateAt, wilson, INCIDENTS, type Coin, type Outcome } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import { TIERS, holds, type Condition } from '../server/research/pfHypeV1.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const W = (arg('--window') ?? '').split(',').map((x) => Date.parse(x));
if (W.length !== 2 || !W.every(Number.isFinite)) throw new Error('--window <ISO start>,<ISO end> required');
const OUT = arg('--out') ?? 'data/analysis/study3-primary';
const DAYS = (W[1] - W[0]) / DAY;
const dayOfWin = (t: number) => Math.floor((t - W[0]) / DAY) + 1; // window day 1..7
const dayOfStudy = (t: number) => Math.floor((t - start) / DAY) + 1;

// Frozen 18 Dec (Study III amendment 1; same definitions as scripts/study3-rules-backtest.ts).
const C1: Condition[] = [
  { f: 'mr3', op: '>=', v: 4.24 }, { f: 'rs', op: '>=', v: 70.6 }, { f: 'soc', op: '>=', v: 2 }, { f: 'creatorCoins', op: '<=', v: 5 }, { f: 'devBuy', op: '<=', v: 9.88 },
];

type Sig = { c: Coin; t: number };
const pct = (x: number) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : 'n/a');
const ci = (k: number, n: number) => {
  const [a, b] = wilson(k, n);
  return n ? `${pct(a)}-${pct(b)}` : '';
};

async function main() {
  const all = [...(await loadPumpfun(dayOfStudy(W[0]), dayOfStudy(W[1] - 1))).values()].filter((c) => c.created >= W[0] && c.created < W[1]);
  const coins = all.filter((c) => c.complete);
  const inc = INCIDENTS.map((i) => [Date.parse(i.from), Date.parse(i.to)]);
  const byIncident = all.filter((c) => inc.some(([a, b]) => c.created < b && c.created + DAY > a)).length;
  const no24 = all.filter((c) => !c.rows.some((r) => r.cp === '24h')).length;

  // Base: every complete coin at age 5 min (as pfhype1-backtest.ts).
  const base: Outcome[] = [];
  for (const c of coins) {
    const st = stateAt(c.rows, c.created + 5 * MIN);
    const o = st ? outcome(c, c.created + 5 * MIN, st.mc) : null;
    if (o) base.push(o);
  }

  const feats = new Map<Coin, ReturnType<typeof featureRows>>();
  const f = (c: Coin) => feats.get(c) ?? (feats.set(c, featureRows(c)), feats.get(c)!);
  const recomputed = (c: Coin) => f(c).map((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score)));

  const rules: { key: string; name: string; signal: (c: Coin) => number | null }[] = [
    ...[95, 90, 80].map((T) => ({
      key: `v1live${T}`,
      name: `pf-hype-1 ${T}+ (live score)`,
      signal: (c: Coin) => {
        const i = c.rows.findIndex((r) => (r.hype1 ?? 0) >= T);
        return i < 0 ? null : c.rows[i].t;
      },
    })),
    {
      key: 'C1',
      name: 'C1 strict rule',
      signal: (c) => {
        const i = f(c).findIndex((x) => holds(C1, x));
        return i < 0 ? null : c.rows[i].t;
      },
    },
    {
      key: 'C2',
      name: 'C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem)',
      signal: (c) => {
        const t = c.created + 5 * MIN;
        const s = stateAt(c.rows, t);
        return s && !c.mayhem && s.bp >= 60 && s.rs >= 60 && (s.soc ?? 0) >= 2 ? t : null;
      },
    },
    ...[95, 90, 80].map((T) => ({
      key: `v1recomp${T}`,
      name: `pf-hype-1 ${T}+ (recomputed, parity check)`,
      signal: (c: Coin) => {
        const i = recomputed(c).findIndex((s) => s >= T);
        return i < 0 ? null : c.rows[i].t;
      },
    })),
  ];

  const summary = (outs: Outcome[]) => {
    const n = outs.length;
    const k2 = outs.filter((o) => o.max >= 2).length;
    const k15 = outs.filter((o) => o.max >= 1.5).length;
    const rets = outs.map((o) => o.tradeRet).sort((a, b) => a - b);
    return {
      n,
      doubled: { k: k2, rate: n ? k2 / n : NaN, ci: wilson(k2, n) },
      up50: { k: k15, rate: n ? k15 / n : NaN, ci: wilson(k15, n) },
      trade: { mean: n ? rets.reduce((s, x) => s + x, 0) / n : NaN, median: n ? rets[Math.floor((n - 1) / 2)] / 2 + rets[Math.ceil((n - 1) / 2)] / 2 : NaN, winRate: n ? rets.filter((r) => r > 0).length / n : NaN },
    };
  };
  const baseS = summary(base);
  // pf-hype-0 at the same signal count (as pfhype1-backtest.ts): the N coins with the highest peak v0 score.
  const ranked = coins.map((c) => ({ c, peak: Math.max(0, ...c.rows.map((r) => r.hype)) })).sort((a, b) => b.peak - a.peak);
  const v0At = (N: number) => {
    if (!N) return { threshold: null, ...summary([]) };
    const thr = ranked[Math.min(N, ranked.length) - 1].peak;
    const outs: Outcome[] = [];
    for (const { c, peak } of ranked) {
      if (peak < thr) break;
      const idx = c.rows.findIndex((r) => r.hype >= thr);
      const e = idx >= 0 ? entryAfter(c, c.rows[idx].t) : null;
      const o = e ? outcome(c, e.t, e.mc) : null;
      if (o) outs.push(o);
    }
    return { threshold: thr, ...summary(outs) };
  };

  const res: any = {
    window: W.map((t) => new Date(t).toISOString()),
    coverage: { created: all.length, complete: coins.length, excludedByIncident: byIncident, no24hCheckpoint: no24 },
    base: baseS,
    rules: {},
  };
  const sigs: Record<string, Sig[]> = {};
  for (const r of rules) {
    const outs: (Outcome & { day: number })[] = [];
    const dips: number[] = [];
    sigs[r.key] = [];
    for (const c of coins) {
      const t = r.signal(c);
      if (t === null) continue;
      const e = entryAfter(c, t);
      const o = e ? outcome(c, e.t, e.mc) : null;
      if (!o) continue;
      sigs[r.key].push({ c, t });
      outs.push({ ...o, day: dayOfWin(c.created) });
      // falls before doubling (as pfhype1-backtest.ts dip())
      let low = 1;
      for (const row of c.rows) {
        if (row.t <= e!.t || row.t > e!.t + DAY) continue;
        const m = row.mc / e!.mc;
        if (m >= 2) {
          dips.push(low - 1);
          break;
        }
        low = Math.min(low, m);
      }
    }
    const s = summary(outs);
    const v0 = v0At(outs.length);
    const a = s.doubled.ci;
    const b = v0.doubled.ci;
    const nd = dips.length;
    res.rules[r.key] = {
      name: r.name,
      ...s,
      perDay: outs.length / DAYS,
      perWindowDay: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, outs.filter((o) => o.day === d).length])),
      liftVsBase: baseS.doubled.rate > 0 ? s.doubled.rate / baseS.doubled.rate : null,
      aboveBase: s.n > 0 && a[0] > baseS.doubled.ci[1],
      v0Matched: v0,
      vsV0: a[0] > b[1] ? 'v1 better' : b[0] > a[1] ? 'v0 better' : 'no significant difference',
      days1to4: summary(outs.filter((o) => o.day <= 4)),
      days5to7: summary(outs.filter((o) => o.day >= 5)),
      standard: summary(outs.filter((o) => !o.mayhem)),
      mayhem: summary(outs.filter((o) => o.mayhem)),
      dipBeforeDouble: nd ? { doubled: nd, neverBelowEntry: dips.filter((d) => d >= 0).length / nd, fell10: dips.filter((d) => d <= -0.1).length / nd, fell25: dips.filter((d) => d <= -0.25).length / nd, fell50: dips.filter((d) => d <= -0.5).length / nd } : null,
    };
  }
  // Parity: live vs recomputed signal (same coin, same first row) for each tier.
  res.parity = Object.fromEntries(
    [95, 90, 80].map((T) => {
      const live = new Map(sigs[`v1live${T}`].map((s) => [s.c.mint, s.t]));
      const rec = new Map(sigs[`v1recomp${T}`].map((s) => [s.c.mint, s.t]));
      const both = [...live.keys()].filter((m) => rec.has(m));
      return [T, { live: live.size, recomputed: rec.size, sameCoin: both.length, sameRow: both.filter((m) => live.get(m) === rec.get(m)).length }];
    }),
  );
  const p95 = res.rules.v1live95;
  res.success = {
    aboveBase: p95.aboveBase,
    aboveBaseWithMinN: p95.aboveBase && p95.n >= 100,
    v1BetterThanV0: p95.vsV0 === 'v1 better',
    verdict: p95.aboveBase && p95.vsV0 === 'v1 better' ? 'SUCCESS (both parts hold)' : p95.aboveBase ? 'better than chance, not shown better than pf-hype-0' : 'not shown better than chance',
  };

  mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
  writeFileSync(`${OUT}.json`, JSON.stringify(res, null, 2));
  const L = [
    '# Study III pre-registered analysis (forward test of pf-hype-1, C1 and C2)',
    '',
    `Window: coins created ${res.window[0]} to ${res.window[1]} (${DAYS} days), each followed for 24 h. Coins created: ${all.length}; complete: ${coins.length} (${pct(coins.length / all.length)}); excluded because their 24 h overlaps a documented incident: ${byIncident}; without a 24 h checkpoint: ${no24}.`,
    '',
    `Base rate (every complete coin at age 5 min, n = ${baseS.n}): doubled ${pct(baseS.doubled.rate)} [${ci(baseS.doubled.k, baseS.n)}], +50% ${pct(baseS.up50.rate)} [${ci(baseS.up50.k, baseS.n)}].`,
    '',
    `**Success rule (95 tier, live score): ${res.success.verdict}.** Lower bound above base upper bound: ${res.success.aboveBase ? 'yes' : 'no'}; significantly above pf-hype-0 at the same count: ${res.success.v1BetterThanV0 ? 'yes' : 'no'}.`,
    '',
    '## Primary: all 7 days',
    '',
    '| Rule | Signals | Per day | Doubled in 24 h | 95% range | Above base? | +50% in 24 h | 95% range | pf-hype-0 at same count: doubled | 95% range | vs pf-hype-0 |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const r of rules) {
    const x = res.rules[r.key];
    L.push(`| ${x.name} | ${x.n} | ${x.perDay.toFixed(1)} | ${pct(x.doubled.rate)} | ${ci(x.doubled.k, x.n)} | ${x.aboveBase ? 'yes' : 'no'} | ${pct(x.up50.rate)} | ${ci(x.up50.k, x.n)} | ${pct(x.v0Matched.doubled.rate)} (n ${x.v0Matched.n}) | ${ci(x.v0Matched.doubled.k, x.v0Matched.n)} | ${x.vsV0.replace('v1', 'rule')} |`);
  }
  L.push('', '## Secondary (reported, not decisive)', '', '### Signals per window day', '', '| Rule | D1 | D2 | D3 | D4 | D5 | D6 | D7 |', '|---|---|---|---|---|---|---|---|');
  for (const r of rules) {
    const x = res.rules[r.key];
    L.push(`| ${x.name} | ${[1, 2, 3, 4, 5, 6, 7].map((d) => x.perWindowDay[d]).join(' | ')} |`);
  }
  L.push('', '### Simple trade (sell at 2x or -50%, else at 24 h; 2% cost each side)', '', '| Rule | Trades | Win rate | Mean | Median |', '|---|---|---|---|---|');
  for (const r of rules) {
    const x = res.rules[r.key];
    L.push(`| ${x.name} | ${x.n} | ${pct(x.trade.winRate)} | ${pct(x.trade.mean)} | ${pct(x.trade.median)} |`);
  }
  L.push(`| Base (every coin at 5 min) | ${baseS.n} | ${pct(baseS.trade.winRate)} | ${pct(baseS.trade.mean)} | ${pct(baseS.trade.median)} |`);
  L.push('', '### Falls before doubling (coins that doubled)', '', '| Rule | Doublers | Never below entry first | Fell 10%+ first | Fell 25%+ first | Fell 50%+ first |', '|---|---|---|---|---|---|');
  for (const r of rules) {
    const d = res.rules[r.key].dipBeforeDouble;
    if (d) L.push(`| ${res.rules[r.key].name} | ${d.doubled} | ${pct(d.neverBelowEntry)} | ${pct(d.fell10)} | ${pct(d.fell25)} | ${pct(d.fell50)} |`);
  }
  L.push('', '### Standard vs mayhem coins, and days 1-4 vs 5-7 (doubled in 24 h)', '', '| Rule | Standard | n | Mayhem | n | Days 1-4 | n | Days 5-7 | n |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rules) {
    const x = res.rules[r.key];
    L.push(`| ${x.name} | ${pct(x.standard.doubled.rate)} | ${x.standard.n} | ${pct(x.mayhem.doubled.rate)} | ${x.mayhem.n} | ${pct(x.days1to4.doubled.rate)} | ${x.days1to4.n} | ${pct(x.days5to7.doubled.rate)} | ${x.days5to7.n} |`);
  }
  L.push('', '### Parity: live score vs score recomputed from the same rows', '', '| Tier | Live signals | Recomputed signals | Same coin | Same first row |', '|---|---|---|---|---|');
  for (const T of [95, 90, 80]) {
    const p = res.parity[T];
    L.push(`| ${T}+ | ${p.live} | ${p.recomputed} | ${p.sameCoin} | ${p.sameRow} |`);
  }
  writeFileSync(`${OUT}.md`, L.join('\n') + '\n');
  console.log(L.join('\n'));
}
main();
