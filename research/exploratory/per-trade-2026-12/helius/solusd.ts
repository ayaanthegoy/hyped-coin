/** SOL/USD on-chain at given times, from the Raydium AMM v4 SOL/USDC pool's vault balances (one call per time). */
import { rpc, saveLedger, note, credits } from './lib.js';
const POOL = '58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const WSOL = 'So11111111111111111111111111111111111111112';
const c0 = credits();
for (const iso of process.argv.slice(2)) {
  const t = Math.floor(Date.parse(iso) / 1000);
  const r = await rpc('getTransactionsForAddress', [POOL, { transactionDetails: 'full', sortOrder: 'desc', limit: 5, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { lte: t }, status: 'succeeded' } }]);
  for (const tx of r?.data ?? []) {
    const pb = tx.meta?.postTokenBalances ?? [];
    const owners = new Set(pb.filter((x: any) => x.mint === USDC).map((x: any) => x.owner));
    let out = null;
    for (const o of owners) {
      const u = pb.find((x: any) => x.owner === o && x.mint === USDC)?.uiTokenAmount?.uiAmount;
      const s = pb.find((x: any) => x.owner === o && x.mint === WSOL)?.uiTokenAmount?.uiAmount;
      if (u > 1e5 && s > 1e3) out = { owner: o, usdc: u, sol: s, solUsd: +(u / s).toFixed(3) };
    }
    if (out) { console.log(iso, new Date(tx.blockTime * 1000).toISOString(), JSON.stringify(out)); break; }
  }
}
saveLedger(); note('solusd check', credits() - c0);
