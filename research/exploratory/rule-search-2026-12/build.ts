/**
 * Final rule search: builds the data file defined in PLAN.md (commit 9386a7f) for days 1-4 (default) or, with
 * --days 5-7, the days 5-7 test file with identical definitions.
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx research/exploratory/rule-search-2026-12/build.ts
 * Days 1-4: reads pumpfun files dated 18-23 Dec, create events from 17 Dec (relaunch look-back) and buyers files
 * 18-22 Dec; every coin created at or after 22 Dec 06:00 UTC is dropped right after loading.
 * Days 5-7: pumpfun files 18-26 Dec, create events 17-25 Dec, buyers files 18-25 Dec (days 1-4 feed only the rolling
 * smart list and the relaunch look-back); coins created at or after 25 Dec 06:00 are dropped. No locked file is read.
 * Writes data.csv.gz to OUT_DIR (outside the repo), the ID list to OUT_PRIVATE, and manifest(-days5-7).json here.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadPumpfun, stateAt, entryAfter, outcome, readNdjson, start, DIR, MIN, HOUR, DAY, type Coin, type Row } from '../../../scripts/lib/study1Core.js';
import { featureRows } from '../../../scripts/lib/pfhype1Offline.js';
import { TIERS, holds } from '../../../server/research/pfHypeV1.js';
import { isPubkey } from '../../../server/telegram/extract.js';
import { impersonationHits } from '../../../server/launch/boardEnrich.js';
import { W0, W1, SPLIT_AT, LOCKED_FROM, COSTS, net, tradeAt, launchMc, hasImpossibleRow } from '../v2-2026-12/lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = '/mnt/c/Users/ayaan/hypedcoin-scanner';
// --days 1-4 (default) or --days 5-7. The mode changes only the creation window, the files read and the output paths.
const ai = process.argv.indexOf('--days');
const MODE = ai >= 0 ? process.argv[ai + 1] : '1-4';
if (MODE !== '1-4' && MODE !== '5-7') throw new Error('--days must be 1-4 or 5-7');
const WIN_FROM = MODE === '1-4' ? W0 : SPLIT_AT;
const WIN_TO = MODE === '1-4' ? SPLIT_AT : W1;
const LAST_DAY = MODE === '1-4' ? '2026-12-22' : '2026-12-25'; // last creation day: create events and buyer files
const SUFFIX = MODE === '1-4' ? '' : '-days5-7';
const OUT_DIR = process.env.BUILD_OUT ?? (MODE === '1-4' ? '/mnt/c/Users/ayaan/hypedcoin-rule-search' : '/mnt/c/Users/ayaan/hypedcoin-rule-search/days5-7');
const OUT_PRIVATE = process.env.BUILD_OUT ?? '/mnt/c/Users/ayaan/hypedcoin-rule-search-private';
const MANIFEST_DIR = process.env.BUILD_OUT ?? HERE;
const AGES = [1, 2, 3, 5, 10, 15, 30, 60];
const OFFSET = 20_000; // row moment = creation + age + 20 s
const ACTIVITY_SOL = 1;
if (process.env.STUDY_KEEP_W !== '1') throw new Error('set STUDY_KEEP_W=1');

const fileDate = (f: string) => Date.parse(`${/(\d{4}-\d{2}-\d{2})\.ndjson$/.exec(f)![1]}T00:00:00Z`);
const files = (prefix: string, from: string, to: string) =>
  fs.readdirSync(DIR)
    .filter((f) => new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.ndjson$`).test(f))
    .filter((f) => fileDate(f) >= Date.parse(`${from}T00:00:00Z`) && fileDate(f) <= Date.parse(`${to}T00:00:00Z`))
    .map((f) => {
      if (fileDate(f) >= LOCKED_FROM) throw new Error(`refusing locked file ${f}`);
      return path.join(DIR, f);
    })
    .sort();

// ---------- coins: created 18 Dec 00:00 to 22 Dec 06:00 (18 Dec 00:00-06:00 only for smart-list learning) ----------
const day = (t: number) => Math.floor((t - start) / DAY) + 1;
const dFrom = day(Date.parse('2026-12-18T00:00:00Z'));
const dTo = day(WIN_TO - 1); // last creation day; loadPumpfun then reads one more day of files (24 h follow-up)
if (start + (dTo + 1) * DAY > LOCKED_FROM) throw new Error('would read locked files');
const loaded = await loadPumpfun(dFrom, dTo);
for (const [m, c] of loaded) if (c.created >= WIN_TO) loaded.delete(m); // nothing created after the window is kept
const allCoins = [...loaded.values()];
const inWindow = allCoins.filter((c) => c.created >= WIN_FROM && c.created < WIN_TO);
const has24 = (c: Coin) => c.rows.some((r) => r.cp === '24h');
const excl = {
  createdInWindow: inWindow.length,
  restartOrNo24h: inWindow.filter((c) => !c.complete).length,
  noCheckpoint24h: inWindow.filter((c) => !has24(c)).length,
  impossibleValues: inWindow.filter((c) => c.complete && hasImpossibleRow(c)).length,
  mayhem: inWindow.filter((c) => c.complete && !hasImpossibleRow(c) && c.mayhem).length,
};
const coins = inWindow.filter((c) => c.complete && !hasImpossibleRow(c) && !c.mayhem);
console.log('exclusions', excl, 'kept coins', coins.length);

// ---------- create events (17-22 Dec): creator, name, ticker, curve ----------
interface Cr { mint: string; t: number; creator: string; name: string; sym: string; curve: string }
const creates = new Map<string, Cr>(); // last create line per address, as the loader
for (const f of files('pumpfun', '2026-12-17', LAST_DAY))
  await readNdjson(f, (r: any) => {
    if (r.ev !== 'create') return;
    const t = Date.parse(r.t);
    if (t >= WIN_TO) return;
    creates.set(r.mint, { mint: r.mint, t, creator: r.creator ?? '', name: r.name ?? '', sym: r.symbol ?? '', curve: r.curve ?? '' });
  });
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const byCreator = new Map<string, Cr[]>();
for (const x of creates.values()) if (x.creator) (byCreator.get(x.creator) ?? (byCreator.set(x.creator, []), byCreator.get(x.creator)!)).push(x);
const relaunchPrior = (c: Coin): number | null => {
  const me = creates.get(c.mint);
  if (!me || !me.creator) return null;
  const n = norm(me.name);
  const s = norm(me.sym);
  return (byCreator.get(me.creator) ?? []).filter((x) => x.mint !== c.mint && x.t < c.created && x.t >= c.created - DAY && ((n && norm(x.name) === n) || (s && norm(x.sym) === s))).length;
};
const words: string[] = JSON.parse(fs.readFileSync(path.join(HERE, '../../../server/launch/untestedWarnings.json'), 'utf8')).impersonationWords;
const brand = (c: Coin): number | null => {
  const me = creates.get(c.mint);
  return me ? (impersonationHits(me.name, me.sym, words).length ? 1 : 0) : null;
};

// ---------- buyers (first buy per wallet in a coin's first hour; written once the curve passes 10%) ----------
const keep = new Set(allCoins.map((c) => c.mint));
const buys = new Map<string, [number, string][]>();
for (const f of files('buyers', '2026-12-18', LAST_DAY))
  await readNdjson(f, (r: any) => {
    if (keep.has(r.m)) (buys.get(r.m) ?? (buys.set(r.m, []), buys.get(r.m)!)).push([r.t, r.w]);
  });
for (const b of buys.values()) b.sort((a, z) => a[0] - z[0]);

// ---------- Telegram: first post of a coin by each of the 19 channels (counts only) ----------
const curveToMint = new Map<string, string>();
for (const x of creates.values()) if (x.curve && keep.has(x.mint)) curveToMint.set(x.curve, x.mint);
const tgCalls = new Map<string, number[]>();
const channels = fs.readFileSync(path.join(REPO, 'data/telegram/channels.txt'), 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
let tgChannels = 0;
for (const ch of channels) {
  const file = path.join(REPO, 'data/telegram/history-study3', `${ch}.ndjson`);
  if (!fs.existsSync(file)) continue;
  tgChannels++;
  const seen = new Set<string>();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const p = JSON.parse(line) as { t: number; addrs: { address: string }[] };
    if (p.t >= WIN_TO + 2 * HOUR) continue;
    for (const a of p.addrs ?? []) {
      if (!isPubkey(a.address)) continue;
      const mint = keep.has(a.address) ? a.address : curveToMint.get(a.address);
      if (!mint || seen.has(mint)) continue;
      seen.add(mint);
      (tgCalls.get(mint) ?? (tgCalls.set(mint, []), tgCalls.get(mint)!)).push(p.t);
    }
  }
}

// ---------- row moments ----------
function lastIdx(rows: Row[], t: number): number {
  let lo = 0, hi = rows.length - 1, best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].t <= t) (best = mid), (lo = mid + 1);
    else hi = mid - 1;
  }
  return best;
}
interface Moment { c: Coin; age: number; T: number }
const moments: Moment[] = [];
for (const c of coins) for (const age of AGES) moments.push({ c, age, T: c.created + age * MIN + OFFSET });
moments.sort((a, b) => a.T - b.T);

// ---------- rolling smart-wallet list: learned only from outcomes known by each moment ----------
interface Learn { K: number; early: string[]; dbl: boolean }
const learn: Learn[] = [];
for (const c of allCoins) {
  if (c.mayhem || hasImpossibleRow(c) || !has24(c)) continue;
  const t5 = c.created + 5 * MIN;
  const st = stateAt(c.rows, t5);
  if (!st) continue;
  const o = outcome(c, t5, st.mc);
  if (!o) continue;
  const cr = creates.get(c.mint)?.creator ?? '';
  const early = [...new Set((buys.get(c.mint) ?? []).filter(([t, w]) => t <= t5 && w !== cr).map(([, w]) => w))];
  if (early.length) learn.push({ K: t5 + DAY, early, dbl: o.max >= 2 });
}
learn.sort((a, b) => a.K - b.K);
const nEarly = new Map<string, number>();
const nDbl = new Map<string, number>();
const smart = new Set<string>();
let li = 0;
const smartAt = new Map<Moment, { n: number | null; size: number }>();
for (const mo of moments) {
  while (li < learn.length && learn[li].K <= mo.T) {
    const L = learn[li++];
    for (const w of L.early) {
      const e = (nEarly.get(w) ?? 0) + 1;
      const d = (nDbl.get(w) ?? 0) + (L.dbl ? 1 : 0);
      nEarly.set(w, e);
      nDbl.set(w, d);
      if (d >= 3 && d / e >= 0.5) smart.add(w);
      else smart.delete(w);
    }
  }
  const c = mo.c;
  const passed10 = c.rows.some((r) => r.t <= mo.T && r.bp >= 10);
  let n: number | null = null;
  if (smart.size && passed10) {
    const cr = creates.get(c.mint)?.creator ?? '';
    const ws = new Set((buys.get(c.mint) ?? []).filter(([t, w]) => t <= mo.T && w !== cr && smart.has(w)).map(([, w]) => w));
    n = ws.size;
  }
  smartAt.set(mo, { n, size: smart.size });
}

// ---------- build rows ----------
const COLS = ['id', 'day', 'hour_utc', 'age_min', 'mc_sol', 'sol_in_curve', 'chg_1m', 'chg_3m', 'chg_5m', 'chg_since_launch', 'drop_from_high', 'buyers_now', 'buyers_1m_ago', 'buyers_3m_ago', 'sol_bought', 'avg_buy_sol', 'top3_share', 'creator_buy_sol', 'creator_coins', 'bots', 'snipers', 'smart_buyers', 'smart_list_size', 'tg_channels', 'relaunch_prior_24h', 'brand_word', 'pfhype0', 'pfhype1', 'buy_delay_sec', 'win_1h', 'max_x_1h', 'min_x_1h', 'trade_x', 'net_low', 'net_high'];
const fmt = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toPrecision(4)));
};
const ids = new Map<Coin, string>();
const used = new Set<string>();
for (const c of coins) {
  let id: string;
  do id = randomBytes(4).toString('hex');
  while (used.has(id));
  used.add(id);
  ids.set(c, id);
}
const feats = new Map<Coin, number[]>();
const score1 = (c: Coin) => feats.get(c) ?? (feats.set(c, featureRows(c).map((x) => Math.max(0, ...TIERS.filter((t) => holds(t.rule, x)).map((t) => t.score)))), feats.get(c)!);
const cnt = { moments: moments.length, noSnapshot: 0, inactive: 0, kept: 0, winsInSkipped: 0, skippedWithResult: 0 };
const coinKept = new Map<Coin, number>();
const coinWinSkipped = new Set<Coin>();
const lines: { id: string; age: number; line: string }[] = [];
const wAt = (c: Coin, t: number): { w: any; partial: boolean } | 'before' | null => {
  if (t < c.created) return 'before';
  let r: Row | null = null;
  for (const x of c.rows) {
    if (x.t > t) break;
    if (x.w) r = x;
  }
  return r ? { w: r.w, partial: !!r.wi } : null;
};
const ubAt = (c: Coin, t: number): number | null => {
  const x = wAt(c, t);
  if (x === 'before') return 0;
  if (!x || x.partial) return null;
  return x.w.ub ?? null;
};
for (const mo of moments) {
  const { c, age, T } = mo;
  const i = lastIdx(c.rows, T);
  const skip = i < 0 ? 'noSnapshot' : Math.max(...c.rows.slice(0, i + 1).map((r) => r.rs)) - c.devBuySol < ACTIVITY_SOL ? 'inactive' : null;
  const tr = tradeAt(c, T);
  if (skip) {
    cnt[skip]++;
    if (tr) {
      cnt.skippedWithResult++;
      if (tr.win) (cnt.winsInSkipped++, coinWinSkipped.add(c));
    }
    continue;
  }
  cnt.kept++;
  coinKept.set(c, (coinKept.get(c) ?? 0) + 1);
  const st = c.rows[i];
  const L0 = launchMc(c);
  const mcAt = (t: number) => (t < c.created ? L0 : stateAt(c.rows, t)?.mc ?? L0);
  let high = L0;
  for (let j = 0; j <= i; j++) high = Math.max(high, c.rows[j].mc);
  const wx = wAt(c, T);
  const w = wx && wx !== 'before' && !wx.partial ? wx.w : null;
  let mx: number | null = null, mn: number | null = null;
  if (tr) {
    mx = 1;
    mn = 1;
    for (const r of c.rows) {
      if (r.t <= tr.entryT) continue;
      if (r.t > tr.entryT + HOUR) break;
      mx = Math.max(mx, r.mc / tr.e);
      mn = Math.min(mn, r.mc / tr.e);
    }
  }
  const sm = smartAt.get(mo)!;
  const vals: (number | null)[] = [
    Math.floor((c.created - W0) / DAY) + 1,
    new Date(T).getUTCHours(),
    age,
    st.mc,
    st.rs,
    st.mc / mcAt(T - MIN),
    st.mc / mcAt(T - 3 * MIN),
    st.mc / mcAt(T - 5 * MIN),
    st.mc / L0,
    high > 0 ? 1 - st.mc / high : null,
    w ? w.ub ?? null : null,
    ubAt(c, T - MIN),
    ubAt(c, T - 3 * MIN),
    w ? w.bSol ?? null : null,
    w && w.ub > 0 && w.bSol !== undefined ? w.bSol / w.ub : null,
    w ? w.top3 ?? null : null,
    c.devBuySol,
    c.creatorCoins,
    w ? w.bots ?? null : null,
    w ? w.snipe ?? null : null,
    sm.n,
    sm.size,
    (tgCalls.get(c.mint) ?? []).filter((x) => x <= T).length,
    relaunchPrior(c),
    brand(c),
    st.hype,
    score1(c)[i],
    tr ? Math.round((tr.entryT - T) / 1000) : null,
    tr ? (tr.win ? 1 : 0) : null,
    mx,
    mn,
    tr ? tr.mult : null,
    tr ? net(tr.mult, COSTS.low) : null,
    tr ? net(tr.mult, COSTS.high) : null,
  ];
  lines.push({ id: ids.get(c)!, age, line: [ids.get(c)!, ...vals.map(fmt)].join(',') });
}
lines.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.age - b.age));
const coinsAllSkipped = coins.filter((c) => !coinKept.has(c));
const summary = {
  ...excl,
  keptCoins: coins.length,
  rows: cnt,
  coinsWithNoRow: coinsAllSkipped.length,
  coinsWithNoRowThatWonAtSomeAge: coinsAllSkipped.filter((c) => coinWinSkipped.has(c)).length,
  coinsInFile: coinKept.size,
  rowsInFile: lines.length,
  winRowsInFile: lines.filter((l) => l.line.split(',')[COLS.indexOf('win_1h')] === '1').length,
  telegramChannels: tgChannels,
  smartListSizeAtLastRow: smart.size,
};
console.log(JSON.stringify(summary, null, 1));

// ---------- write ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(OUT_PRIVATE, { recursive: true });
const csv = [COLS.join(','), ...lines.map((l) => l.line)].join('\n') + '\n';
const gz = zlib.gzipSync(Buffer.from(csv), { level: 9 });
const parts: { file: string; bytes: number; sha256: string; rows: number }[] = [];
const LIMIT = 24 * 1024 * 1024;
if (gz.length <= LIMIT) {
  fs.writeFileSync(path.join(OUT_DIR, 'data.csv.gz'), gz);
  parts.push({ file: 'data.csv.gz', bytes: gz.length, sha256: createHash('sha256').update(gz).digest('hex'), rows: lines.length });
} else {
  const nParts = Math.ceil(gz.length / LIMIT) + 1;
  const per = Math.ceil(lines.length / nParts);
  for (let p = 0; p < nParts; p++) {
    let a = p * per, b = Math.min(lines.length, (p + 1) * per);
    while (b < lines.length && lines[b].id === lines[b - 1].id) b++; // keep each coin's rows in one part
    if (p > 0) while (a < lines.length && a > 0 && lines[a].id === lines[a - 1].id) a++;
    const chunk = lines.slice(a, b);
    if (!chunk.length) continue;
    const g = zlib.gzipSync(Buffer.from([COLS.join(','), ...chunk.map((l) => l.line)].join('\n') + '\n'), { level: 9 });
    const name = `data-part${p + 1}.csv.gz`;
    fs.writeFileSync(path.join(OUT_DIR, name), g);
    parts.push({ file: name, bytes: g.length, sha256: createHash('sha256').update(g).digest('hex'), rows: chunk.length });
  }
}
fs.writeFileSync(path.join(OUT_PRIVATE, `id-map${SUFFIX}.csv`), 'id,mint\n' + coins.filter((c) => coinKept.has(c)).map((c) => `${ids.get(c)},${c.mint}`).join('\n') + '\n');
fs.writeFileSync(path.join(MANIFEST_DIR, `manifest${SUFFIX}.json`), JSON.stringify({ at: new Date().toISOString(), parts, summary, csvBytes: Buffer.byteLength(csv) }, null, 1));
console.log(JSON.stringify(parts));
