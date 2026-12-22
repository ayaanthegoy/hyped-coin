/**
 * Coin tiles and pop-up: pure display helpers (unit-tested in tests/coinView.test.ts). Presentation only: state,
 * badge and reason text, the in-browser market-cap history behind the charts, chart paths, the stable tile order
 * and the dead / tier view filters. Nothing here changes a score, signal, grade or filter rule.
 */
import type { BoardRow } from '../../../shared/types';
import { signalView } from './display';

const MIN = 60_000;

// ── Coin state ─────────────────────────────────────────────────────────────
/** Current tier when the signal is current (fresh and not collapsed), else null. Same rule as the board badge. */
export function activeTier(r: BoardRow, now: number): number | null {
  const v = signalView(r, now);
  return v?.tone === 'active' && r.signal && r.signal >= 60 ? r.signal : null;
}
export const redFlag = (r: BoardRow) => r.safety?.grade === 'red';
export const realWarnings = (r: BoardRow) => (r.warnings ?? []).filter((w) => !w.neutral);
export const displayName = (r: { symbol: string | null; name: string | null; mint: string }) => r.symbol || r.name || r.mint.slice(0, 6);

export type CoinState = 'signal' | 'warn' | 'danger' | 'neutral';

/** A red flag or collapse always wins: a flagged coin never looks like a clean signal. */
export function coinState(r: BoardRow, now: number): CoinState {
  if (redFlag(r) || r.collapsed) return 'danger';
  if (realWarnings(r).length) return 'warn';
  if (activeTier(r, now)) return 'signal';
  return 'neutral';
}

/** Tile badge, always with a symbol or word so state never relies on colour. */
export function badgeText(r: BoardRow, now: number): string {
  if (redFlag(r)) return '✕ Red flag';
  if (r.collapsed) return '✕ Collapsed';
  const tier = activeTier(r, now);
  if (tier) return `${realWarnings(r).length ? '! ' : ''}Signal ${tier}`;
  return 'No signal';
}

/** One reason line: the red flag, the collapse, the first untested warning, or the safety result. */
export function reasonLine(r: BoardRow, safetyLocked: boolean): { text: string; tone: CoinState } {
  if (redFlag(r)) return { text: `✕ Red flags · safety ${r.safety!.score} of 100`, tone: 'danger' };
  if (r.collapsed) return { text: `✕ Down ${Math.round(r.drawdownPct ?? 80)}% from its highest seen market cap`, tone: 'danger' };
  const w = realWarnings(r);
  if (w.length) return { text: `! ${w[0].text}${w.length > 1 ? ` (+${w.length - 1} more)` : ''} · untested`, tone: 'warn' };
  if (safetyLocked) return { text: 'Safety score needs Pro', tone: 'neutral' };
  if (r.safety) return { text: `No red flags · safety ${r.safety.score}`, tone: 'neutral' };
  return { text: 'Safety not checked yet', tone: 'neutral' };
}

/** "$25,000" read aloud as "25 thousand dollars". */
export function spokenMoney(usd: number | null): string {
  if (usd === null) return 'market cap unknown';
  const a = Math.abs(usd);
  if (a >= 1e9) return `${+(usd / 1e9).toFixed(1)} billion dollars`;
  if (a >= 1e6) return `${+(usd / 1e6).toFixed(1)} million dollars`;
  if (a >= 1e3) return `${Math.round(usd / 1e3)} thousand dollars`;
  return `${Math.round(usd)} dollars`;
}

/** Extra words after the visible ticker in a tile's accessible name. */
export function tileNameDetail(r: BoardRow, now: number): string {
  const parts: string[] = [];
  const tier = activeTier(r, now);
  if (redFlag(r)) parts.push(`red flags, safety ${r.safety!.score}`);
  if (r.collapsed) parts.push(`collapsed, ${Math.round(r.drawdownPct ?? 80)}% below its peak`);
  if (tier) parts.push(`signal ${tier}`);
  else if (!redFlag(r) && !r.collapsed) parts.push('no signal');
  const w = realWarnings(r).length;
  if (w) parts.push(`${w} untested warning${w === 1 ? '' : 's'}`);
  const mv = mcView(r);
  parts.push(mv === 'hidden' ? 'market cap unreliable' : mv === 'mayhem-not-sent' ? 'market cap not sent yet' : `market cap ${spokenMoney(r.mcUsd)}`);
  parts.push('open details');
  return `, ${parts.join(', ')}`;
}

/** Known dead: the trade feed saw no trades and no volume in 5 minutes. Unknown activity is not "dead". */
export const isDead = (r: BoardRow) => r.vol5mUsd === 0 && (r.buys5m ?? 0) === 0 && (r.sells5m ?? 0) === 0 && r.buys5m !== null;

// ── In-browser history (charts) ────────────────────────────────────────────
/**
 * Price runs: one entry per stretch of identical prices. `p` is the coin's own price measure: market cap in SOL for
 * coins on the bonding curve (it moves only when someone trades), USD for DexScreener rows (graduated coins, priced
 * in USD). `v` is the latest market cap in USD for that run. `n` is how many refreshes saw it. A quiet coin is one
 * run however long the page is open, so every coin on the board can be recorded.
 */
