/**
 * EXPLORATORY follow-up (not part of the pre-registered Study III analysis): can risk flags that were already
 * recorded AT SIGNAL TIME remove the big losers of the locked winner old-TP100-SL50?
 *
 *   RESEARCH_DIR=<abs data/research-server> node --max-old-space-size=1800 --import tsx \
 *     research/exploratory/rule-sets-2026-12/flags.ts --mode design   # days 1-4, writes flag-filter.json (refuses if it exists)
 *   ... flags.ts --mode unseen                                        # days 5-8, needs flag-filter.json committed + unchanged
 *
 * Local files only. No network.
 *
 * Flags, all taken from what the recorder had written at or before the signal row (no hindsight):
 *  - safety grade (pf-safety-1) on the signal row itself: 'red' | 'yellow' | 'green' | null (not checked yet)
 *  - serial creator: creatorCoins on the coin's create event >= 10 (untestedWarnings.json serialCreatorMin)
 *  - creator unknown: no creatorCoins on the create event (untested warning 'creator-unknown')
 *  - relaunch spam: same creator launched this name or ticker more than 2 times in the 24 h up to the signal
 *    (untestedWarnings.json relaunchMaxPer24h; same counting as RelaunchIndex, from recorded create events)
 *  - impersonation: name or ticker contains a word from untestedWarnings.json impersonationWords
 * Not recorded for Study I (wallet data starts 18 Dec): creator sold, bot buyers, top-3 share, sniper share,
 * sellers-per-buyer. Red flags (findRedFlags) apply to X-launch post text only, and the safety factors behind the
 * grade (its individual red flags) were not written to research rows: only score and grade.
 */
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Signal } from './extract.js';
import { COSTS, type CostName, bootMean, entryOld, equalStake, exitGrid, mean, median, netReturn } from './sim.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.RESEARCH_DIR!;
if (!DIR) throw new Error('RESEARCH_DIR required');
const mode = process.argv[process.argv.indexOf('--mode') + 1];
if (mode !== 'design' && mode !== 'unseen') throw new Error('--mode design|unseen');

const cfg = JSON.parse(readFileSync(path.join(HERE, '../../../server/launch/untestedWarnings.json'), 'utf8'));
const SERIAL_MIN: number = cfg.serialCreatorMin; // 10
const RELAUNCH_MAX: number = cfg.relaunchMaxPer24h; // 2
const WORDS: string[] = cfg.impersonationWords;
const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const imperson = (name: string | null, symbol: string | null) => {
  const hay = `${name ?? ''} ${symbol ?? ''}`.toLowerCase();
  return WORDS.some((w) => new RegExp(`(^|[^a-z0-9])${w}($|[^a-z0-9])`).test(hay));
};

const DAY = 86_400_000;
const dayDate = (d: number) => `2026-12-${String(8 + d).padStart(2, '0')}`; // study day 1 = 9 Dec
const [dFrom, dTo] = mode === 'design' ? [1, 4] : [5, 8];
const sigFile = path.join(HERE, mode === 'design' ? 'signals-days1-4.json' : 'signals-days5-8.json');
const signals: Signal[] = JSON.parse(readFileSync(sigFile, 'utf8')).signals.filter((s: Signal) => s.tier === 95);
const want = new Map(signals.map((s) => [s.mint, s]));

