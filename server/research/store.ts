/**
 * Append-only research storage: one NDJSON file per stream per UTC day in
 * data/research/ (kept out of db.json, which only holds the latest state).
 *
 *   pumpfun-YYYY-MM-DD.ndjson   pump.fun cohort snapshots
 *   x-YYYY-MM-DD.ndjson         X-hype cohort snapshots
 *   gaps.ndjson                 recorder downtime and feed outages
 *   heartbeat.json              last time the recorder was alive
 *
 * Rows are buffered and flushed every few seconds (the data folder can sit on
 * a slow Windows mount). Files older than the retention period are deleted.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../lib/logger.js';

const log = createLogger('research');

const FLUSH_MS = 5_000;
const HEARTBEAT_MS = 30_000;
/** A heartbeat older than this at start-up means the recorder was down. */
const GAP_AFTER_MS = 2 * 60_000;

export interface GapRow {
  /** snapshot-lag: snapshots ran more than 3 minutes late (e.g. a slow upstream API). */
  kind: 'recorder-down' | 'feed-down' | 'snapshot-lag';
  source: string;
  from: string;
  to: string;
  seconds: number;
}

export class ResearchStore {
  private readonly queue = new Map<string, string[]>();
  private flushTimer: NodeJS.Timeout | null = null;
  private beatTimer: NodeJS.Timeout | null = null;

  constructor(
    readonly dir: string,
    private readonly retentionDays = 90,
  ) {
    fs.mkdirSync(dir, { recursive: true });
  }

  start(): void {
    this.detectDowntime();
    this.prune();
    this.beat();
    this.flushTimer = setInterval(() => this.flush(), FLUSH_MS);
    this.beatTimer = setInterval(() => this.beat(), HEARTBEAT_MS);
  }

  stop(): void {
    if (this.flushTimer) clearInterval(this.flushTimer);
    if (this.beatTimer) clearInterval(this.beatTimer);
    this.flush();
    this.beat();
  }

  /** Queue one row for the stream's file of the current UTC day. */
  append(stream: string, row: object): void {
    const file = `${stream}-${new Date().toISOString().slice(0, 10)}.ndjson`;
    const rows = this.queue.get(file) ?? [];
    rows.push(JSON.stringify(row));
    this.queue.set(file, rows);
  }

  gap(row: GapRow): void {
    fs.appendFileSync(path.join(this.dir, 'gaps.ndjson'), `${JSON.stringify(row)}\n`);
    log.warn(`gap logged: ${row.kind} ${row.source} for ${row.seconds}s`);
  }

  /** Small JSON state files (e.g. the cohort, so a restart resumes tracking). */
  writeState(name: string, data: unknown): void {
    const file = path.join(this.dir, name);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
    fs.renameSync(`${file}.tmp`, file);
  }

  readState<T>(name: string): T | null {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8')) as T;
    } catch {
      return null;
    }
  }

  flush(): void {
    for (const [file, rows] of this.queue) {
      if (!rows.length) continue;
      try {
        fs.appendFileSync(path.join(this.dir, file), `${rows.join('\n')}\n`);
        this.queue.set(file, []);
      } catch (err) {
        log.error(`could not write ${file}: ${(err as Error).message}`);
      }
    }
    for (const [file, rows] of this.queue) if (!rows.length) this.queue.delete(file);
  }

  private beat(): void {
    try {
      this.writeState('heartbeat.json', { t: new Date().toISOString() });
    } catch (err) {
      log.error(`heartbeat failed: ${(err as Error).message}`);
    }
  }

  private detectDowntime(): void {
    const last = this.readState<{ t: string }>('heartbeat.json');
    if (!last) return;
    const from = Date.parse(last.t);
    const now = Date.now();
    if (now - from > GAP_AFTER_MS) {
      this.gap({ kind: 'recorder-down', source: 'recorder', from: last.t, to: new Date(now).toISOString(), seconds: Math.round((now - from) / 1000) });
    }
  }

  private prune(): void {
    const cutoff = Date.now() - this.retentionDays * 86_400_000;
    for (const f of fs.readdirSync(this.dir)) {
      const m = f.match(/-(\d{4}-\d{2}-\d{2})\.ndjson$/);
      if (m && Date.parse(m[1]) < cutoff) fs.rmSync(path.join(this.dir, f));
    }
  }
}