export type Run = {
  t0: number;
  t1: number;
  p: number;
  v: number;
  n: number;
  /** Trades and SOL volume in this run, when it came from the server's trade-level history (not the 3 s board). */
  k?: number;
  vol?: number;
  /**
   * From the server (before this page was open): 'trades' = the recorder's trade feed, 'snapshots' = its 1/5-minute
   * snapshots, 'board' = the board's own value every refresh (coins priced from DexScreener).
   */
  src?: ServerSrc;
};
export type ServerSrc = 'trades' | 'snapshots' | 'board';
/**
 * One coin's history. `start` is when the history begins (this page's first sight, or earlier server data);
 * `ver` changes whenever runs change; `seededUntil`: runs before this time came from the server.
 */
export type History = { runs: Run[]; start: number; ver: number; seededUntil?: number };

/** A run as the server sends it: [t0, t1, p, n, trades?, volSol?], times relative to `base`. */
export type WireRun = [number, number, number, number] | [number, number, number, number, number, number];

/** Server runs as page runs. Recorder sources are SOL (v from the SOL price); 'board' runs are USD, as on the page. */
export function fromWire(runs: WireRun[], base: number, solUsd: number, src: ServerSrc): Run[] {
  return runs.map((w) => ({ t0: w[0] + base, t1: w[1] + base, p: w[2], v: src === 'board' ? w[2] : w[2] * solUsd, n: w[3], src, ...(w.length === 6 ? { k: w[4], vol: w[5] } : {}) }));
}

/**
 * Put server runs in front of what this page recorded: only the part before the page's first run is kept (the page's
 * own record wins where both exist), cut runs keep their share of samples. Creates the entry if the board hasn't
 * loaded yet. Mutates `h`.
 */
export function seedHistory(h: Map<string, History>, mint: string, server: Run[], now: number): void {
  if (!server.length) return;
  let e = h.get(mint);
  if (!e) {
    e = { runs: [], start: now, ver: 0 };
    h.set(mint, e);
  }
  const firstOwn = e.runs.find((r) => !r.src)?.t0 ?? Infinity;
  const before = e.runs.filter((r) => r.src && r.t1 < Math.min(firstOwn, server[0].t0));
  const add: Run[] = [];
  for (const r of server) {
    if (r.t0 >= firstOwn) break;
    if (r.t1 < firstOwn) add.push({ ...r });
    else {
      const t1 = firstOwn - 1;
      const n = r.n > 1 ? Math.max(1, Math.round(r.n * ((t1 - r.t0) / Math.max(1, r.t1 - r.t0)))) : 1;
      add.push({ ...r, t1, n, k: undefined, vol: undefined });
    }
  }
  if (!add.length) return;
  e.runs = [...before, ...add, ...e.runs.filter((r) => !r.src)];
  e.start = Math.min(e.start, e.runs[0].t0);
  e.seededUntil = Math.max(e.seededUntil ?? 0, add[add.length - 1].t1 + 1);
  e.ver++;
}
export const HISTORY_MS = 60 * MIN;
/** A longer pause between refreshes (tab hidden, frozen, offline) ends a run, so the gap stays empty. */
const GAP_MS = 10_000;

/** Price measure for one board row (see Run). Null when the market cap can't be used. */
export function priceOf(r: BoardRow, solUsd: number | null): { v: number; p: number } | null {
  if (r.mcUsd === null || !(r.mcUsd > 0) || (r.mcIssue && !r.mayhem)) return null;
  if (r.source === 'dexscreener' || !solUsd) return { v: r.mcUsd, p: r.mcUsd };
  // Round to the recorder's own precision so float noise from the USD conversion isn't a "trade".
  return { v: r.mcUsd, p: Math.round((r.mcUsd / solUsd) * 1e4) / 1e4 };
}

/**
 * Adds this refresh for every coin in the board data, whether on screen or not. Keeps up to 60 minutes per coin.
 * A coin's history is dropped when it is no longer in the board data, unless it is still shown (`shown`: a tile
 * that stays in place as "left the board", or the open pop-up); it is then frozen and dropped once no longer shown.
 * Mutates `h`.
 */
export function recordHistory(h: Map<string, History>, rows: BoardRow[], now: number, solUsd: number | null = null, shown: ReadonlySet<string> = new Set(), gap = GAP_MS): void {
  const onBoard = new Set<string>();
  const cutoff = now - HISTORY_MS;
  for (const r of rows) {
    onBoard.add(r.mint);
    const q = priceOf(r, solUsd);
    if (!q) continue;
    let e = h.get(r.mint);
    if (!e) {
      e = { runs: [], start: now, ver: 0 };
      h.set(r.mint, e);
    }
    const last = e.runs[e.runs.length - 1];
    if (last && now <= last.t1) continue;
    if (last && !last.src && last.p === q.p && now - last.t1 <= gap) {
      last.t1 = now;
      last.v = q.v;
      last.n++;
    } else e.runs.push({ t0: now, t1: now, p: q.p, v: q.v, n: 1 });
    while (e.runs.length && e.runs[0].t1 < cutoff) e.runs.shift();
    if (e.runs.length && e.runs[0].t0 < cutoff) {
      const r0 = e.runs[0];
      r0.n = Math.max(1, Math.round(r0.n * ((r0.t1 - cutoff) / Math.max(1, r0.t1 - r0.t0))));
      r0.t0 = cutoff;
    }
    if (e.start < cutoff) e.start = cutoff;
    e.ver++;
  }
  for (const m of h.keys()) if (!onBoard.has(m) && !shown.has(m)) h.delete(m);
}

