/**
 * One live source for the Pump.fun screen: the board (every 3 s) and current signals (every 15 s), shared by the
 * radar, contact panel, ticker, feed and list. Freeze stops every request and every change; it is remembered.
 * New coins wait behind "N new coins — show" so the list never changes under the reader.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardResponse, BoardRow, SignalRow } from '../../../shared/types';
import { activeTier, bufferRows, diffEvents, mergeEvents, seedEvents, type SonarEvent } from '../lib/sonar';

const FREEZE_KEY = 'hc-freeze';
const BOARD_MS = 3_000;
const SIGNALS_MS = 15_000;

function readFreeze(): boolean {
  try {
    return localStorage.getItem(FREEZE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface BoardFeed {
  data: BoardResponse | null;
  /** Board rows the list may show (new coins held back until "show"). */
  listRows: BoardRow[];
  pending: number;
  showPending: () => void;
  signals: SignalRow[];
  events: SonarEvent[];
  /** Newest events since the page opened (for the polite announcer). */
  fresh: SonarEvent[];
  /** `${mint}:${tier}` → when this page saw the tier appear (when the data has no time for it). */
  seen: Map<string, number>;
  error: string | null;
  frozen: boolean;
  setFrozen: (v: boolean) => void;
  /** Time of the data on screen (the frozen moment while frozen). */
  now: number;
  /** Last row seen per mint, so a coin that drops off the board can still be opened. */
  lastRows: Map<string, BoardRow>;
}

export function useBoardFeed(): BoardFeed {
  const [data, setData] = useState<BoardResponse | null>(null);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozenState] = useState(readFreeze);
  const [events, setEvents] = useState<SonarEvent[]>([]);
  const [fresh, setFresh] = useState<SonarEvent[]>([]);
  const [shown, setShown] = useState<Set<string> | null>(null);
  const [now, setNow] = useState(Date.now());
  const prev = useRef<Map<string, BoardRow> | null>(null);
  const seen = useRef(new Map<string, number>());
  const lastRows = useRef(new Map<string, BoardRow>());

  const setFrozen = useCallback((v: boolean) => {
    setFrozenState(v);
    try {
      localStorage.setItem(FREEZE_KEY, v ? '1' : '0');
    } catch {
      /* storage blocked */
    }
  }, []);

  const apply = useCallback((d: BoardResponse) => {
    const t = Date.now();
    const p = prev.current;
    if (!p) {
      setEvents(seedEvents(d.rows, t));
      setShown(new Set(d.rows.map((r) => r.mint)));
    } else {
      for (const r of d.rows) {
        const tier = activeTier(r, t);
        if (tier && !seen.current.has(`${r.mint}:${tier}`) && (activeTier(p.get(r.mint) ?? r, t) ?? 0) < tier) seen.current.set(`${r.mint}:${tier}`, t);
      }
      const add = diffEvents(p, d.rows, t);
      if (add.length) {
        setEvents((e) => mergeEvents(e, add));
        setFresh(add);
      }
    }
    prev.current = new Map(d.rows.map((r) => [r.mint, r]));
    for (const r of d.rows) lastRows.current.set(r.mint, r);
    setData(d);
    setError(null);
    setNow(t);
  }, []);

  useEffect(() => {
    if (frozen) return;
    let stop = false;
    const load = () =>
      fetch('/api/board')
        .then(async (r) => {
          if (!r.ok) throw new Error(r.status === 403 ? 'Your plan does not include this board.' : `Server error ${r.status}`);
          return (await r.json()) as BoardResponse;
        })
        .then((d) => !stop && apply(d))
        .catch((e: Error) => !stop && setError(e.message));
    void load();
    const t = window.setInterval(load, BOARD_MS);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [frozen, apply]);

  useEffect(() => {
    if (frozen) return;
    let stop = false;
    const load = () =>
      fetch('/api/signals?min=60')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { rows: SignalRow[] } | null) => !stop && d && setSignals(d.rows))
        .catch(() => undefined);
    void load();
    const t = window.setInterval(load, SIGNALS_MS);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [frozen]);

  const { rows: listRows, pending } = bufferRows(data?.rows ?? [], shown);
  const showPending = useCallback(() => setShown(new Set((prev.current ?? new Map()).keys())), []);

  return { data, listRows, pending: pending.length, showPending, signals, events, fresh, seen: seen.current, error, frozen, setFrozen, now, lastRows: lastRows.current };
}
