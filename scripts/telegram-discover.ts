/**
 * Phase 2 step 2: find and profile candidate Telegram call channels (read-only).
 *   npm run telegram:discover            → search + snowball, writes data/telegram/candidates.{json,csv}
 *   npm run telegram:discover -- name1 name2   → also include these seed channels
 * Seeds can also be listed one per line in data/telegram/seeds.txt.
 * The user approves the list by editing data/telegram/channels.txt (one username per line).
 */
import 'dotenv/config';
import fs from 'node:fs';
import { Api, type TelegramClient } from 'telegram';
import { connectReader, linkedUsernames, polite, postParts } from '../server/telegram/client.js';
import { addressesInPost } from '../server/telegram/extract.js';

const DIR = 'data/telegram';
const SAMPLE_DAYS = 30;
const SAMPLE_MAX = 400;
const MAX_CHECKED = 220;
const QUERIES = [
  'solana calls', 'sol calls', 'pump.fun calls', 'pumpfun calls', 'pump fun gems', 'memecoin calls', 'meme coin calls',
  'solana gems', 'sol gems', 'solana alpha', 'memecoin alpha', 'degen calls', 'solana degen', 'crypto calls',
  'early calls', 'low cap gems', 'solana insider', '100x gems', 'solana signals', 'solana trending', 'memecoin signals',
  'raydium calls', 'solana pumps', 'gem hunters',
];

interface Candidate {
  username: string;
  title: string;
  subscribers: number | null;
  created: string | null;
  lastPost: string | null;
  sampled: number;
  sampleDays: number;
  postsPerDay: number;
  addressPosts: number;
  addressShare: number;
  addressPostsPerDay: number;
  scam: boolean;
  fake: boolean;
  verified: boolean;
  foundVia: string;
  recommended: boolean;
  reason: string;
}

const log = (s: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);
const onWait = (sec: number) => log(`  FloodWait ${sec}s, sleeping`);

async function profile(client: TelegramClient, username: string, foundVia: string, snowball: Map<string, string>): Promise<Candidate | null> {
  let entity;
  try {
    entity = await polite(() => client.getEntity(username), onWait);
  } catch {
    return null;
  }
  if (!(entity instanceof Api.Channel) || !entity.broadcast) return null; // groups and users are out of scope
  const since = Date.now() / 1000 - SAMPLE_DAYS * 86400;
  let sampled = 0, addressPosts = 0, newest = 0, oldest = Infinity;
  try {
    for await (const m of client.iterMessages(entity, { limit: SAMPLE_MAX, waitTime: 1 })) {
      if (!(m instanceof Api.Message)) continue;
      if (m.date < since) break;
      sampled++;
      newest = Math.max(newest, m.date);
      oldest = Math.min(oldest, m.date);
      const parts = postParts(m);
      if (addressesInPost(parts).length) addressPosts++;
      for (const u of linkedUsernames(parts)) if (!snowball.has(u.toLowerCase())) snowball.set(u.toLowerCase(), `linked by @${entity.username}`);
      const fwd = m.fwdFrom?.fromId;
      if (fwd instanceof Api.PeerChannel) {
        try {
          const src = await client.getEntity(fwd);
          if (src instanceof Api.Channel && src.username && !snowball.has(src.username.toLowerCase())) snowball.set(src.username.toLowerCase(), `forwarded by @${entity.username}`);
        } catch {
          /* private or unknown source: skip */
        }
      }
    }
  } catch (err) {
    log(`  @${username}: history read stopped (${(err as Error).message})`);
  }
  let subscribers = entity.participantsCount ?? null;
  if (subscribers === null) {
    try {
      const full = await polite(() => client.invoke(new Api.channels.GetFullChannel({ channel: entity })), onWait);
      subscribers = (full.fullChat as Api.ChannelFull).participantsCount ?? null;
    } catch {
      /* leave null */
    }
  }
  const spanDays = sampled ? Math.max(1, (Math.min(Date.now() / 1000, newest) - (sampled >= SAMPLE_MAX ? oldest : since)) / 86400) : SAMPLE_DAYS;
  const daysSinceLast = newest ? (Date.now() / 1000 - newest) / 86400 : Infinity;
  const c: Candidate = {
    username: entity.username ?? username,
    title: entity.title,
    subscribers,
    created: entity.date ? new Date(entity.date * 1000).toISOString().slice(0, 10) : null,
    lastPost: newest ? new Date(newest * 1000).toISOString().slice(0, 10) : null,
    sampled,
    sampleDays: Math.round(spanDays),
    postsPerDay: +(sampled / spanDays).toFixed(1),
    addressPosts,
    addressShare: sampled ? +(addressPosts / sampled).toFixed(2) : 0,
    addressPostsPerDay: +(addressPosts / spanDays).toFixed(2),
    scam: Boolean(entity.scam),
    fake: Boolean(entity.fake),
    verified: Boolean(entity.verified),
    foundVia,
    recommended: false,
    reason: '',
  };
  // Inclusion rule, stated before any outcome is computed (protocol, Study II).
  const reasons: string[] = [];
  if (c.scam || c.fake) reasons.push('Telegram scam/fake label');
  if (daysSinceLast > 7) reasons.push('no post in 7 days');
  if (c.addressPosts < 10) reasons.push('fewer than 10 calls in 30 days');
  if (c.addressShare < 0.15) reasons.push('under 15% of posts are calls');
  c.recommended = reasons.length === 0;
  c.reason = c.recommended ? 'meets all criteria' : reasons.join('; ');
  return c;
}

