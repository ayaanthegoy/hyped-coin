// Emits a line when the Railway recorder's heartbeat is stale (>10 min) or server research storage exceeds 400 MB.
import 'dotenv/config';
const base = process.env.RESEARCH_PULL_URL!.trim().replace(/\/$/, '');
const headers = { 'x-research-token': process.env.RESEARCH_EXPORT_TOKEN!.trim() };
let fails = 0;
for (;;) {
  try {
    const r = await fetch(`${base}/api/research/files`, { headers, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { files } = (await r.json()) as { files: { name: string; size: number; modifiedAt: string }[] };
    fails = 0;
    const mb = files.reduce((s, f) => s + f.size, 0) / 1e6;
    const hb = files.find((f) => f.name === 'heartbeat.json');
    const age = hb ? (Date.now() - new Date(hb.modifiedAt).getTime()) / 60000 : Infinity;
    if (age > 10) console.log(`SERVER RECORDER STALE: heartbeat ${age.toFixed(0)} min old`);
    if (mb > 400) console.log(`SERVER STORAGE HIGH: ${mb.toFixed(0)} MB of ~500`);
  } catch (e) {
    if (++fails === 2) console.log(`SERVER UNREACHABLE twice: ${(e as Error).message}`);
  }
  await new Promise((res) => setTimeout(res, 300_000));
}