// ── 1. read create events (from the day before the first study day, for the 24 h relaunch window) and signal rows
interface Create { t: number; creator: string; name: string | null; symbol: string | null; creatorCoins: number | null }
const creates = new Map<string, Create>();
const byCreator = new Map<string, Create[]>();
const sg = new Map<string, string | null>();
for (let d = dFrom - 1; d <= dTo; d++) {
  const f = path.join(DIR, `pumpfun-${dayDate(d)}.ndjson`);
  if (!existsSync(f)) {
    console.error(`no file for ${dayDate(d)} (relaunch window before it is incomplete)`);
    continue;
  }
  for await (const line of createInterface({ input: createReadStream(f) })) {
    const isCreate = line.includes('"ev":"create"');
    const m = /"mint":"([^"]+)"/.exec(line)?.[1];
    if (!m || (!isCreate && !want.has(m))) continue;
    let r: any;
    try {
      r = JSON.parse(line);
    } catch {
      continue;
    }
    if (isCreate) {
      const c: Create = { t: Date.parse(r.t), creator: r.creator, name: r.name ?? null, symbol: r.symbol ?? null, creatorCoins: typeof r.creatorCoins === 'number' ? r.creatorCoins : null };
      if (!creates.has(m)) {
        creates.set(m, c);
        if (c.creator) (byCreator.get(c.creator) ?? byCreator.set(c.creator, []).get(c.creator)!).push(c);
      }
    } else if (!r.ev && Date.parse(r.t) === want.get(m)!.t) sg.set(m, r.sg ?? null);
  }
  console.error(`read ${dayDate(d)}`);
}

export interface Flags {
  grade: string | null;
  serial: boolean | null;
  creatorUnknown: boolean | null;
  relaunch: boolean | null;
  impersonation: boolean | null;
}
const flags = new Map<string, Flags>();
for (const s of signals) {
  const c = creates.get(s.mint);
  let relaunch: boolean | null = null;
  if (c?.creator) {
    const keys = [norm(c.name), norm(c.symbol)].filter(Boolean);
    const recent = (byCreator.get(c.creator) ?? []).filter((x) => x.t <= s.t && x.t > s.t - DAY);
    const n = Math.max(0, ...keys.map((k) => recent.filter((x) => norm(x.name) === k || norm(x.symbol) === k).length));
    relaunch = n > RELAUNCH_MAX;
  }
  flags.set(s.mint, {
    grade: sg.has(s.mint) ? sg.get(s.mint)! : null,
    serial: c ? (c.creatorCoins === null ? false : c.creatorCoins >= SERIAL_MIN) : null,
    creatorUnknown: c ? c.creatorCoins === null : null,
    relaunch,
    impersonation: c ? imperson(c.name, c.symbol) : null,
  });
}

// ── 2. availability
const n = signals.length;
const avail = {
  signals: n,
  signalRowFound: signals.filter((s) => sg.has(s.mint)).length,
  createEventFound: signals.filter((s) => creates.has(s.mint)).length,
  grade: { red: 0, yellow: 0, green: 0, 'not checked yet': 0 } as Record<string, number>,
  serial: 0,
  creatorUnknown: 0,
  relaunch: 0,
  impersonation: 0,
};
for (const s of signals) {
  const f = flags.get(s.mint)!;
  avail.grade[f.grade ?? 'not checked yet']++;
  if (f.serial) avail.serial++;
  if (f.creatorUnknown) avail.creatorUnknown++;
  if (f.relaunch) avail.relaunch++;
  if (f.impersonation) avail.impersonation++;
}

// ── 3. the locked winner's trades
const WIN = JSON.parse(readFileSync(path.join(HERE, 'winner.json'), 'utf8')).model;
if (WIN !== 'old-TP100-SL50') throw new Error(`unexpected locked winner ${WIN}`);
interface Trade { s: Signal; t: number; gross: number; hitTP: boolean; net: Record<CostName, number> }
const trades: Trade[] = [];
for (const s of signals) {
  const e = entryOld(s);
  if (typeof e === 'string') continue;
  const fills = exitGrid(s, e, 2, 0.5);
  trades.push({ s, t: e.t, gross: netReturn(fills, 0), hitTP: fills[0].why === 'take-profit', net: { low: netReturn(fills, COSTS.low), high: netReturn(fills, COSTS.high) } });
}
// "Worst trade": returns -75% or less. Measured at high cost (the selection cost); gross counts are reported too.
const worst = (x: Trade) => x.net.high <= -0.75;