const client = await connectReader();
const seeds = [
  ...process.argv.slice(2),
  ...(fs.existsSync(`${DIR}/seeds.txt`) ? fs.readFileSync(`${DIR}/seeds.txt`, 'utf8').split(/\r?\n/) : []),
].map((s) => s.trim().replace(/^@|^https?:\/\/t\.me\//, '')).filter(Boolean);

const queue = new Map<string, string>(); // username(lower) → found via
for (const s of seeds) queue.set(s.toLowerCase(), 'seed (operator)');
for (const q of QUERIES) {
  try {
    const res = await polite(() => client.invoke(new Api.contacts.Search({ q, limit: 50 })), onWait);
    let n = 0;
    for (const ch of res.chats) if (ch instanceof Api.Channel && ch.broadcast && ch.username && !queue.has(ch.username.toLowerCase())) (queue.set(ch.username.toLowerCase(), `search "${q}"`), n++);
    log(`search "${q}": ${n} new`);
  } catch (err) {
    log(`search "${q}" failed: ${(err as Error).message}`);
  }
}

const snowball = new Map<string, string>();
const results: Candidate[] = [];
const checked = new Set<string>();
const runQueue = async (q: Map<string, string>) => {
  for (const [u, via] of q) {
    if (checked.has(u) || checked.size >= MAX_CHECKED) continue;
    checked.add(u);
    const c = await profile(client, u, via, snowball);
    if (c) {
      results.push(c);
      log(`@${c.username}: ${c.subscribers ?? '?'} subs, ${c.postsPerDay}/day, ${Math.round(c.addressShare * 100)}% calls → ${c.recommended ? 'RECOMMENDED' : c.reason}`);
    }
  }
};
await runQueue(queue);
// One snowball level: only from channels that met the criteria.
const fromGood = new Map([...snowball].filter(([, via]) => results.some((r) => r.recommended && via.endsWith(`@${r.username}`))));
log(`snowball: ${fromGood.size} channels linked or forwarded by recommended channels`);
await runQueue(fromGood);

results.sort((a, b) => Number(b.recommended) - Number(a.recommended) || b.addressPostsPerDay - a.addressPostsPerDay);
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(`${DIR}/candidates.json`, JSON.stringify({ at: new Date().toISOString(), sampleDays: SAMPLE_DAYS, results }, null, 1));
const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const cols: (keyof Candidate)[] = ['recommended', 'username', 'title', 'subscribers', 'created', 'lastPost', 'postsPerDay', 'addressShare', 'addressPosts', 'addressPostsPerDay', 'scam', 'fake', 'verified', 'foundVia', 'reason'];
fs.writeFileSync(`${DIR}/candidates.csv`, [cols.join(','), ...results.map((r) => cols.map((k) => esc(r[k])).join(','))].join('\n'));
if (!fs.existsSync(`${DIR}/channels.txt`)) fs.writeFileSync(`${DIR}/channels.txt`, `${results.filter((r) => r.recommended).map((r) => r.username).join('\n')}\n`);
log(`${results.length} channels profiled, ${results.filter((r) => r.recommended).length} recommended → ${DIR}/candidates.csv`);
await client.disconnect();
process.exit(0);