/** Price measure at time t (the run that started last at or before t); null before history starts. */
export function priceAt(runs: Run[], t: number): number | null {
  if (!runs.length || t < runs[0].t0) return null;
  let p: number | null = null;
  for (const r of runs) {
    if (r.t0 > t) break;
    p = r.p;
  }
  return p;
}

/** Change (%) of the coin's price from `ms` ago to the latest value; null when history is too short. */
export function changeOver(h: History | undefined, ms: number): number | null {
  if (!h || !h.runs.length) return null;
  const last = h.runs[h.runs.length - 1];
  const ref = priceAt(h.runs, last.t1 - ms);
  return ref && ref > 0 ? ((last.p - ref) / ref) * 100 : null;
}

/** True when the price never moved while this page watched (nobody traded). */
export const isFlat = (h: History | undefined) => !h || h.runs.every((r) => r.p === h.runs[0].p);

/** Time of the latest price change this page saw (null if none). */
export function lastChangeAt(h: History | undefined): number | null {
  if (!h) return null;
  for (let i = h.runs.length - 1; i > 0; i--) if (h.runs[i].p !== h.runs[i - 1].p) return h.runs[i].t0;
  return null;
}

/**
 * How to show a coin's market cap and curve. Checked 20 Dec against DexScreener: for mayhem coins flagged
 * "inconsistent" the market cap matched (23 of 24) and only the curve % was wrong (standard-curve fallback), so
 * only the curve is unknown. Other flagged coins: the market cap itself is unreliable and stays hidden.
 * The board currently blanks the market cap of every flagged coin; a mayhem coin then says so plainly.
 */
export type McView = 'ok' | 'curve-unknown' | 'mayhem-not-sent' | 'hidden';
export function mcView(r: BoardRow): McView {
  if (!r.mcIssue) return 'ok';
  if (r.mayhem) return r.mcUsd !== null ? 'curve-unknown' : 'mayhem-not-sent';
  return 'hidden';
}

/** Change with sign and arrow, so it never relies on colour: "▲ +2.1%", "▼ −1.3%", "0.0%". */
export function changeText(v: number, digits = 1): string {
  const r = Number(v.toFixed(digits));
  if (r === 0) return `${(0).toFixed(digits)}%`;
  return `${r > 0 ? '▲ +' : '▼ −'}${Math.abs(r).toFixed(digits)}%`;
}

/** The board's own sign of a trade in about the last 5 minutes (no last-trade time is sent). */
export const boardTraded5m = (r: BoardRow) => (r.buys5m ?? 0) + (r.sells5m ?? 0) > 0 || (r.vol5mUsd ?? 0) > 0 || (r.change5m !== null && r.change5m !== 0);

/**
 * Text over a flat chart: no trade moved the price while this page watched. When the board's 5-minute data says the
 * coin traded (buys5m / sells5m / vol5mUsd for DexScreener rows; change5m, the recorder's 5-minute market-cap change,
 * for curve coins), the trade came after "5 minutes ago" and before this page started watching, so the text gives
 * that window: "Last traded ~2–5 min ago". With no usable window: "Traded in the last 5 min".
 */
export function flatText(r: BoardRow, h: History | undefined, now: number = Date.now()): string | null {
  if (!isFlat(h) || !h?.runs.length) return null;
  if (r.source === 'dexscreener') {
    return (r.buys5m ?? 0) + (r.sells5m ?? 0) > 0 ? 'Traded in the last 5 min · price updates about every minute' : 'No price change yet · updates about every minute';
  }
  const createdAfterStart = r.createdAt !== null && r.createdAt >= h.start - 5_000;
  if (createdAfterStart) return 'No trades yet';
  const watched = Math.floor((now - h.start) / 60_000);
  if (boardTraded5m(r) && watched < 5) return watched >= 1 ? `Last traded ~${watched}–5 min ago` : 'Traded in the last 5 min';
  if (r.buys5m === 0 && r.sells5m === 0) return 'No trades yet';
  return 'No trades since you opened the page';
}

// ── Activity ───────────────────────────────────────────────────────────────
export const ACTIVE_MS = 5 * MIN;
/**
 * Active = at least one trade in about the last 5 minutes, from what the board already has: buys or sells in the
 * 5-minute window, 5-minute volume above zero, a non-zero 5-minute price change (prices move only on trades), or a
 * price change this page saw in the last 5 minutes.
 */
