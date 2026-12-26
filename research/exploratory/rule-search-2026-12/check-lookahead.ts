/** Step 3 check (days 1-4 only): do buyers_now and snipers use only what was known at the row's moment?
 *  Compares the recorder's live buyer count on the snapshot used for each row with the buyer files (each wallet's
 *  first buy, block time), counted up to that snapshot's time and up to 60 s later. Also checks the sniper count never
 *  includes a buy made after the snapshot. Read-only; prints counts only. */
import fs from 'node:fs';
import path from 'node:path';
import { loadPumpfun, readNdjson, start, DIR, MIN, DAY, type Coin, type Row } from '../../../scripts/lib/study1Core.js';
import { W0, SPLIT_AT, hasImpossibleRow } from '../v2-2026-12/lib.js';
const day = (t: number) => Math.floor((t - start) / DAY) + 1;
const m = await loadPumpfun(day(W0), day(SPLIT_AT - 1));
const coins = [...m.values()].filter((c) => c.created >= W0 && c.created < SPLIT_AT && c.complete && !hasImpossibleRow(c) && !c.mayhem);
const keep = new Set(coins.map((c) => c.mint));
const buys = new Map<string, [number, number][]>(); // [block time ms, slot] per wallet first buy
for (const f of fs.readdirSync(DIR).filter((f) => /^buyers-2026-12-(18|19|20|21|22)\.ndjson$/.test(f)).sort())
  await readNdjson(path.join(DIR, f), (r: any) => { if (keep.has(r.m)) (buys.get(r.m) ?? (buys.set(r.m, []), buys.get(r.m)!)).push([r.t, r.sl]); });
const aboveBy: Record<string, number> = { s1: 0, s2: 0, s5: 0, s10: 0, s30: 0 };
let rows = 0, withBuyers = 0, ubAbove = 0, ubAboveLater = 0, exactNow = 0, exactLater = 0, snipeChangedLate = 0, snipeCoins = 0;
const diffs: number[] = [];
for (const c of coins) {
  const b = buys.get(c.mint);
  let firstSnipe: number | null = null;
  for (const r of c.rows) {
    const w = r.w as any;
    if (!w || r.wi) continue;
    if (firstSnipe === null) (firstSnipe = w.snipe), snipeCoins++;
    else if (w.snipe !== firstSnipe && r.t - c.created > 80_000) { snipeChangedLate++; firstSnipe = w.snipe; }
  }
  for (const age of [1, 2, 3, 5, 10, 15, 30, 60]) {
    const T = c.created + age * MIN + 20_000;
    let src: Row | null = null;
    for (const r of c.rows) { if (r.t > T) break; if (r.w) src = r; }
    if (!src || src.wi) continue;
    rows++;
    if (!b || src.t - c.created > 3_600_000) continue;
    withBuyers++;
    const now = b.filter(([t]) => t <= src!.t).length;
    const later = b.filter(([t]) => t <= src!.t + 60_000).length;
    const ub = (src.w as any).ub;
    diffs.push(ub - now);
    if (ub > now) ubAbove++;
    for (const [k, sec] of [['s1', 1], ['s2', 2], ['s5', 5], ['s10', 10], ['s30', 30]] as const) if (ub > b.filter(([t]) => t <= src!.t + sec * 1000).length) aboveBy[k]++;
    if (ub > later) ubAboveLater++;
    if (ub === now) exactNow++;
    if (ub === later) exactLater++;
  }
}
diffs.sort((a, z) => a - z);
const q = (p: number) => diffs[Math.floor(p * (diffs.length - 1))];
console.log(JSON.stringify({ coins: coins.length, rowMoments: rows, comparedWithBuyerFiles: withBuyers,
  buyersNowEqualsBuyerFileCountAtSnapshot: exactNow, buyersNowEqualsCountUpTo60sLater: exactLater,
  buyersNowAboveCountAtSnapshot: ubAbove, buyersNowAboveCountUpTo60sLater: ubAboveLater, buyersNowAboveCountUpToNsLater: aboveBy,
  diffBuyersNowMinusCountAtSnapshot: { p1: q(0.01), p10: q(0.1), median: q(0.5), p90: q(0.9), p99: q(0.99) },
  coinsWithSniperSummary: snipeCoins, sniperCountChangesAfter80s: snipeChangedLate }, null, 1));
