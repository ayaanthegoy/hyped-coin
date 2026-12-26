/** Audit diagnostics part 2 (read-only): the Study III smart-wallet table by coin type; the mayhem live-95 coin. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDesign, splitOf, stateAt, outcome, dayFiles, readNdjson, MIN, type Coin } from '../v2-2026-12/lib.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = '/mnt/c/Users/ayaan/hypedcoin-scanner';
const coins = await loadDesign();
const byMint = new Map(coins.map((c) => [c.mint, c]));
const creator = new Map<string, string>();
for (const f of dayFiles('pumpfun')) await readNdjson(f, (r: any) => { if (r.ev === 'create' && byMint.has(r.mint)) creator.set(r.mint, r.creator ?? ''); });
const buys = new Map<string, [number, string][]>();
for (const f of dayFiles('buyers')) await readNdjson(f, (r: any) => { if (byMint.has(r.m)) (buys.get(r.m) ?? (buys.set(r.m, []), buys.get(r.m)!)).push([r.t, r.w]); });
const L = JSON.parse(fs.readFileSync(path.join(HERE, '../../../data/analysis/study3-wallets-learned.json'), 'utf8'));
const smart = new Set<string>(L.smart.wallets);
const out: any = {};
for (const split of [1, 2]) {
  const t: Record<string, number[]> = { stdSmart: [0, 0], stdNone: [0, 0], mhSmart: [0, 0], mhNone: [0, 0] };
  for (const c of coins) {
    if (splitOf(c) !== split) continue;
    const t5 = c.created + 5 * MIN;
    const st = stateAt(c.rows, t5);
    if (!st || st.bp < 10) continue;
    const o = outcome(c, t5, st.mc);
    if (!o) continue;
    const has = (buys.get(c.mint) ?? []).some(([bt, w]) => bt <= t5 && smart.has(w) && w !== creator.get(c.mint));
    const k = (c.mayhem ? 'mh' : 'std') + (has ? 'Smart' : 'None');
    t[k][1]++;
    if (o.max >= 2) t[k][0]++;
  }
  out[split === 1 ? 'days1to4' : 'days5to7'] = Object.fromEntries(Object.entries(t).map(([k, [a, n]]) => [k, `${n ? ((100 * a) / n).toFixed(1) : '-'}% (${a} of ${n})`]));
}
const mh95 = coins.filter((c) => c.mayhem && c.rows.some((r) => (r.hype1 ?? 0) >= 95)).map((c) => { const r = c.rows.find((x) => (x.hype1 ?? 0) >= 95)!; return { mint: c.mint.slice(0, 6), ageSec: Math.round((r.t - c.created) / 1000), mc: r.mc, rs: r.rs, bp: r.bp }; });
out.mayhemLive95 = mh95;
fs.writeFileSync(path.join(HERE, 'diagnose2.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