export function isActive(r: BoardRow, h: History | undefined, now: number): boolean {
  const c = lastChangeAt(h);
  if (c !== null && now - c <= ACTIVE_MS) return true;
  // DexScreener rows carry real 5-minute trade counts.
  if ((r.buys5m ?? 0) + (r.sells5m ?? 0) > 0) return true;
  // Once this page has watched the coin for 5 minutes, its own record is the better evidence: the recorder's
  // 5-minute change comes from snapshots and can lag behind.
  if (h && h.runs.length && now - h.start >= ACTIVE_MS) return false;
  return boardTraded5m(r);
}

/**
 * True when this page's history covers [now - ms, now] without a gap longer than `gap` (a refresh pause, the tab
 * hidden, Manual scans). The server's recent history seeded on load counts.
 */
export function coversLast(h: History | undefined, now: number, ms: number, gap: number): boolean {
  if (!h || !h.runs.length) return false;
  const from = now - ms;
  const runs = h.runs;
  if (runs[0].t0 > from) return false;
  if (now - runs[runs.length - 1].t1 > gap) return false;
  for (let i = runs.length - 1; i > 0; i--) {
    if (runs[i].t0 - runs[i - 1].t1 > gap) return false;
    if (runs[i - 1].t1 < from) break;
  }
  return true;
}

export type Trades5m = 'yes' | 'no' | 'unknown';
/**
 * Did the coin trade in the last 5 minutes? Only "no" when it is known (round 2: hide only those):
 * - DexScreener rows: their real 5-minute buy and sell counts;
 * - recorder coins on the bonding curve: the market cap in SOL moves only when someone trades, so a page history
 *   covering the whole 5 minutes with no price change, while the trade feed is connected, means no trades;
 * - anything else (graduated recorder coins priced from snapshots, coins watched for under 5 minutes, gaps) is
 *   unknown. "yes" when the board or this page saw a trade or a price move in the window.
 */
export function trades5m(r: BoardRow, h: History | undefined, now: number, feedUp: boolean | null, gap: number): Trades5m {
  if (r.buys5m !== null && r.sells5m !== null) return r.buys5m + r.sells5m > 0 ? 'yes' : 'no';
  const c = lastChangeAt(h);
  if (c !== null && now - c <= ACTIVE_MS) return 'yes';
  const covered = coversLast(h, now, ACTIVE_MS, gap);
  if (!covered && r.change5m !== null && r.change5m !== 0) return 'yes';
  if (r.source !== 'recorder' || r.stage === 'graduated' || r.curvePct === null || r.mcIssue) return 'unknown';
  if (feedUp !== true) return 'unknown';
  return covered ? 'no' : 'unknown';
}

/** The market cap did not change at all over the last 5 minutes this page watched (it may still have traded). */
export function flat5m(h: History | undefined, now: number, gap: number): boolean {
  if (!coversLast(h, now, ACTIVE_MS, gap)) return false;
  const c = lastChangeAt(h);
  return c === null || now - c > ACTIVE_MS;
}

// ── Candles ────────────────────────────────────────────────────────────────
/** OHLC per interval from the observed prices; `n` ≈ samples; `r` = USD per price unit at close (for labels). */
export type Candle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  n: number;
  r: number;
  /** Trades and SOL volume, only when every run in the candle carried them (else undefined: not known). */
  k?: number;
  vol?: number;
  /** Any part from the server (before this page was open): which kind (snapshots win, they are the coarser). */
  src?: ServerSrc;
  /** A slot with no sample, drawn as a flat dash at the previous close so the chart stays continuous (fillCandles). */
  filled?: true;
};
export const MIN_CANDLES = 2;

/**
 * Candles with every empty slot between two candles filled by a flat candle at the previous close (`filled`), so
 * candles sit evenly side by side like a trading chart. Nothing new is claimed: a filled slot only says no change
 * was seen there. Very long gaps fill at most `maxFill` slots (the most recent ones before the next candle).
 */
export function fillCandles(candles: readonly Candle[], intervalMs: number, maxFill = 600): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const prev = out[out.length - 1];
    if (prev) {
      const missing = Math.round((c.t - prev.t) / intervalMs) - 1;
      for (let k = Math.max(1, missing - maxFill + 1); k <= missing; k++) {
        out.push({ t: prev.t + k * intervalMs, o: prev.c, h: prev.c, l: prev.c, c: prev.c, n: 0, r: prev.r, filled: true });
      }
    }
    out.push(c);
  }
  return out;
}
/**
 * Each candle opens at the previous candle's close (round 4). Prices only move on trades, so the price at the start
 * of a slot is the last price before it: a coin sampled once a slot (recorder snapshots) then draws bodies for its
 * moves instead of flat dashes. High and low widen to include the open. A new array; the input is not changed.
 */