// candidate filters: skip the signal when the flag is set
// `known` says whether the flag was available at signal time for this signal. A flag known for under half the
// signals is dropped from selection (shown, never chosen). The safety grade is checked from 5 min of coin age, so
// most pf-hype-1 signals come before it exists.
const CANDIDATES: { name: string; skip: (f: Flags) => boolean; known: (f: Flags) => boolean }[] = [
  { name: 'skip red grade', skip: (f) => f.grade === 'red', known: (f) => f.grade !== null },
  { name: 'skip red + yellow grade', skip: (f) => f.grade === 'red' || f.grade === 'yellow', known: (f) => f.grade !== null },
  { name: 'skip serial creator (10+ coins)', skip: (f) => f.serial === true, known: (f) => f.serial !== null },
  { name: 'skip creator unknown', skip: (f) => f.creatorUnknown === true, known: (f) => f.creatorUnknown !== null },
  { name: 'skip relaunch spam (>2 in 24 h)', skip: (f) => f.relaunch === true, known: (f) => f.relaunch !== null },
  { name: 'skip impersonation name', skip: (f) => f.impersonation === true, known: (f) => f.impersonation !== null },
];
const knownShare = new Map(CANDIDATES.map((c) => [c.name, signals.filter((s) => c.known(flags.get(s.mint)!)).length / signals.length]));
const DROPPED = new Set(CANDIDATES.filter((c) => knownShare.get(c.name)! < 0.5).map((c) => c.name));

function stats(ts: Trade[], cost: CostName) {
  const rs = ts.map((x) => x.net[cost]);
  const sorted = [...rs].sort((a, b) => a - b);
  return {
    trades: rs.length,
    winRate: rs.length ? rs.filter((x) => x > 0).length / rs.length : NaN,
    median: median(rs),
    mean: mean(rs),
    worst10: rs.length ? mean(sorted.slice(0, Math.max(1, Math.ceil(rs.length * 0.1)))) : NaN,
    ci: bootMean(rs, 7),
    ...equalStake(ts.map((x) => ({ t: x.t, r: x.net[cost] }))),
  };
}
function evalFilter(name: string, skip: ((f: Flags) => boolean) | null) {
  const kept = skip ? trades.filter((x) => !skip(flags.get(x.s.mint)!)) : trades;
  const removed = skip ? trades.filter((x) => skip(flags.get(x.s.mint)!)) : [];
  return {
    filter: name,
    removedTrades: removed.length,
    removedWinners: removed.filter((x) => x.hitTP).length,
    removedWorst: removed.filter(worst).length,
    totalWinners: trades.filter((x) => x.hitTP).length,
    totalWorst: trades.filter(worst).length,
    low: stats(kept, 'low'),
    high: stats(kept, 'high'),
  };
}
const rows = [evalFilter('unfiltered (locked winner)', null), ...CANDIDATES.map((c) => evalFilter(c.name, c.skip))];

// flag rates: worst trades vs winners (step 2)
const rate = (ts: Trade[], p: (f: Flags) => boolean) => `${ts.filter((x) => p(flags.get(x.s.mint)!)).length}/${ts.length}`;
const groups = { worst: trades.filter(worst), winners: trades.filter((x) => x.hitTP), other: trades.filter((x) => !worst(x) && !x.hitTP) };
const flagCompare = CANDIDATES.map((c) => ({ flag: c.name.replace(/^skip /, ''), worst: rate(groups.worst, c.skip), winners: rate(groups.winners, c.skip), other: rate(groups.other, c.skip) }));
flagCompare.push({ flag: 'grade not checked yet', worst: rate(groups.worst, (f) => f.grade === null), winners: rate(groups.winners, (f) => f.grade === null), other: rate(groups.other, (f) => f.grade === null) });

