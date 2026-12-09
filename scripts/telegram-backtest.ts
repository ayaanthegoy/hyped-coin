/**
 * Study II: 90-day Telegram retrospective (read-only). Resumable: rerun to continue.
 *   npm run telegram:backtest              → pull history, find calls, grade them, write the channel report
 *   npm run telegram:backtest -- --report  → only rebuild the report from what is already graded
 * Channels: data/telegram/channels.txt (approved list, one username per line).
 * Rules: docs/study-protocol.md, "Study II protocol".
 */
import 'dotenv/config';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { Api } from 'telegram';
import bigInt from 'big-integer';
import { connectReader, polite, postParts } from '../server/telegram/client.js';
import { addressesInPost, isPubkey } from '../server/telegram/extract.js';
import { gradeCall, type CallGrade } from '../server/telegram/grade.js';
import { candlesFor, classify, tokenOf } from '../server/telegram/prices.js';
import { wilson } from '../server/research/outcomes.js';

const DIR = 'data/telegram';
const HIST = `${DIR}/history`;
const GRADED = `${DIR}/calls-graded.ndjson`;
const SAMPLE = `${DIR}/feed-sample.json`;
const DAYS = 90;
const FEED_RATE = 50; // calls/day at or above this → high-volume feed, graded on a random sample
const FEED_SAMPLE = 300;
const HOUR = 3_600_000;
const log = (s: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);
const readNd = <T>(f: string): T[] => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T) : []);

interface Post { id: number; t: number; views: number | null; fwds: number | null; edited: number | null; text: string; addrs: { address: string; via: string }[] }
interface Graded extends CallGrade { key: string; channel: string; postId: number; t: number; address: string; kind: string; token: string | null; pools?: string[]; reason?: string }

