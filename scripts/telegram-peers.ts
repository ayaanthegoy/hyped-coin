/**
 * Resolve the approved channels to {id, accessHash} via contacts.Search (avoids contacts.ResolveUsername,
 * which is tightly rate-limited per account). Saves data/telegram/peers.json; read-only.
 *   npm run telegram:peers
 */
import 'dotenv/config';
import fs from 'node:fs';
import { Api } from 'telegram';
import { connectReader } from '../server/telegram/client.js';

const DIR = 'data/telegram';
const FILE = `${DIR}/peers.json`;
const peers: Record<string, { id: string; accessHash: string; title: string }> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
const channels = fs.readFileSync(`${DIR}/channels.txt`, 'utf8').split(/\r?\n/).map((s) => s.trim().replace(/^@/, '')).filter((s) => s && !s.startsWith('#'));
const client = await connectReader();
for (const ch of channels) {
  if (peers[ch.toLowerCase()]) continue;
  try {
    const res = await client.invoke(new Api.contacts.Search({ q: ch, limit: 20 }));
    const hit = res.chats.find((c) => c instanceof Api.Channel && c.username?.toLowerCase() === ch.toLowerCase()) as Api.Channel | undefined;
    if (hit) {
      peers[ch.toLowerCase()] = { id: hit.id.toString(), accessHash: hit.accessHash!.toString(), title: hit.title };
      fs.writeFileSync(FILE, JSON.stringify(peers, null, 1));
      console.log(`@${ch}: ok`);
    } else console.log(`@${ch}: not found by search`);
  } catch (err) {
    console.log(`@${ch}: ${(err as Error).message}`);
    if (/wait of \d+ seconds/.test((err as Error).message)) break;
  }
  await new Promise((r) => setTimeout(r, 3000));
}
await client.disconnect();
process.exit(0);