export function chainOpens(candles: readonly Candle[]): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const prev = out[out.length - 1];
    if (!prev || c.filled) out.push(c);
    else out.push({ ...c, o: prev.c, h: Math.max(c.h, prev.c), l: Math.min(c.l, prev.c) });
  }
  return out;
}
export const realCount = (candles: readonly Candle[]) => candles.reduce((n, c) => n + (c.filled ? 0 : 1), 0);

/**
 * Candles from runs. A run's samples are spread evenly from t0 to t1 (n of them); a candle is made only for an
 * interval that contains at least one sample time, so a sparse run (1-minute snapshots) never fills 30-second
 * intervals with copies, and intervals with no refresh (page hidden, frozen) stay empty. Trades and volume, when a
 * run carries them, belong to the interval where the run starts (the trade that set its price); a candle shows them
 * only if every run in it carried them.
 */
export function buildCandles(runs: Run[], intervalMs: number): Candle[] {
  const out: Candle[] = [];
  for (const run of runs) {
    const dt = run.n > 1 ? (run.t1 - run.t0) / (run.n - 1) : 0;
    const b0 = Math.floor(run.t0 / intervalMs) * intervalMs;
    const b1 = run.n > 1 ? Math.floor(run.t1 / intervalMs) * intervalMs : b0;
    const ratio = run.v / run.p;
    for (let b = b0; b <= b1; b += intervalMs) {
      let n: number;
      if (run.n <= 1) n = 1;
      else {
        // Sample k is at t0 + k·dt; count the k that fall in [b, b + interval).
        const kMin = Math.max(0, Math.ceil((b - run.t0) / dt - 1e-9));
        const kMax = Math.min(run.n - 1, Math.floor((b + intervalMs - run.t0) / dt - 1e-9));
        n = kMax - kMin + 1;
        if (n <= 0) continue;
      }
      const first = b === b0;
      const c = out[out.length - 1];
      if (c && c.t === b) {
        c.h = Math.max(c.h, run.p);
        c.l = Math.min(c.l, run.p);
        c.c = run.p;
        c.n += n;
        c.r = ratio;
        if (run.src && c.src !== 'snapshots') c.src = run.src;
        if (first) {
          c.k = c.k !== undefined && run.k !== undefined ? c.k + run.k : undefined;
          c.vol = c.vol !== undefined && run.vol !== undefined ? c.vol + run.vol : undefined;
        }
      } else out.push({ t: b, o: run.p, h: run.p, l: run.p, c: run.p, n, r: ratio, k: first ? run.k : run.k !== undefined ? 0 : undefined, vol: first ? run.vol : run.vol !== undefined ? 0 : undefined, ...(run.src ? { src: run.src } : {}) });
    }
  }
  return out;
}

/** Smallest visible price range: 1% of the price, so float-level wiggles draw flat and a flat series sits centred. */
export const MIN_RANGE = 0.01;

export interface CandleBar {
  i: number;
  x: number;
  w: number;
  bodyTop: number;
  bodyH: number;
  wickTop: number;
  wickBottom: number;
  up: boolean;
  single: boolean;
  /** Part of the candle (wick or body) is beyond the top / bottom edge and drawn clipped. */
  clipTop: boolean;
  clipBottom: boolean;
  /** Body far bigger than the rest in view (over 4× the typical body): allowed to widen the range only a little. */
  big: boolean;
  /** No sample in this slot: a flat dash at the previous close. */
  filled: boolean;
}

/** A price range in scale space (the price itself, or its logarithm on a log scale). */
export type Range = { lo: number; hi: number };
export const OUTLIER_X = 4;
const HEADROOM = 0.1;
const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};

/**
 * Robust range for the candles in view: from candle bodies (open/close), not wicks, so one spike can't flatten the
 * rest. A body over 4× the typical body in view (median of the other moving bodies) may widen the range only by
 * max(the rest's span, 4× typical body) on each side; it is drawn clipped. 10% headroom top and bottom; at least a 1%
 * range so float-level moves draw flat and a flat series sits centred. Values are never changed, only the view.
 */
