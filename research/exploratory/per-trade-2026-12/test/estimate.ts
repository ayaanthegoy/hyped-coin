/**
 * EXPLORATORY: credit estimate for the full per-trade run (RULES.md section 8), after the pilot.
 * For every one of the 201 coins: the pool lookup (cached, reused by the run) and the number of transactions in
 * window A, counted with signatures-only calls (10 credits per 1,000). The rest of each coin's cost (checkpoints,
 * near-level windows, point fetches) comes from the pilot:
 *  - central: pilot average non-A credits per coin, scaled by the coin's window-A count relative to the pilot's;
 *  - each coin's non-A estimate is at least the pilot median and at most the caps (50,000 txs = 5,000 credits for
 *    near-level windows, plus 97 checkpoint calls and point fetches);
 *  - coins whose window A hits 30,000 transactions are assumed to use the full near-level cap.
 * Estimate = (sum over coins not yet run) x 1.05.
 *   node --env-file=<repo>/.env --max-old-space-size=1800 --import tsx estimate.ts
 *   Study III check A: same, with PT_SIGNALS, PT_CACHE (own cache), PT_META_DAYS=18-26, PT_LABEL=study3 and
 *   PT_PILOT_CACHE=<the Study I per-trade cache> (the pilot figures stay the Study I pilot's); writes estimate-study3.json.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gtfa, openLedger, totalCredits, creditsLeft, CAP } from './chain.js';
import { loadSignals, loadStudy1Signals, pilotMints, coinMeta, findPoolCached, CACHE } from './run.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
openLedger(process.env.PT_LABEL ? `estimate-${process.env.PT_LABEL}` : 'estimate');
const sigs = loadSignals();
const meta = await coinMeta(new Set(sigs.map((s) => s.mint)));
const COUNTS = path.join(CACHE, 'counts-A.json');
const counts: Record<string, { n: number; capped: boolean }> = existsSync(COUNTS) ? JSON.parse(readFileSync(COUNTS, 'utf8')) : {};
const c0 = totalCredits();
for (const s of sigs) {
  if (counts[s.mint]) continue;
  const m = meta.get(s.mint)!;
  const S = s.t / 1000;
  const fp = await findPoolCached(m.curve!, s.mint, m.gradHint, S);
  const segs: [string, number, number][] = [];
  if (!fp.pool || fp.G === null) segs.push([m.curve!, S, S + 900]);
  else {
    if (S < fp.G) segs.push([m.curve!, S, Math.min(S + 900, fp.G)]);
    if (S + 900 >= fp.G) segs.push([fp.pool, Math.max(S, fp.G), S + 900]);
  }
  let n = 0;
  for (const [addr, a, b] of segs) {
    let token: string | null = null;
    for (let page = 0; page < 31 && n < 30_000; page++) {
      const r = await gtfa(addr, { transactionDetails: 'signatures', sortOrder: 'asc', limit: 1000, filters: { blockTime: { gte: Math.floor(a), lte: Math.ceil(b) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
      n += r.data.length;
      token = r.token;
      if (!token || !r.data.length) break;
    }
  }
  counts[s.mint] = { n: Math.min(n, 30_000), capped: n >= 30_000 };
  writeFileSync(COUNTS, JSON.stringify(counts));
}
const countCredits = totalCredits() - c0;
// pilot actuals
const pm = pilotMints(loadStudy1Signals());
const PILOT = process.env.PT_PILOT_CACHE ?? CACHE;
const pilotCounts: Record<string, { n: number; capped: boolean }> = PILOT === CACHE ? counts : JSON.parse(readFileSync(path.join(PILOT, 'counts-A.json'), 'utf8'));
const pilot = pm.map((mint) => JSON.parse(readFileSync(path.join(PILOT, `${mint}.json`), 'utf8')));
const aCost = (n: number) => 10 * Math.ceil(Math.max(n, 1) / 1000) * 10; // full fetch of n txs in pages of 1000: 10 credits per 100
const nonA = pilot.map((o) => o.credits - aCost(pilotCounts[o.mint].n));
const ratioBase = pilot.reduce((x, o) => x + pilotCounts[o.mint].n, 0) / pilot.length;
const meanNonA = nonA.reduce((x, y) => x + y, 0) / nonA.length;
const medNonA = [...nonA].sort((a, b) => a - b)[Math.floor(nonA.length / 2)];
const MAX_NONA = 5000 + 97 * 10 + 300;
let central = 0;
const rows: any[] = [];
for (const s of sigs) {
  if (existsSync(path.join(CACHE, `${s.mint}.json`))) continue;
  const c = counts[s.mint];
  const scaled = c.capped ? MAX_NONA : Math.min(MAX_NONA, Math.max(medNonA, meanNonA * (c.n / Math.max(ratioBase, 1))));
  const est = aCost(c.n) + scaled;
  central += est;
  rows.push({ mint: s.mint, day: s.day, txA: c.n, cappedA: c.capped, est: Math.round(est) });
}
const withMargin = Math.round(central * 1.05);
const out = {
  at: new Date().toISOString(),
  creditsUsedSoFar: totalCredits(),
  creditsLeft: creditsLeft(),
  cap: CAP,
  countPassCredits: countCredits,
  pilot: { coins: pilot.length, credits: pilot.reduce((x, o) => x + o.credits, 0), perCoin: pilot.map((o) => ({ mint: o.mint, credits: o.credits, txA: pilotCounts[o.mint].n, nonA: o.credits - aCost(pilotCounts[o.mint].n), busy: o.busy })) },
  remainingCoins: rows.length,
  busyByCount: rows.filter((r) => r.cappedA).length,
  estimate: Math.round(central),
  estimateWithMargin: withMargin,
  fits: withMargin <= creditsLeft(),
  coins: rows,
};
writeFileSync(path.join(HERE, process.env.PT_LABEL ? `estimate-${process.env.PT_LABEL}.json` : 'estimate.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, coins: undefined, pilot: { ...out.pilot, perCoin: undefined } }, null, 1));
