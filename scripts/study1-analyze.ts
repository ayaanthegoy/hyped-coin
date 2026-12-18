/**
 * Study I analysis (docs/study-protocol.md). Reads the recorder's NDJSON files and reports, per the frozen
 * protocol: hype-score signals vs the base rate, single-input comparisons at matched signal counts, the
 * tradable rule, and rug/dead rates by Safety Score grade.
 *
 *   node --import tsx scripts/study1-analyze.ts --days 1-4      (tuning days: may be run any number of times)
 *   node --import tsx scripts/study1-analyze.ts --days 5-7      (held-out days: run once, at the end)
 *
 * Env: RESEARCH_DIR (default data/research-server). Output: data/analysis/study1-days<range>.{json,md}.
 */
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

const DIR = process.env.RESEARCH_DIR ?? 'data/research-server';
const OUT = 'data/analysis';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Pre-registered thresholds. STUDY1_THRESHOLDS (e.g. "80,90") gives an exploratory run written to separate *-explore files.
const EXPLORE = process.env.STUDY1_THRESHOLDS;
const THRESHOLDS = EXPLORE ? EXPLORE.split(',').map(Number) : [60, 70, 80];
const MULTS = [2, 5, 10];
const MIN_N = 100;
const COST = 0.02;
const INPUTS = ['inflow', 'activity', 'velocity', 'bonding', 'socials'] as const;

/**
 * Incidents that affected tracking of coins already being followed but are not in gaps.ndjson (which logs only
 * creation-feed interruptions). Documented in the report's daily log.
 */
const INCIDENTS: { from: string; to: string; what: string }[] = [
  { from: '2026-12-09T20:16:00Z', to: '2026-12-09T21:09:00Z', what: 'Day 1 snapshot slowdown (DexScreener outage blocked the loop)' },
  { from: '2026-12-15T16:03:00Z', to: '2026-12-15T22:16:00Z', what: 'Recorder stopped: server storage full (Amendment 6)' },
  { from: '2026-12-16T06:36:00Z', to: '2026-12-16T06:58:00Z', what: 'Day 8 snapshot slowdown (logged snapshot-lag, 21 min)' },
];
/** Periods where the activity input was unavailable (Day 3 stall). Used only to qualify activity-based results. */
const ACTIVITY_OUTAGES = [
  { from: '2026-12-11T14:00:00Z', to: '2026-12-12T00:40:00Z' }, // Day 3 queue stall (tuning period)
  { from: '2026-12-15T02:00:00Z', to: '2026-12-15T04:00:00Z' }, // Day 7 public-endpoint rate limiting (about half missing)
];
const activityHit = (created: number) => ACTIVITY_OUTAGES.some((o) => created < Date.parse(o.to) && created + HOUR > Date.parse(o.from));

// ---------- args ----------
const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const [dFrom, dTo] = (arg('--days') ?? '1-4').split('-').map(Number);
// Day 8 is the replacement held-out day recorded after the storage outage (Amendment 6).
if (!(dFrom >= 1 && dTo <= 8 && dFrom <= dTo)) throw new Error('--days must be within 1-8, e.g. 1-4 or 5-8');
const label = `days${dFrom}-${dTo}${EXPLORE ? '-explore' : ''}`;

// ---------- types ----------
interface Row {
  t: number;
  age: number;
  st: string;
  mc: number;
  rs: number;
  bp: number;
  liq: number | null;
  hype: number;
  hc: Record<string, number> | null;
  sf: number | null;
  sg: string | null;
  cp?: string;
  changed: boolean; // a non-checkpoint row (written because something changed)
}
interface Coin {
  mint: string;
  created: number;
  day: number;
  mayhem: boolean;
  createMc: number;
  launchMc: number | null;
  custom: boolean | null;
  rows: Row[];
  complete: boolean;
}

// ---------- load ----------
const start = Date.parse(JSON.parse(readFileSync(join(DIR, 'study-start.json'), 'utf8')).start);

let badLines = 0;
async function readNdjson(file: string, fn: (r: any) => void) {
  const rl = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  // A write cut off by the 15 Dec storage outage leaves a truncated line: skip and count it.
  for await (const line of rl) {
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { badLines++; continue; }
    fn(row);
  }
}

