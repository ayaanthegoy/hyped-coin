/**
 * Read-only price history for the board's charts (LIVE_DATA_PLAN B1 and B1a). In memory only: nothing here writes
 * files, and the recorder's own rows are unchanged. Fed by two hooks the recorder calls as it already works:
 *
 * - `snapshot()`: every recorder snapshot (1-minute in a coin's first hour, 5-minute after, for 24 h). Stored as
 *   runs of equal prices, so a quiet coin costs one entry. Rebuilt after a restart from the day files
 *   (`rebuildFrom`), where only changes (> 0.5%) and checkpoints were written: those come back as single points.
 * - `trade()`: every pump.fun trade on a coin the recorder follows, with the market cap after it. Kept for 5
 *   minutes (max 600 changes per coin), with trade count and SOL volume.
 *
 * Prices are the coin's market cap in SOL rounded to 1e-4, the same measure the page charts (`p`).
 */
import fs from 'node:fs';
import readline from 'node:readline';

const MIN = 60_000;
export const RECENT_MS = 5 * MIN;
export const RECENT_MAX = 600;
export const SNAP_KEEP_MS = 24 * 60 * MIN + 10 * MIN;
/** A snapshot gap longer than this ends a run (recorder down, coin paused). 5-minute cadence plus slack. */
const SNAP_GAP_MS = 6 * MIN + 30_000;
/** The page samples every 3 s; server runs say how many samples that would have been, so candles weigh alike. */
const PAGE_SAMPLE_MS = 3_000;
/** The trade feed counts as down if it has sent nothing for this long. */
const FEED_STALE_MS = 30_000;

const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** A run as sent to the page: [t0, t1, p, n, trades?, volSol?]; times in ms relative to the response's `base`. */
export type WireRun = [number, number, number, number] | [number, number, number, number, number, number];

interface SnapRun {
  t0: number;
  t1: number;
  p: number;
  n: number;
}
interface Change {
  t: number;
  p: number;
  k: number;
  vol: number;
}
interface Recent {
  changes: Change[];
  /** Last trade seen (any price). */
  lastT: number;
  /** When the cap dropped changes: time of the earliest change still kept (nothing honest is known before it). */
  keptFrom: number;
}

export interface FeedProbe {
  connected: boolean;
  reconnects: number;
  lastMessageAt: number | null;
}

export class PriceHistory {
  private readonly snaps = new Map<string, SnapRun[]>();
  private readonly recent = new Map<string, Recent>();
  /** Time from which the trade feed has been continuously up (null while down). */
  private feedUpSince: number | null = null;
  private lastReconnects = -1;
  /** Snapshot points before this time came from the day files (changes only), after it from live snapshots. */
  rebuiltUntil: number | null = null;
  readonly stats = { snapshots: 0, trades: 0, rebuildRows: 0, rebuildMs: 0, rebuildCut: false };

  // ── Hooks ──────────────────────────────────────────────────────────────────

  snapshot(mint: string, t: number, mcSol: number): void {
    if (!(mcSol > 0)) return;
    this.stats.snapshots++;
    const p = round4(mcSol);
    let runs = this.snaps.get(mint);
    if (!runs) this.snaps.set(mint, (runs = []));
    const last = runs[runs.length - 1];
    if (last && t <= last.t1) return;
    if (last && last.p === p && t - last.t1 <= SNAP_GAP_MS) {
      last.t1 = t;
      last.n++;
    } else runs.push({ t0: t, t1: t, p, n: 1 });
  }

  trade(mint: string, t: number, mcSol: number, sol: number): void {
    if (!(mcSol > 0)) return;
    this.stats.trades++;
    const p = round4(mcSol);
    let r = this.recent.get(mint);
    if (!r) this.recent.set(mint, (r = { changes: [], lastT: 0, keptFrom: 0 }));
    r.lastT = t;
    const last = r.changes[r.changes.length - 1];
    if (last && last.p === p) {
      last.k++;
      last.vol += sol;
    } else {
      r.changes.push({ t, p, k: 1, vol: sol });
      if (r.changes.length > RECENT_MAX) {
        r.changes.splice(0, r.changes.length - RECENT_MAX);
        r.keptFrom = r.changes[0].t;
      }
    }
  }

