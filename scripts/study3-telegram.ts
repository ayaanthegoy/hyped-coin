/**
 * Study III secondary (descriptive): Telegram calls from the 19 approved channels linked to the Study III coins, with
 * the same method and tables 1-2 as Study I (scripts/link-social.ts; report Section 6.5), using the live pf-hype-1
 * score. Procedure fixed in docs/study3-analysis-details.md before any Study III data was examined.
 * Calls come from the read-only post-hoc pull (scripts/telegram-pull-window.ts --since <window start> --out <dir>).
 *   node --max-old-space-size=7000 --import tsx scripts/study3-telegram.ts --window <start>,<end> [--tg data/telegram/history-study3]
 * Output: data/analysis/study3-telegram.md (channels appear only as TG codes or groups).
 */
import fs from 'node:fs';
import { join } from 'node:path';
import { DIR, MIN, DAY, start, loadPumpfun, readNdjson, outcome, entryAfter, wilson, type Coin } from './lib/study1Core.js';
import { isPubkey } from '../server/telegram/extract.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const W = (arg('--window') ?? '').split(',').map((x) => Date.parse(x));
if (W.length !== 2 || !W.every(Number.isFinite)) throw new Error('--window <start>,<end> required');
const TG = arg('--tg') ?? 'data/telegram/history-study3';
const dayOfStudy = (t: number) => Math.floor((t - start) / DAY) + 1;
const channels = fs.readFileSync('data/telegram/channels.txt', 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
const report = JSON.parse(fs.readFileSync('data/telegram/channel-report.json', 'utf8')).channels as { channel: string; group: string }[];
const groupOf = new Map(report.map((r) => [r.channel.toLowerCase(), r.group.startsWith('feed') ? 'feed' : 'curated']));
const labels: Record<string, string> = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('data/telegram/tg-labels.json', 'utf8')) as Record<string, string>).filter(([k]) => /^TG\d+$/.test(k)));
const anon = new Map(Object.entries(labels).map(([code, name]) => [String(name).toLowerCase().replace(/^@/, ''), code]));

interface Social {
  mint: string;
  tg: { ch: string; t: number; group: string }[];
}

