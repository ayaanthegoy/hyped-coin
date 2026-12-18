/**
 * Local dry run of the pump.fun recorder with buyer-wallet capture (no X, no server).
 *   node --import tsx scripts/trades-dryrun.ts --minutes 60 --dir <scratch dir>
 * Then: node --import tsx scripts/trades-dryrun.ts --check --dir <scratch dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { ResearchStore } from '../server/research/store.js';
import { SolanaRpc } from '../server/research/solana.js';
import { PumpfunCohort } from '../server/research/pumpfunCohort.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dir = arg('--dir')!;
if (!process.argv.includes('--check')) {
  const minutes = Number(arg('--minutes') ?? 60);
  const store = new ResearchStore(dir);
  const cohort = new PumpfunCohort(store, new SolanaRpc('https://api.mainnet-beta.solana.com'), null, { sampleRate: 1, maxTracked: 20_000, tradesWsUrl: 'wss://api.mainnet-beta.solana.com' });
  store.start();
  cohort.start();
  const t = setInterval(() => console.log(new Date().toISOString().slice(11, 19), JSON.stringify(cohort.tradeStats()), 'tracked', cohort.tracked()), 5 * 60_000);
  setTimeout(() => {
    clearInterval(t);
    cohort.stop();
    store.stop();
    console.log('done');
    process.exit(0);
  }, minutes * 60_000);
} else {
  // Coverage: for active coins, SOL in the curve (read from chain) vs net SOL from the trades we saw.
  const files = fs.readdirSync(dir);
  const last = new Map<string, any>();
  const first = new Map<string, number>();
  let rows = 0;
  for (const f of files.filter((f) => f.startsWith('pumpfun-'))) {
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!l) continue;
      const r = JSON.parse(l);
      if (r.ev === 'create') first.set(r.mint, Date.parse(r.t));
      else if (r.w !== undefined && r.st === 'curve' && !r.wi) {
        last.set(r.mint, r);
        rows++;
      }
    }
  }
  const ratios: number[] = [];
  let withW = 0;
  for (const r of last.values()) {
    if (r.w) withW++;
    if (!first.has(r.mint) || r.rs < 1) continue; // created after start, real buying
    const net = r.w ? r.w.bSol - r.w.sSol : 0;
    ratios.push(net / r.rs);
  }
  ratios.sort((a, b) => a - b);
  const q = (p: number) => ratios[Math.floor(p * (ratios.length - 1))]?.toFixed(3);
  const within = ratios.filter((x) => Math.abs(x - 1) <= 0.05).length;
  let tradeBytes = 0;
  for (const f of files.filter((f) => f.startsWith('trades-') || f.startsWith('buyers-'))) tradeBytes += fs.statSync(path.join(dir, f)).size;
  let pfBytes = 0;
  for (const f of files.filter((f) => f.startsWith('pumpfun-'))) pfBytes += fs.statSync(path.join(dir, f)).size;
  console.log({ rows, coinsWithRows: last.size, coinsWithWallets: withW, activeCoinsChecked: ratios.length, netTradesVsCurveSol: { p10: q(0.1), p50: q(0.5), p90: q(0.9) }, within5pct: `${((100 * within) / Math.max(1, ratios.length)).toFixed(1)}%`, tradesMB: (tradeBytes / 1e6).toFixed(1), pumpfunMB: (pfBytes / 1e6).toFixed(1) });
}
