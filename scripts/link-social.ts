/**
 * Link Telegram calls and X sightings to the recorded pump.fun coins (Study I days 1-8). Exploratory.
 *   node --max-old-space-size=7000 --import tsx scripts/link-social.ts
 * Output:
 *   data/analysis/social-links.ndjson  one row per linked coin: Telegram calls (channel, time, group) and X sighting
 *   data/analysis/social-links.md      doubling rates with and without promotion, and the X cohort split by source
 */
import fs from 'node:fs';
import { join } from 'node:path';
import { DIR, MIN, DAY, loadPumpfun, readNdjson, stateAt, outcome, entryAfter, wilson, type Coin } from './lib/study1Core.js';
import { featureRows } from './lib/pfhype1Offline.js';
import { TIERS, holds } from '../server/research/pfHypeV1.js';
import { isPubkey } from '../server/telegram/extract.js';

const TG = 'data/telegram/history-dec';
const channels = fs.readFileSync('data/telegram/channels.txt', 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
const report = JSON.parse(fs.readFileSync('data/telegram/channel-report.json', 'utf8')).channels as { channel: string; group: string }[];
const groupOf = new Map(report.map((r) => [r.channel.toLowerCase(), r.group.startsWith('feed') ? 'feed' : 'curated']));
const labels: Record<string, string> = fs.existsSync('data/telegram/channel-labels.json') ? JSON.parse(fs.readFileSync('data/telegram/channel-labels.json', 'utf8')) : {};
const anon = new Map(Object.entries(labels).map(([code, name]) => [String(name).toLowerCase(), code]));

export interface Social {
  mint: string;
  tg: { ch: string; t: number; group: string }[];
  x: { first: number; hype: number; authors: number } | null;
}

async function main() {
  const coins = [...(await loadPumpfun(1, 8)).values()].filter((c) => c.complete);
  const byMint = new Map(coins.map((c) => [c.mint, c]));
  // Curve addresses (some calls post the bonding curve instead of the mint).
  const curveToMint = new Map<string, string>();
  for (const f of fs.readdirSync(DIR).filter((f) => /^pumpfun-.*\.ndjson$/.test(f))) {
    await readNdjson(join(DIR, f), (r) => {
      if (r.ev === 'create' && r.curve && byMint.has(r.mint)) curveToMint.set(r.curve, r.mint);
    });
  }

  const social = new Map<string, Social>();
  const get = (m: string) => social.get(m) ?? (social.set(m, { mint: m, tg: [], x: null }), social.get(m)!);
  for (const ch of channels) {
    const file = `${TG}/${ch}.ndjson`;
    if (!fs.existsSync(file)) continue;
    const seen = new Set<string>();
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue;
      const p = JSON.parse(line) as { t: number; addrs: { address: string }[] };
      for (const a of p.addrs) {
        if (!isPubkey(a.address)) continue;
        const mint = byMint.has(a.address) ? a.address : curveToMint.get(a.address);
        if (!mint || seen.has(mint)) continue; // first post of the coin by this channel = the call
        seen.add(mint);
        get(mint).tg.push({ ch: anon.get(ch.toLowerCase()) ?? ch, t: p.t, group: groupOf.get(ch.toLowerCase()) ?? 'curated' });
      }
    }
  }
  // X cohort: first row per token.
  const xFirst = new Map<string, { t: number; hype: number; authors: number }>();
  const xIds = new Set<string>();
  for (const f of fs.readdirSync(DIR).filter((f) => /^x-.*\.ndjson$/.test(f)).sort()) {
    await readNdjson(join(DIR, f), (r) => {
      if (!r.id) return;
      xIds.add(r.id);
      const mint = String(r.id).startsWith('solana:') ? String(r.id).slice(7) : null;
      if (mint && byMint.has(mint) && !xFirst.has(mint)) xFirst.set(mint, { t: Date.parse(r.t), hype: r.hype ?? 0, authors: r.authors ?? 0 });
    });
  }
  for (const [m, x] of xFirst) get(m).x = { first: x.t, hype: x.hype, authors: x.authors };
  for (const s of social.values()) s.tg.sort((a, b) => a.t - b.t);
  fs.writeFileSync('data/analysis/social-links.ndjson', [...social.values()].map((s) => JSON.stringify(s)).join('\n') + '\n');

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
  const L: string[] = ['# Telegram and X linked to pump.fun coins (Study I days 1-8, exploratory)', ''];
  const tgCoins = coins.filter((c) => social.get(c.mint)?.tg.length);
  const xCoins = coins.filter((c) => social.get(c.mint)?.x);
  L.push(`Complete pump.fun coins: ${coins.length}. Called by at least one of the 19 Telegram channels: ${tgCoins.length}. Seen in the X cohort: ${xCoins.length} (X was scanned hourly on free credit, so X timing is coarse).`, '');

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
  L.splice(L.length - 2, 2, '| Group | Calls | Reached 2x in 24 h | 95% range | Days 1-4 | Days 5-8 |', '|---|---|---|---|---|---|');
  for (const [lab, f] of rowsTimed) {
    const acc = { all: [0, 0], a: [0, 0], b: [0, 0] };
    for (const c of tgCoins) {
      const s = social.get(c.mint)!;
      const t = f(c, s);
      if (t === null || t > c.created + DAY) continue;
      const o = fromEntry(c, t);
      if (!o) continue;
      for (const key of ['all', c.day <= 4 ? 'a' : 'b'] as const) {
        acc[key][0]++;
        if (o.hit[2]) acc[key][1]++;
      }
    }
    L.push(`| ${lab} | ${acc.all[0]} | ${pct(acc.all[1], acc.all[0])} | ${ci(acc.all[1], acc.all[0])} | ${pct(acc.a[1], acc.a[0])} (${acc.a[0]}) | ${pct(acc.b[1], acc.b[0])} (${acc.b[0]}) |`);
  }

  // 2. Does a Telegram call / X sighting before the pf-hype-1 signal change the signal's odds?
  L.push('', '## 2. pf-hype-1 signals with and without promotion before the signal', '', '| Tier (highest reached) | Promotion before signal | Signals | Reached 2x | 95% range |', '|---|---|---|---|---|');
  for (const T of [95, 80, 60]) {
    const groups = new Map<string, { n: number; k: number }>();
    for (const c of coins) {
      const f = featureRows(c);
      const idx = f.findIndex((x) => TIERS.filter((t) => t.score >= T).some((t) => holds(t.rule, x)));
      if (idx < 0) continue;
      const t = c.rows[idx].t;
      const o = fromEntry(c, t);
      if (!o) continue;
      const s = social.get(c.mint);
      const tgBefore = !!s?.tg.some((x) => x.t <= t);
      const xBefore = !!s?.x && s.x.first <= t;
      const key = tgBefore && xBefore ? 'Telegram and X' : tgBefore ? 'Telegram only' : xBefore ? 'X only' : 'none';
      for (const g of [key, 'any']) {
        const v = groups.get(g) ?? { n: 0, k: 0 };
        v.n++;
        if (o.hit[2]) v.k++;
        groups.set(g, v);
      }
    }
    for (const g of ['any', 'none', 'Telegram only', 'X only', 'Telegram and X']) {
      const v = groups.get(g) ?? { n: 0, k: 0 };
      L.push(`| ${T}+ | ${g === 'any' ? 'all signals' : g} | ${v.n} | ${pct(v.k, v.n)} | ${ci(v.k, v.n)} |`);
    }
  }

  // 3. The separate X cohort, split by source.
  const xRows = new Map<string, { first: number; firstMc: number | null; max: number; hype: number; chain: string }>();
  for (const f of fs.readdirSync(DIR).filter((f) => /^x-.*\.ndjson$/.test(f)).sort()) {
    await readNdjson(join(DIR, f), (r) => {
      if (!r.id || !(r.mcUsd > 0)) return;
      const t = Date.parse(r.t);
      const v = xRows.get(r.id);
      if (!v) xRows.set(r.id, { first: t, firstMc: r.mcUsd, max: r.mcUsd, hype: r.hype ?? 0, chain: r.chain });
      else if (t - v.first <= DAY) {
        v.max = Math.max(v.max, r.mcUsd);
        v.hype = Math.max(v.hype, r.hype ?? 0);
      }
    });
  }
  L.push('', '## 3. X cohort (every coin X mentioned), by source', '', 'Bought at first sighting; 2x = market cap reached twice the first-sighting value within 24 h (prices every 1-5 min).', '', '| Source | Tokens | Reached 2x | 95% range | Of which X hype 60+ | Reached 2x |', '|---|---|---|---|---|---|');
  const src = (id: string, chain: string) => (chain !== 'solana' ? `${chain} (other chains)` : id.endsWith('pump') ? 'Solana pump.fun' : 'Solana other launchpads / DEX');
  const agg = new Map<string, { n: number; k: number; hn: number; hk: number }>();
  for (const [id, v] of xRows) {
    const g = src(id, v.chain);
    const a = agg.get(g) ?? { n: 0, k: 0, hn: 0, hk: 0 };
    a.n++;
    const hit = v.max >= 2 * (v.firstMc ?? Infinity);
    if (hit) a.k++;
    if (v.hype >= 60) {
      a.hn++;
      if (hit) a.hk++;
    }
    agg.set(g, a);
  }
  for (const [g, a] of [...agg].sort()) L.push(`| ${g} | ${a.n} | ${pct(a.k, a.n)} | ${ci(a.k, a.n)} | ${a.hn} | ${pct(a.hk, a.hn)} |`);
  L.push('', `X cohort tokens in total: ${xIds.size}.`);
  fs.writeFileSync('data/analysis/social-links.md', L.join('\n') + '\n');
  console.log(L.join('\n'));
  void stateAt;
}
main();
