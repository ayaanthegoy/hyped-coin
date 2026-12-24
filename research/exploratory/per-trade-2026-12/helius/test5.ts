/**
 * EXPLORATORY step 1: Helius getTransactionsForAddress on the 5 feasibility coins (Study I only).
 * Curve phase: bonding-curve account; after graduation: the PumpSwap pool created by the migrate transaction.
 * Pool phase fetched for the first hour after graduation (test), every successful transaction.
 * Accuracy: against the on-chain prices from the public-RPC feasibility run (feasibility/feas3-results.json) and,
 * on the curve, against the recorder's minute snapshots.
 *   node --env-file=<repo>/.env --import tsx research/exploratory/per-trade-2026-12/helius/test5.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { txsFor, decode, poolFromMigrate, credits, saveLedger, note, rpc, type Trade, type LiqEvent } from './lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RS = path.join(HERE, '../../rule-sets-2026-12');
const sigs = [...JSON.parse(readFileSync(path.join(RS, 'signals-days1-4.json'), 'utf8')).signals, ...JSON.parse(readFileSync(path.join(RS, 'signals-days5-8.json'), 'utf8')).signals].filter((s: any) => s.tier === 95);
const feas = JSON.parse(readFileSync(path.join(HERE, '../feasibility/feas3-results.json'), 'utf8')).results;
const COINS: Record<string, string> = {
  '4uTE8WRWq5r8LMxCAV6r8RfDEfpHVRwYy9DeXvvZRc8q': '3ojbUtPJChN43C6BK55G3XsaRpDaqLnykNQgKuSzKnZH',
  '86LrvCxQaJwKnLUXr3EH9yRkrRbvPtHdZTv1wBLMqSGt': 'F7bVEdT5pzXoH2xrC77zjG7bwPQ4EgKjyAK9aN1XVBPf',
  'FaNkjTHoymveb3YjCvEvi2zvMt8xsEwgPjxVQpLrpump': 'DuusysxRtbyVgatbd7mJFZHmJ54fXQpwAYknaJ7Lhe8e',
  'G6ZV1R8CmvhY3oz38KLxckAccFtnbFMcmjNwbgJNpump': '3hPZcZAfuKmLjkm5ZYFe4HR3xzgn422xHCPPLjiKvrCN',
  '9vv3fTog9tHyUV14QyxoRf1zT8WaerH7pLfCbYj6pump': '5cML15EuyjC7SwpT1ueaqxSW3ihV6LK7isyUsW3kbQgh',
};
const out: any[] = [];
for (const [mint, curve] of Object.entries(COINS)) {
  const s = sigs.find((x: any) => x.mint === mint);
  const sig0 = Math.floor(s.t / 1000);
  const created = Math.floor(s.created / 1000);
  const c0 = credits();
  const t0 = Date.now();
  // curve account, from creation to signal + 24 h
  const cur = await txsFor(curve, created - 5, sig0 + 86400 + 60, 60, 1000);
  const trades: Trade[] = [];
  const liq: LiqEvent[] = [];
  let migrateTx: any = null;
  let pool: string | null = null;
  let migrateTxs = 0;
  for (const tx of cur.txs) {
    const d = decode(tx, mint);
    trades.push(...d.trades.filter((x) => x.venue === 'curve'));
    const seenK = new Set<string>();
    for (const e of d.liq) if (!seenK.has(e.kind + e.venue)) (seenK.add(e.kind + e.venue), liq.push(e));
    if (d.liq.some((e) => e.kind === 'migrate')) {
      migrateTxs++;
      const p = pool ? null : poolFromMigrate(tx, mint, curve);
      if (p) (pool = p, (migrateTx = tx));
    }
  }
  let poolInfo: any = null;
  if (pool) {
    const g = migrateTx.blockTime;
    const p = await txsFor(pool, g, Math.min(g + 3600, sig0 + 86400 + 60), 30, 1000);
    let n = 0;
    for (const tx of p.txs) {
      const d = decode(tx, mint, pool);
      n += d.trades.length;
      trades.push(...d.trades.filter((x) => x.venue === 'pool'));
      liq.push(...d.liq.filter((e) => e.venue === 'pool'));
    }
    poolInfo = { pool, how: 'PumpSwap pool created by the migrate transaction (owner of the coin + WSOL vaults after it)', migrateTxsSeen: migrateTxs, coverageEnd: p.txs.length ? new Date(p.txs[p.txs.length - 1].blockTime * 1000).toISOString() : null, migrateAt: new Date(g * 1000).toISOString(), txs: p.txs.length, calls: p.calls, complete: p.complete, poolTrades: n };
  }
  trades.sort((a, b) => a.slot - b.slot || a.ti - b.ti || a.k - b.k);
  // other PumpSwap pools for this mint? one call on the mint an hour after graduation
  let otherPools: string[] = [];
  if (pool) {
    const r = await rpc('getTransactionsForAddress', [mint, { transactionDetails: 'full', sortOrder: 'asc', limit: 100, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { gte: migrateTx.blockTime + 600, lte: migrateTx.blockTime + 4200 }, status: 'succeeded' } }]);
    const seen = new Set<string>();
    for (const tx of r?.data ?? []) for (const t of decode(tx, mint).trades) if (t.pool) seen.add(t.pool);
    otherPools = [...seen].filter((p) => p !== pool);
  }
  // accuracy 1: vs public-RPC on-chain points (snapshot t -> last trade price before the anchor)
  const f = feas.find((r: any) => r.mint === mint);
  const curveEnd = cur.txs.length ? cur.txs[cur.txs.length - 1].blockTime : 0;
  const fetchedTo = poolInfo ? (poolInfo.coverageEnd ? Date.parse(poolInfo.coverageEnd) / 1000 : 0) : cur.complete && !migrateTxs ? sig0 + 86400 : curveEnd;
  const cmp: number[] = [];
  const cmpList: any[] = [];
  let compared = 0;
  for (const [tms, mc] of s.path) {
    const t = tms / 1000;
    if (t > fetchedTo) break;
    if (poolInfo && t < Date.parse(poolInfo.migrateAt) / 1000 && t > curveEnd) continue;
    const row = (f?.snapshots?.list ?? []).find((r: any) => r[1] !== 'x' && Math.abs(r[2] - +mc.toFixed(2)) < 1e-9 && Math.abs(r[0] - Math.round((t - sig0) / 60)) <= 0);
    if (!row) continue;
    const before = trades.filter((x) => x.bt <= t);
    const last = before[before.length - 1];
    if (!last) continue;
    compared++;
    cmp.push(Math.abs(last.price * 1e9 - row[3]) <= 0.006 ? 0 : Math.abs((last.price * 1e9) / row[3] - 1));
    cmpList.push({ minute: row[0], venue: last.venue, snapshotMc: row[2], publicRpcMc: row[3], heliusMc: +(last.price * 1e9).toFixed(2), secondsSinceTrade: Math.round(t - last.bt) });
  }
  // accuracy 2: curve trades vs curve snapshots (same second or earlier)
  const curveCmp: number[] = [];
  const poolCmp: number[] = [];
  const poolVaultCmp: number[] = [];
  for (const [tms, mc] of s.path) {
    const t = tms / 1000;
    if (t > fetchedTo) break;
    const before = trades.filter((x) => x.bt <= t);
    const last = before[before.length - 1];
    if (last && last.venue === 'curve' && t - last.bt < 120) curveCmp.push(Math.abs((last.price * 1e9) / mc - 1));
    if (last && last.venue === 'pool' && t - last.bt < 120) {
      poolCmp.push((last.price * 1e9) / mc - 1);
      if (last.vaultPrice) poolVaultCmp.push((last.vaultPrice * 1e9) / mc - 1);
    }
  }
  const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))] : null);
  const rec = {
    mint,
    curve,
    curveTxs: cur.txs.length,
    curveCalls: cur.calls,
    curveComplete: cur.complete,
    curveTrades: trades.filter((x) => x.venue === 'curve').length,
    lastCurveRSol: [...trades].reverse().find((x) => x.venue === 'curve')?.rSol ?? null,
    pool: poolInfo,
    otherPumpSwapPoolsSeen: otherPools,
    liquidityEvents: liq.map((e) => ({ at: new Date(e.bt * 1000).toISOString(), kind: e.kind, venue: e.venue, poolSolAfter: e.poolSolAfter ?? null })),
    vsPublicRpc: { list: cmpList, compared, exactAt2dp: cmp.filter((x) => x === 0).length, within1pct: cmp.filter((x) => x < 0.01).length, median: q(cmp, 0.5), max: cmp.length ? Math.max(...cmp) : null },
    poolVsSnapshots: { n: poolCmp.length, medianSigned: q(poolCmp, 0.5), within10pct: poolCmp.filter((x) => Math.abs(x) < 0.1).length, within25pct: poolCmp.filter((x) => Math.abs(x) < 0.25).length, vaultRatioMedianSigned: q(poolVaultCmp, 0.5) },
    curveVsSnapshots: { n: curveCmp.length, within01pct: curveCmp.filter((x) => x < 0.001).length, max: curveCmp.length ? Math.max(...curveCmp) : null },
    credits: credits() - c0,
    seconds: (Date.now() - t0) / 1000,
  };
  note(`test5 ${mint.slice(0, 8)}`, rec.credits);
  console.log(JSON.stringify(rec));
  out.push({ ...rec, trades: trades.map((x) => [x.slot, x.bt, x.ti, x.k, x.venue === 'curve' ? 0 : 1, x.side === 'buy' ? 1 : 0, +x.sol.toFixed(6), x.price, x.vaultPrice ?? null]) });
  writeFileSync(path.join(HERE, 'test5-results.json'), JSON.stringify(out));
}
saveLedger();
console.error(`credits used so far (assumed costs): ${credits()}`);