  /** Track whether the trade feed has been up the whole time (called on a timer and before each build). */
  probeFeed(f: FeedProbe | null, now: number): void {
    const up = !!f && f.connected && f.lastMessageAt !== null && now - f.lastMessageAt < FEED_STALE_MS;
    if (!up) {
      this.feedUpSince = null;
    } else if (this.feedUpSince === null || (f && f.reconnects !== this.lastReconnects && this.lastReconnects !== -1)) {
      // Up again (or reconnected since the last look): trust only from now.
      this.feedUpSince = now;
    }
    this.lastReconnects = f?.reconnects ?? -1;
  }

  /** Drop what is too old (called every minute). */
  prune(now: number): void {
    for (const [m, runs] of this.snaps) {
      while (runs.length && runs[0].t1 < now - SNAP_KEEP_MS) runs.shift();
      if (!runs.length) this.snaps.delete(m);
    }
    const cutoff = now - RECENT_MS;
    for (const [m, r] of this.recent) {
      // Keep the last change before the window: it is the price at the window's start.
      let i = 0;
      while (i + 1 < r.changes.length && r.changes[i + 1].t <= cutoff) i++;
      if (i > 0) r.changes.splice(0, i);
      if (r.lastT < now - SNAP_KEEP_MS) this.recent.delete(m);
    }
  }

  // ── Reads ──────────────────────────────────────────────────────────────────

  /**
   * The last 5 minutes for one coin as page-style runs, or null when it can't be told honestly. Starts at the
   * latest of: 5 minutes ago, when the trade feed came up, and the coin's creation. Price at the start is the last
   * change before it, or `currentP` (the board's price) when no trade was seen since the feed came up: no trade
   * means no price change. Each run carries trade count and volume; the run at the start carries 0 (its trade was
   * before the window).
   */
  recentRuns(mint: string, now: number, createdAt: number | null, currentP: number | null, curve: boolean): WireRun[] | null {
    if (!curve) return this.heldSnapshots(mint, now);
    if (this.feedUpSince === null) return null;
    const r = this.recent.get(mint);
    const start = Math.max(now - RECENT_MS, this.feedUpSince, createdAt ?? 0, r?.keptFrom ?? 0);
    if (now - start < PAGE_SAMPLE_MS) return null;
    const ch = r?.changes ?? [];
    let i = 0;
    while (i < ch.length && ch[i].t <= start) i++;
    const atStart = i > 0 ? ch[i - 1].p : currentP !== null ? round4(currentP) : null;
    if (atStart === null) return null;
    const points: Change[] = [{ t: start, p: atStart, k: 0, vol: 0 }, ...ch.slice(i)];
    const out: WireRun[] = [];
    for (let j = 0; j < points.length; j++) {
      const a = points[j];
      const end = j + 1 < points.length ? points[j + 1].t - 1 : now;
      const t1 = Math.max(a.t, end);
      const n = Math.max(1, Math.floor((t1 - a.t) / PAGE_SAMPLE_MS) + 1);
      out.push([a.t, t1, a.p, n, a.k, Math.round(a.vol * 1e4) / 1e4]);
    }
    return out;
  }

  /**
   * Graduated coins, last 5 minutes: the board shows the latest recorder snapshot until the next one, so the page
   * would have recorded that price on every refresh. This replays it: each snapshot price held until the next,
   * never past a recorder gap. No trade counts (snapshots don't have them).
   */
  private heldSnapshots(mint: string, now: number): WireRun[] | null {
    const runs = this.snaps.get(mint);
    if (!runs?.length) return null;
    const start = now - RECENT_MS;
    let i = runs.length - 1;
    while (i > 0 && runs[i].t0 > start) i--;
    const out: WireRun[] = [];
    for (let j = i; j < runs.length; j++) {
      const r = runs[j];
      const holdTo = Math.min(j + 1 < runs.length ? runs[j + 1].t0 - 1 : now, r.t1 + SNAP_GAP_MS, now);
      const t0 = Math.max(r.t0, start);
      if (holdTo < t0) continue;
      out.push([t0, holdTo, r.p, Math.max(1, Math.floor((holdTo - t0) / PAGE_SAMPLE_MS) + 1)]);
    }
    return out.length ? out : null;
  }

