/**
 * One live source for the Pump.fun screen: the board, every 3 s. Freeze stops every request and every change; it is
 * remembered. Each refresh also extends the in-browser market-cap history for the coins in view, the watched coins
 * and the open coin (at most 10 minutes each); history for coins that leave the view is dropped.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardResponse, BoardRow } from '../../../shared/types';
import { recordHistory, type Point } from '../lib/coinView';

const FREEZE_KEY = 'hc-freeze';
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
  history: Map<string, Point[]>;
  /** Coins whose history is kept: set by the board (tiles in view) and the pop-up (open coin). */
  setKeep: (mints: Set<string>) => void;
}

export function useBoardFeed(): BoardFeed {
  const [data, setData] = useState<BoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozenState] = useState(readFreeze);
  const [now, setNow] = useState(Date.now());
  const lastRows = useRef(new Map<string, BoardRow>());
  const history = useRef(new Map<string, Point[]>());
  const keep = useRef(new Set<string>());
  const latest = useRef<{ rows: BoardRow[]; t: number; solUsd: number | null } | null>(null);

  const setFrozen = useCallback((v: boolean) => {
    setFrozenState(v);
    try {
      localStorage.setItem(FREEZE_KEY, v ? '1' : '0');
    } catch {
      /* storage blocked */
    }
  }, []);

  const setKeep = useCallback((mints: Set<string>) => {
    const added = [...mints].filter((m) => !keep.current.has(m));
    keep.current = mints;
    // Coins that left the view lose their history straight away.
    for (const m of [...history.current.keys()]) if (!mints.has(m)) history.current.delete(m);
    // Coins that just came into view start from the data already on screen, not from the next refresh.
    const l = latest.current;
    if (l && added.length) {
      const add = new Set(added);
      recordHistory(history.current, l.rows.filter((r) => add.has(r.mint)), mints, l.t, l.solUsd);
    }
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
        .then((d) => {
          if (stop) return;
          const t = Date.now();
          for (const row of d.rows) lastRows.current.set(row.mint, row);
          recordHistory(history.current, d.rows, keep.current, t, d.solUsd);
          latest.current = { rows: d.rows, t, solUsd: d.solUsd };
          setData(d);
          setError(null);
          setNow(t);
        })
        .catch((e: Error) => !stop && setError(e.message));
    void load();
    const t = window.setInterval(load, BOARD_MS);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [frozen]);

  return { data, error, frozen, setFrozen, now, lastRows: lastRows.current, history: history.current, setKeep };
}