async function loadPumpfun(): Promise<Map<string, Coin>> {
  const coins = new Map<string, Coin>();
  const launches = new Map<string, { launchMc: number; custom: boolean }>();
  // Days needed: the requested creation days plus one more for their 24 h follow-up.
  const files = readdirSync(DIR)
    .filter((f) => /^pumpfun-\d{4}-\d{2}-\d{2}\.ndjson$/.test(f))
    .sort()
    .filter((f) => {
      const d = Date.parse(f.slice(8, 18) + 'T00:00:00Z');
      return d >= start + (dFrom - 1) * DAY && d < start + (dTo + 1) * DAY;
    });
  for (const f of files) {
    await readNdjson(join(DIR, f), (r) => {
      if (r.ev === 'create') {
        const created = Date.parse(r.t);
        const day = Math.floor((created - start) / DAY) + 1;
        if (day < dFrom || day > dTo) return;
        coins.set(r.mint, { mint: r.mint, created, day, mayhem: !!r.mayhem, createMc: r.mc, launchMc: null, custom: null, rows: [], complete: false });
        return;
      }
      if (r.ev === 'launch') {
        launches.set(r.mint, { launchMc: r.launchMc, custom: !!r.custom });
        return;
      }
      if (r.ev) return;
      const c = coins.get(r.mint);
      if (!c) return;
      c.rows.push({
        t: Date.parse(r.t),
        age: r.age,
        st: r.st,
        mc: r.mc,
        rs: r.rs ?? 0,
        bp: r.bp ?? 0,
        liq: r.liq ?? null,
        hype: r.hype ?? 0,
        hc: r.hc ?? null,
        sf: r.sf ?? null,
        sg: r.sg ?? null,
        ...(r.cp ? { cp: r.cp } : {}),
        changed: !r.cp,
      });
    });
  }
  const incidents = INCIDENTS.map((i) => [Date.parse(i.from), Date.parse(i.to)]);
  for (const c of coins.values()) {
    const l = launches.get(c.mint);
    if (l) {
      c.launchMc = l.launchMc;
      c.custom = l.custom;
    }
    c.rows.sort((a, b) => a.t - b.t);
    const has24 = c.rows.some((r) => r.cp === '24h');
    const hitsIncident = incidents.some(([a, b]) => c.created < b && c.created + DAY > a);
    c.complete = has24 && !hitsIncident;
  }
  return coins;
}

// ---------- helpers ----------
/** State at time t: the last row at or before t (rows are written on change, so this is the carried-forward value). */
function stateAt(rows: Row[], t: number): Row | null {
  let lo = 0;
  let hi = rows.length - 1;
  let best: Row | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].t <= t) {
      best = rows[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}

function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}

const median = (a: number[]) => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

interface Outcome {
  mint: string;
  m1h: number;
  m6h: number;
  m24h: number;
  max: number;
  hit: Record<number, boolean>;
  graduated: boolean;
  tradeRet: number;
  mayhem: boolean;
  custom: boolean | null;
  m0: number;
  activityIntact: boolean;
}

/**
 * Outcomes from an entry at time `entryT` with value `m0`, over the next 24 h (bounded by the end of tracking at
 * age 24 h, after which the last value is carried forward).
 */
function outcome(c: Coin, entryT: number, m0: number): Outcome | null {
  if (!(m0 > 0)) return null;
  const end = entryT + DAY;
  const win = c.rows.filter((r) => r.t > entryT && r.t <= end);
  const at = (dt: number) => (stateAt(c.rows, entryT + dt)?.mc ?? m0) / m0;
  let max = 1;
  let graduated = false;
  let exit: number | null = null;
  for (const r of win) {
    const m = r.mc / m0;
    if (m > max) max = m;
    if (r.st === 'amm' || r.bp >= 100) graduated = true;
    if (exit === null && (m >= 2 || m <= 0.5)) exit = m;
  }
  const last = at(DAY);
  const exitMult = exit ?? last;
  return {
    mint: c.mint,
    m1h: at(HOUR),
    m6h: at(6 * HOUR),
    m24h: last,
    max,
    hit: Object.fromEntries(MULTS.map((k) => [k, max >= k])),
    graduated,
    tradeRet: exitMult * (1 - COST) * (1 - COST) - 1,
    mayhem: c.mayhem,
    custom: c.custom,
    m0,
    activityIntact: !activityHit(c.created),
  };
}

/** Entry for a signal at time s: first row in (s+60 s, s+60 s+cadence], else the carried-forward value at s+60 s. */
function entryAfter(c: Coin, s: number): { t: number; mc: number } | null {
  const target = s + MIN;
  const age = (target - c.created) / 1000;
  const cadence = age < 3600 ? MIN : 5 * MIN;
  const next = c.rows.find((r) => r.t >= target && r.t <= target + cadence);
  if (next) return { t: next.t, mc: next.mc };
  const st = stateAt(c.rows, target);
  return st ? { t: target, mc: st.mc } : null;
}