  /** Snapshot runs for one coin in [from, to] (graduated coins' recent prices; the pop-up's older history). */
  snapRuns(mint: string, from = 0, to = Infinity): WireRun[] | null {
    const runs = this.snaps.get(mint);
    if (!runs?.length) return null;
    const out: WireRun[] = [];
    for (const r of runs) {
      if (r.t1 < from || r.t0 > to) continue;
      out.push([r.t0, r.t1, r.p, r.n]);
    }
    return out.length ? out : null;
  }

  /** Why curve coins may have a shorter (or no) recent window. */
  feedNote(now: number): string | null {
    if (this.feedUpSince === null) return 'Trade feed down: no recent trades';
    if (now - this.feedUpSince < RECENT_MS) return `Trade feed up for ${Math.round((now - this.feedUpSince) / 1000)} s: recent history starts then`;
    return null;
  }

  /** Rough memory held, for the status page and the measurement (bytes). */
  approxBytes(): number {
    let n = 0;
    for (const runs of this.snaps.values()) n += 80 + runs.length * 56;
    for (const r of this.recent.values()) n += 96 + r.changes.length * 56;
    return n;
  }

  counts(): { snapCoins: number; snapRuns: number; recentCoins: number; recentChanges: number } {
    let snapRuns = 0;
    let recentChanges = 0;
    for (const r of this.snaps.values()) snapRuns += r.length;
    for (const r of this.recent.values()) recentChanges += r.changes.length;
    return { snapCoins: this.snaps.size, snapRuns, recentCoins: this.recent.size, recentChanges };
  }

  // ── Restart ────────────────────────────────────────────────────────────────

  /**
   * Fill snapshot history from the recorder's day files after a restart (read-only). Only rows with a mint and a
   * market cap are used (snapshot rows; "launch" and other events are skipped). Those files hold changes over
   * 0.5% and checkpoints, so each row becomes a single point. Yields to the event loop every 2,000 lines so the
   * server keeps answering; stops at `budgetMs`.
   */
  async rebuildFrom(files: string[], now: number, budgetMs = 120_000): Promise<void> {
    const started = Date.now();
    const from = now - SNAP_KEEP_MS;
    // ISO times compare as text: rows older than the window are skipped before parsing.
    const fromIso = new Date(from).toISOString();
    const rows: Map<string, SnapRun[]> = new Map();
    let count = 0;
    let slice = Date.now();
    // Newest file first, so a budget cut loses the oldest hours, not the latest.
    for (const file of [...files].reverse()) {
      if (!fs.existsSync(file)) continue;
      const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 256 * 1024 }), crlfDelay: Infinity });
      for await (const line of rl) {
        count++;
        // Give the event loop back every ~8 ms of work so the recorder and API keep their pace.
        if ((count & 255) === 0 && Date.now() - slice > 8) {
          await new Promise((r) => setImmediate(r));
          slice = Date.now();
          if (Date.now() - started > budgetMs) break;
        }
        if (line.length < 30 || line.slice(6, 30) < fromIso || !line.includes('"mc"') || line.includes('"ev"')) continue;
        let o: { t?: string; mint?: string; mc?: number; ev?: string };
        try {
          o = JSON.parse(line);
        } catch {
          continue;
        }
        if (o.ev || !o.mint || typeof o.mc !== 'number' || !o.t) continue;
        const t = Date.parse(o.t);
        if (!(t >= from) || !(o.mc > 0)) continue;
        let r = rows.get(o.mint);
        if (!r) rows.set(o.mint, (r = []));
        r.push({ t0: t, t1: t, p: round4(o.mc), n: 1 });
        this.stats.rebuildRows++;
      }
      rl.close();
      if (Date.now() - started > budgetMs) {
        this.stats.rebuildCut = true;
        break;
      }
    }
    // Older points go before whatever live snapshots arrived meanwhile.
    for (const [m, r] of rows) {
      r.sort((x, y) => x.t0 - y.t0);
      const live = this.snaps.get(m) ?? [];
      const firstLive = live.length ? live[0].t0 : Infinity;
      this.snaps.set(m, [...r.filter((x) => x.t0 < firstLive), ...live]);
    }
    this.rebuiltUntil = now;
    this.stats.rebuildMs = Date.now() - started;
  }

}

