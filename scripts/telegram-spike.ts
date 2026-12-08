/**
 * Phase 2 step 0: Telegram feasibility (read-only).
 *   npm run telegram:spike -- [channel1 channel2 …]
 * With no channels given, searches Telegram's public directory for Solana call channels and
 * takes the 3 busiest broadcast channels. For each: pulls up to 90 days of history, measures
 * speed and FloodWaits, and counts posts that contain a Solana contract address.
 * Writes found addresses (with post time) to data/telegram/spike-calls.json for the price check.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { LogLevel } from 'telegram/extensions/Logger.js';
import { SOLANA_ADDRESS_RE } from '../server/ingestion/patterns.js';

const client = new TelegramClient(new StringSession(process.env.TELEGRAM_SESSION ?? ''), Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH ?? '', {
  connectionRetries: 3,
  deviceModel: 'HypedCoin Reader',
  appVersion: '1.0',
  systemVersion: 'server',
});
client.setLogLevel(LogLevel.ERROR);

const DAYS = 90;
const since = Date.now() / 1000 - DAYS * 86400;
/** Base58 mints, including ones inside links (pump.fun/coin/<mint>, dexscreener, bot ?start=…). */
const mintsIn = (text: string) => [...new Set([...text.matchAll(SOLANA_ADDRESS_RE)].map((m) => m[0]).filter((a) => a.length >= 32 && /\d/.test(a) && /[a-z]/.test(a) && /[A-Z]/.test(a)))];

await client.connect();
let names = process.argv.slice(2);
if (!names.length) {
  const found = new Map<string, { title: string; subs: number }>();
  for (const q of ['solana calls', 'pump.fun calls', 'memecoin calls', 'solana gems']) {
    const res = await client.invoke(new Api.contacts.Search({ q, limit: 30 }));
    for (const ch of res.chats) {
      if (ch instanceof Api.Channel && ch.broadcast && ch.username) found.set(ch.username, { title: ch.title, subs: ch.participantsCount ?? 0 });
    }
  }
  const ranked = [...found.entries()].sort((a, b) => b[1].subs - a[1].subs);
  console.log(`search found ${ranked.length} public broadcast channels; top 10:`);
  for (const [u, v] of ranked.slice(0, 10)) console.log(`  @${u.padEnd(28)} ${String(v.subs).padStart(7)} subs  ${v.title.slice(0, 40)}`);
  names = ranked.slice(0, 3).map(([u]) => u);
}

const calls: { channel: string; id: number; t: number; mint: string }[] = [];
for (const name of names) {
  const started = Date.now();
  let msgs = 0, withMint = 0, oldest = Infinity, waits = 0;
  try {
    for await (const m of client.iterMessages(name, { limit: 5000, waitTime: 1 })) {
      if (m.date < since) break;
      msgs++;
      oldest = Math.min(oldest, m.date);
      const mints = mintsIn(m.message ?? '');
      if (mints.length) withMint++;
      for (const mint of mints) calls.push({ channel: name, id: m.id, t: m.date * 1000, mint });
    }
  } catch (err) {
    const e = err as { seconds?: number; errorMessage?: string; message: string };
    if (e.seconds) waits++;
    console.log(`  @${name}: stopped (${e.errorMessage ?? e.message})`);
  }
  const sec = (Date.now() - started) / 1000;
  console.log(
    `@${name}: ${msgs} posts in ${sec.toFixed(0)}s (${(msgs / Math.max(sec, 1)).toFixed(0)}/s), ${withMint} with a contract address, ` +
      `oldest ${Number.isFinite(oldest) ? new Date(oldest * 1000).toISOString().slice(0, 10) : '-'}, FloodWaits ${waits}`,
  );
}
fs.mkdirSync('data/telegram', { recursive: true });
fs.writeFileSync('data/telegram/spike-calls.json', JSON.stringify(calls));
console.log(`\n${calls.length} address mentions saved to data/telegram/spike-calls.json`);
await client.disconnect();
process.exit(0);