interface Rate {
  hits: number;
  rate: number;
  ci: [number, number];
  lift: number | null;
  liftClaimed: boolean;
}
interface Summary {
  n: number;
  reportable: boolean;
  rates: Record<number, Rate>;
  graduatedRate: number;
  median: { m1h: number; m6h: number; m24h: number; max: number };
  trade: { mean: number; median: number; winRate: number };
}

function summarise(outs: Outcome[], base?: Summary): Summary {
  const n = outs.length;
  const rates = Object.fromEntries(
    MULTS.map((k) => {
      const hits = outs.filter((o) => o.hit[k]).length;
      const ci = wilson(hits, n);
      let lift: number | null = null;
      let liftClaimed = false;
      if (base && base.n > 0) {
        const b = base.rates[k];
        lift = b.rate > 0 ? hits / n / b.rate : null;
        liftClaimed = n >= MIN_N && ci[0] > b.ci[1];
      }
      return [k, { hits, rate: n ? hits / n : NaN, ci, lift, liftClaimed }];
    }),
  ) as Record<number, Rate>;
  const rets = outs.map((o) => o.tradeRet);
  return {
    n,
    reportable: n >= MIN_N,
    rates,
    graduatedRate: n ? outs.filter((o) => o.graduated).length / n : NaN,
    median: { m1h: median(outs.map((o) => o.m1h)), m6h: median(outs.map((o) => o.m6h)), m24h: median(outs.map((o) => o.m24h)), max: median(outs.map((o) => o.max)) },
    trade: { mean: mean(rets), median: median(rets), winRate: n ? rets.filter((r) => r > 0).length / n : NaN },
  };
}

/** Entry value of at least 1 SOL (about $57): a sensitivity split that drops micro-value custom curves (Amendment 5). */
const MIN_ENTRY_SOL = 1;

function bySplit(outs: Outcome[], base: Record<string, Summary> | null): Record<string, Summary> {
  const groups: Record<string, Outcome[]> = {
    all: outs,
    standard: outs.filter((o) => !o.mayhem),
    mayhem: outs.filter((o) => o.mayhem),
    standardStart: outs.filter((o) => o.custom === false),
    customStart: outs.filter((o) => o.custom === true),
    entryAtLeast1Sol: outs.filter((o) => o.m0 >= MIN_ENTRY_SOL),
    activityIntact: outs.filter((o) => o.activityIntact),
  };
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, summarise(v, base?.[k])]));
}

