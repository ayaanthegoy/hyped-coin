/**
 * EXPLORATORY: per-trade results for one period (RULES.md sections 6-7). Reads the per-coin cache written by run.ts.
 *   design: --mode design --days 1-4   writes results-days1-4.{json,md} and winner.json (refuses if it exists)
 *   seen:   --mode seen --days 5-8     refuses unless winner.json is committed and unchanged; writes results-days5-8
 *   study3: --mode study3 (PT_SIGNALS, PT_CACHE)  Study III check A, run once: the locked winner only; writes results-study3
 * Statistics are the same as rule-sets-2026-12/evaluate.ts (win rate, median, average, worst 10% average,
 * bootstrap 95% range of the average with 10,000 resamples and seed 7, equal-stake total and worst drawdown).
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { netReturn, modelDefs, SPEEDS, VARIANTS } from './engine.js';
import { loadSignals, CACHE } from './run.js';
import { bootMean, mean, median, equalStake } from '../../rule-sets-2026-12/sim.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '../../../..');
const RS = path.join(HERE, '../../rule-sets-2026-12');
const arg = (k: string) => process.argv[process.argv.indexOf(k) + 1];
const mode = arg('--mode');
const S3 = mode === 'study3';
if (S3 && (!process.env.PT_SIGNALS || !process.env.PT_CACHE)) throw new Error('study3 needs PT_SIGNALS and PT_CACHE');
const [d0, d1] = S3 ? [1, 99] : arg('--days').split('-').map(Number);
const label = S3 ? 'study3' : `days${d0}-${d1}`;
const COSTS = { low: 0.0125, high: 0.05 } as const;

const sigs = loadSignals().filter((s) => s.day >= d0 && s.day <= d1);
const coins = sigs.map((s) => {
  const f = path.join(CACHE, `${s.mint}.json`);
  if (!existsSync(f)) throw new Error(`missing per-coin result for ${s.mint}: run run.ts first`);
  return JSON.parse(readFileSync(f, 'utf8'));
});
const busy = new Set(coins.filter((c) => c.busy?.length).map((c) => c.mint));

interface Row {
  model: string;
  speed: number;
  variant: string;
  subset: 'all' | 'no busy';
  cost: keyof typeof COSTS;
  signals: number;
  trades: number;
  skipped: Record<string, number>;
  winRate: number;
  median: number;
  mean: number;
  worst10: number;
  ci: [number, number];
  totalStakes: number;
  worstDrawdownStakes: number;
  exits: Record<string, number>;
  approxExits: number;
  stopFillAvg: number | null;
}
const rows: Row[] = [];
for (const m of modelDefs())
  for (const speed of SPEEDS)
    for (const variant of VARIANTS)
      for (const subset of ['all', 'no busy'] as const)
        for (const cost of Object.keys(COSTS) as (keyof typeof COSTS)[]) {
          const use = coins.filter((c) => subset === 'all' || !busy.has(c.mint));
          const rets: { t: number; r: number }[] = [];
          const skipped: Record<string, number> = {};
          const exits: Record<string, number> = {};
          let approx = 0;
          const stopFills: number[] = [];
          for (const c of use) {
            const p = c.positions.find((x: any) => x.model === m.name && x.speed === speed && x.variant === variant);
            if (p.status === 'skip') {
              skipped[p.skip] = (skipped[p.skip] ?? 0) + 1;
              continue;
            }
            const r = netReturn(p.fills, COSTS[cost]);
            rets.push({ t: p.entryT, r });
            for (const why of new Set<string>(p.fills.map((f: any) => f.why))) exits[why] = (exits[why] ?? 0) + 1;
            if (p.fills.some((f: any) => f.approx)) approx++;
            for (const f of p.fills) if (f.why === 'stop') stopFills.push(f.m);
          }
          const rs = rets.map((x) => x.r);
          const sorted = [...rs].sort((a, b) => a - b);
          const w = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.1)));
          rows.push({
            model: m.name,
            speed,
            variant,
            subset,
            cost,
            signals: use.length,
            trades: rs.length,
            skipped,
            winRate: rs.length ? rs.filter((x) => x > 0).length / rs.length : NaN,
            median: median(rs),
            mean: mean(rs),
            worst10: rs.length ? mean(w) : NaN,
            ci: bootMean(rs, 7),
            ...equalStake(rets),
            exits,
            approxExits: approx,
            stopFillAvg: stopFills.length ? mean(stopFills) : null,
          });
        }
const get = (model: string, speed: number, variant: string, subset: string, cost: string) => rows.find((r) => r.model === model && r.speed === speed && r.variant === variant && r.subset === subset && r.cost === cost)!;

// crash speed (RULES.md 7)
const crash = (() => {
  const big = coins.filter((c) => c.crash?.entry && c.crash.t75 !== null);
  const times = big.filter((c) => c.crash.t20 !== null).map((c) => c.crash.t75 - c.crash.t20);
  let oneTx = 0;
  let oneBlock = 0;
  for (const c of big) {
    const tr: number[][] = JSON.parse(readFileSync(path.join(CACHE, `${c.mint}.trades.json`), 'utf8'));
    const cov: [number, number][] = c.coverage;
    const inCov = (a: number, b: number) => cov.some(([x, y]) => x <= a && y >= b);
    const e = c.crash.entry;
    const after = tr.filter((t) => t[3] >= c.crash.entryT);
    // single transaction: last trade before a tx vs first trade after it (contiguous coverage only)
    const txs: number[][][] = [];
    for (const t of after) {
      const last = txs[txs.length - 1];
      if (last && last[0][0] === t[0] && last[0][1] === t[1]) last.push(t);
      else txs.push([t]);
    }
    let tx1 = false;
    for (let i = 1; i + 1 < txs.length; i++) {
      const before = txs[i - 1][txs[i - 1].length - 1];
      const aft = txs[i + 1][0];
      if (!inCov(before[3], aft[3])) continue;
      if ((before[6] - aft[6]) / e >= 0.5) tx1 = true;
    }
    // single block
    const blocks: number[][][] = [];
    for (const t of after) {
      const last = blocks[blocks.length - 1];
      if (last && last[0][0] === t[0]) last.push(t);
      else blocks.push([t]);
    }
    let b1 = false;
    for (let i = 1; i + 1 < blocks.length; i++) {
      const before = blocks[i - 1][blocks[i - 1].length - 1];
      const aft = blocks[i + 1][0];
      if (!inCov(before[3], aft[3])) continue;
      if ((before[6] - aft[6]) / e >= 0.5) b1 = true;
    }
    if (tx1) oneTx++;
    if (b1) oneBlock++;
  }
  const sl50 = (speed: number) => {
    const fills: number[] = [];
    for (const c of coins)
      for (const p of c.positions)
        if (/-SL50$/.test(p.model) && p.speed === speed && p.variant === 'filter') for (const f of p.fills) if (f.why === 'stop') fills.push(f.m);
    return { n: fills.length, avgFill: fills.length ? mean(fills) : null, medianFill: fills.length ? median(fills) : null };
  };
  const st = [...times].sort((a, b) => a - b);
  return {
    bigLosers: big.length,
    timeFrom20to75: { n: times.length, medianSeconds: st.length ? median(st) : null, p25: st.length ? st[Math.floor(st.length / 4)] : null, p75: st.length ? st[Math.floor((3 * st.length) / 4)] : null, under60s: st.filter((x) => x < 60).length, under10s: st.filter((x) => x < 10).length },
    fell50ppInOneTransaction: oneTx,
    fell50ppInOneBlock: oneBlock,
    sl50Stop2s: sl50(2),
    sl50Stop30s: sl50(30),
  };
})();

const pct = (x: number | null, d = 1) => (x !== null && Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%` : '–');
const minuteFile = path.join(RS, `results-${label}.json`);
const minute = existsSync(minuteFile) ? JSON.parse(readFileSync(minuteFile, 'utf8')).results.filter((r: any) => r.tier === 95) : [];
const L: string[] = [S3 ? '# EXPLORATORY check A: per-trade result of the locked winner on Study III tier-95 signals (run once)' : `# EXPLORATORY per-trade results, Study I ${label}${d0 >= 5 ? ' (previously seen, not a clean test)' : ''}`, '', `Generated ${new Date().toISOString()}. ${coins.length} tier-95 coins; ${busy.size} flagged busy (a fetch cap was hit). Rules: RULES.md.`, ''];
const out: any = { label, mode, generatedAt: new Date().toISOString(), coins: coins.length, busy: [...busy], crash, rows };

let winnerName: string;
if (mode === 'design') {
  const wf = path.join(HERE, 'winner.json');
  if (existsSync(wf)) throw new Error('winner.json already exists: the winner is chosen once.');
  const pool = rows.filter((r) => r.cost === 'high' && r.speed === 2 && r.variant === 'filter' && r.subset === 'all' && r.trades >= 30);
  pool.sort((x, y) => y.mean - x.mean || y.worstDrawdownStakes - x.worstDrawdownStakes);
  const w = pool[0];
  const winner = { model: w.model, rule: 'days 1-4, tier 95, high cost, 2 s, tiny-trade filter on, all coins, at least 30 trades, highest average trade; tie -> smaller worst drawdown', designResult: w, eligibleModels: pool.length, chosenAt: new Date().toISOString() };
  writeFileSync(wf, JSON.stringify(winner, null, 1));
  out.winner = winner;
  winnerName = w.model;
  L.push('## Winner (fixed rule, chosen on days 1-4)', '', `**${w.model}**: average trade ${pct(w.mean)} at high cost, 2 s, on ${w.trades} trades (95% range ${pct(w.ci[0])} to ${pct(w.ci[1])}). ${pool.length} of 28 models had at least 30 trades.`, '');
} else {
  const rel = path.relative(REPO, path.join(HERE, 'winner.json'));
  execSync(`git ls-files --error-unmatch "${rel}"`, { cwd: REPO, stdio: 'ignore' });
  execSync(`git diff --quiet HEAD -- "${rel}"`, { cwd: REPO });
  winnerName = JSON.parse(readFileSync(path.join(HERE, 'winner.json'), 'utf8')).model;
  out.winner = winnerName;
  L.push(`## Locked winner: ${winnerName} (chosen on days 1-4, committed before this run)`, '');
}
L.push('| Speed | Filter | Coins | Cost | Trades | Win rate | Median | Average | 95% range | Worst 10% | Equal-stake total | Worst drawdown | Exits | Approx. |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const speed of SPEEDS)
  for (const variant of VARIANTS)
    for (const subset of ['all', 'no busy'])
      for (const cost of ['high', 'low']) {
        const r = get(winnerName, speed, variant, subset, cost);
        L.push(`| ${speed} s | ${variant === 'filter' ? 'on' : 'off'} | ${subset} | ${cost} | ${r.trades} | ${pct(r.winRate, 0)} | ${pct(r.median)} | ${pct(r.mean)} | ${pct(r.ci[0])} to ${pct(r.ci[1])} | ${pct(r.worst10)} | ${r.totalStakes.toFixed(2)} | ${r.worstDrawdownStakes.toFixed(2)} | ${Object.entries(r.exits).map(([k, v]) => `${k} ${v}`).join(', ')} | ${r.approxExits} |`);
      }
L.push('');
for (const cost of (S3 ? [] : ['high', 'low']) as ('high' | 'low')[]) {
  L.push(`## All 28 models: minute data vs per-trade data (tier 95, ${cost} cost, filter on, all coins)`, '', '| Model | Minute: trades | Minute: average | Minute: median | 2 s: trades | 2 s: average | 2 s: median | 30 s: trades | 30 s: average | 30 s: median | 2 s no filter: average | 2 s without busy: average |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of modelDefs()) {
    const mm = minute.find((r: any) => r.model === m.name && r.cost === cost);
    const a = get(m.name, 2, 'filter', 'all', cost);
    const b = get(m.name, 30, 'filter', 'all', cost);
    const nf = get(m.name, 2, 'nofilter', 'all', cost);
    const nb = get(m.name, 2, 'filter', 'no busy', cost);
    L.push(`| ${m.name} | ${mm?.trades ?? '–'} | ${pct(mm?.mean ?? null)} | ${pct(mm?.median ?? null)} | ${a.trades} | ${pct(a.mean)} | ${pct(a.median)} | ${b.trades} | ${pct(b.mean)} | ${pct(b.median)} | ${pct(nf.mean)} | ${pct(nb.mean)} (${nb.trades}) |`);
  }
  L.push('');
}
L.push('## Crash speed (coins falling to 25% of the old entry price or lower)', '', '```', JSON.stringify(crash, null, 1), '```', '');
if (S3) out.rows = rows.filter((r) => r.model === winnerName); // check A reports the locked winner only
writeFileSync(path.join(HERE, `results-${label}.json`), JSON.stringify(out, null, 1));
writeFileSync(path.join(HERE, `results-${label}.md`), L.join('\n') + '\n');
console.log(`wrote results-${label}.{json,md}; winner ${winnerName}`);
