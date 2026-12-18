/**
 * Phase 5: build Channel Trust Scores and check Call Risk on the Study II calls (exploratory).
 *   node --import tsx scripts/telegram-trust.ts
 * Validation without hindsight: trust and copy networks are learned on the first half of the period (by call time),
 * then call risk is scored on second-half calls and compared with what happened to them.
 * Output: data/telegram/trust.json (named, private) and data/analysis/telegram-trust.md (anonymised).
 */
import fs from 'node:fs';
import { channelTrust, callRisk, overlap, telegramHype, shrink, type ChannelRecord, type Priors } from '../server/telegram/trust.js';

const DIR = 'data/telegram';
type G = { channel: string; postId: number; t: number; token: string | null; status: string; hit2x?: boolean; collapsed24h?: boolean; preRun1h?: number | null; minutesToPeak?: number; maxMult24h?: number; mult1h?: number | null };
const graded: G[] = fs.readFileSync(`${DIR}/calls-graded.ndjson`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((g: G) => g.status === 'graded' && g.token);
const cands = JSON.parse(fs.readFileSync(`${DIR}/candidates.json`, 'utf8')).results as { username: string; subscribers: number | null; scam: boolean; fake: boolean; created: string }[];
const meta = new Map(cands.map((c) => [c.username.toLowerCase(), c]));
const labels: Record<string, string> = JSON.parse(fs.readFileSync(`${DIR}/channel-labels.json`, 'utf8'));
const code = new Map(Object.entries(labels).map(([k, v]) => [String(v).toLowerCase(), k]));
const anon = (ch: string) => code.get(ch.toLowerCase()) ?? '?';

// Post text and views from the 90-day history.
const posts = new Map<string, { text: string; views: number | null; t: number }>();
const viewsBy = new Map<string, number[]>();
for (const f of fs.readdirSync(`${DIR}/history`).filter((f) => f.endsWith('.ndjson'))) {
  const ch = f.replace('.ndjson', '');
  const end = Math.max(...fs.readFileSync(`${DIR}/history/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).t as number));
  for (const l of fs.readFileSync(`${DIR}/history/${f}`, 'utf8').split('\n')) {
    if (!l) continue;
    const p = JSON.parse(l);
    posts.set(`${ch}:${p.id}`, { text: p.text ?? '', views: p.views, t: p.t });
    if (p.views !== null && end - p.t > 2 * 86_400_000) (viewsBy.get(ch) ?? viewsBy.set(ch, []).get(ch)!).push(p.views); // views settle after ~2 days
  }
}
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const isSpikeDump = (g: G) => g.minutesToPeak !== undefined && g.minutesToPeak <= 5 && (g.maxMult24h ?? 0) >= 1.5 && g.mult1h !== null && g.mult1h !== undefined && g.mult1h < 0.5;

function records(calls: G[]) {
  const by = new Map<string, G[]>();
  for (const g of calls) (by.get(g.channel) ?? by.set(g.channel, []).get(g.channel)!).push(g);
  const rate = (a: G[], f: (g: G) => boolean) => ({ k: a.filter(f).length, n: a.length });
  const recs = new Map<string, ChannelRecord>();
  for (const [ch, a] of by) {
    const m = meta.get(ch.toLowerCase());
    const v = median(viewsBy.get(ch) ?? []);
    const known = a.filter((g) => g.preRun1h !== null && g.preRun1h !== undefined);
    recs.set(ch, {
      hit2x: rate(a, (g) => !!g.hit2x),
      collapse: rate(a, (g) => !!g.collapsed24h),
      late: { k: known.filter((g) => (g.preRun1h as number) >= 1).length, n: known.length },
      spikeDump: rate(a, isSpikeDump),
      viewsPerSub: v !== null && m?.subscribers ? v / m.subscribers : null,
      scamLabel: !!m?.scam,
      fakeLabel: !!m?.fake,
    });
  }
  const all = calls;
  const known = all.filter((g) => g.preRun1h !== null && g.preRun1h !== undefined);
  const priors: Priors = {
    hit2x: all.filter((g) => g.hit2x).length / all.length,
    collapse: all.filter((g) => g.collapsed24h).length / all.length,
    late: known.filter((g) => (g.preRun1h as number) >= 1).length / known.length,
    spikeDump: all.filter(isSpikeDump).length / all.length,
  };
  return { recs, priors, by };
}

// ---- 1. Trust from all calls (what the product would show today) ----
const full = records(graded);
const trust = new Map([...full.recs].map(([ch, r]) => [ch, channelTrust(r, full.priors)]));
fs.writeFileSync(`${DIR}/trust.json`, JSON.stringify({ at: new Date().toISOString(), priors: full.priors, channels: Object.fromEntries([...trust].map(([ch, t]) => [ch, { ...t, record: full.recs.get(ch) }])) }, null, 1));

// ---- 2. Validation: learn on the first half, test on the second ----
const times = graded.map((g) => g.t).sort((a, b) => a - b);
const split = times[Math.floor(times.length / 2)];
const first = graded.filter((g) => g.t < split);
const second = graded.filter((g) => g.t >= split);
const learn = records(first);
const trustA = new Map([...learn.recs].map(([ch, r]) => [ch, channelTrust(r, learn.priors).score]));
const tokensA = new Map<string, Set<string>>();
for (const g of first) (tokensA.get(g.channel) ?? tokensA.set(g.channel, new Set()).get(g.channel)!).add(g.token!);
const close = new Set<string>();
const chs = [...tokensA.keys()];
for (const a of chs) for (const b of chs) if (a < b && overlap(tokensA.get(a)!, tokensA.get(b)!) >= 0.3) close.add(`${a}|${b}`);
// All calls (graded or not) by token, for the copy check.
const allCalls = fs.readFileSync(`${DIR}/calls-graded.ndjson`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as G).filter((g) => g.token);
const byToken = new Map<string, G[]>();
for (const g of allCalls) (byToken.get(g.token!) ?? byToken.set(g.token!, []).get(g.token!)!).push(g);

const buckets = new Map<string, { n: number; d: number; c: number }>();
const signalCount = new Map<string, { n: number; d: number; c: number }>();
const add = (m: Map<string, { n: number; d: number; c: number }>, key: string, g: G) => {
  const v = m.get(key) ?? { n: 0, d: 0, c: 0 };
  v.n++;
  if (g.hit2x) v.d++;
  if (g.collapsed24h) v.c++;
  m.set(key, v);
};
for (const g of second) {
  const copied = (byToken.get(g.token!) ?? []).some((o) => o.channel !== g.channel && o.t < g.t && g.t - o.t <= 10 * 60_000 && close.has([o.channel, g.channel].sort().join('|')));
  const r = callRisk({ preRun1h: g.preRun1h ?? null, text: posts.get(`${g.channel}:${g.postId}`)?.text ?? '', copiedFromNetwork: copied, channelTrust: trustA.get(g.channel) ?? null });
  add(buckets, r.score >= 40 ? '40+ (several signals)' : r.score >= 20 ? '20-39' : '0-19 (few or none)', g);
  add(buckets, 'all second-half calls', g);
  for (const s of [...r.signals, ...r.info]) add(signalCount, s.replace(/[0-9]+%|\(trust [0-9]+ of 100\)/g, '').replace(/\s+/g, ' ').trim(), g);
  if (!r.signals.length) add(signalCount, 'No risk signal', g);
}
// Does first-half trust predict second-half doubling?
const chRows = [...trustA].map(([ch, t]) => {
  const b = second.filter((g) => g.channel === ch);
  return { ch, t, n: b.length, d: b.filter((g) => g.hit2x).length };
}).filter((x) => x.n >= 20).sort((a, b) => b.t - a.t);
const half = Math.ceil(chRows.length / 2);
const sumRate = (a: typeof chRows) => {
  const n = a.reduce((s, x) => s + x.n, 0);
  return { n, rate: a.reduce((s, x) => s + x.d, 0) / n };
};
const topT = sumRate(chRows.slice(0, half));
const botT = sumRate(chRows.slice(half));
const colRate = (a: typeof chRows) => {
  const calls = second.filter((g) => a.some((x) => x.ch === g.channel));
  return { n: calls.length, rate: calls.filter((g) => g.collapsed24h).length / calls.length, sd: calls.filter(isSpikeDump).length / calls.length };
};
const topC = colRate(chRows.slice(0, half));
const botC = colRate(chRows.slice(half));

// ---- report ----
const p = (x: number) => `${(100 * x).toFixed(1)}%`;
const L = ['# Telegram trust engine (tg-trust-2): Study II calls, exploratory', '', `Graded calls: ${graded.length} from ${full.recs.size} channels. Channels are anonymised (C = curated, F = high-volume feed).`, '', '## 1. Channel Trust Scores (all calls)', '', '| Channel | Trust | Graded calls | Doubled | Collapsed (90%+ loss) | Late calls | Spike-and-dump | Views per post / subscribers | Risk signals observed |', '|---|---|---|---|---|---|---|---|---|'];
for (const [ch, t] of [...trust].sort((a, b) => b[1].score - a[1].score)) {
  const r = full.recs.get(ch)!;
  const f = (x: { k: number; n: number }) => (x.n ? p(x.k / x.n) : 'n/a');
  L.push(`| ${anon(ch)} | ${t.score}${t.lowConfidence ? ' (low confidence)' : ''} | ${r.hit2x.n} | ${f(r.hit2x)} | ${f(r.collapse)} | ${f(r.late)} | ${f(r.spikeDump)} | ${r.viewsPerSub === null ? 'n/a' : p(r.viewsPerSub)} | ${t.signals.join('; ') || 'none'} |`);
}
L.push('', `All-channel averages used for adjustment: doubled ${p(full.priors.hit2x)}, collapsed ${p(full.priors.collapse)}, late ${p(full.priors.late)}, spike-and-dump ${p(full.priors.spikeDump)} (each channel's rate is pulled toward these by the weight of ${50} calls).`);
L.push('', '## 2. Check without hindsight', '', `Trust and copy networks learned on calls before ${new Date(split).toISOString().slice(0, 10)}; call risk scored on later calls.`, '', '| Call Risk at the call | Calls | Doubled | Collapsed |', '|---|---|---|---|');
for (const k of ['0-19 (few or none)', '20-39', '40+ (several signals)', 'all second-half calls']) {
  const v = buckets.get(k) ?? { n: 0, d: 0, c: 0 };
  L.push(`| ${k} | ${v.n} | ${v.n ? p(v.d / v.n) : 'n/a'} | ${v.n ? p(v.c / v.n) : 'n/a'} |`);
}
L.push('', '| Signal present | Calls | Doubled | Collapsed |', '|---|---|---|---|');
for (const [k, v] of [...signalCount].sort((a, b) => b[1].n - a[1].n)) L.push(`| ${k} | ${v.n} | ${p(v.d / v.n)} | ${p(v.c / v.n)} |`);
L.push('', `Channels ranked by first-half trust (20+ later calls each). Later calls of the top half: collapsed ${p(topC.rate)}, spike-and-dump ${p(topC.sd)}, doubled ${p(topT.rate)} (n = ${topC.n}). Bottom half: collapsed ${p(botC.rate)}, spike-and-dump ${p(botC.sd)}, doubled ${p(botT.rate)} (n = ${botC.n}).`);
L.push('', `Telegram hype examples: one average channel = ${telegramHype([{ channel: 'a', trust: 50 }])}; three average channels = ${telegramHype(['a', 'b', 'c'].map((c) => ({ channel: c, trust: 50 })))}; three trusted (80) channels = ${telegramHype(['a', 'b', 'c'].map((c) => ({ channel: c, trust: 80 })))}.`);
fs.writeFileSync('data/analysis/telegram-trust.md', L.join('\n') + '\n');
console.log(L.join('\n'));
void shrink;

// ---- 3. Channel file shipped with the server (live listener + dashboard) ----
const peers: Record<string, { id: string; accessHash: string }> = JSON.parse(fs.readFileSync(`${DIR}/peers.json`, 'utf8'));
const tokensAll = new Map<string, Set<string>>();
for (const g of allCalls) (tokensAll.get(g.channel) ?? tokensAll.set(g.channel, new Set()).get(g.channel)!).add(g.token!);
const chanList = fs.readFileSync(`${DIR}/channels.txt`, 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
const groupOf = new Map((JSON.parse(fs.readFileSync(`${DIR}/channel-report.json`, 'utf8')).channels as { channel: string; group: string }[]).map((r) => [r.channel.toLowerCase(), r.group.startsWith('feed') ? 'feed' : 'curated']));
const shipped = chanList.map((ch) => {
  const t = trust.get(ch);
  const peer = peers[ch.toLowerCase()];
  return {
    username: ch,
    label: anon(ch),
    id: peer?.id ?? null,
    accessHash: peer?.accessHash ?? null,
    group: groupOf.get(ch.toLowerCase()) ?? 'curated',
    trust: t ?? null,
    copyPeers: chanList.filter((o) => o !== ch && tokensAll.has(o) && tokensAll.has(ch) && overlap(tokensAll.get(ch)!, tokensAll.get(o)!) >= 0.3),
  };
});
fs.writeFileSync('server/telegram/channels.json', JSON.stringify({ version: 'tg-trust-2', builtAt: new Date().toISOString(), channels: shipped }, null, 1));
console.log(`wrote server/telegram/channels.json (${shipped.length} channels)`);
