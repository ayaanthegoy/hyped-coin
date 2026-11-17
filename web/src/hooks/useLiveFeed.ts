/**
 * Subscribes to the backend's Server-Sent Events stream. EventSource
 * reconnects on its own; if the stream stays down we fall back to polling
 * /api/feed with exponential back-off so the dashboard keeps updating.
 * Each dashboard streams its own mode; `planKey` reconnects after a plan change.
 */
import { useEffect, useRef, useState } from 'react';
import type { FeedSnapshot, ScanMode } from '../../../shared/types';

export type ConnectionState = 'connecting' | 'live' | 'polling' | 'offline';

export function useLiveFeed(mode: ScanMode | null, planKey = '') {
  const [snapshot, setSnapshot] = useState<FeedSnapshot | null>(null);
  const [state, setState] = useState<ConnectionState>('connecting');
  const pollTimer = useRef<number>();

  useEffect(() => {
    if (!mode) return;
    let cancelled = false;
    let pollDelay = 5_000;
    setSnapshot((s) => (s && s.mode === mode ? s : null));
    setState('connecting');

    const poll = async () => {
      try {
        const res = await fetch(`/api/feed?mode=${mode}`);
        if (!res.ok) throw new Error(String(res.status));
        if (!cancelled) {
          setSnapshot(await res.json());
          setState((s) => (s === 'live' ? s : 'polling'));
        }
        pollDelay = 5_000;
      } catch {
        if (!cancelled) setState((s) => (s === 'live' ? s : 'offline'));
        pollDelay = Math.min(pollDelay * 2, 60_000);
      }
      if (!cancelled) pollTimer.current = window.setTimeout(poll, pollDelay);
    };

    const es = new EventSource(`/api/stream?mode=${mode}`);
    es.addEventListener('snapshot', (e) => {
      setSnapshot(JSON.parse((e as MessageEvent).data));
      setState('live');
      window.clearTimeout(pollTimer.current);
      pollTimer.current = undefined;
    });
    es.onerror = () => {
      setState((s) => (s === 'live' ? 'connecting' : s));
      // Start polling as a fallback while EventSource keeps retrying.
      if (pollTimer.current === undefined) pollTimer.current = window.setTimeout(poll, 3_000);
    };

    return () => {
      cancelled = true;
      es.close();
      window.clearTimeout(pollTimer.current);
      pollTimer.current = undefined;
    };
  }, [mode, planKey]);

  return { snapshot, state };
}