// ── 4. selection (design) or locked test (unseen)
const LOCK = path.join(HERE, 'flag-filter.json');
let chosen: string | null = null;
let selection: unknown = null;
if (mode === 'design') {
  if (existsSync(LOCK)) throw new Error('flag-filter.json already exists: the choice is locked');
  const base = rows[0].high.mean;
  const eligible = rows.slice(1).filter((r) => !DROPPED.has(r.filter) && r.high.trades >= 30 && r.high.mean > base);
  eligible.sort((a, b) => b.high.mean - a.high.mean || b.high.worstDrawdownStakes - a.high.worstDrawdownStakes);
  chosen = eligible[0]?.filter ?? null;
  selection = {
    rule: 'Single available flag whose skip gives the highest average trade at high cost (5% each way), tier 95, locked winner old-TP100-SL50, days 1-4, with at least 30 trades; must beat the unfiltered average; tie -> smaller worst drawdown.',
    dropped: [...DROPPED].map((f) => ({ filter: f, knownShare: knownShare.get(f) })),
    unfilteredMeanHigh: base,
    chosen,
    chosenMeanHigh: eligible[0]?.high.mean ?? null,
    improving: eligible.map((r) => ({ filter: r.filter, meanHigh: r.high.mean, trades: r.high.trades })),
  };
  writeFileSync(LOCK, JSON.stringify({ lockedAt: new Date().toISOString(), ...(selection as object) }, null, 2));
} else {
  const rel = path.relative(process.cwd(), LOCK);
  execSync(`git ls-files --error-unmatch ${rel}`, { stdio: 'ignore' });
  execSync(`git diff --quiet HEAD -- ${rel}`);
  chosen = JSON.parse(readFileSync(LOCK, 'utf8')).chosen;
}

const label = mode === 'design' ? 'days1-4' : 'days5-8';
writeFileSync(path.join(HERE, `flags-${label}.json`), JSON.stringify({ mode, label, availability: avail, flagCompare, chosen, selection, rows, perSignal: signals.map((s) => ({ mint: s.mint, t: s.t, ...flags.get(s.mint)! })) }, null, 2));

const p = (x: number) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%` : '–');
const L: string[] = [`# EXPLORATORY flag filter on the locked winner old-TP100-SL50: ${label} (tier 95)`, ''];
L.push(`Chosen filter (locked on days 1–4): **${chosen ?? 'none: no flag improved the average'}**`, '');
L.push('## Flags available at signal time', '', `Signals ${avail.signals}; signal row found ${avail.signalRowFound}; create event found ${avail.createEventFound}.`, '');
L.push(`- Safety grade: red ${avail.grade.red}, yellow ${avail.grade.yellow}, green ${avail.grade.green}, not checked yet ${avail.grade['not checked yet']}`);
L.push(`- Serial creator (10+): ${avail.serial}; creator unknown: ${avail.creatorUnknown}; relaunch spam: ${avail.relaunch}; impersonation: ${avail.impersonation}`, '');
L.push('## Flag rates: worst trades (≤ −75% at high cost) vs winners (hit +100%)', '', '| Flag | Worst | Winners | Other |', '|---|---|---|---|');
for (const r of flagCompare) L.push(`| ${r.flag} | ${r.worst} | ${r.winners} | ${r.other} |`);
for (const cost of ['high', 'low'] as const) {
  L.push('', `## Results at ${cost} cost (${cost === 'high' ? '5%' : '1.25%'} each way)`, '');
  L.push('| Filter | Trades | Win rate | Median | Average | Average 95% range | Worst 10% | Total (stakes) | Worst drawdown (stakes) | Winners removed | Worst removed |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const s = r[cost];
    const tag = r.filter === chosen ? ' **(chosen)**' : DROPPED.has(r.filter) ? ` (dropped: known for ${Math.round(knownShare.get(r.filter)! * 100)}% of signals)` : '';
    L.push(`| ${r.filter}${tag} | ${s.trades} | ${p(s.winRate)} | ${p(s.median)} | ${p(s.mean)} | ${p(s.ci[0])} to ${p(s.ci[1])} | ${p(s.worst10)} | ${s.totalStakes.toFixed(2)} | ${s.worstDrawdownStakes.toFixed(2)} | ${r.removedWinners}/${r.totalWinners} | ${r.removedWorst}/${r.totalWorst} |`);
  }
}
writeFileSync(path.join(HERE, `flags-${label}.md`), L.join('\n') + '\n');
console.log(L.join('\n'));
