/** Decode PumpSwap BuyEvent/SellEvent u64 fields for the first swaps in a pool, next to the vault balances. */
import { createHash } from 'node:crypto';
import { rpc, saveLedger, note, credits, PAMM, WSOL } from './lib.js';
const [pool, mint, fromIso] = process.argv.slice(2);
const c0 = credits();
const t = Math.floor(Date.parse(fromIso) / 1000);
const r = await rpc('getTransactionsForAddress', [pool, { transactionDetails: 'full', sortOrder: 'asc', limit: 2, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { gte: t }, status: 'succeeded' } }]);
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const unb58 = (s: string) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(B58.indexOf(c)); const b: number[] = []; while (n > 0n) { b.unshift(Number(n & 255n)); n >>= 8n; } for (const c of s) { if (c !== '1') break; b.unshift(0); } return Buffer.from(b); };
const disc = (n: string) => createHash('sha256').update(`event:${n}`).digest().subarray(0, 8);
for (const tx of r?.data ?? []) {
  const keys = [...tx.transaction.message.accountKeys, ...(tx.meta.loadedAddresses?.writable ?? []), ...(tx.meta.loadedAddresses?.readonly ?? [])];
  const bal = (arr: any[], m: string) => arr.find((x: any) => x.owner === pool && x.mint === m)?.uiTokenAmount;
  console.log('tx', tx.blockTime, 'pre base', bal(tx.meta.preTokenBalances, mint)?.uiAmount, 'pre quote', bal(tx.meta.preTokenBalances, WSOL)?.uiAmount, 'post base', bal(tx.meta.postTokenBalances, mint)?.uiAmount, 'post quote', bal(tx.meta.postTokenBalances, WSOL)?.uiAmount, 'decimals', bal(tx.meta.postTokenBalances, mint)?.decimals);
  for (const g of tx.meta.innerInstructions ?? []) for (const ix of g.instructions) {
    if (keys[ix.programIdIndex] !== PAMM) continue;
    const b = unb58(ix.data);
    if (b.length < 16) continue;
    const d = b.subarray(8, 16);
    const kind = d.equals(disc('BuyEvent')) ? 'Buy' : d.equals(disc('SellEvent')) ? 'Sell' : null;
    if (!kind) continue;
    const u = Array.from({ length: 14 }, (_, i) => Number(b.readBigUInt64LE(16 + 8 * i)));
    const B = u[5], Q = u[6];
    const f = kind === 'Buy' ? (B * u[12] / (Q + u[12])) / u[1] : u[7] / (Q * u[1] / (B + u[1]));
    const f2 = kind === 'Buy' ? (B * u[13] / (Q + u[13])) / u[1] : u[7] / (Q * u[1] / (B + u[1]));
    console.log('  ', kind, 'size SOL', (kind === 'Buy' ? u[7] : u[7]) / 1e9, 'factor(vs vault ratio)', f.toFixed(5), f2.toFixed(5), 'fields', u.join(' '));
  }
}
saveLedger(); note('swapcheck', credits() - c0);