// ---------- analysis ----------
async function main() {
  const coins = await loadPumpfun();
  const all = [...coins.values()];
  const complete = all.filter((c) => c.complete);

  // Coverage per day.
  const coverage: Record<number, { created: number; complete: number; pct: number }> = {};
  for (let d = dFrom; d <= dTo; d++) {
    const cr = all.filter((c) => c.day === d).length;
    const co = complete.filter((c) => c.day === d).length;
    coverage[d] = { created: cr, complete: co, pct: cr ? co / cr : NaN };
  }

  // Base rate: every complete coin, entering at age 5 min.
  const baseOuts: Outcome[] = [];
  for (const c of complete) {
    const t = c.created + 5 * MIN;
    const st = stateAt(c.rows, t);
    if (!st) continue;
    const o = outcome(c, t, st.mc);
    if (o) baseOuts.push(o);
  }
  const base = bySplit(baseOuts, null);

  // Hype signals.
  const hype: Record<number, Record<string, Summary>> = {};
  const signalCounts: Record<number, number> = {};
  for (const T of THRESHOLDS) {
    const outs: Outcome[] = [];
    for (const c of complete) {
      const sig = c.rows.find((r) => r.hype >= T);
      if (!sig) continue;
      const e = entryAfter(c, sig.t);
      if (!e) continue;
      const o = outcome(c, e.t, e.mc);
      if (o) outs.push(o);
    }
    signalCounts[T] = outs.length;
    hype[T] = bySplit(outs, base);
  }

  // Single inputs at matched signal counts: threshold chosen so that the same number of coins fire.
  const inputs: Record<string, Record<number, any>> = {};
  for (const key of INPUTS) {
    inputs[key] = {};
    const peaks = complete
      .map((c) => ({ c, peak: Math.max(0, ...c.rows.map((r) => r.hc?.[key] ?? 0)) }))
      .filter((x) => x.peak > 0)
      .sort((a, b) => b.peak - a.peak);
    for (const T of THRESHOLDS) {
      const N = signalCounts[T];
      if (!N || peaks.length < N) {
        inputs[key][T] = { matchedN: N, note: 'not enough coins with a non-zero value to match the signal count' };
        continue;
      }
      const thr = peaks[N - 1].peak;
      const outs: Outcome[] = [];
      for (const { c } of peaks.slice(0, N)) {
        const sig = c.rows.find((r) => (r.hc?.[key] ?? 0) >= thr);
        if (!sig) continue;
        const e = entryAfter(c, sig.t);
        if (!e) continue;
        const o = outcome(c, e.t, e.mc);
        if (o) outs.push(o);
      }
      const s = summarise(outs, base.all);
      const h = hype[T].all.rates[2].ci;
      const i = s.rates[2].ci;
      const verdict = h[0] > i[1] ? 'score better' : i[0] > h[1] ? 'input better' : 'no significant difference';
      inputs[key][T] = { matchedN: N, threshold: thr, verdict2x: verdict, ...s };
    }
  }

  // Safety: grade at first scoring; rug or dead within 24 h of creation, counted only after the grade.
  const safety: Record<string, any> = {};
  const gradeOf = (c: Coin) => c.rows.find((r) => r.sg);
  const groups: Record<string, { n: number; rugLiq: number; rugDump: number; rugAny: number; dead: number }> = {};
  for (const c of complete) {
    const g = gradeOf(c);
    if (!g || !g.sg) continue;
    const grade = g.sg;
    groups[grade] ??= { n: 0, rugLiq: 0, rugDump: 0, rugAny: 0, dead: 0 };
    const G = groups[grade];
    G.n++;
    const after = c.rows.filter((r) => r.t >= g.t && r.t <= c.created + DAY);
    // (a) after graduation, DEX liquidity falls more than 90% from its peak.
    // The fall must last to the end of the window: on the tuning days 20 of 186 first falls recovered later,
    // which a removed pool cannot do (Amendment 5).
    const liqRows = after.filter((r) => r.st === 'amm' && r.liq != null) as (Row & { liq: number })[];
    let liqPeak = 0;
    let rugLiq = false;
    for (let i = 0; i < liqRows.length && !rugLiq; i++) {
      const l = liqRows[i].liq;
      if (l > liqPeak) liqPeak = l;
      else if (liqPeak > 0 && l < 0.1 * liqPeak && liqRows.slice(i + 1).every((r) => r.liq < 0.1 * liqPeak)) rugLiq = true;
    }
    // (c) on the curve, value falls more than 90% within 1 h of a peak (dev/holder dump, inferred).
    let rugDump = false;
    for (let i = 0; i < after.length && !rugDump; i++) {
      const p = after[i];
      if (p.st !== 'curve') continue;
      for (let j = i + 1; j < after.length && after[j].t - p.t <= HOUR; j++) {
        if (after[j].st === 'curve' && after[j].mc < 0.1 * p.mc) {
          rugDump = true;
          break;
        }
      }
    }
    // Dead: no changed row for 6 h, with value still below 2x launch.
    const launch = c.launchMc ?? c.createMc;
    let dead = false;
    const changed = c.rows.filter((r) => r.changed);
    for (let i = 0; i < changed.length; i++) {
      const nextT = i + 1 < changed.length ? changed[i + 1].t : c.created + DAY;
      if (nextT - changed[i].t >= 6 * HOUR && changed[i].mc < 2 * launch) {
        dead = true;
        break;
      }
    }
    if (rugLiq) G.rugLiq++;
    if (rugDump) G.rugDump++;
    if (rugLiq || rugDump) G.rugAny++;
    if (dead) G.dead++;
  }
  for (const [g, G] of Object.entries(groups)) {
    safety[g] = {
      ...G,
      reportable: G.n >= MIN_N,
      rugRate: G.rugAny / G.n,
      rugCi: wilson(G.rugAny, G.n),
      deadRate: G.dead / G.n,
      deadCi: wilson(G.dead, G.n),
    };
  }

  const activityAffected = complete.filter((c) => activityHit(c.created)).length;

  const result = {
    label,
    days: [dFrom, dTo],
    generatedAt: new Date().toISOString(),
    studyStart: new Date(start).toISOString(),
    protocol: 'docs/study-protocol.md (frozen 2026-11-17, Amendments 1-4)',
    coverage,
    coins: { created: all.length, complete: complete.length, excludedIncomplete: all.length - complete.length, activityAffected },
    base,
    hype,
    inputs,
    safety,
    notes: [
      'Hype score evaluated: pf-hype-0 (no tuned v1 was deployed).',
      'Coins are complete when tracked to their 24 h checkpoint and not overlapping a documented tracking incident; creation-feed interruptions (gaps.ndjson) affect discovery only and do not exclude tracked coins.',
      'Tracking ends at coin age 24 h; outcomes past that point carry the last value forward.',
      'Rug (b), a red contract finding, is not reported separately: the recorded fields hold the score and grade, not the individual findings.',
      'On the bonding curve the value cannot fall below the starting value, so rug (c) can only occur after at least a 10x rise.',
    ],
  };
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `study1-${label}.json`), JSON.stringify(result, null, 2));
  writeFileSync(join(OUT, `study1-${label}.md`), toMarkdown(result));
  console.log(toMarkdown(result));
  if (badLines) console.log(`Skipped ${badLines} truncated line(s) (storage outage).`);
}

