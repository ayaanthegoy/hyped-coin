/**
 * Version 2, Part 3: winners vs lookalikes (DEFINITIONS.md sections 3, 4 and 7). Snapshot data, buyers files, Telegram.
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/v2-2026-12/part3.ts
 * Writes results-part3.{json,md}. Channels appear only as counts. Coins appear only as 6-character prefixes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TAG, loadDesign, splitOf, tradeAt, stateAt, outcome, launchMc, dayFiles, readNdjson, wilson, MIN, DAY, pct, type Coin, type Row } from './lib.js';
import { isPubkey } from '../../../server/telegram/extract.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = '/mnt/c/Users/ayaan/hypedcoin-scanner';
const coins = await loadDesign();
const byMint = new Map(coins.map((c) => [c.mint, c]));
console.log(`coins ${coins.length}`);

// ---------- creators, buyers, Telegram (files dated 18-26 Dec only) ----------
const creator = new Map<string, string>();
const curveToMint = new Map<string, string>();
for (const f of dayFiles('pumpfun'))
  await readNdjson(f, (r: any) => {
    if (r.ev === 'create' && byMint.has(r.mint)) {
      creator.set(r.mint, r.creator ?? '');
      if (r.curve) curveToMint.set(r.curve, r.mint);
    }
  });
const buys = new Map<string, [number, string][]>();
for (const f of dayFiles('buyers'))
  await readNdjson(f, (r: any) => {
    if (!byMint.has(r.m)) return;
    (buys.get(r.m) ?? (buys.set(r.m, []), buys.get(r.m)!)).push([r.t, r.w]);
  });
const tgCalls = new Map<string, number[]>(); // mint -> call times (first post of the coin by each channel)
const channels = fs.readFileSync(path.join(REPO, 'data/telegram/channels.txt'), 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
let tgPulled = 0;
for (const ch of channels) {
  const file = path.join(REPO, 'data/telegram/history-study3', `${ch}.ndjson`);
  if (!fs.existsSync(file)) continue;
  tgPulled++;
  const seen = new Set<string>();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const p = JSON.parse(line) as { t: number; addrs: { address: string }[] };
    for (const a of p.addrs) {
      if (!isPubkey(a.address)) continue;
      const mint = byMint.has(a.address) ? a.address : curveToMint.get(a.address);
      if (!mint || seen.has(mint)) continue;
      seen.add(mint);
      (tgCalls.get(mint) ?? (tgCalls.set(mint, []), tgCalls.get(mint)!)).push(p.t);
    }
  }
}
const tgBy = (c: Coin, t: number) => (tgCalls.get(c.mint) ?? []).filter((x) => x <= t).length;
console.log(`creators ${creator.size}, buyer coins ${buys.size}, TG channels ${tgPulled}, called coins ${tgCalls.size}`);

// ---------- section 3: start of the run ----------
const MAXM = 1440;
function series(c: Coin): Float64Array {
  const P = new Float64Array(MAXM + 1);
  let cur = launchMc(c);
  P[0] = cur;
  let j = 0;
  for (let m = 1; m <= MAXM; m++) {
    const t = c.created + m * MIN;
    while (j < c.rows.length && c.rows[j].t <= t) {
      if (c.rows[j].mc > 0) cur = c.rows[j].mc;
      j++;
    }
    P[m] = cur;
  }
  return P;
}
function findRun(P: Float64Array): { S: number; D: number } | null {
  // sliding minimum over the 60 minutes before d, to skip minutes with no possible doubling
  const dq: number[] = [];
  for (let d = 1; d <= MAXM; d++) {
    const s0 = d - 1;
    while (dq.length && P[dq[dq.length - 1]] >= P[s0]) dq.pop();
    dq.push(s0);
    while (dq[0] < d - 60) dq.shift();
    if (P[d] < 2 * P[dq[0]]) continue;
    let minBetween = Infinity;
    let best = -1;
    for (let s = d - 1; s >= Math.max(0, d - 60); s--) {
      if (P[d] >= 2 * P[s] && minBetween > 0.4 * P[s] && P[s] > 0) {
        if (best < 0 || P[s] < P[best]) best = s; // lowest P(s); scanning from the latest, ties keep the latest
      }
      minBetween = Math.min(minBetween, P[s]);
    }
    if (best >= 0) return { S: best, D: d };
  }
  return null;
}
const runOf = new Map<Coin, { S: number; D: number } | null>();
const mcA = new Map<Coin, Float32Array>();
const bpA = new Map<Coin, Float32Array>();
for (const c of coins) {
  const P = series(c);
  runOf.set(c, findRun(P));
  const m = new Float32Array(121);
  const b = new Float32Array(121);
  let j = 0;
  let bp = 0;
  for (let a = 0; a <= 120; a++) {
    m[a] = P[a];
    const t = c.created + a * MIN;
    while (j < c.rows.length && c.rows[j].t <= t) bp = c.rows[j++].bp;
    b[a] = bp;
  }
  mcA.set(c, m);
  bpA.set(c, b);
}
const runners = coins.filter((c) => runOf.get(c));
const winners = runners.filter((c) => {
  const S = runOf.get(c)!.S;
  return S >= 2 && S <= 120;
});
console.log(`runners ${runners.length}, matched range ${winners.length}`);

// ---------- section 4: lookalikes ----------
const todOf = (c: Coin) => (c.created % DAY) / MIN;
const todDiff = (x: number, y: number) => {
  const d = Math.abs(x - y) % 1440;
  return Math.min(d, 1440 - d);
};
const LN125 = Math.log(1.25);
interface Pair {
  W: Coin;
  a: number;
  looks: { L: Coin; dist: number }[];
}
const pairs: Pair[] = [];
const splitCoins: Record<number, Coin[]> = { 1: coins.filter((c) => splitOf(c) === 1), 2: coins.filter((c) => splitOf(c) === 2) };
for (const W of winners) {
  const a = runOf.get(W)!.S;
  const mW = mcA.get(W)![a];
  const bW = bpA.get(W)![a];
  const tW = todOf(W);
  const cand: { L: Coin; dist: number }[] = [];
  for (const L of splitCoins[splitOf(W)]) {
    if (L === W) continue;
    const mL = mcA.get(L)![a];
    if (!(mL > 0)) continue;
    const lr = Math.abs(Math.log(mL / mW));
    if (lr > LN125) continue;
    const db = Math.abs(bpA.get(L)![a] - bW);
    if (db > 5) continue;
    const dt = todDiff(todOf(L), tW);
    if (dt > 60) continue;
    cand.push({ L, dist: lr / LN125 + db / 5 + dt / 60 });
  }
  cand.sort((x, y) => x.dist - y.dist);
  const looks: { L: Coin; dist: number }[] = [];
  for (const x of cand) {
    const tr = tradeAt(x.L, x.L.created + a * MIN);
    if (tr && !tr.win) looks.push(x);
    if (looks.length === 3) break;
  }
  pairs.push({ W, a, looks });
}
const matched = pairs.filter((p) => p.looks.length);

// ---------- section 7: clues ----------
const wRowAt = (c: Coin, t: number): Row | null => {
  let r: Row | null = null;
  for (const x of c.rows) {
    if (x.t > t) break;
    if (x.w) r = x;
  }
  return r;
};
const CLUES = ['buying speed (SOL bought in the minute before)', 'buyers so far', 'average buy size (SOL)', "biggest 3 buyers' share of SOL bought", "creator's number of coins", "creator's launch buy (SOL)", 'SOL sold by the creator so far', 'bot wallets among buyers', 'snipers (buys in the first 3 slots)', 'Telegram channels that had called it'];
const KS = [1, 3, 5, 10];
function clue(c: Coin, t: number, i: number): number | null {
  if (i === 4) return c.creatorCoins;
  if (i === 5) return c.devBuySol;
  if (i === 9) return tgBy(c, t);
  const r = wRowAt(c, t);
  if (!r) return i === 0 || i === 1 || i === 6 || i === 7 || i === 8 ? 0 : null; // no trade-feed row yet: nothing bought
  if (r.wi) return null;
  const w = r.w as any;
  switch (i) {
    case 0: {
      const p = wRowAt(c, t - MIN);
      if (p?.wi) return null;
      return (w.bSol ?? 0) - ((p?.w as any)?.bSol ?? 0);
    }
    case 1:
      return w.ub ?? null;
    case 2:
      return w.ub > 0 ? w.bSol / w.ub : null;
    case 3:
      return w.top3 ?? null;
    case 6:
      return w.devSold ?? 0;
    case 7:
      return w.bots ?? null;
    case 8:
      return w.snipe ?? null;
  }
  return null;
}
// per pair-set: matched AUC with bootstrap ranges over winners
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const NTEST = CLUES.length * KS.length;
const B = 2000;
function aucFor(ps: Pair[], i: number, k: number, seed: number) {
  // per winner: sum of scores and number of pairs
  const per: [number, number][] = [];
  let wv: number[] = [];
  let lv: number[] = [];
  for (const p of ps) {
    if (p.a - k < 2) continue;
    const vW = clue(p.W, p.W.created + (p.a - k) * MIN, i);
    if (vW === null) continue;
    let s = 0;
    let n = 0;
    for (const { L } of p.looks) {
      const vL = clue(L, L.created + (p.a - k) * MIN, i);
      if (vL === null) continue;
      s += vW > vL ? 1 : vW === vL ? 0.5 : 0;
      n++;
      lv.push(vL);
    }
    if (n) {
      per.push([s, n]);
      wv.push(vW);
    }
  }
  const tot = (xs: [number, number][]) => xs.reduce((a, x) => a + x[0], 0) / xs.reduce((a, x) => a + x[1], 0);
  const auc = per.length ? tot(per) : NaN;
  const r = mulberry(seed);
  const bs: number[] = [];
  for (let b = 0; b < B && per.length; b++) {
    let s = 0;
    let n = 0;
    for (let j = 0; j < per.length; j++) {
      const x = per[Math.floor(r() * per.length)];
      s += x[0];
      n += x[1];
    }
    bs.push(s / n);
  }
  bs.sort((x, y) => x - y);
  const q = (p: number) => bs[Math.min(bs.length - 1, Math.max(0, Math.floor(p * bs.length)))];
  const alpha = 0.05 / NTEST;
  const med = (xs: number[]) => {
    const a = [...xs].sort((x, y) => x - y);
    return a.length ? a[a.length >> 1] : NaN;
  };
  return {
    winners: per.length,
    pairs: per.reduce((a, x) => a + x[1], 0),
    auc,
    ci95: [q(0.025), q(0.975)] as [number, number],
    ciCorrected: [q(alpha / 2), q(1 - alpha / 2)] as [number, number],
    medWinner: med(wv),
    medLook: med(lv),
  };
}
const res: any[] = [];
for (let i = 0; i < CLUES.length; i++)
  for (const k of KS) {
    const d14 = aucFor(matched.filter((p) => splitOf(p.W) === 1), i, k, 1000 + i * 10 + k);
    const d57 = aucFor(matched.filter((p) => splitOf(p.W) === 2), i, k, 2000 + i * 10 + k);
    const passes = (x: typeof d14) => Number.isFinite(x.auc) && (x.ciCorrected[0] > 0.5 || x.ciCorrected[1] < 0.5);
    res.push({ clue: CLUES[i], idx: i, k, d14, d57, pass14: passes(d14), pass57: passes(d57), sameDirection: Math.sign(d14.auc - 0.5) === Math.sign(d57.auc - 0.5) });
  }
res.sort((x, y) => Math.abs(y.d14.auc - 0.5) - Math.abs(x.d14.auc - 0.5));

// ---------- smart wallets ----------
const LEARNED = JSON.parse(fs.readFileSync(path.join(HERE, '../../../data/analysis/study3-wallets-learned.json'), 'utf8'));
const smartList: string[] = LEARNED.smart.wallets;
const listSha = createHash('sha256').update([...smartList].sort().join('\n')).digest('hex');
if (listSha !== LEARNED.smart.sha256 || !listSha.startsWith('25b2cb45')) throw new Error('smart list checksum mismatch');
const smart = new Set(smartList);
function smartTable(split: number) {
  const rows: { k: number; sm: boolean; dbl: boolean; win: boolean }[] = [];
  for (const c of splitCoins[split]) {
    const t5 = c.created + 5 * MIN;
    const st = stateAt(c.rows, t5);
    if (!st || !(st.bp >= 10)) continue;
    const o = outcome(c, t5, st.mc);
    if (!o) continue;
    const cr = creator.get(c.mint);
    const early = new Set<string>();
    let sm = false;
    for (const [t, w] of buys.get(c.mint) ?? []) {
      if (t > t5 || w === cr) continue;
      early.add(w);
      if (smart.has(w)) sm = true;
    }
    const tr = tradeAt(c, t5);
    rows.push({ k: early.size, sm, dbl: o.max >= 2, win: !!tr?.win });
  }
  const crude = (f: (r: (typeof rows)[number]) => boolean) => {
    const a = rows.filter((r) => r.sm);
    const b = rows.filter((r) => !r.sm);
    return { smart: { k: a.filter(f).length, n: a.length }, none: { k: b.filter(f).length, n: b.length } };
  };
  const mh = (f: (r: (typeof rows)[number]) => boolean) => {
    const strata = new Map<number, { a: number; n1: number; c: number; n0: number }>();
    for (const r of rows) {
      const s = strata.get(r.k) ?? (strata.set(r.k, { a: 0, n1: 0, c: 0, n0: 0 }), strata.get(r.k)!);
      if (r.sm) (s.n1++, f(r) && s.a++);
      else (s.n0++, f(r) && s.c++);
    }
    let R = 0;
    let S = 0;
    let V = 0;
    let smN = 0;
    let smK = 0;
    let stdNone = 0;
    let usable = 0;
    for (const s of strata.values()) {
      if (!s.n1 || !s.n0) continue;
      usable++;
      const N = s.n1 + s.n0;
      R += (s.a * s.n0) / N;
      S += (s.c * s.n1) / N;
      V += (s.n1 * s.n0 * (s.a + s.c) - s.a * s.c * N) / (N * N);
      smN += s.n1;
      smK += s.a;
      stdNone += s.n1 * (s.c / s.n0);
    }
    const rr = R / S;
    const se = Math.sqrt(V / (R * S));
    return { strataUsed: usable, rr, ci: [Math.exp(Math.log(rr) - 1.96 * se), Math.exp(Math.log(rr) + 1.96 * se)], smartRateMatched: smN ? smK / smN : NaN, noneRateMatched: smN ? stdNone / smN : NaN, smartCoinsInMatchedStrata: smN };
  };
  const medK = (sm: boolean) => {
    const a = rows.filter((r) => r.sm === sm).map((r) => r.k).sort((x, y) => x - y);
    return a.length ? a[a.length >> 1] : NaN;
  };
  return { coins: rows.length, medianEarlyBuyers: { smart: medK(true), none: medK(false) }, doubled: { crude: crude((r) => r.dbl), mh: mh((r) => r.dbl) }, v2win: { crude: crude((r) => r.win), mh: mh((r) => r.win) } };
}
const smartRes = { d14: smartTable(1), d57: smartTable(2) };

// ---------- five pairs ----------
const OFFS = [-10, -5, -3, -1, 0, 5, 15, 30, 60];
const five = matched
  .filter((p) => splitOf(p.W) === 1 && p.a >= 10)
  .sort((x, y) => x.W.created + x.a * MIN - (y.W.created + y.a * MIN))
  .slice(0, 5)
  .map((p) => {
    const L = p.looks[0].L;
    const line = (c: Coin) =>
      OFFS.map((o) => {
        const t = c.created + (p.a + o) * MIN;
        const mc0 = mcA.get(c)![p.a];
        const st = stateAt(c.rows, t);
        const r = wRowAt(c, t);
        const pr = wRowAt(c, t - MIN);
        return { off: o, mcX: (st?.mc ?? mc0) / mc0, buyers: (r?.w as any)?.ub ?? 0, solPerMin: ((r?.w as any)?.bSol ?? 0) - ((pr?.w as any)?.bSol ?? 0), top3: (r?.w as any)?.top3 ?? null, tg: tgBy(c, t), partial: !!r?.wi };
      });
    return { winner: p.W.mint.slice(0, 6), look: L.mint.slice(0, 6), runStartAgeMin: p.a, runStartUtc: new Date(p.W.created + p.a * MIN).toISOString().slice(0, 16), lookAgeMatchedUtc: new Date(L.created + p.a * MIN).toISOString().slice(0, 16), W: line(p.W), L: line(L) };
  });

const out = {
  at: new Date().toISOString(),
  coins: coins.length,
  runners: runners.length,
  runnersBySplit: { d14: runners.filter((c) => splitOf(c) === 1).length, d57: runners.filter((c) => splitOf(c) === 2).length },
  runStartAt0or1: runners.filter((c) => runOf.get(c)!.S < 2).length,
  runStartAfter120: runners.filter((c) => runOf.get(c)!.S > 120).length,
  winnersInRange: winners.length,
  matchedWinners: { d14: matched.filter((p) => splitOf(p.W) === 1).length, d57: matched.filter((p) => splitOf(p.W) === 2).length },
  lookalikes: { d14: matched.filter((p) => splitOf(p.W) === 1).reduce((a, p) => a + p.looks.length, 0), d57: matched.filter((p) => splitOf(p.W) === 2).reduce((a, p) => a + p.looks.length, 0) },
  unmatchedWinners: pairs.length - matched.length,
  tgChannelsPulled: tgPulled,
  tests: NTEST,
  clues: res,
  smartWallets: { listSha256: listSha, wallets: smart.size, ...smartRes },
  fivePairs: five,
};
fs.writeFileSync(path.join(HERE, `results-part3${TAG}.json`), JSON.stringify(out, null, 1));

// ---------- report ----------
const f3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : '–');
const r3 = (r: [number, number]) => (Number.isFinite(r[0]) ? `${r[0].toFixed(2)}–${r[1].toFixed(2)}` : '');
const num = (x: number) => (Number.isFinite(x) ? (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 1 ? x.toFixed(2) : x.toFixed(3)) : '–');
const L: string[] = ['# Version 2, Part 3: winners vs lookalikes (exploratory)', ''];
L.push(`Study III week, ${coins.length} complete coins. A **winner** is a coin with a run (doubling within 60 minutes from the start of the run without first falling 60%; DEFINITIONS.md section 3). Runners: ${out.runners} (days 1-4: ${out.runnersBySplit.d14}; days 5-7: ${out.runnersBySplit.d57}). ${out.runStartAt0or1} start at minute 0 or 1 (nothing to compare before them) and ${out.runStartAfter120} after minute 120; ${winners.length} start at minutes 2-120 and are matched. With at least one lookalike: ${out.matchedWinners.d14} (days 1-4, ${out.lookalikes.d14} lookalikes) and ${out.matchedWinners.d57} (days 5-7, ${out.lookalikes.d57}); ${out.unmatchedWinners} had none.`, '');
L.push(`**How to read the score.** For each clue, the share of (winner, lookalike) pairs where the winner's value was higher (ties count half). 0.50 = no difference; above 0.50 = winners higher. The "corrected" range allows for the ${NTEST} tests (Bonferroni). A clue **passes** if its corrected range on days 1-4 excludes 0.50; days 5-7 are the check (partly seen before).`, '');
L.push('| Rank | Clue | Minutes before run | Days 1-4 score | Corrected range | 95% range | Winner median | Lookalike median | Pairs | Passes days 1-4 | Days 5-7 score | Corrected range | Passes days 5-7 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
res.forEach((x, i) => L.push(`| ${i + 1} | ${x.clue} | ${x.k} | ${f3(x.d14.auc)} | ${r3(x.d14.ciCorrected)} | ${r3(x.d14.ci95)} | ${num(x.d14.medWinner)} | ${num(x.d14.medLook)} | ${x.d14.pairs} | ${x.pass14 ? '**yes**' : 'no'} | ${f3(x.d57.auc)} | ${r3(x.d57.ciCorrected)} | ${x.pass57 ? '**yes**' : 'no'} |`));
L.push('');
const sw = (s: any, name: string) => {
  const c = s.doubled.crude;
  const m = s.doubled.mh;
  const cw = s.v2win.crude;
  const mw = s.v2win.mh;
  return [
    `**${name}** (${s.coins} coins past 10% of the curve at 5 min; median early buyers: ${s.medianEarlyBuyers.smart} with a smart wallet, ${s.medianEarlyBuyers.none} without)`,
    '',
    '| Outcome | Smart wallet by 5 min | No smart wallet | Same number of early buyers: smart | Same number: none (re-weighted) | Risk ratio (Mantel-Haenszel) | 95% range | Strata used |',
    '|---|---|---|---|---|---|---|---|',
    `| 2x from the 5-minute value within 24 h (Study III test) | ${pct(c.smart.k / c.smart.n)} (${c.smart.k} of ${c.smart.n}) | ${pct(c.none.k / c.none.n)} (${c.none.k} of ${c.none.n}) | ${pct(m.smartRateMatched)} | ${pct(m.noneRateMatched)} | ${m.rr.toFixed(2)} | ${m.ci[0].toFixed(2)}–${m.ci[1].toFixed(2)} | ${m.strataUsed} |`,
    `| Version 2 win, buying at 5 min + 60 s | ${pct(cw.smart.k / cw.smart.n)} (${cw.smart.k} of ${cw.smart.n}) | ${pct(cw.none.k / cw.none.n)} (${cw.none.k} of ${cw.none.n}) | ${pct(mw.smartRateMatched)} | ${pct(mw.noneRateMatched)} | ${mw.rr.toFixed(2)} | ${mw.ci[0].toFixed(2)}–${mw.ci[1].toFixed(2)} | ${mw.strataUsed} |`,
    '',
  ];
};
L.push(`## Smart wallets (the fixed list of ${smart.size}, SHA-256 ${listSha.slice(0, 16)}…, learned on days 1-4)`, '');
L.push(...sw(smartRes.d57, 'Days 5-7 (the test days of the original result)'), ...sw(smartRes.d14, 'Days 1-4 (in-sample: the list was learned here)'));
L.push('## Five real pairs (days 1-4, first five winners by run start with the run at least 10 minutes in, each with its nearest lookalike)', '');
for (const p of five) {
  L.push(`**Winner ${p.winner}… vs lookalike ${p.look}…**: run starts at age ${p.runStartAgeMin} min (${p.runStartUtc} UTC; lookalike at the same age ${p.lookAgeMatchedUtc} UTC).`, '', `| Minutes from run start | ${OFFS.join(' | ')} |`, `|---|${OFFS.map(() => '---').join('|')}|`);
  for (const [nm, ln] of [['Winner', p.W], ['Lookalike', p.L]] as const) {
    L.push(`| ${nm}: price vs run start | ${ln.map((x) => `${x.mcX.toFixed(2)}x`).join(' | ')} |`);
    L.push(`| ${nm}: buyers so far | ${ln.map((x) => x.buyers).join(' | ')} |`);
    L.push(`| ${nm}: SOL bought in the minute | ${ln.map((x) => x.solPerMin.toFixed(1)).join(' | ')} |`);
    L.push(`| ${nm}: top-3 share | ${ln.map((x) => (x.top3 === null ? '–' : pct(x.top3, 0))).join(' | ')} |`);
    L.push(`| ${nm}: Telegram channels | ${ln.map((x) => x.tg).join(' | ')} |`);
  }
  L.push('');
}
fs.writeFileSync(path.join(HERE, `results-part3${TAG}.md`), L.join('\n') + '\n');
console.log(L.join('\n'));
