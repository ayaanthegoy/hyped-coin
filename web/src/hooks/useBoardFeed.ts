/**
 * One live source for the Pump.fun screen: the board, every 3 s (Live), 15 s (Slow) or only on "Scan now" (Manual).
 * Manual and Freeze stop the timer itself, so no request is made between scans. Mode and freeze are remembered. Each refresh also extends the in-browser price history of every coin in the board data, on screen or
 * not (up to 60 minutes each, as price runs); a coin's history is dropped only when it leaves the board data.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardResponse, BoardRow } from '../../../shared/types';
import { fromWire, recordHistory, seedHistory, type History, type ServerSrc, type WireRun } from '../lib/coinView';
import { cooldownLeft, gapMs, parseMode, pollMs, type ScanMode } from '../lib/scan';

const FREEZE_KEY = 'hc-freeze';
const MODE_KEY = 'hc-scan-mode';
export const BOARD_MS = 3_000;

function readFreeze(): boolean {
  try {
    return localStorage.getItem(FREEZE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface BoardFeed {
  data: BoardResponse | null;
  error: string | null;
  frozen: boolean;
  setFrozen: (v: boolean) => void;
  /** Time of the data on screen (the frozen moment while frozen). */
  now: number;
  /** Last row seen per mint, so a coin that drops off the board keeps its tile and pop-up. */
  lastRows: Map<string, BoardRow>;
  history: Map<string, History>;
  /** When this page started recording (for "You opened the page here"). */
  openedAt: number;
  /** Coins currently shown (tiles and the open pop-up): their history is kept if they leave the board. */
  setShown: (mints: Set<string>) => void;
  /** Coins whose charts were filled from the server's recent history on load (0: none, or not yet). */
  seeded: number;
  /** Round trip of the last board request (request sent to data parsed), in ms. */
  latencyMs: number | null;
  mode: ScanMode;
  setMode: (m: ScanMode) => void;
  /** Fetch the board now (any mode, frozen too). Ignored while a scan runs or within 2 s of the last one. */
  scanNow: () => void;
  scanning: boolean;
  /** When the last "Scan now" started (automatic polls don't count); for the 2 s cooldown. */
  lastScanAt: number | null;
  /** Board requests made since the page opened (for checking that Manual really stops polling). */
  requests: number;
}

export function useBoardFeed(): BoardFeed {
  const [data, setData] = useState<BoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatency] = useState<number | null>(null);
  const [frozen, setFrozenState] = useState(readFreeze);
  const [now, setNow] = useState(Date.now());
  const lastRows = useRef(new Map<string, BoardRow>());
  const history = useRef(new Map<string, History>());
  const openedAt = useRef(Date.now());
  const shown = useRef<Set<string>>(new Set());
  const setShown = useCallback((m: Set<string>) => {
    shown.current = m;
  }, []);

  const [mode, setModeState] = useState<ScanMode>(() => {
    try {
      return parseMode(localStorage.getItem(MODE_KEY));
    } catch {
      return 'live';
    }
  });
  const setMode = useCallback((m: ScanMode) => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* storage blocked */
    }
  }, []);
  const [scanning, setScanning] = useState(false);
  const [lastScanAt, setLastScanAt] = useState<number | null>(null);
  const [requests, setRequests] = useState(0);
  const inFlight = useRef(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const setFrozen = useCallback((v: boolean) => {
    setFrozenState(v);
    try {
      localStorage.setItem(FREEZE_KEY, v ? '1' : '0');
    } catch {
      /* storage blocked */
    }
  }, []);


  // Once, on load: the server's last 5 minutes per board coin, so the charts start full (where the server has it;
  // a server without it answers 404 and the charts build from now, as before).
  const [seeded, setSeeded] = useState(0);
  useEffect(() => {
    let stop = false;
    fetch('/api/recent')
      .then((r) => (r.ok ? (r.json() as Promise<{ base: number; solUsd: number | null; coins: [string, WireRun[], ServerSrc][] }>) : null))
      .then((d) => {
        if (stop || !d || !d.solUsd) return;
        const t = Date.now();
        for (const [mint, runs, src] of d.coins) seedHistory(history.current, mint, fromWire(runs, d.base, d.solUsd, src), t);
        setSeeded(d.coins.length);
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);

  // One board fetch: records history, sets the data. Shared by the timer and Scan now; one at a time.
  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const sent = performance.now();
    setRequests((n) => n + 1);
    try {
      const r = await fetch('/api/board');
      if (!r.ok) throw new Error(r.status === 403 ? 'Your plan does not include this board.' : `Server error ${r.status}`);
      const d = (await r.json()) as BoardResponse;
      const t = Date.now();
      for (const row of d.rows) lastRows.current.set(row.mint, row);
      // Bounded: past 3,000 coins, forget the oldest that are no longer on the board.
      if (lastRows.current.size > 3_000) {
        const on = new Set(d.rows.map((x) => x.mint));
        for (const m of lastRows.current.keys()) {
          if (lastRows.current.size <= 2_000) break;
          if (!on.has(m)) lastRows.current.delete(m);
        }
      }
      recordHistory(history.current, d.rows, t, d.solUsd, shown.current, gapMs(modeRef.current));
      setLatency(Math.round(performance.now() - sent));
      setData(d);
      setError(null);
      setNow(t);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
    }
  }, []);

  const scanNow = useCallback(() => {
    if (inFlight.current || cooldownLeft(lastScanRef.current, Date.now()) > 0) return;
    setScanning(true);
    setLastScanAt(Date.now());
    void load().finally(() => setScanning(false));
  }, [load]);
  const lastScanRef = useRef<number | null>(null);
  lastScanRef.current = lastScanAt;

  // Automatic polling: a real timer only in Live / Slow and not frozen (Manual and Freeze make no requests).
  const every = pollMs(mode, frozen);
  useEffect(() => {
    if (every === null) return;
    void load();
    const t = window.setInterval(() => void load(), every);
    return () => window.clearInterval(t);
  }, [every, load]);

  // Frozen or Manual from the start: still show the board once, so the page isn't empty.
  useEffect(() => {
    if (every === null) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { data, error, frozen, setFrozen, now, lastRows: lastRows.current, history: history.current, openedAt: openedAt.current, setShown, seeded, latencyMs, mode, setMode, scanNow, scanning, lastScanAt, requests };
}
