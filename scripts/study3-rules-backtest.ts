/**
 * Backtest the Study III frozen rules (pf-hype-1 tiers, C1, C2) on the Study I recording (days 1-8).
 * Wallet rules cannot be backtested: the Study I recording has no wallet data.
 *   node --max-old-space-size=7000 --import tsx scripts/study3-rules-backtest.ts
 */
import fs from 'node:fs';
import { loadPumpfun, entryAfter, outcome, stateAt, wilson, MIN, type Coin, type Outcome } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import { TIERS, holds, type Condition } from '../server/research/pfHypeV1.js';

const C1: Condition[] = [
  { f: 'mr3', op: '>=', v: 4.24 }, { f: 'rs', op: '>=', v: 70.6 }, { f: 'soc', op: '>=', v: 2 }, { f: 'creatorCoins', op: '<=', v: 5 }, { f: 'devBuy', op: '<=', v: 9.88 },
];
type Rule = { name: string; learned: string; signal: (c: Coin) => number | null };
const firstHold = (rule: Condition[]) => (c: Coin) => {
  const f = featureRows(c);
  const i = f.findIndex((x) => holds(rule, x));
  return i < 0 ? null : c.rows[i].t;
};
const tier = (T: number) => (c: Coin) => {
  const f = featureRows(c);
  const i = f.findIndex((x) => TIERS.some((t) => t.score >= T && holds(t.rule, x)));
  return i < 0 ? null : c.rows[i].t;
};
const RULES: Rule[] = [
  { name: 'pf-hype-1 score 95+', learned: 'days 1-4', signal: tier(95) },
  { name: 'pf-hype-1 score 90+', learned: 'days 1-4', signal: tier(90) },
  { name: 'pf-hype-1 score 80+', learned: 'days 1-4', signal: tier(80) },
  { name: 'C1 strict rule', learned: 'days 1-4', signal: firstHold(C1) },
  {
    name: 'C2 your rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem)',
    learned: 'days 1-8 (picked after viewing all days)',
    signal: (c) => {
      const t = c.created + 5 * MIN;
      const s = stateAt(c.rows, t);
      return s && !c.mayhem && s.bp >= 60 && s.rs >= 60 && (s.soc ?? 0) >= 2 ? t : null;
    },
  },
  { name: 'All coins (bought at 5 min)', learned: '-', signal: (c) => c.created + 5 * MIN },
];

const coins = [...(await loadPumpfun(1, 8)).values()].filter((c) => c.complete);
const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(1)}%` : 'n/a');
const rng = (k: number, n: number) => {
  const [a, b] = wilson(k, n);
  return n ? `${(100 * a).toFixed(0)}-${(100 * b).toFixed(0)}%` : '';
};
const L = [
  '# Study III rules backtested on the Study I recording (days 1-8, 9-17 Dec 2026)',
  '',
  'Entry 60 s after the signal (5-min mark for C2 and "all coins": entry at the next snapshot). Outcomes within 24 h. Trade: sell at 2x or -50%, else 24 h, 2% cost each side.',
  '',
  '| Rule | Learned on | Days | Signals | Per day | Reached +50% | Reached 2x | 2x range | Trade win | Mean trade |',
  '|---|---|---|---|---|---|---|---|---|---|',
];
for (const r of RULES) {
  const acc: Record<string, Outcome[]> = { '1-4': [], '5-8': [], '1-8': [] };
  for (const c of coins) {
    const t = r.signal(c);
    if (t === null) continue;
    const e = entryAfter(c, t);
    const o = e ? outcome(c, e.t, e.mc) : null;
    if (!o) continue;
    acc[c.day <= 4 ? '1-4' : '5-8'].push(o);
    acc['1-8'].push(o);
  }
  for (const d of ['1-4', '5-8', '1-8']) {
    const o = acc[d];
    const n = o.length;
    const k2 = o.filter((x) => x.hit[2]).length;
    const k15 = o.filter((x) => x.max >= 1.5).length;
    const win = o.filter((x) => x.tradeRet > 0).length;
    const mean = n ? o.reduce((s, x) => s + x.tradeRet, 0) / n : NaN;
    const days = d === '1-8' ? 7 : d === '1-4' ? 4 : 3;
    L.push(`| ${d === '1-4' ? r.name : ''} | ${d === '1-4' ? r.learned : ''} | ${d} | ${n} | ${(n / days).toFixed(1)} | ${pct(k15, n)} | ${pct(k2, n)} | ${rng(k2, n)} | ${pct(win, n)} | ${n ? (mean >= 0 ? '+' : '') + (100 * mean).toFixed(1) + '%' : ''} |`);
  }
}
L.push('', 'Days 5-8 cover 3 recorded days (Day 7 lost to the storage outage). Wallet rules are not included: the Study I recording has no wallet data.');
fs.writeFileSync('data/analysis/study3-rules-backtest.md', L.join('\n') + '\n');
console.log(L.join('\n'));
