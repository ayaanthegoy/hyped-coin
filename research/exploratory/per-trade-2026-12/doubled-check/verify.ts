/**
 * EXPLORATORY SENSITIVITY CHECK — does not change the original Study I results.
 * For each Study I tier-95 signal recorded as "doubled" (max recorded mc >= 2x entry mc within 24 h of entry; every one
 * depends on post-graduation DexScreener rows, see classify.ts), check real PumpSwap trades from Helius:
 *  - pool: the PumpSwap pool created by the coin's migrate transaction (bonding-curve account history);
 *  - real entry: entry mc as recorded when entry was on the curve (curve rows match on-chain exactly); if entry was
 *    already a post-graduation row, the real pool price at the entry time (last trade at or before it);
 *  - at the recorded doubling moment, and at up to 12 other recorded moments where the snapshot showed >= 2x
 *    (always including the snapshot maximum): every pool trade from 180 s before to 15 s after the snapshot.
 * Verdict per coin:
 *  real    = some real trade in a checked window was at >= 2x the real entry price
 *  false   = trades were found in the checked windows and none reached 2x
 *  unknown = no pool found, or no trades in any checked window (and no earlier trade to price from)
 * Price = each swap's executed price before fees (SOL / tokens, from the PumpSwap event); mc = price x 1e9.
 * (The vault ratio WSOL / token is NOT the trading price on PumpSwap; see helius/README.)
 *   node --env-file=<repo>/.env --max-old-space-size=1800 --import tsx .../verify.ts
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rpc, decode, poolFromMigrate, credits, saveLedger, note } from '../helius/lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.RESEARCH_DIR ?? '/mnt/c/Users/ayaan/hypedcoin-scanner/data/research-server';
const rows: any[] = JSON.parse(readFileSync(path.join(HERE, 'tier95-doubled.json'), 'utf8'));
const doubled = rows.filter((r) => r.doubled);
const OUT = path.join(HERE, 'verify-results.json');
const done: Record<string, any> = existsSync(OUT) ? Object.fromEntries(JSON.parse(readFileSync(OUT, 'utf8')).map((x: any) => [x.mint, x])) : {};

// curve accounts + all recorded rows for these mints (local data)
const want = new Set(doubled.map((r) => r.mint));
const curveOf = new Map<string, string>();
const recRows = new Map<string, { t: number; mc: number; st: string }[]>();
for (let d = 8; d <= 18; d++) {
  const f = path.join(DATA, `pumpfun-2026-12-${String(d).padStart(2, '0')}.ndjson`);
  if (!existsSync(f)) continue;
  for await (const line of createInterface({ input: createReadStream(f) })) {
    const m = /"mint":"(\w+)"/.exec(line)?.[1];
    if (!m || !want.has(m)) continue;
    const j = JSON.parse(line);
    if (j.ev === 'create' && j.curve) curveOf.set(m, j.curve);
    if (!j.ev && typeof j.mc === 'number') {
      if (!recRows.has(m)) recRows.set(m, []);
      recRows.get(m)!.push({ t: Date.parse(j.t), mc: j.mc, st: j.st });
    }
  }
}

const PAGE = 1000;
async function window(address: string, gte: number, lte: number, maxPages = 6) {
  const txs: any[] = [];
  let token: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const r = await rpc('getTransactionsForAddress', [address, { transactionDetails: 'full', sortOrder: 'asc', limit: PAGE, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { gte, lte }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) }]);
    txs.push(...(r?.data ?? []));
    token = r?.paginationToken ?? undefined;
    if (!token || !r?.data?.length) return { txs, more: false };
  }
  return { txs, more: true };
}
async function lastBefore(address: string, lte: number, limit = 50) {
  const r = await rpc('getTransactionsForAddress', [address, { transactionDetails: 'full', sortOrder: 'desc', limit, encoding: 'json', maxSupportedTransactionVersion: 1, filters: { blockTime: { lte }, status: 'succeeded' } }]);
  return r?.data ?? [];
}
const vaultPrice = (tx: any, mint: string, pool: string) => {
  const pb = tx.meta?.postTokenBalances ?? [];
  const b = pb.find((x: any) => x.owner === pool && x.mint === mint)?.uiTokenAmount?.uiAmount;
  const q = pb.find((x: any) => x.owner === pool && x.mint === 'So11111111111111111111111111111111111111112')?.uiTokenAmount?.uiAmount;
  return b && q != null ? q / b : null;
};

async function findPool(mint: string, curve: string, gradT: number): Promise<{ pool: string | null; how: string }> {
  // curve account history up to a minute after the first post-graduation row: migrate transaction -> pool
  const txs = await lastBefore(curve, Math.floor(gradT / 1000) + 120, 1000);
  for (const tx of [...txs].reverse()) {
    const d = decode(tx, mint);
    if (!d.liq.some((e) => e.kind === 'migrate')) continue;
    const p = poolFromMigrate(tx, mint, curve);
    if (p) return { pool: p, how: 'migrate transaction' };
  }
  // fallback: PumpSwap trades of this mint in the 10 minutes after the first post-graduation row; busiest pool
  const g = Math.floor(gradT / 1000);
  const w = await window(mint, g, g + 600, 2);
  const n = new Map<string, number>();
  for (const tx of w.txs) for (const t of decode(tx, mint).trades) if (t.pool) n.set(t.pool, (n.get(t.pool) ?? 0) + 1);
  const best = [...n.entries()].sort((a, b) => b[1] - a[1]);
  if (best.length) return { pool: best[0][0], how: `busiest PumpSwap pool trading the mint in the 10 min after graduation (${best.length} pool(s) seen)` };
  return { pool: null, how: 'no migrate transaction in the 1000 curve transactions before graduation and no PumpSwap trades of the mint after it' };
}

const t0 = Date.now();
const c0 = credits();
for (const r of doubled) {
  if (done[r.mint]) continue;
  const curve = curveOf.get(r.mint);
  const rec = (recRows.get(r.mint) ?? []).sort((a, b) => a.t - b.t);
  const gradT = rec.find((x) => x.st === 'amm')?.t ?? r.graduatedAt;
  const res: any = { mint: r.mint, day: r.day, entryT: r.entryT, entrySource: r.entrySource, recordedEntryMc: r.entryMc, recordedMax: r.max, crossT: r.crossT, crossMcRecorded: r.crossMc };
  const cc = credits();
  try {
    const { pool, how } = curve ? await findPool(r.mint, curve, gradT) : { pool: null, how: 'no curve address recorded' };
    res.pool = pool;
    res.poolHow = how;
    if (!pool) {
      res.verdict = 'unknown';
    } else {
      // real entry
      let entryMc = r.entryMc;
      if (r.entrySource === 'amm') {
        const lb = await lastBefore(pool, Math.floor(r.entryT / 1000));
        let p: number | null = null;
        for (const tx of lb) {
          const tr = decode(tx, r.mint, pool).trades.filter((t) => t.venue === 'pool');
          if (tr.length) { p = tr[tr.length - 1].price; break; }
        }
        entryMc = p ? p * 1e9 : null;
        res.realEntryMc = entryMc;
      }
      if (!entryMc) {
        res.verdict = 'unknown';
        res.note = 'no pool price at entry';
      } else {
        // moments: recorded cross + up to 12 others where snapshot >= 2x (always the max)
        const hi = rec.filter((x) => x.t > r.entryT && x.t <= r.entryT + 86400e3 && x.mc / r.entryMc >= 2);
        const maxRow = hi.reduce((a, b) => (b.mc > a.mc ? b : a), hi[0]);
        const picks = new Map<number, { t: number; mc: number }>();
        if (r.crossT) picks.set(r.crossT, { t: r.crossT, mc: r.crossMc });
        if (maxRow) picks.set(maxRow.t, maxRow);
        const step = Math.max(1, Math.floor(hi.length / 11));
        for (let i = 0; i < hi.length && picks.size < 13; i += step) picks.set(hi[i].t, hi[i]);
        const checks: any[] = [];
        let anyTrades = false;
        let real = false;
        for (const m of [...picks.values()].sort((a, b) => a.t - b.t)) {
          const s = Math.floor(m.t / 1000);
          const w = await window(pool, s - 180, s + 15);
          let maxP = 0;
          let lastP: number | null = null;
          let nTrades = 0;
          for (const tx of w.txs) {
            for (const t of decode(tx, r.mint, pool).trades) {
              if (t.venue !== 'pool') continue;
              nTrades++;
              if (t.price > maxP) maxP = t.price;
              if (tx.blockTime <= s) lastP = t.price;
            }
          }
          if (lastP === null) {
            const lb = await lastBefore(pool, s);
            for (const tx of lb) {
              const tr = decode(tx, r.mint, pool).trades.filter((t) => t.venue === 'pool');
              if (tr.length) { lastP = tr[tr.length - 1].price; break; }
            }
          }
          if (nTrades) anyTrades = true;
          const realMult = maxP ? (maxP * 1e9) / entryMc : null;
          if (realMult && realMult >= 2) real = true;
          checks.push({ t: new Date(m.t).toISOString(), recordedMult: +(m.mc / r.entryMc).toFixed(3), recordedMc: +m.mc.toFixed(2), realMcAtSnapshot: lastP ? +(lastP * 1e9).toFixed(2) : null, realMaxMultInWindow: realMult ? +realMult.toFixed(3) : null, tradesInWindow: nTrades, windowTruncated: w.more });
          if (real) break;
        }
        res.checks = checks;
        res.verdict = real ? 'real' : anyTrades ? 'false' : checks.some((c) => c.realMcAtSnapshot) ? 'false' : 'unknown';
        if (res.verdict === 'false' && !anyTrades) res.note = 'no trades in any checked window; last real price before each moment was below 2x';
      }
    }
  } catch (e) {
    res.verdict = 'unknown';
    res.error = String((e as Error).message).slice(0, 300);
  }
  res.credits = credits() - cc;
  done[r.mint] = res;
  writeFileSync(OUT, JSON.stringify(Object.values(done), null, 1));
  console.log(`${Object.keys(done).length}/${doubled.length} d${r.day} ${r.mint.slice(0, 6)} ${res.verdict} credits=${res.credits} total=${credits()}`);
}
saveLedger();
note('doubled-check verify', credits() - c0);
const sum = (lo: number, hi: number) => {
  const all = rows.filter((x) => x.day >= lo && x.day <= hi);
  const v = Object.values(done).filter((x: any) => x.day >= lo && x.day <= hi);
  const n = (k: string) => v.filter((x: any) => x.verdict === k).length;
  return { signals: all.length, recordedDoubled: v.length, real: n('real'), false: n('false'), unknown: n('unknown'), originalPct: +((100 * v.length) / all.length).toFixed(1), correctedPct_realOnly: +((100 * n('real')) / all.length).toFixed(1), correctedPct_realPlusUnknown: +((100 * (n('real') + n('unknown'))) / all.length).toFixed(1) };
};
const summary = { label: 'EXPLORATORY SENSITIVITY CHECK — original results unchanged', days1_4: sum(1, 4), days5_8: sum(5, 8), credits: credits() - c0, minutes: +((Date.now() - t0) / 60000).toFixed(1) };
writeFileSync(path.join(HERE, 'verify-summary.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary));
