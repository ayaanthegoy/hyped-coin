/**
 * Read-only Telegram client (GramJS, user account). This module only exposes reads:
 * search, entity lookup and message history. Nothing here sends, joins, reacts or marks read.
 */
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { LogLevel } from 'telegram/extensions/Logger.js';
import type { PostParts } from './extract.js';

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_API_ID && process.env.TELEGRAM_API_HASH && process.env.TELEGRAM_SESSION);
}

export async function connectReader(): Promise<TelegramClient> {
  if (!telegramConfigured()) throw new Error('TELEGRAM_API_ID, TELEGRAM_API_HASH and TELEGRAM_SESSION must be set (npm run telegram:login).');
  const client = new TelegramClient(new StringSession(process.env.TELEGRAM_SESSION!), Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH!, {
    connectionRetries: 5,
    deviceModel: 'HypedCoin Reader',
    appVersion: '1.0',
    systemVersion: 'server',
    floodSleepThreshold: 120, // GramJS sleeps through FloodWaits up to 2 min by itself
  });
  client.setLogLevel(LogLevel.ERROR);
  await client.connect();
  return client;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run a Telegram call, sleeping through a FloodWait (up to `maxWaitSec`) and retrying once. */
export async function polite<T>(fn: () => Promise<T>, onWait?: (sec: number) => void, maxWaitSec = 900): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const sec = (err as { seconds?: number }).seconds;
    if (!sec || sec > maxWaitSec) throw err;
    onWait?.(sec);
    await sleep((sec + 2) * 1000);
    return fn();
  }
}

/** Text, entity links and button links of a message, for address extraction. */
export function postParts(m: Api.Message): PostParts {
  const text = m.message ?? '';
  const linkUrls: string[] = [];
  for (const e of m.entities ?? []) {
    if (e instanceof Api.MessageEntityTextUrl) linkUrls.push(e.url);
    else if (e instanceof Api.MessageEntityUrl) linkUrls.push(text.slice(e.offset, e.offset + e.length));
  }
  const buttonUrls: string[] = [];
  if (m.replyMarkup instanceof Api.ReplyInlineMarkup) {
    for (const row of m.replyMarkup.rows) for (const b of row.buttons) if (b instanceof Api.KeyboardButtonUrl) buttonUrls.push(b.url);
  }
  return { text, linkUrls, buttonUrls };
}

/** Public channel usernames linked in a post (t.me/<name>, @name), for snowball discovery. */
export function linkedUsernames(p: PostParts): string[] {
  const out = new Set<string>();
  const all = [p.text, ...(p.linkUrls ?? []), ...(p.buttonUrls ?? [])].join(' ');
  for (const m of all.matchAll(/(?:t\.me|telegram\.me)\/(?!\+|joinchat|addlist|c\/|s\/)([A-Za-z][A-Za-z0-9_]{4,31})/g)) out.add(m[1]);
  for (const m of p.text.matchAll(/(?:^|\s)@([A-Za-z][A-Za-z0-9_]{4,31})\b/g)) out.add(m[1]);
  return [...out].filter((u) => !/bot$/i.test(u)); // trading bots are not channels
}