/** Response of GET /api/recent: every board coin's last 5 minutes, compact. */
export interface RecentResponse {
  /** Times in `coins` are ms relative to this. */
  base: number;
  solUsd: number | null;
  windowMs: number;
  /** [mint, runs, source]: source "trades" (curve coins, from the trade feed) or "snapshots" (graduated). */
  coins: [string, WireRun[], 'trades' | 'snapshots'][];
  /** Why some coins have none (feed down since …). */
  note: string | null;
}

/** Response of GET /api/coin/:mint/history: the coin's snapshot history (24 h). */
export interface HistoryResponse {
  mint: string;
  base: number;
  runs: WireRun[];
  /** Snapshot points before this time were rebuilt from the day files (changes only); null if none. */
  rebuiltUntil: number | null;
  resolution: string;
}

/** Rebase run times to `base` for the wire (smaller numbers). */
export const rebase = (runs: WireRun[], base: number): WireRun[] => runs.map((r) => [r[0] - base, r[1] - base, ...r.slice(2)] as WireRun);

/** What the history needs from the recorder (PumpfunCohort), kept narrow so tests can fake it. */
export interface HistorySource {
  priceListener: { snapshot(mint: string, t: number, mcSol: number): void; trade(mint: string, t: number, mcSol: number, sol: number): void } | null;
  priceInfo(mint: string): { createdAt: number; curve: boolean; mcSol: number } | null;
  tradeStats(): FeedProbe | null;
  solPriceUsd(): number | null;
}

/**
 * Attach a PriceHistory to the recorder: hooks, a feed probe every 5 s, pruning every minute, and a rebuild of
 * snapshot history from today's and yesterday's day files (read-only, in the background).
 */
export function attachHistory(src: HistorySource, dir: string, now = Date.now()) {
  const h = new PriceHistory();
  src.priceListener = h;
  h.probeFeed(src.tradeStats(), now);
  const probe = setInterval(() => h.probeFeed(src.tradeStats(), Date.now()), 5_000);
  const prune = setInterval(() => h.prune(Date.now()), MIN);
  // Size report every 5 minutes (memory budget check, LIVE_DATA_PLAN B1/B1a).
  const report = setInterval(() => {
    const c = h.counts();
    const heap = Math.round(process.memoryUsage().heapUsed / 1e6);
    console.log(`[history] ${c.snapCoins} coins · ${c.snapRuns} snapshot runs · ${c.recentCoins} coins / ${c.recentChanges} recent changes · ~${Math.round(h.approxBytes() / 1024)} KB · heap ${heap} MB · rebuilt ${h.stats.rebuildRows} rows in ${h.stats.rebuildMs} ms`);
  }, 5 * MIN);
  probe.unref();
  prune.unref();
  report.unref();
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  const files = [...new Set([day(now - 24 * 60 * MIN), day(now)])].map((d) => `${dir}/pumpfun-${d}.ndjson`);
  const rebuilt = h.rebuildFrom(files, now).catch(() => undefined);
  return {
    history: h,
    rebuilt,
    recent(mints: string[]): RecentResponse {
      const t = Date.now();
      h.probeFeed(src.tradeStats(), t);
      const coins: RecentResponse['coins'] = [];
      for (const m of mints) {
        const info = src.priceInfo(m);
        if (!info) continue;
        const runs = h.recentRuns(m, t, info.createdAt, info.mcSol, info.curve);
        if (runs?.length) coins.push([m, rebase(runs, t), info.curve ? 'trades' : 'snapshots']);
      }
      return { base: t, solUsd: src.solPriceUsd(), windowMs: RECENT_MS, coins, note: h.feedNote(t) };
    },
    coinHistory(mint: string): HistoryResponse | null {
      const runs = h.snapRuns(mint);
      if (!runs) return null;
      const t = Date.now();
      return { mint, base: t, runs: rebase(runs, t), rebuiltUntil: h.rebuiltUntil, resolution: 'Recorder snapshots: every 1 min in a coin’s first hour, every 5 min after; before a restart only changes over 0.5% were kept' };
    },
    stop() {
      clearInterval(probe);
      clearInterval(prune);
      clearInterval(report);
      src.priceListener = null;
    },
  };
}
