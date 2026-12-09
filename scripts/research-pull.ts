/**
 * Copy the research recording from the server (Railway) to this PC.
 *
 *   npm run research:pull
 *
 * Needs in .env:
 *   RESEARCH_PULL_URL=https://<your-app>.up.railway.app
 *   RESEARCH_EXPORT_TOKEN=<the same long random token set on the server>
 * Files land in data/research-server/. Unchanged files (same size and time) are skipped,
 * so running it every day or two is quick.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.RESEARCH_PULL_URL?.trim().replace(/\/$/, '');
const token = process.env.RESEARCH_EXPORT_TOKEN?.trim();
if (!base || !token) {
  console.error('Set RESEARCH_PULL_URL and RESEARCH_EXPORT_TOKEN in .env first.');
  process.exit(1);
}
const outDir = path.resolve(process.env.RESEARCH_PULL_DIR?.trim() || 'data/research-server');
fs.mkdirSync(outDir, { recursive: true });
const headers = { 'x-research-token': token };

const list = await fetch(`${base}/api/research/files`, { headers, signal: AbortSignal.timeout(30_000) });
if (!list.ok) {
  console.error(`Server answered ${list.status}. Check the URL, and that RESEARCH_EXPORT_TOKEN matches the server's (16+ characters).`);
  process.exit(1);
}
const { files } = (await list.json()) as { files: { name: string; size: number; modifiedAt: string }[] };

let copied = 0;
let bytes = 0;
for (const f of files) {
  if (!/^[\w.-]+$/.test(f.name)) continue;
  const dest = path.join(outDir, f.name);
  // Skip only when size AND modification time match (small files such as heartbeat.json change without changing size).
  const serverMtime = new Date(f.modifiedAt).getTime();
  if (fs.existsSync(dest) && fs.statSync(dest).size === f.size && Math.abs(fs.statSync(dest).mtimeMs - serverMtime) < 2000) continue;
  const res = await fetch(`${base}/api/research/files/${encodeURIComponent(f.name)}`, { headers, signal: AbortSignal.timeout(300_000) });
  if (!res.ok) {
    console.error(`  ${f.name}: HTTP ${res.status}, skipped`);
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(`${dest}.part`, buf);
  fs.renameSync(`${dest}.part`, dest);
  if (Number.isFinite(serverMtime)) fs.utimesSync(dest, new Date(), new Date(serverMtime));
  copied++;
  bytes += buf.length;
  console.log(`  ${f.name} (${(buf.length / 1e6).toFixed(1)} MB)`);
}
const total = files.reduce((s, f) => s + f.size, 0);
console.log(`\n${copied} of ${files.length} files copied (${(bytes / 1e6).toFixed(1)} MB) → ${outDir}. Server holds ${(total / 1e6).toFixed(1)} MB in total.`);