export function robustRange(cs: Candle[], log = false): { range: Range; big: Set<number> } {
  const f = log ? Math.log : (v: number) => v;
  const body = cs.map((c) => [f(Math.min(c.o, c.c)), f(Math.max(c.o, c.c))] as const);
  const sizes = body.map(([l, h]) => h - l);
  const moving = sizes.map((x, i) => [x, i] as const).filter(([x]) => x > 0).sort((a, b) => a[0] - b[0]);
  const big = new Set<number>();
  let typical = 0;
  if (moving.length >= 2) {
    // Typical body = median of the moving bodies without the largest, so a single huge one can't set its own bar.
    typical = median(moving.slice(0, -1).map(([x]) => x));
    for (const [x, i] of moving) if (x > OUTLIER_X * typical) big.add(i);
  }
  const normal = body.filter((_, i) => !big.has(i));
  let lo = Math.min(...normal.map(([l]) => l));
  let hi = Math.max(...normal.map(([, h]) => h));
  if (big.size) {
    const allow = Math.max(hi - lo, OUTLIER_X * typical);
    for (const i of big) {
      lo = Math.min(lo, Math.max(body[i][0], lo - allow));
      hi = Math.max(hi, Math.min(body[i][1], hi + allow));
    }
  }
  const mid = (lo + hi) / 2;
  const minSpan = log ? Math.log(1 + MIN_RANGE) : Math.abs(mid) * MIN_RANGE;
  if (hi - lo < minSpan) {
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const pad = (hi - lo) * HEADROOM;
  return { range: { lo: lo - pad, hi: hi + pad }, big };
}

/**
 * Keeps a chart's range steady between refreshes: grows at once when a value in view falls outside it; shrinks only
 * when the robust range is over 25% smaller for 2 refreshes in a row. `reset` (interval, zoom, scroll, scale)
 * applies the new range at once. Returns the range to draw with.
 */
export class StableRange {
  cur: Range | null = null;
  private key = '';
  private tick = -1;
  private shrinkFor = 0;
  update(target: Range, tick: number, reset: string): Range {
    if (!this.cur || reset !== this.key) {
      this.cur = target;
      this.key = reset;
      this.tick = tick;
      this.shrinkFor = 0;
      return this.cur;
    }
    if (tick === this.tick) return this.cur;
    this.tick = tick;
    if (target.lo < this.cur.lo || target.hi > this.cur.hi) {
      this.cur = target;
      this.shrinkFor = 0;
    } else if (target.hi - target.lo < 0.75 * (this.cur.hi - this.cur.lo)) {
      if (++this.shrinkFor >= 2) {
        this.cur = target;
        this.shrinkFor = 0;
      }
    } else this.shrinkFor = 0;
    return this.cur;
  }
}

export type CandleLayout = {
  bars: CandleBar[];
  /** Range drawn (scale space) and the robust range for what is in view. */
  range: Range;
  target: Range;
  /** Price (in the candles' own measure) at the bottom / top edge. */
  lo: number;
  hi: number;
  y: (v: number) => number;
  xOf: (t: number) => number;
  slots: number;
  firstVisible: number | null;
  tEnd: number;
};

/**
 * Fixed-width candles drawn from the right edge, filling leftwards: slot = width + gap pixels, newest interval in
 * the rightmost slot, `offset` slots scrolled back. Vertical range: `opts.range` if given (a held or steadied range),
 * otherwise the robust range of the candles in view. Anything beyond the edges is clipped and flagged.
 */
export function layoutCandles(
  candles: Candle[],
  intervalMs: number,
  widthPx: number,
  heightPx: number,
  candleW: number,
  gap: number,
  offset = 0,
  pad = 3,
  opts: { range?: Range | null; log?: boolean; fit?: number; even?: { min: number; max: number } } = {},
): CandleLayout | null {
  if (realCount(candles) < MIN_CANDLES) return null;
  const log = Boolean(opts.log);
  const f = log ? Math.log : (v: number) => v;
  let slot = candleW + gap;
  let cw = candleW;
  let g = gap;
  const tEnd = candles[candles.length - 1].t;
  // fit (cards): when the candles we have span fewer slots than the width holds, widen the slots so they spread
  // over the whole width (time spacing kept), candles up to `fit` px wide.
  if (opts.fit && offset === 0) {
    const span = Math.round((tEnd - candles[0].t) / intervalMs) + 1;
    if (span < Math.floor(widthPx / slot)) {
      slot = widthPx / span;
      cw = Math.min(opts.fit, Math.max(candleW, slot * 0.6));
      g = slot - cw;
    }
  }
  // even (cards, filled candles): candles side by side with a `gap` px gap, as wide as the width allows for the
  // candles we have, between `min` and `max` px. Few candles stop at `max` and sit at the right; many show the latest.
  if (opts.even && offset === 0) {
    const span = Math.round((tEnd - candles[0].t) / intervalMs) + 1;
    cw = Math.min(opts.even.max, Math.max(opts.even.min, widthPx / span - gap));
    g = gap;
    slot = cw + g;
  }
  const slots = Math.max(1, Math.floor(widthPx / slot + 1e-6));
  // Slot index from the right: 0 = newest interval.
  const fromRight = (t: number) => Math.round((tEnd - t) / intervalMs) - offset;
  const xOf = (t: number) => widthPx - (fromRight(t) + 1) * slot + g / 2;
  const vis = candles.map((c, i) => ({ c, i, k: fromRight(c.t) })).filter((x) => x.k >= 0 && x.k < slots);
  if (!vis.length) {
    const r = opts.range ?? { lo: 0, hi: 1 };
    return { bars: [], range: r, target: r, lo: 0, hi: 1, y: () => heightPx / 2, xOf, slots, firstVisible: null, tEnd };
  }
  const { range: target, big } = robustRange(vis.map((x) => x.c), log);
  const range = opts.range ?? target;
  const H = heightPx - 2 * pad;
  const yRaw = (v: number) => pad + (1 - (f(v) - range.lo) / (range.hi - range.lo)) * H;
  const clamp = (y: number) => Math.max(0, Math.min(heightPx, y));
  const y = (v: number) => clamp(yRaw(v));
  const bars = vis.map(({ c, i }, j) => {
    const top = yRaw(Math.max(c.o, c.c));
    const bot = yRaw(Math.min(c.o, c.c));
    const wt = yRaw(c.h);
    const wb = yRaw(c.l);
    const bt = clamp(top);
    const bb = clamp(bot);
    return {
      i,
      x: xOf(c.t),
      w: cw,
      bodyTop: Math.min(bt, heightPx - 2),
      bodyH: Math.max(2, bb - bt),
      wickTop: clamp(wt),
      wickBottom: clamp(wb),
      up: c.c >= c.o,
      single: c.n < 2,
      clipTop: wt < 0,
      clipBottom: wb > heightPx,
      big: big.has(j),
      filled: Boolean(c.filled),
    };
  });
  const inv = (s: number) => (log ? Math.exp(s) : s);
  const lo = inv(range.lo + ((range.hi - range.lo) * -pad) / H);
  const hi = inv(range.hi + ((range.hi - range.lo) * pad) / H);
  return { bars, range, target, lo, hi, y, xOf, slots, firstVisible: vis[0].i, tEnd };
}

/** Linear map that draws geometry made for range `to` where range `from` would have put it (for a smooth rescale). */
export function rescaleFrom(from: Range, to: Range, heightPx: number, pad = 3): { a: number; b: number } {
  const H = heightPx - 2 * pad;
  const a = (to.hi - to.lo) / (from.hi - from.lo);
  const b = pad + H - (H * (to.lo - from.lo)) / (from.hi - from.lo) - a * (H + pad);
  return { a, b };
}

/** True move of one candle, open to close, in percent (for the readout; never altered by clipping). */
export const candleMove = (c: Candle) => (c.o > 0 ? ((c.c - c.o) / c.o) * 100 : 0);

/** "last 45 s", "last 4 min", "last 1 h" for the span the chart shows. */
export function spanText(ms: number): string {
  if (ms < 60_000) return `last ${Math.max(1, Math.round(ms / 1000))} s`;
  if (ms < 3_600_000) return `last ${Math.round(ms / 60_000)} min`;
  return `last ${(ms / 3_600_000).toFixed(ms % 3_600_000 ? 1 : 0)} h`;
}

/** Events with real timestamps for the pop-up chart: tier reached (peak time) and Telegram calls. */
export function chartEvents(r: BoardRow): { t: number; label: string; kind: 'signal' | 'telegram' }[] {
  const out: { t: number; label: string; kind: 'signal' | 'telegram' }[] = [];
  if (r.signalPeak && r.signalPeak >= 60 && r.signalPeakAt) out.push({ t: Date.parse(r.signalPeakAt), label: `Signal ${r.signalPeak} reached`, kind: 'signal' });
  for (const c of r.telegram?.calls ?? []) out.push({ t: Date.parse(c.at), label: `${c.channel} called${c.trust !== null && c.trust !== undefined ? ` · trust ${c.trust}` : ''}`, kind: 'telegram' });
  return out.sort((a, b) => a.t - b.t);
}

// ── Stable order ───────────────────────────────────────────────────────────
/**
 * The tiles never reorder under the reader. The shown order is kept; coins already shown keep their place (with
 * their latest values, or their last values if they left the board); new matching coins wait as `pending` until
 * "show" (or a sort / filter change) rebuilds the order from `sorted`.
 */
export function stableOrder(prev: string[] | null, sorted: string[], rebuild: boolean): { order: string[]; pending: string[] } {
  // Nothing shown yet (first load, or an empty result): nothing to keep stable, so fill straight in.
  if (!prev || !prev.length || rebuild) return { order: sorted, pending: [] };
  const have = new Set(prev);
  return { order: prev, pending: sorted.filter((m) => !have.has(m)) };
}

/**
 * Traps: red flags and collapsed coins (risk). Coins with no trades are not traps (round 2): they are quiet, and the
 * "no trades in 5 min" toggle hides them where that is known.
 */
export function trapReason(r: BoardRow): 'red-flag' | 'collapsed' | null {
  if (redFlag(r)) return 'red-flag';
  if (r.collapsed) return 'collapsed';
  return null;
}

/** Tier view filter: 0 = any coin, else only coins whose current signal is at least that tier. */
export const TIER_OPTIONS = [0, 80, 90, 95] as const;
export type TierFilter = (typeof TIER_OPTIONS)[number];
export const passesTier = (r: BoardRow, tier: TierFilter, now: number) => tier === 0 || (activeTier(r, now) ?? 0) >= tier;

// ── Round 4: one candle shape, a candle size per coin ──────────────────────
/** Card candles: the same 4 px candle and 1 px gap on every card (never stretched or squeezed). */
export const CARD_CANDLE_W = 4;
export const CARD_CANDLE_GAP = 1;
/** Candle sizes to choose from, smallest first. */
export const AUTO_INTERVALS = [15_000, 30_000, 60_000, 300_000, 900_000, 3_600_000] as const;
/** A size "fills the chart" when at least this share of its slots hold a real candle (a few empty slots are fine). */
export const FILL_SHARE = 0.9;

export const intervalLabel = (ms: number) => (ms < 60_000 ? `${ms / 1000}s` : ms < 3_600_000 ? `${ms / 60_000}m` : `${ms / 3_600_000}h`);

/** How many fixed-size candles fit across `widthPx`. */
export const slotsFor = (widthPx: number, w = CARD_CANDLE_W, gap = CARD_CANDLE_GAP) => Math.max(1, Math.floor((widthPx + gap) / (w + gap)));

/** Runs that end at or after `t` (runs are in time order): a binary search, so a card never walks 24 h of history. */
export function runsFrom(runs: readonly Run[], t: number): Run[] {
  let lo = 0;
  let hi = runs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (runs[mid].t1 < t) lo = mid + 1;
    else hi = mid;
  }
  return runs.slice(Math.max(0, lo - 1)) as Run[];
}

