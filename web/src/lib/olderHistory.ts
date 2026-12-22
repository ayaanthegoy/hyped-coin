/**
 * Older history for card charts (round 4): the recorder's snapshots from GET /api/coin/:mint/history (B1; 1-minute
 * snapshots in a coin's first hour, 5-minute after, up to 24 h). Fetched only for cards on screen, at most 4 at a
 * time, kept 2 minutes. Servers without the endpoint answer 404 and the card charts use the board's own history.
 * DexScreener rows aren't fetched (their history is in USD and isn't served for most of them).
 */
import { useEffect, useMemo, useState } from 'react';
import { fromWire, type Run, type WireRun } from './coinView';

type Entry = { base: number; runs: WireRun[]; at: number } | { missing: true; at: number };
const TTL_MS = 120_000;
const MAX_PARALLEL = 4;
const cache = new Map<string, Entry>();
const waiting: string[] = [];
const listeners = new Map<string, Set<() => void>>();
let running = 0;
let endpointMissing = false;

function notify(mint: string) {
  for (const f of listeners.get(mint) ?? []) f();
}

function pump() {
  while (running < MAX_PARALLEL && waiting.length) {
    const mint = waiting.shift()!;
    running++;
    fetch(`/api/coin/${mint}/history`)
      .then(async (r) => {
        if (r.ok) {
          const d = (await r.json()) as { base: number; runs: WireRun[] };
          cache.set(mint, { base: d.base, runs: d.runs, at: Date.now() });
        } else {
          if (r.status === 404 && (await r.json().catch(() => null))?.error === 'No history on this server') endpointMissing = true;
          cache.set(mint, { missing: true, at: Date.now() });
        }
      })
      .catch(() => cache.set(mint, { missing: true, at: Date.now() }))
      .finally(() => {
        running--;
        notify(mint);
        pump();
      });
  }
}

function want(mint: string) {
  if (endpointMissing || waiting.includes(mint)) return;
  const e = cache.get(mint);
  if (e && Date.now() - e.at < TTL_MS) return;
  waiting.push(mint);
  pump();
}

/** The coin's older runs (page units) while `on` (card visible, recorder row, SOL price known); null until loaded. */
export function useOlderHistory(mint: string, on: boolean, solUsd: number | null): Run[] | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!on) return;
    const f = () => bump((n) => n + 1);
    let set = listeners.get(mint);
    if (!set) listeners.set(mint, (set = new Set()));
    set.add(f);
    want(mint);
    const t = window.setInterval(() => want(mint), TTL_MS);
    return () => {
      set!.delete(f);
      window.clearInterval(t);
    };
  }, [mint, on]);
  const e = on ? cache.get(mint) : undefined;
  // Same array until the entry is refetched (cards re-render every board tick).
  return useMemo(() => (!e || 'missing' in e || !solUsd ? null : fromWire(e.runs, e.base, solUsd, 'snapshots')), [e, solUsd]);
}