const reportOnly = process.argv.includes('--report');
const channels = fs.readFileSync(`${DIR}/channels.txt`, 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
fs.mkdirSync(HIST, { recursive: true });

// ── 1. History (90 days per channel; skipped when already pulled) ──
if (!reportOnly) {
  const peersFile = `${DIR}/peers.json`;
  const peers: Record<string, { id: string; accessHash: string }> = fs.existsSync(peersFile) ? JSON.parse(fs.readFileSync(peersFile, 'utf8')) : {};
  const client = await connectReader();
  for (const ch of channels) {
    const file = `${HIST}/${ch}.ndjson`;
    if (fs.existsSync(`${file}.done`)) continue;
    const since = Date.now() / 1000 - DAYS * 86400;
    const out: string[] = [];
    let n = 0;
    try {
      // Use ids saved by telegram:peers (contacts.Search); fall back to a username lookup only if missing.
      const peer = peers[ch.toLowerCase()];
      const entity = peer
        ? new Api.InputPeerChannel({ channelId: bigInt(peer.id), accessHash: bigInt(peer.accessHash) })
        : await polite(() => client.getEntity(ch), (s) => log(`FloodWait ${s}s`));
      for await (const m of client.iterMessages(entity, { waitTime: 1 })) {
        if (!(m instanceof Api.Message)) continue;
        if (m.date < since) break;
        const parts = postParts(m);
        const addrs = addressesInPost(parts);
        const post: Post = { id: m.id, t: m.date * 1000, views: m.views ?? null, fwds: m.forwards ?? null, edited: m.editDate ? m.editDate * 1000 : null, text: parts.text.slice(0, 1500), addrs };
        out.push(JSON.stringify(post));
        n++;
      }
      fs.writeFileSync(file, `${out.reverse().join('\n')}\n`);
      fs.writeFileSync(`${file}.done`, new Date().toISOString());
      log(`@${ch}: ${n} posts in ${DAYS} days`);
    } catch (err) {
      log(`@${ch}: history failed (${(err as Error).message}); will retry next run`);
      if (/wait of \d+ seconds/.test((err as Error).message)) { log('long FloodWait: stopping history pull for this run'); break; }
    }
  }
  await client.disconnect();
}

// ── 2. Calls: first post of each address per channel ──
const calls: { channel: string; postId: number; t: number; address: string }[] = [];
const repeats = new Map<string, number>();
for (const ch of channels) {
  const seen = new Set<string>();
  for (const p of readNd<Post>(`${HIST}/${ch}.ndjson`)) {
    for (const a of p.addrs) {
      if (!isPubkey(a.address)) continue; // address-shaped text that is not a valid public key
      if (seen.has(a.address)) {
        repeats.set(ch, (repeats.get(ch) ?? 0) + 1);
        continue;
      }
      seen.add(a.address);
      calls.push({ channel: ch, postId: p.id, t: p.t, address: a.address });
    }
  }
}
log(`${calls.length} calls across ${channels.length} channels`);

// ── 2b. High-volume feeds: fixed random sample (drawn once, saved, reused on every rerun) ──
const sample: Record<string, string[]> = fs.existsSync(SAMPLE) ? JSON.parse(fs.readFileSync(SAMPLE, 'utf8')) : {};
const isFeed = new Map<string, boolean>();
for (const ch of channels) {
  const mine = calls.filter((c) => c.channel === ch);
  if (!mine.length) continue;
  const spanDays = Math.max(1, (Date.now() - mine[0].t) / 86_400_000);
  const feed = !!sample[ch] || mine.length / Math.min(DAYS, spanDays) >= FEED_RATE;
  isFeed.set(ch, feed);
  if (feed && !sample[ch] && !reportOnly) {
    const eligible = mine.filter((c) => c.t + 25 * HOUR < Date.now());
    const h = (c: (typeof mine)[number]) => createHash('sha256').update(`study2:${ch}:${c.postId}:${c.address}`).digest('hex');
    sample[ch] = eligible.sort((a, b) => (h(a) < h(b) ? -1 : 1)).slice(0, FEED_SAMPLE).map((c) => `${c.channel}:${c.postId}:${c.address}`);
    fs.writeFileSync(SAMPLE, JSON.stringify(sample, null, 1));
    log(`@${ch}: high-volume feed (${mine.length} calls), sampled ${sample[ch].length}`);
  }
}
const inScope = (c: { channel: string; postId: number; address: string }) =>
  !isFeed.get(c.channel) || (sample[c.channel] ?? []).includes(`${c.channel}:${c.postId}:${c.address}`);

// ── 3. Resolve + grade (resumable) ──
if (!reportOnly) {
  const done = new Set(readNd<Graded>(GRADED).map((g) => g.key));
  const todo = calls.filter((c) => inScope(c) && !done.has(`${c.channel}:${c.postId}:${c.address}`) && c.t + 25 * HOUR < Date.now());
  // Round-robin across channels so every channel accumulates graded calls from the start.
  const byCh = new Map<string, typeof todo>();
  for (const c of todo) { if (!byCh.has(c.channel)) byCh.set(c.channel, []); byCh.get(c.channel)!.push(c); }
  todo.length = 0;
  for (let k = 0; [...byCh.values()].some((l) => k < l.length); k++) for (const l of byCh.values()) if (k < l.length) todo.push(l[k]);
  log(`${todo.length} calls to grade (${done.size} already graded)`);
  const kinds = await classify([...new Set(todo.map((c) => c.address))]);
  const tokenCache = new Map<string, string | null>();
  let i = 0;
  for (const c of todo) {
    const key = `${c.channel}:${c.postId}:${c.address}`;
    const kind = kinds.get(c.address) ?? 'unknown';
    let row: Graded;
    try {
      let token: string | null = kind === 'mint' ? c.address : null;
      if (!token) {
        if (!tokenCache.has(c.address)) tokenCache.set(c.address, await tokenOf(c.address));
        token = tokenCache.get(c.address)!;
      }
      if (!token) row = { key, ...c, kind, token: null, status: 'no_price', reason: 'unresolved' };
      else {
        const { candles, pools } = await candlesFor(token, c.t - HOUR - 5 * 60_000, c.t + 25 * HOUR);
        row = { key, ...c, kind, token, pools: pools.map((p) => `${p.dex}:${p.address}`), ...gradeCall(candles, c.t) };
        if (row.status === 'no_price') row.reason = candles.length ? 'no trade near call' : 'no candles';
      }
    } catch (err) {
      log(`  ${key}: ${(err as Error).message.slice(0, 120)} (will retry next run)`);
      continue;
    }
    fs.appendFileSync(GRADED, `${JSON.stringify(row)}\n`);
    if (++i % 25 === 0) log(`graded ${i}/${todo.length}`);
  }
}

// ── 4. Channel report ──
const graded = readNd<Graded>(GRADED);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const pct = (k: number, n: number) => {
  const w = wilson(k, n);
  return { k, n, p: +w.p.toFixed(3), lo: +w.lo.toFixed(3), hi: +w.hi.toFixed(3) };
};
const report = channels.map((ch) => {
  const rows = graded.filter((g) => g.channel === ch && inScope(g));
  const ok = rows.filter((g) => g.status === 'graded');
  const full = ok.filter((g) => g.mult24h !== null && g.mult24h !== undefined);
  return {
    channel: ch,
    group: isFeed.get(ch) ? 'feed (random sample)' : 'curated (all calls)',
    calls: calls.filter((c) => c.channel === ch).length,
    inScope: calls.filter((c) => c.channel === ch && inScope(c)).length,
    repeats: repeats.get(ch) ?? 0,
    graded: ok.length,
    noPrice: rows.filter((g) => g.status === 'no_price').length,
    enoughData: ok.length >= 30,
    hit2x: pct(ok.filter((g) => g.hit2x).length, ok.length),
    hit5x: pct(ok.filter((g) => g.hit5x).length, ok.length),
    hit10x: pct(ok.filter((g) => g.hit10x).length, ok.length),
    medianMaxMult: median(ok.map((g) => g.maxMult24h!)),
    median24h: median(full.map((g) => g.mult24h!)),
    collapse24h: pct(full.filter((g) => g.collapsed24h).length, full.length),
    lateCall: pct(ok.filter((g) => (g.preRun1h ?? 0) >= 1).length, ok.filter((g) => g.preRun1h !== null).length),
    spikeAndDump: pct(ok.filter((g) => g.minutesToPeak! <= 5 && g.maxMult24h! >= 1.5 && (g.mult1h ?? 1) < 0.5).length, ok.length),
    medianMinutesToPeak: median(ok.map((g) => g.minutesToPeak!)),
  };
});
fs.writeFileSync(`${DIR}/channel-report.json`, JSON.stringify({ at: new Date().toISOString(), days: DAYS, label: 'exploratory', channels: report }, null, 1));
const totalGraded = graded.filter((g) => g.status === 'graded').length;
log(`report: ${report.length} channels, ${graded.length} calls processed, ${totalGraded} graded (${graded.length ? Math.round((100 * totalGraded) / graded.length) : 0}% price coverage) → ${DIR}/channel-report.json`);
process.exit(0);