/** A size fills the chart when at least this share of its slots also show a price move (not a repeated value). */
export const MOVE_SHARE = 0.5;

/**
 * Among the newest `slots` slots ending at `now`: how many hold a sample (`real`) and how many show a price move
 * (`moving`: the candle has a range, or opens away from the previous close). A repeated value (a coin priced only at
 * each snapshot, carried forward between them) counts as real but not as moving.
 */
export function windowStats(runs: readonly Run[], intervalMs: number, now: number, slots: number): { real: number; moving: number } {
  const start = Math.floor(now / intervalMs) * intervalMs - (slots - 1) * intervalMs;
  let real = 0;
  let moving = 0;
  let prev: number | null = null;
  for (const c of buildCandles(runsFrom(runs, start - intervalMs), intervalMs)) {
    if (c.t >= start) {
      real++;
      if (c.h !== c.l || (prev !== null && c.o !== prev)) moving++;
    }
    prev = c.c;
  }
  return { real, moving };
}
export const realInWindow = (runs: readonly Run[], intervalMs: number, now: number, slots: number) => windowStats(runs, intervalMs, now, slots).real;

/**
 * The candle size for one chart: the smallest size at which the history fills the chart with real movement (≥ 90%
 * of slots hold a sample and ≥ 50% show a price move). If none does (a young coin, or thin history), the size that
 * shows the most moving candles, smaller on ties. So a busy coin shows 15 s candles and a coin priced every few
 * minutes shows 5 m candles over a longer span, never a flat line of repeats.
 */
