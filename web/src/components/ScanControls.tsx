/**
 * Inline scan controls for the filter row: an auto-scan picker (X tabs only),
 * a live countdown / freshness line, and a round "Scan now" refresh button.
 */
import { SCAN_TIMEOUT_MS } from '../lib/display';
import { useEffect, useRef, useState } from 'react';
import type { ScanIntervalSettings, ScanMode, ScanNowResponse } from '../../../shared/types';
import { useNow } from '../hooks/useNow';
import { countdown, timeAgo } from '../lib/format';
import { PillSelect } from './Controls';

const PRESETS = [
  { value: 0, label: 'My auto-scan: off' },
  { value: 300, label: 'My auto-scan: every 5 min' },
  { value: 900, label: 'My auto-scan: every 15 min' },
  { value: 1800, label: 'My auto-scan: every 30 min' },
];

/** The feed tabs refresh on the server by themselves. */
const FEED_CADENCE: Partial<Record<ScanMode, string>> = { pumpfun: 'Auto-scan: every 20 s', 'token-sales': 'Auto-scan: every 30 min' };

type ScanState = 'idle' | 'starting' | 'scanning' | 'done' | 'error';

export function ScanControls({ mode, lastScanAt }: { mode: ScanMode | null; lastScanAt: string | null }) {
  const now = useNow(1000);
  const [settings, setSettings] = useState<ScanIntervalSettings | null>(null);
  const [scan, setScan] = useState<ScanState>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>();
  const xMode = mode === 'hype' || mode === 'x-launches';

  const load = () =>
    fetch('/api/settings/interval')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((s: ScanIntervalSettings) => (setSettings(s), s));

  useEffect(() => {
    load().catch(() => undefined);
    return () => window.clearTimeout(timer.current);
  }, []);

  const flash = (state: ScanState, text: string | null, ms = 5_000) => {
    setScan(state);
    setMsg(text);
    timer.current = window.setTimeout(() => (setScan('idle'), setMsg(null)), ms);
  };

  /** While an X scan runs, check every 3s until it finishes; after SCAN_TIMEOUT_MS it is shown as failed (Phase 1.11). */
  const watch = (startedAt = Date.now()) => {
    timer.current = window.setTimeout(async () => {
      if (Date.now() - startedAt > SCAN_TIMEOUT_MS) return flash('error', 'Check failed — retry', 15_000);
      try {
        const s = await load();
        if (s.scanning) return watch(startedAt);
        flash('done', 'Scan finished');
      } catch {
        watch(startedAt);
      }
    }, 3_000);
  };

  const scanNow = async () => {
    window.clearTimeout(timer.current);
    setScan('starting');
    setMsg(null);
    try {
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const r = body as ScanNowResponse;
      if (!r.live) return flash('done', r.source === 'simulator' ? 'Simulator scan done' : 'Refreshed');
      setScan('scanning');
      load().catch(() => undefined);
      setMsg(r.status === 'already-running' ? 'Scan already running…' : 'Scanning X…');
      watch();
    } catch (err) {
      flash('error', (err as Error).message === 'Failed to fetch' ? 'Backend offline' : (err as Error).message, 8_000);
    }
  };

  const changeInterval = async (intervalSeconds: number) => {
    try {
      const res = await fetch('/api/settings/interval', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intervalSeconds }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setSettings(body);
    } catch (err) {
      flash('error', (err as Error).message, 8_000);
    }
  };

  // Countdown / freshness line.
  let status: string;
  if (msg) status = msg;
  else if (xMode && settings?.live) {
    const every = settings.intervalSeconds;
    const last = settings.lastScrapeAt ? Date.parse(settings.lastScrapeAt) : null;
    const mine = settings.mine ?? settings.defaultSeconds;
    if (settings.scanning) status = 'Scanning X…';
    else if (every && mine !== every) status = `${last && last + every * 1000 > now ? `Next scan in ${countdown(last + every * 1000 - now)}` : 'Next scan any moment'} (another viewer scans more often)`;
    else if (!every) status = last ? `Last scan ${timeAgo(settings.lastScrapeAt, now)}` : 'Not scanned yet';
    else if (!last) status = 'First scan starting…';
    else status = last + every * 1000 > now ? `Next scan in ${countdown(last + every * 1000 - now)}` : 'Next scan any moment';
  } else status = lastScanAt ? `Updated ${timeAgo(lastScanAt, now)}` : 'Waiting for data…';

  const cooldownMs = settings?.scanCooldownUntil ? Date.parse(settings.scanCooldownUntil) - now : 0;
  // After a time-out the button is usable again, so "retry" is possible even if the server still reports a scan.
  const busy = scan === 'starting' || scan === 'scanning' || Boolean(settings?.scanning && xMode && scan !== 'error');
  const cooling = xMode && Boolean(settings?.live) && cooldownMs > 0 && !busy;
  const tone = scan === 'error' ? 'text-red-400' : scan === 'done' ? 'text-emerald-400' : 'text-slate-400';

  return (
    <div className="flex items-center gap-2">
      {xMode && settings?.live && (
        <PillSelect
          label="Auto-scan X"
          value={(() => {
            const mine = settings.mine ?? settings.defaultSeconds;
            return PRESETS.some((p) => p.value === mine) ? mine : 300;
          })()}
          options={PRESETS}
          onChange={changeInterval}
        />
      )}
      {mode && FEED_CADENCE[mode] && (
        <span className="rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400" title="This tab refreshes automatically; Scan now refreshes it immediately.">
          {FEED_CADENCE[mode]}
        </span>
      )}
      <span className={`num max-w-[14rem] truncate text-xs ${tone}`} aria-live="polite" title={status}>
        {status}
      </span>
      <button
        type="button"
        onClick={scanNow}
        disabled={busy || cooling}
        title={cooling ? 'You can start another X scan when the timer runs out' : 'Scan now'}
        className="hc-btn-lime hc-btn-sm shrink-0 disabled:cursor-wait disabled:opacity-80"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}>
          <path
            fillRule="evenodd"
            d="M15.31 4.69A7 7 0 0 0 3.06 9.25a.75.75 0 0 0 1.49.18 5.5 5.5 0 0 1 9.68-2.86l-1.4.01a.75.75 0 0 0 .01 1.5l3.18-.02a.75.75 0 0 0 .75-.75l-.02-3.18a.75.75 0 0 0-1.5.01l.01 1.55ZM16.94 10.75a.75.75 0 0 0-.84.66 5.5 5.5 0 0 1-9.68 2.86l1.4-.01a.75.75 0 1 0-.01-1.5l-3.18.02a.75.75 0 0 0-.75.75l.02 3.18a.75.75 0 0 0 1.5-.01l-.01-1.55a7 7 0 0 0 12.21-4.56.75.75 0 0 0-.66-.84Z"
            clipRule="evenodd"
          />
        </svg>
        {busy ? 'Scanning…' : cooling ? `Scan in ${Math.ceil(cooldownMs / 1000)}s` : 'Scan now'}
      </button>
    </div>
  );
}
