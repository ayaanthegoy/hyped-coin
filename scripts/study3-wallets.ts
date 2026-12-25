/**
 * Study III secondary analysis: buyer-wallet rules, learned on window days 1-4 and measured once on days 5-7
 * (docs/study-protocol.md, Study III amendment 1). The procedure was fixed in docs/study3-analysis-details.md on
 * 26 Dec 2026, before any Study III data was examined.
 *   --mode learn  days 1-4 only: the smart-wallet list and one wallet-feature rule -> data/analysis/study3-wallets-learned.json
 *                 (refuses if it exists). Commit it before the test.
 *   --mode test   days 5-7 only, once: refuses unless the learned file is committed and unchanged
 *                 -> data/analysis/study3-wallets-test.{json,md}
 *
 *   STUDY_KEEP_W=1 RESEARCH_DIR=<dir> node --max-old-space-size=7000 --import tsx scripts/study3-wallets.ts \
 *     --mode learn|test --window 2026-12-18T06:00:00Z,2026-12-25T06:00:00Z
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { DIR, DAY, MIN, start, loadPumpfun, entryAfter, outcome, stateAt, wilson, type Coin } from './lib/study1Core.js';

if (process.env.STUDY_KEEP_W !== '1') throw new Error('set STUDY_KEEP_W=1 (the loader must keep the wallet summaries)');
const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const mode = arg('--mode');
const W = (arg('--window') ?? '').split(',').map((x) => Date.parse(x));
if (!['learn', 'test'].includes(mode ?? '') || W.length !== 2 || !W.every(Number.isFinite)) throw new Error('--mode learn|test --window <start>,<end>');
const LEARNED = 'data/analysis/study3-wallets-learned.json';
const span: [number, number] = mode === 'learn' ? [W[0], W[0] + 4 * DAY] : [W[0] + 4 * DAY, W[1]];
const dayOfStudy = (t: number) => Math.floor((t - start) / DAY) + 1;
const dateOf = (t: number) => new Date(t).toISOString().slice(0, 10);

// Fixed before any Study III data was examined (docs/study3-analysis-details.md).
const SMART_MIN_DOUBLED = 3;
const SMART_MIN_SHARE = 0.5;
const RULE_MIN_SIGNALS = 30;
const QUANTILES = [0.2, 0.4, 0.6, 0.8];
const FEATURES = ['ub', 'us', 'bSol', 'sSol', 'top3', 'snipe', 'snipeSol', 'devSold', 'bots', 'sellRatio', 'sellerShare', 'botShare'] as const;
type Feat = (typeof FEATURES)[number];
const feats = (w: Record<string, number>): Record<Feat, number> => ({
  ub: w.ub, us: w.us, bSol: w.bSol, sSol: w.sSol, top3: w.top3, snipe: w.snipe, snipeSol: w.snipeSol, devSold: w.devSold, bots: w.bots,
  sellRatio: w.bSol > 0 ? w.sSol / w.bSol : 0, sellerShare: w.ub > 0 ? w.us / w.ub : 0, botShare: w.ub > 0 ? w.bots / w.ub : 0,
});
const pct = (x: number) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : 'n/a');
const rate = (k: number, n: number) => ({ n, k, rate: n ? k / n : NaN, ci: wilson(k, n) });
const fmt = (r: { n: number; k: number; rate: number; ci: [number, number] }) => (r.n ? `${pct(r.rate)} (${r.k} of ${r.n}; ${pct(r.ci[0])}-${pct(r.ci[1])})` : 'n/a (0)');

async function lines(file: string, fn: (l: string) => void) {
  if (!existsSync(file)) return;
  for await (const l of createInterface({ input: createReadStream(file) })) if (l) fn(l);
}

async function main() {
  const coins = [...(await loadPumpfun(dayOfStudy(span[0]), dayOfStudy(span[1] - 1))).values()].filter((c) => c.complete && c.created >= span[0] && c.created < span[1]);
  const byMint = new Map(coins.map((c) => [c.mint, c]));
  const creator = new Map<string, string>();
  const buys = new Map<string, [number, string][]>(); // mint -> [time ms, wallet] (first buys, first hour, curve past 10%)
  for (let t = span[0] - (span[0] % DAY); t < span[1] + DAY; t += DAY) {
    await lines(join(DIR, `pumpfun-${dateOf(t)}.ndjson`), (l) => {
      if (!l.includes('"ev":"create"')) return;
      const m = /"mint":"(\w+)"/.exec(l)?.[1];
      if (m && byMint.has(m)) creator.set(m, /"creator":"(\w+)"/.exec(l)?.[1] ?? '');
    });
    await lines(join(DIR, `buyers-${dateOf(t)}.ndjson`), (l) => {
      const r = JSON.parse(l);
      if (!byMint.has(r.m)) return;
      (buys.get(r.m) ?? (buys.set(r.m, []), buys.get(r.m)!)).push([r.t, r.w]);
    });
  }
  // tier-95 signals (live score), as the pre-registered analysis
  const sigs = coins.flatMap((c) => {
    const i = c.rows.findIndex((r) => (r.hype1 ?? 0) >= 95);
    if (i < 0) return [];
    const e = entryAfter(c, c.rows[i].t);
    const o = e ? outcome(c, e.t, e.mc) : null;
    if (!o) return [];
    const row = c.rows[i];
    return [{ c, t: row.t, doubled: o.max >= 2, f: row.w && !row.wi ? feats(row.w) : null }];
  });
  const base5 = (c: Coin) => {
    const st = stateAt(c.rows, c.created + 5 * MIN);
    const o = st ? outcome(c, c.created + 5 * MIN, st.mc) : null;
    return st && o ? { bp: st.bp, doubled: o.max >= 2 } : null;
  };
  const hasSmart = (c: Coin, until: number, smart: Set<string>) => (buys.get(c.mint) ?? []).some(([t, w]) => t <= until && smart.has(w) && w !== creator.get(c.mint));

  if (mode === 'learn') {
    if (existsSync(LEARNED)) throw new Error(`${LEARNED} exists: the wallet rules are learned once.`);
    const bought = new Map<string, Set<string>>();
    const dbl = new Map<string, Set<string>>();
    for (const c of coins) {
      const b = base5(c);
      if (!b) continue;
      for (const [t, w] of buys.get(c.mint) ?? []) {
        if (t > c.created + 5 * MIN || w === creator.get(c.mint)) continue;
        (bought.get(w) ?? (bought.set(w, new Set()), bought.get(w)!)).add(c.mint);
        if (b.doubled) (dbl.get(w) ?? (dbl.set(w, new Set()), dbl.get(w)!)).add(c.mint);
      }
    }
    const smart = [...dbl.entries()].filter(([w, s]) => s.size >= SMART_MIN_DOUBLED && s.size / bought.get(w)!.size >= SMART_MIN_SHARE).map(([w]) => w).sort();
    const withF = sigs.filter((s) => s.f);
    const all = rate(withF.filter((s) => s.doubled).length, withF.length);
    const cands: any[] = [];
    for (const f of FEATURES) {
      const vals = withF.map((s) => s.f![f]).sort((a, b) => a - b);
      const cuts = [...new Set(QUANTILES.map((q) => vals[Math.floor(q * (vals.length - 1))]))].filter((x) => x !== undefined);
      for (const op of ['>=', '<='] as const)
        for (const cut of cuts) {
          const pass = withF.filter((s) => (op === '>=' ? s.f![f] >= cut : s.f![f] <= cut));
          const r = rate(pass.filter((s) => s.doubled).length, pass.length);
          cands.push({ feature: f, op, cut, ...r, eligible: pass.length >= RULE_MIN_SIGNALS && pass.length < withF.length });
        }
    }
    const pool = cands.filter((x) => x.eligible);
    pool.sort((a, b) => b.ci[0] - a.ci[0] || b.n - a.n);
    const rule = pool[0] ?? null;
    const out = {
      fixedAt: new Date().toISOString(), window: W.map((t) => new Date(t).toISOString()), learnedOn: span.map((t) => new Date(t).toISOString()),
      coins: coins.length, coinsWithBuyerRows: coins.filter((c) => buys.has(c.mint)).length,
      smart: { definition: `first buy at or before age 5 min in >= ${SMART_MIN_DOUBLED} days 1-4 coins that doubled from age 5 min within 24 h, and in at least ${SMART_MIN_SHARE * 100}% of the coins it bought that early (creator excluded)`, count: smart.length, sha256: createHash('sha256').update(smart.join('\n')).digest('hex'), wallets: smart },
      tier95: { signals: sigs.length, withWalletSummary: withF.length, doubled: all },
      featureRule: rule ? { feature: rule.feature, op: rule.op, cut: rule.cut, days1to4: { n: rule.n, k: rule.k, rate: rule.rate, ci: rule.ci } } : null,
      selection: `highest Wilson lower bound of the 2x rate among conditions passing >= ${RULE_MIN_SIGNALS} and not all signals; tie -> more signals`,
      candidates: cands,
    };
    writeFileSync(LEARNED, JSON.stringify(out, null, 1));
    console.log(JSON.stringify({ ...out, smart: { ...out.smart, wallets: `${smart.length} wallets` }, candidates: `${cands.length} (${pool.length} eligible)` }, null, 1));
    return;
  }

  // test: days 5-7, once
  execSync(`git ls-files --error-unmatch "${LEARNED}"`, { stdio: 'ignore' });
  execSync(`git diff --quiet HEAD -- "${LEARNED}"`);
  const L0 = JSON.parse(readFileSync(LEARNED, 'utf8'));
  const smart = new Set<string>(L0.smart.wallets);
  if (createHash('sha256').update([...smart].sort().join('\n')).digest('hex') !== L0.smart.sha256) throw new Error('smart list checksum mismatch');
  const withF = sigs.filter((s) => s.f);
  const r = L0.featureRule;
  const passF = r ? withF.filter((s) => (r.op === '>=' ? s.f![r.feature as Feat] >= r.cut : s.f![r.feature as Feat] <= r.cut)) : [];
  const failF = r ? withF.filter((s) => !passF.includes(s)) : [];
  const k = (xs: { doubled: boolean }[]) => xs.filter((x) => x.doubled).length;
  const sSm = sigs.filter((s) => hasSmart(s.c, s.t, smart));
  const sNo = sigs.filter((s) => !hasSmart(s.c, s.t, smart));
  const broad = coins.map((c) => ({ c, b: base5(c) })).filter((x) => x.b && x.b.bp >= 10);
  const bSm = broad.filter((x) => hasSmart(x.c, x.c.created + 5 * MIN, smart));
  const bNo = broad.filter((x) => !hasSmart(x.c, x.c.created + 5 * MIN, smart));
  const res = {
    at: new Date().toISOString(), testedOn: span.map((t) => new Date(t).toISOString()), learned: { smartWallets: smart.size, featureRule: r },
    featureRule: r ? { pass: rate(k(passF), passF.length), fail: rate(k(failF), failF.length), allWithSummary: rate(k(withF), withF.length) } : null,
    smartOnSignals: { withSmart: rate(k(sSm), sSm.length), without: rate(k(sNo), sNo.length), all: rate(k(sigs), sigs.length) },
    smartAt5min: { withSmart: rate(bSm.filter((x) => x.b!.doubled).length, bSm.length), without: rate(bNo.filter((x) => x.b!.doubled).length, bNo.length) },
  };
  writeFileSync('data/analysis/study3-wallets-test.json', JSON.stringify(res, null, 2));
  const sep = (a: { ci: [number, number]; n: number }, b: { ci: [number, number]; n: number }) => (a.n && b.n ? (a.ci[0] > b.ci[1] ? 'higher, intervals do not overlap' : a.ci[1] < b.ci[0] ? 'lower, intervals do not overlap' : 'intervals overlap') : 'n/a');
  const M = [
    '# Study III secondary: buyer-wallet rules (learned on days 1-4, measured once on days 5-7)',
    '',
    `Learned on days 1-4 and committed before this run: ${smart.size} smart wallets; feature rule ${r ? `\`${r.feature} ${r.op} ${+r.cut.toFixed(4)}\` (days 1-4: ${fmt(r.days1to4)})` : 'none (no eligible condition)'}.`,
    '',
    '| Days 5-7 | Doubled within 24 h | Compared with the other group |',
    '|---|---|---|',
    ...(res.featureRule ? [`| Tier-95 signals passing the feature rule | ${fmt(res.featureRule.pass)} | ${sep(res.featureRule.pass, res.featureRule.fail)} |`, `| Tier-95 signals failing it | ${fmt(res.featureRule.fail)} | |`, `| All tier-95 signals with a wallet summary | ${fmt(res.featureRule.allWithSummary)} | |`] : []),
    `| Tier-95 signals with a smart wallet's first buy before the signal | ${fmt(res.smartOnSignals.withSmart)} | ${sep(res.smartOnSignals.withSmart, res.smartOnSignals.without)} |`,
    `| Tier-95 signals without | ${fmt(res.smartOnSignals.without)} | |`,
    `| Coins past 10% of the curve at 5 min, smart wallet bought by 5 min (2x from age 5 min) | ${fmt(res.smartAt5min.withSmart)} | ${sep(res.smartAt5min.withSmart, res.smartAt5min.without)} |`,
    `| Same coins, no smart wallet by 5 min | ${fmt(res.smartAt5min.without)} | |`,
    '',
    'Secondary and not decisive (protocol). Brief trade-feed reconnects are logged in gaps.ndjson; buys made during them are missing from the wallet data.',
  ];
  writeFileSync('data/analysis/study3-wallets-test.md', M.join('\n') + '\n');
  console.log(M.join('\n'));
}
main();