export function chooseInterval(runs: readonly Run[], now: number, slots: number, sizes: readonly number[] = AUTO_INTERVALS): number {
  let best = sizes[0];
  let bestN = -1;
  for (const ms of sizes) {
    const { real, moving } = windowStats(runs, ms, now, slots);
    if (real >= Math.ceil(slots * FILL_SHARE) && moving >= Math.ceil(slots * MOVE_SHARE)) return ms;
    if (moving > bestN) {
      best = ms;
      bestN = moving;
    }
  }
  return best;
}

/**
 * The candles drawn on a card: the newest `slots` slots ending at `now`, empty slots inside the span filled with
 * flat dashes at the previous close (so the candles stay evenly spaced). Empty space is left only before the first
 * real candle, on the left.
 */
export function windowCandles(runs: readonly Run[], intervalMs: number, now: number, slots: number): Candle[] {
  const start = Math.floor(now / intervalMs) * intervalMs - (slots - 1) * intervalMs;
  const all = buildCandles(runsFrom(runs, start - intervalMs), intervalMs);
  const i = all.findIndex((c) => c.t >= start);
  if (i < 0) return [];
  // The candle just before the window gives the first one its open.
  return chainOpens(fillCandles(all.slice(Math.max(0, i - 1)), intervalMs)).filter((c) => c.t >= start);
}

/**
 * When nothing moved: the time span (ms) of the drawn candles if every real candle has the same price, else null.
 * Such a chart shows a note ("No price change in the last 25 min") instead of a line of dashes.
 */
export function flatSpan(candles: readonly Candle[], now: number): number | null {
  const real = candles.filter((c) => !c.filled);
  if (real.length < 2) return null;
  const p = real[0].o;
  for (const c of real) if (c.h !== p || c.l !== p || c.o !== p || c.c !== p) return null;
  return Math.max(0, now - real[0].t);
}

/** "25 min", "3 h 10 min", "1 h": a span in words. */
export function spanWords(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Older server history (snapshots) in front of the page's own history: only the part before the page's first run. */
export function withOlder(history: History | undefined, older: readonly Run[] | null | undefined): History | undefined {
  if (!older?.length) return history;
  const first = history?.runs[0]?.t0 ?? Infinity;
  const pre = older.filter((r) => r.t1 < first);
  if (!pre.length) return history;
  const runs = [...pre, ...(history?.runs ?? [])];
  return { runs, start: runs[0].t0, ver: (history?.ver ?? 0) + pre.length * 1e6, seededUntil: history?.seededUntil ?? (history?.runs[0]?.t0 ?? pre[pre.length - 1].t1 + 1) };
}
