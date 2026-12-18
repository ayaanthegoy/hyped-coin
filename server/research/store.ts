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
 *
 * Small servers: with `servedKeepDays` > 0, a day file older than that many days is also deleted, but only
 * if the export endpoint has served it in full at its current size (served.json), i.e. it is safely copied.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../lib/logger.js';

const log = createLogger('research');

const FLUSH_MS = 5_000;
const PRUNE_MS = 60 * 60_000;
export const SERVED_FILE = 'served.json';

/** Day files that may be deleted: older than keepDays and served in full at their current size. Pure, for tests. */
export function servedPrunable(files: { name: string; size: number }[], served: Record<string, number>, keepDays: number, now: number): string[] {
  if (keepDays <= 0) return [];
  const cutoff = now - keepDays * 86_400_000;
  return files
    .filter((f) => {
      const m = f.name.match(/-(\d{4}-\d{2}-\d{2})\.ndjson$/);
      // The date is the file's day; it is complete at the end of that day.
      return m && Date.parse(m[1]) + 86_400_000 < cutoff && served[f.name] === f.size;
    })
    .map((f) => f.name);
}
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
  private pruneTimer: NodeJS.Timeout | null = null;

  constructor(
    readonly dir: string,
    private readonly retentionDays = 90,
    private readonly servedKeepDays = 0,
  ) {
    fs.mkdirSync(dir, { recursive: true });
  }

  start(): void {
    this.detectDowntime();
    this.prune();
    this.beat();
    this.flushTimer = setInterval(() => this.flush(), FLUSH_MS);
    this.beatTimer = setInterval(() => this.beat(), HEARTBEAT_MS);
    this.pruneTimer = setInterval(() => this.prune(), PRUNE_MS);
  }

  stop(): void {
    if (this.flushTimer) clearInterval(this.flushTimer);
    if (this.beatTimer) clearInterval(this.beatTimer);
    if (this.pruneTimer) clearInterval(this.pruneTimer);
    this.flush();
    this.beat();
  }

  /** Queue one row for the stream's file of the current UTC day. */
  append(stream: string, row: object): void {
    this.appendRaw(stream, JSON.stringify(row));
  }

  /** Same as append, for a row that is already JSON text. */
  appendRaw(stream: string, json: string): void {
    const file = `${stream}-${new Date().toISOString().slice(0, 10)}.ndjson`;
    const rows = this.queue.get(file) ?? [];
    rows.push(json);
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
    if (this.servedKeepDays > 0) {
      const served = this.readState<Record<string, number>>(SERVED_FILE) ?? {};
      const files = fs.readdirSync(this.dir).map((name) => ({ name, size: fs.statSync(path.join(this.dir, name)).size }));
      for (const name of servedPrunable(files, served, this.servedKeepDays, Date.now())) {
        fs.rmSync(path.join(this.dir, name));
        log.info(`deleted ${name}: older than ${this.servedKeepDays} days and already downloaded in full`);
      }
    }
  }
}
