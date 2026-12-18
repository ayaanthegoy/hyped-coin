/**
 * Read-only: pull posts from the approved channels between --since and now (for linking calls to recorded coins).
 *   node --import tsx scripts/telegram-pull-window.ts --since 2026-12-08T00:00:00Z --out data/telegram/history-dec
 * Resumable: a channel with a .done marker is skipped.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { Api } from 'telegram';
import bigInt from 'big-integer';
import { connectReader, polite, postParts } from '../server/telegram/client.js';
import { addressesInPost } from '../server/telegram/extract.js';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const since = Date.parse(arg('--since') ?? '') / 1000;
const OUT = arg('--out') ?? 'data/telegram/history-window';
if (!Number.isFinite(since)) throw new Error('--since <ISO time> required');
const DIR = 'data/telegram';
const log = (s: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);
const channels = fs.readFileSync(`${DIR}/channels.txt`, 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
const peers: Record<string, { id: string; accessHash: string }> = JSON.parse(fs.readFileSync(`${DIR}/peers.json`, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const client = await connectReader();
for (const ch of channels) {
  const file = `${OUT}/${ch}.ndjson`;
  if (fs.existsSync(`${file}.done`)) continue;
  const out: string[] = [];
  try {
    const peer = peers[ch.toLowerCase()];
    const entity = peer
      ? new Api.InputPeerChannel({ channelId: bigInt(peer.id), accessHash: bigInt(peer.accessHash) })
      : await polite(() => client.getEntity(ch), (s) => log(`FloodWait ${s}s`));
    for await (const m of client.iterMessages(entity, { waitTime: 1 })) {
      if (!(m instanceof Api.Message)) continue;
      if (m.date < since) break;
      const parts = postParts(m);
      out.push(JSON.stringify({ id: m.id, t: m.date * 1000, views: m.views ?? null, fwds: m.forwards ?? null, edited: m.editDate ? m.editDate * 1000 : null, text: parts.text.slice(0, 500), addrs: addressesInPost(parts) }));
    }
    fs.writeFileSync(file, `${out.reverse().join('\n')}\n`);
    fs.writeFileSync(`${file}.done`, new Date().toISOString());
    log(`@${ch}: ${out.length} posts`);
  } catch (err) {
    log(`@${ch}: failed (${(err as Error).message}); rerun to retry`);
    if (/wait of \d+ seconds/.test((err as Error).message)) break;
  }
}
await client.disconnect();
process.exit(0);