const pct = (x: number) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : 'n/a');
const fx = (x: number) => (Number.isFinite(x) ? `${x.toFixed(2)}x` : 'n/a');

function toMarkdown(r: any): string {
  const L: string[] = [];
  L.push(`# Study I: ${r.label} (generated ${r.generatedAt})`, '');
  L.push(`Coins created: ${r.coins.created}; complete: ${r.coins.complete}; excluded: ${r.coins.excludedIncomplete}.`, '');
  L.push('| Day | Created | Complete | Coverage |', '|---|---|---|---|');
  for (const [d, c] of Object.entries<any>(r.coverage)) L.push(`| ${d} | ${c.created} | ${c.complete} | ${pct(c.pct)} |`);
  const row = (name: string, s: any) => {
    if (!s.reportable) return `| ${name} | ${s.n} | n too small | | | | |`;
    const cell = (k: number) => {
      const x = s.rates[k];
      const lift = x.lift == null ? '' : ` (lift ${x.lift.toFixed(2)}${x.liftClaimed ? ', significant' : ''})`;
      return `${pct(x.rate)} [${pct(x.ci[0])}-${pct(x.ci[1])}]${lift}`;
    };
    return `| ${name} | ${s.n} | ${cell(2)} | ${cell(5)} | ${cell(10)} | ${fx(s.median.max)} | ${pct(s.trade.mean)} / ${pct(s.trade.median)} / ${pct(s.trade.winRate)} |`;
  };
  const head = ['| Group | n | 2x | 5x | 10x | Median max | Trade mean / median / win |', '|---|---|---|---|---|---|---|'];
  for (const split of ['all', 'standard', 'mayhem', 'standardStart', 'customStart', 'entryAtLeast1Sol', 'activityIntact']) {
    L.push('', `## ${split}`, '', ...head);
    L.push(row('Base rate (age 5 min)', r.base[split]));
    for (const T of THRESHOLDS) L.push(row(`Hype >= ${T}`, r.hype[T][split]));
  }
  L.push('', '## Single inputs at matched signal counts (all coins)', '', ...head);
  for (const k of INPUTS) for (const T of THRESHOLDS) {
    const s = r.inputs[k][T];
    L.push(s.n === undefined ? `| ${k} (matched to ${T}) | ${s.matchedN ?? 0} | ${s.note} | | | | |` : row(`${k} (matched to ${T})`, s));
  }
  L.push('', '## Does the score beat each input on its own? (2x rate, matched signal counts)', '', '| Input | 60 | 70 | 80 |', '|---|---|---|---|');
  for (const k of INPUTS) L.push(`| ${k} | ${THRESHOLDS.map((T) => r.inputs[k][T].verdict2x ?? 'n/a').join(' | ')} |`);
  L.push('', '## Safety grade: rug and dead within 24 h, after the first grade', '', '| Grade | n | Rug (any) | Liquidity pull | Dump (inferred) | Dead |', '|---|---|---|---|---|---|');
  for (const [g, s] of Object.entries<any>(r.safety)) {
    L.push(s.reportable ? `| ${g} | ${s.n} | ${pct(s.rugRate)} [${pct(s.rugCi[0])}-${pct(s.rugCi[1])}] | ${s.rugLiq} | ${s.rugDump} | ${pct(s.deadRate)} |` : `| ${g} | ${s.n} | n too small | | | |`);
  }
  L.push('', '## Notes', '', ...r.notes.map((n: string) => `- ${n}`));
  return L.join('\n') + '\n';
}

void main();
