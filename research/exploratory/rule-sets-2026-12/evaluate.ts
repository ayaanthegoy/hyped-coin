/**
 * EXPLORATORY. Runs the 28 models on one period's extracted signals.
 *
 *   design: node --import tsx evaluate.ts --mode design --in signals-days1-4.json
 *     Results for Study I days 1–4, then the winner by the fixed rule (tier 95, high cost, ≥ 30 trades, highest
 *     average trade; tie → smaller worst drawdown). Writes winner.json; refuses if one already exists.
 *   unseen: node --import tsx evaluate.ts --mode unseen --in signals-days5-8.json --label days5-8
 *     Refuses unless winner.json is committed in git and unchanged. Writes the winner's results, the full 28-model
 *     table (background only) and the paired comparisons.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Signal } from './extract.js';
import { COSTS, bootMean, entryNew, entryOld, equalStake, mean, median, models, netReturn, type CostName, type Entry, type Skip } from './sim.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const mode = arg('--mode');
const input = arg('--in')!;
const label = arg('--label') ?? (mode === 'design' ? 'days1-4' : 'unseen');
const { signals } = JSON.parse(readFileSync(input, 'utf8')) as { signals: Signal[] };
const DAY = 86_400_000;

const doubled = (s: Signal) => s.path.some(([t, mc]) => t > s.t && t <= s.t + DAY && mc >= 2 * s.p0);
const MODELS = models();
const TIERS = [95, 90] as const;
const COST_NAMES = Object.keys(COSTS) as CostName[];

interface Res {
  model: string;
  tier: number;
  cost: CostName;
  signals: number;
  trades: number;
  skipped: Record<string, number>;
  missedWinners: Record<string, number>;
  winRate: number;
  median: number;
  mean: number;
  worst10: number;
  ci: [number, number];
  totalStakes: number;
  worstDrawdownStakes: number;
  exits: Record<string, number>;
}
/** Per signal (by mint): the net return, or 0 when the model did not trade it (cash). For paired comparisons. */
const perSignal = new Map<string, Map<string, number>>();
const key = (m: string, tier: number, cost: string) => `${m}|${tier}|${cost}`;

const results: Res[] = [];
for (const tier of TIERS) {
  const sigs = signals.filter((s) => s.tier === tier);
  const entries = { old: new Map<Signal, Entry | Skip>(), new: new Map<Signal, Entry | Skip>() };
  for (const s of sigs) {
    entries.old.set(s, entryOld(s));
    entries.new.set(s, entryNew(s));
  }
  for (const m of MODELS) {
    for (const cost of COST_NAMES) {
      const c = COSTS[cost];
      const rets: { t: number; r: number }[] = [];
      const skipped: Record<string, number> = {};
      const missed: Record<string, number> = {};
      const exits: Record<string, number> = {};
      const ps = new Map<string, number>();
      for (const s of sigs) {
        const e = entries[m.entry].get(s)!;
        if (typeof e === 'string') {
          skipped[e] = (skipped[e] ?? 0) + 1;
          if (doubled(s)) missed[e] = (missed[e] ?? 0) + 1;
          ps.set(s.mint, 0);
          continue;
        }
        const fills = m.exit(s, e);
        for (const why of new Set(fills.map((f) => f.why))) exits[why] = (exits[why] ?? 0) + 1;
        const r = netReturn(fills, c);
        rets.push({ t: e.t, r });
        ps.set(s.mint, r);
      }
      perSignal.set(key(m.name, tier, cost), ps);
      const rs = rets.map((x) => x.r);
      const sorted = [...rs].sort((a, b) => a - b);
      const w = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.1)));
      results.push({
        model: m.name,
        tier,
        cost,
        signals: sigs.length,
        trades: rs.length,
        skipped,
        missedWinners: missed,
        winRate: rs.length ? rs.filter((x) => x > 0).length / rs.length : NaN,
        median: median(rs),
        mean: mean(rs),
        worst10: rs.length ? mean(w) : NaN,
        ci: bootMean(rs, 7),
        ...equalStake(rets),
        exits,
      });
    }
  }
}

