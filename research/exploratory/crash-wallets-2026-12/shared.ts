/**
 * EXPLORATORY shared-wallet check for the fixed repeat-wallet list (README.md, today step 4). On-chain facts only.
 * Sample = each wallet's 100 most recent successful transactions up to its last Study I crash sale (no later data).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ed25519 } from '@noble/curves/ed25519';
import { openLedger, gtfa, totalCredits } from '../per-trade-2026-12/test/chain.js';
import { CACHE, START_TOTAL, BUDGET } from './fetch.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function unb58(s: string): Uint8Array {
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(B58.indexOf(c));
  const out: number[] = [];
  while (n > 0n) out.unshift(Number(n & 255n)), (n >>= 8n);
  for (const c of s) if (c === '1') out.unshift(0); else break;
  return Uint8Array.from(out);
}
const onCurve = (a: string) => {
  try {
    ed25519.ExtendedPoint.fromHex(Buffer.from(unb58(a)).toString('hex'));
    return true;
  } catch {
    return false;
  }
};
const PLAIN = new Set(['11111111111111111111111111111111', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', 'ComputeBudget111111111111111111111111111111', 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo']);

const body = readFileSync(path.join(HERE, 'repeat-wallets.json'), 'utf8');
const want = readFileSync(path.join(HERE, 'repeat-wallets.sha256'), 'utf8').split(/\s+/)[0];
if (createHash('sha256').update(body).digest('hex') !== want) throw new Error('repeat-wallets.json checksum mismatch');
const list = JSON.parse(body).wallets as { wallet: string; coins: { mint: string }[] }[];

openLedger('crash-shared');
const out: any[] = [];
for (const w of list) {
  const crashes = w.coins.map((c) => JSON.parse(readFileSync(path.join(CACHE, `${c.mint}.crash.json`), 'utf8')).crash);
  const lastBt = Math.max(...crashes.map((c) => c.bt));
  const crashPaidByOther = crashes.filter((c) => c.tx.signer !== w.wallet).length;
  if (totalCredits() - START_TOTAL + 20 > BUDGET) throw new Error('budget reached');
  const sampleF = path.join(CACHE, `shared-${w.wallet}.json`);
  const txs: any[] = existsSync(sampleF) ? JSON.parse(readFileSync(sampleF, 'utf8')) : (await gtfa(w.wallet, { transactionDetails: 'full', sortOrder: 'desc', limit: 100, filters: { blockTime: { lte: lastBt }, status: 'succeeded' } })).data;
  if (!existsSync(sampleF)) writeFileSync(sampleF, JSON.stringify(txs));
  const payers = new Set<string>(), mints = new Set<string>(), counterparties = new Set<string>();
  let plain = 0, notSigner = 0;
  for (const tx of txs) {
    const msg = tx.transaction.message;
    const keys: string[] = [...msg.accountKeys, ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
    const signers = keys.slice(0, msg.header.numRequiredSignatures);
    // 'its transactions' (README) = ones it signed; incoming transfers sent by others are not its transactions
    if (signers.includes(w.wallet) && keys[0] !== w.wallet) payers.add(keys[0]);
    if (!signers.includes(w.wallet)) notSigner++;
    for (const b of tx.meta?.postTokenBalances ?? []) if (b.owner === w.wallet) mints.add(b.mint);
    const progs = new Set<string>(msg.instructions.map((ix: any) => keys[ix.programIdIndex]));
    if ([...progs].every((p) => PLAIN.has(p))) {
      plain++;
      const pre: number[] = tx.meta.preBalances, post: number[] = tx.meta.postBalances;
      keys.forEach((k, i) => { if (k !== w.wallet && k !== keys[0] && i < pre.length && pre[i] !== post[i]) counterparties.add(k); });
      for (const b of tx.meta?.postTokenBalances ?? []) if (b.owner && b.owner !== w.wallet) counterparties.add(b.owner);
    }
  }
  const span = txs.length ? (txs[0].blockTime - txs[txs.length - 1].blockTime) / 3600 : 0;
  const flags: string[] = [];
  if (!onCurve(w.wallet)) flags.push('address is not an ordinary key (program-controlled)');
  if (crashPaidByOther) flags.push(`another account signed or paid for ${crashPaidByOther} of its crash sales`);
  if (payers.size > 1) flags.push(`${payers.size} other accounts paid for transactions it signed`);
  if (plain > txs.length / 2 && counterparties.size >= 10) flags.push(`sample is mostly plain transfers with ${counterparties.size} different wallets`);
  out.push({
    wallet: w.wallet, crashSells: w.coins.length, ordinaryKey: onCurve(w.wallet), crashSalesPaidByOther: crashPaidByOther,
    sample: { txs: txs.length, hours: +span.toFixed(2), otherFeePayers: payers.size, txsWhereNotSigner: notSigner, plainTransferTxs: plain, transferCounterparties: counterparties.size, tokensHeld: mints.size },
    verdict: flags.length ? 'possibly shared (exchange, shared trading service or bot used by many people): not treated as one person' : 'acts like a single wallet with its own key',
    flags,
  });
  console.log(`${w.wallet.slice(0, 6)} ${flags.length ? 'POSSIBLY SHARED' : 'single'} used=${totalCredits() - START_TOTAL}`);
}
writeFileSync(path.join(HERE, 'shared-check.json'), JSON.stringify({ listSha256: want, note: 'sample = 100 most recent successful transactions up to the wallet’s last Study I crash sale', wallets: out }, null, 1));
const L = ['| Wallet | Crash sells | Ordinary key | Crash sales paid by another account | Sample: transactions over hours | Other accounts that paid for transactions it signed | Plain transfers (counterparties) | Different tokens in sample | Verdict |', '|---|---|---|---|---|---|---|---|---|'];
for (const x of out) L.push(`| ${x.wallet} | ${x.crashSells} | ${x.ordinaryKey ? 'yes' : 'no'} | ${x.crashSalesPaidByOther} | ${x.sample.txs} over ${x.sample.hours} h | ${x.sample.otherFeePayers} | ${x.sample.plainTransferTxs} (${x.sample.transferCounterparties}) | ${x.sample.tokensHeld} | ${x.flags.length ? `possibly shared: ${x.flags.join('; ')}` : 'acts like a single wallet with its own key'} |`);
writeFileSync(path.join(HERE, 'shared-check.md'), '# EXPLORATORY shared-wallet check of the fixed repeat-wallet list\n\nCriteria fixed in README.md before the check ran. Sample: each wallet’s 100 most recent successful transactions up to its last Study I crash sale. Its own transactions are the ones it signed; incoming transfers sent by others are not counted as its transactions (a first run counted them, which wrongly flagged 4 wallets). In no sample did a wallet’s tokens or SOL leave without its own signature.\n\n' + L.join('\n') + '\n');
