/**
 * npm run research:status: what the research recorder has collected so far.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const dir = process.env.RESEARCH_DIR?.trim() || 'data/research';

async function scan(file: string, key: string) {
  const ids = new Set<string>();
  let rows = 0;
  let creates = 0;
  let first: string | null = null;
  let last: string | null = null;
  const rl = readline.createInterface({ input: fs.createReadStream(file) });
  for await (const line of rl) {
    if (!line) continue;
    rows++;
    try {
      const r = JSON.parse(line);
      if (r.ev === 'create') creates++;
      if (r[key]) ids.add(r[key]);
      first ??= r.t;
      last = r.t;
    } catch {
      /* skip */
    }
  }
  return { rows, coins: ids.size, creates, first, last };
}

async function main() {
  if (!fs.existsSync(dir)) {
    console.log(`No research data yet (${dir} does not exist). Start the backend to begin recording.`);
    return;
  }
  const read = <T>(f: string): T | null => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as T;
    } catch {
      return null;
    }
  };
  const beat = read<{ t: string }>('heartbeat.json');
  const ago = beat ? Math.round((Date.now() - Date.parse(beat.t)) / 1000) : null;
  console.log(`\nRecorder: ${ago === null ? 'never ran' : ago < 120 ? `running (heartbeat ${ago}s ago)` : `STOPPED (last heartbeat ${Math.round(ago / 60)} min ago)`}`);
  const status = read<Record<string, unknown>>('status.json');
  if (status) console.log('Live counters:', JSON.stringify(status, null, 1));

  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ndjson') && f !== 'gaps.ndjson').sort();
  const table = [];
  for (const f of files) {
    const s = await scan(path.join(dir, f), f.startsWith('x-') ? 'id' : 'mint');
    table.push({ file: f, rows: s.rows, coins: s.coins, launches: s.creates || '', from: s.first?.slice(11, 19), to: s.last?.slice(11, 19), MB: +(fs.statSync(path.join(dir, f)).size / 1e6).toFixed(1) });
  }
  if (table.length) console.table(table);

  const gapsFile = path.join(dir, 'gaps.ndjson');
  const gaps = fs.existsSync(gapsFile) ? fs.readFileSync(gapsFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const downSec = gaps.reduce((s: number, g: { seconds: number }) => s + g.seconds, 0);
  console.log(`Gaps: ${gaps.length} (${Math.round(downSec / 60)} min total)`);
  for (const g of gaps.slice(-5)) console.log(`  ${g.kind} ${g.source}: ${g.from} → ${g.to} (${g.seconds}s)`);

  const token = process.env.APIFY_TOKEN?.trim();
  if (token) {
    try {
      const r = await fetch('https://api.apify.com/v2/users/me/limits', { headers: { authorization: `Bearer ${token}` } });
      const d = ((await r.json()) as { data: { limits: { maxMonthlyUsageUsd: number }; current: { monthlyUsageUsd: number }; monthlyUsageCycle: { endAt: string } } }).data;
      console.log(`X scan credit: $${d.current.monthlyUsageUsd.toFixed(2)} used of $${d.limits.maxMonthlyUsageUsd} this month (resets ${d.monthlyUsageCycle.endAt.slice(0, 10)})`);
    } catch {
      console.log('X scan credit: could not be read');
    }
  }
}

void main();