const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%` : '–');
const fmtMap = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
function table(rows: Res[]): string[] {
  const L = ['| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows)
    L.push(`| ${r.model}${/SL(10|20)$/.test(r.model) ? ' (rough)' : ''} | ${r.signals} | ${r.trades} | ${fmtMap(r.skipped)} | ${fmtMap(r.missedWinners)} | ${pct(r.winRate, 0)} | ${pct(r.median)} | ${pct(r.mean)} | ${pct(r.ci[0])} to ${pct(r.ci[1])} | ${pct(r.worst10)} | ${r.totalStakes.toFixed(2)} | ${r.worstDrawdownStakes.toFixed(2)} | ${fmtMap(r.exits)} |`);
  return L;
}

/** Paired difference per signal (untraded = 0), bootstrap over signals. */
function paired(a: string, b: string, tier: number, cost: CostName) {
  const pa = perSignal.get(key(a, tier, cost))!;
  const pb = perSignal.get(key(b, tier, cost))!;
  const d = [...pa.keys()].map((k) => pa.get(k)! - (pb.get(k) ?? 0));
  return { a, b, tier, cost, signals: d.length, meanDiffPerSignal: mean(d), ci: bootMean(d, 11) };
}

const L: string[] = [`# EXPLORATORY: trading-rule grid, ${label}`, '', `Generated ${new Date().toISOString()} from ${input.split('/').pop()}. Not part of the pre-registered Study III analysis. "(rough)" marks −10% and −20% stops: once-a-minute prices cannot show when such tight stops would really fire.`, ''];
const out: any = { label, mode, generatedAt: new Date().toISOString(), results };

if (mode === 'design') {
  const wf = join(HERE, 'winner.json');
  if (existsSync(wf)) throw new Error('winner.json already exists: the winner is chosen once.');
  const pool = results.filter((r) => r.tier === 95 && r.cost === 'high' && r.trades >= 30);
  pool.sort((x, y) => y.mean - x.mean || y.worstDrawdownStakes - x.worstDrawdownStakes);
  const w = pool[0];
  const winner = { model: w.model, rule: 'highest average trade, tier 95, high cost (5% each way), at least 30 trades, Study I days 1–4; tie → smaller worst drawdown', designResult: w, eligibleModels: pool.length, chosenAt: new Date().toISOString() };
  writeFileSync(wf, JSON.stringify(winner, null, 1));
  out.winner = winner;
  L.push(`## Winner (fixed rule, chosen on design days)`, '', `**${w.model}**: average trade ${pct(w.mean)} at high cost on ${w.trades} tier-95 trades (95% range ${pct(w.ci[0])} to ${pct(w.ci[1])}). ${pool.length} of 28 models had at least 30 trades.`, '');
} else {
  const wf = join(HERE, 'winner.json');
  const rel = 'research/exploratory/rule-sets-2026-12/winner.json';
  execSync(`git ls-files --error-unmatch ${rel}`, { cwd: join(HERE, '../../..'), stdio: 'ignore' });
  execSync(`git diff --quiet HEAD -- ${rel}`, { cwd: join(HERE, '../../..') });
  const winner = JSON.parse(readFileSync(wf, 'utf8'));
  out.winner = winner.model;
  L.push(`## Locked winner: ${winner.model} (chosen on days 1–4 and committed before this run)`, '');
  L.push(...table(results.filter((r) => r.model === winner.model)), '');
  const cmp: any[] = [];
  for (const tier of TIERS)
    for (const cost of COST_NAMES)
      for (const [a, b] of [
        ['B (new entry, sell at 1 h)', 'A (old entry, sell at 1 h)'],
        ['C (old entry, scale-out)', 'A (old entry, sell at 1 h)'],
        ['D (new entry, scale-out)', 'C (old entry, scale-out)'],
        ['D (new entry, scale-out)', 'B (new entry, sell at 1 h)'],
        [winner.model, 'A (old entry, sell at 1 h)'],
      ])
        cmp.push(paired(a, b, tier, cost));
  out.paired = cmp;
  L.push('## Paired comparisons (per signal; a signal a model did not trade counts as 0, i.e. cash)', '', '| Comparison | Tier | Cost | Signals | Difference in average per signal | 95% range |', '|---|---|---|---|---|---|');
  for (const c of cmp) L.push(`| ${c.a} vs ${c.b} | ${c.tier === 95 ? '95' : '90+'} | ${c.cost} | ${c.signals} | ${pct(c.meanDiffPerSignal)} | ${pct(c.ci[0])} to ${pct(c.ci[1])} |`);
  L.push('', '## All 28 models (background only: choosing a different winner from this table would be overfitting)', '');
}
for (const tier of TIERS)
  for (const cost of COST_NAMES) {
    L.push(`### Tier ${tier === 95 ? '95' : '90+'}, ${cost} cost (${COSTS[cost] * 100}% each way)`, '');
    L.push(...table(results.filter((r) => r.tier === tier && r.cost === cost)), '');
  }
writeFileSync(join(HERE, `results-${label}.json`), JSON.stringify(out, null, 1));
writeFileSync(join(HERE, `results-${label}.md`), L.join('\n') + '\n');
console.log(`wrote results-${label}.{json,md}${out.winner ? `; winner ${typeof out.winner === 'string' ? out.winner : out.winner.model}` : ''}`);