async function main() {
  const coins = [...(await loadPumpfun(dayOfStudy(W[0]), dayOfStudy(W[1] - 1))).values()].filter((c) => c.complete && c.created >= W[0] && c.created < W[1]);
  const winDay = (c: Coin) => Math.floor((c.created - W[0]) / DAY) + 1;
  const byMint = new Map(coins.map((c) => [c.mint, c]));
  const curveToMint = new Map<string, string>();
  for (const f of fs.readdirSync(DIR).filter((f) => /^pumpfun-.*\.ndjson$/.test(f) && f.slice(8, 18) >= new Date(W[0]).toISOString().slice(0, 10))) {
    await readNdjson(join(DIR, f), (r) => {
      if (r.ev === 'create' && r.curve && byMint.has(r.mint)) curveToMint.set(r.curve, r.mint);
    });
  }
  const social = new Map<string, Social>();
  const get = (m: string) => social.get(m) ?? (social.set(m, { mint: m, tg: [] }), social.get(m)!);
  let pulled = 0;
  for (const ch of channels) {
    const file = `${TG}/${ch}.ndjson`;
    if (!fs.existsSync(file)) continue;
    pulled++;
    const seen = new Set<string>();
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue;
      const p = JSON.parse(line) as { t: number; addrs: { address: string }[] };
      for (const a of p.addrs) {
        if (!isPubkey(a.address)) continue;
        const mint = byMint.has(a.address) ? a.address : curveToMint.get(a.address);
        if (!mint || seen.has(mint)) continue; // first post of the coin by this channel = the call
        seen.add(mint);
        get(mint).tg.push({ ch: anon.get(ch.toLowerCase()) ?? 'TG?', t: p.t, group: groupOf.get(ch.toLowerCase()) ?? 'curated' });
      }
    }
  }
  for (const s of social.values()) s.tg.sort((a, b) => a.t - b.t);
  // ---- analysis ----
  const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(1)}%` : 'n/a');
  const ci = (k: number, n: number) => {
    const [a, b] = wilson(k, n);
    return n ? `[${(100 * a).toFixed(1)}-${(100 * b).toFixed(1)}]` : '';
  };
  const fromEntry = (c: Coin, t: number) => {
    const e = entryAfter(c, t);
    return e ? outcome(c, e.t, e.mc) : null;
  };
  const L: string[] = ['# Study III secondary: Telegram calls linked to the Study III coins (descriptive, same tables as Study I)', ''];
  const tgCoins = coins.filter((c) => social.get(c.mint)?.tg.length);
  L.push(`Complete Study III coins: ${coins.length}. Channels pulled: ${pulled} of ${channels.length}. Called by at least one channel: ${tgCoins.length}. Deleted posts cannot be seen. X is not included: the X cohort stopped recording on 20 Dec.`, '');

  // 1. Bought 60 s after the first Telegram call, by group and timing.
  L.push('## 1. Buying 60 s after the first Telegram call', '', '| Group | Calls | Reached 2x in 24 h | 95% range |', '|---|---|---|---|');
  const rowsTg: [string, (c: Coin, s: Social) => boolean][] = [
    ['All first calls', () => true],
    ['First call by a curated channel', (_c, s) => s.tg[0].group === 'curated'],
    ['First call by a high-volume feed', (_c, s) => s.tg[0].group === 'feed'],
    ['Called within 10 min of launch', (c, s) => s.tg[0].t - c.created <= 10 * MIN],
    ['Called 10-60 min after launch', (c, s) => s.tg[0].t - c.created > 10 * MIN && s.tg[0].t - c.created <= 60 * MIN],
    ['Called over 1 h after launch', (c, s) => s.tg[0].t - c.created > 60 * MIN],
  ];
  // Entry time per row: the moment the condition is known (first call, or the Nth distinct channel's call).
  const nthCall = (s: Social, nCh: number, withinMs: number) => {
    const chs = new Set<string>();
    for (const x of s.tg) {
      if (x.t - s.tg[0].t > withinMs) return null;
      chs.add(x.ch);
      if (chs.size >= nCh) return x.t;
    }
    return null;
  };
  const rowsTimed: [string, (c: Coin, s: Social) => number | null][] = [
    ...rowsTg.map(([lab, f]) => [lab, (c: Coin, s: Social) => (f(c, s) ? s.tg[0].t : null)] as [string, (c: Coin, s: Social) => number | null]),
    ['2nd channel within 15 min of the first (bought at the 2nd call)', (_c, s) => nthCall(s, 2, 15 * MIN)],
    ['3rd channel within 15 min of the first (bought at the 3rd call)', (_c, s) => nthCall(s, 3, 15 * MIN)],
    ['2nd channel within 60 min of the first (bought at the 2nd call)', (_c, s) => nthCall(s, 2, 60 * MIN)],
  ];
  L.splice(L.length - 2, 2, '| Group | Calls | Reached 2x in 24 h | 95% range | Days 1-4 | Days 5-7 |', '|---|---|---|---|---|---|');
  for (const [lab, f] of rowsTimed) {
    const acc = { all: [0, 0], a: [0, 0], b: [0, 0] };
    for (const c of tgCoins) {
      const s = social.get(c.mint)!;
      const t = f(c, s);
      if (t === null || t > c.created + DAY) continue;
      const o = fromEntry(c, t);
      if (!o) continue;
      for (const key of ['all', winDay(c) <= 4 ? 'a' : 'b'] as const) {
        acc[key][0]++;
        if (o.hit[2]) acc[key][1]++;
      }
    }
    L.push(`| ${lab} | ${acc.all[0]} | ${pct(acc.all[1], acc.all[0])} | ${ci(acc.all[1], acc.all[0])} | ${pct(acc.a[1], acc.a[0])} (${acc.a[0]}) | ${pct(acc.b[1], acc.b[0])} (${acc.b[0]}) |`);
  }

  // 2. Does a Telegram call before the pf-hype-1 signal (live score) change the signal's odds?
  L.push('', '## 2. pf-hype-1 signals (live score) with and without a Telegram call before the signal', '', '| Tier | Telegram call before signal | Signals | Reached 2x | 95% range |', '|---|---|---|---|---|');
  for (const T of [95, 90, 80]) {
    const groups = new Map<string, { n: number; k: number }>();
    for (const c of coins) {
      const idx = c.rows.findIndex((r) => (r.hype1 ?? 0) >= T);
      if (idx < 0) continue;
      const t = c.rows[idx].t;
      const o = fromEntry(c, t);
      if (!o) continue;
      const key = social.get(c.mint)?.tg.some((x) => x.t <= t) ? 'yes' : 'no';
      for (const g of [key, 'all']) {
        const v = groups.get(g) ?? { n: 0, k: 0 };
        v.n++;
        if (o.hit[2]) v.k++;
        groups.set(g, v);
      }
    }
    for (const g of ['all', 'yes', 'no']) {
      const v = groups.get(g) ?? { n: 0, k: 0 };
      L.push(`| ${T}+ | ${g === 'all' ? 'all signals' : g} | ${v.n} | ${pct(v.k, v.n)} | ${ci(v.k, v.n)} |`);
    }
  }
  fs.mkdirSync('data/analysis', { recursive: true });
  fs.writeFileSync('data/analysis/study3-telegram.md', L.join('\n') + '\n');
  console.log(L.join('\n'));
}
main();
