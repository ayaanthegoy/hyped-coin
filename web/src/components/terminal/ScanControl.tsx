/**
 * Scan control (top bar): the mode (Live 3 s / Slow 15 s / Manual), "Scan now" (spinner while it runs, then
 * "Updated Ns ago"; disabled for 2 s after a scan), and the round trip of the last scan. Shortcuts: R scans now,
 * Space toggles freeze (handled by the screen).
 */
import { useSecond } from '../../hooks/useLive';
import { cooldownLeft, SCAN_MODES, type ScanMode } from '../../lib/scan';
import { cn } from '../../ui/cn';

export function ScanControl({
  mode,
  onMode,
  frozen,
  scanning,
  lastScanAt,
  updatedAt,
  latencyMs,
  error,
  onScan,
}: {
  mode: ScanMode;
  onMode: (m: ScanMode) => void;
  frozen: boolean;
  scanning: boolean;
  lastScanAt: number | null;
  /** Time of the data on screen. */
  updatedAt: number | null;
  latencyMs: number | null;
  error: boolean;
  onScan: () => void;
}) {
  const now = useSecond();
  const wait = cooldownLeft(lastScanAt, now);
  const ago = updatedAt === null ? null : Math.max(0, Math.floor((now - updatedAt) / 1000));
  const agoText = ago === null ? 'not updated yet' : ago < 60 ? `Updated ${ago}s ago` : `Updated ${Math.floor(ago / 60)}m ago`;
  const dot = error ? 'text-down' : frozen || mode === 'manual' ? 'text-warning' : 'text-up';
  const state = error ? 'Disconnected' : frozen ? 'Frozen' : SCAN_MODES.find((m) => m.key === mode)!.label;
  return (
    <div className="flex shrink-0 items-center gap-1.5 font-mono text-xs" role="group" aria-label="Scan">
      <span aria-hidden className={dot}>
        ●
      </span>
      <label className="sr-only" htmlFor="scan-mode">
        Scan mode
      </label>
      <select
        id="scan-mode"
        value={mode}
        onChange={(e) => onMode(e.target.value as ScanMode)}
        title={`${state}: ${SCAN_MODES.find((m) => m.key === mode)!.hint}`}
        className="tap h-[30px] rounded border border-line-input bg-bg pl-1.5 pr-1 font-sans text-sm text-fg"
      >
        {SCAN_MODES.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
            {m.key === 'live' ? ' · 3 s' : m.key === 'slow' ? ' · 15 s' : ''}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onScan}
        disabled={scanning || wait > 0}
        aria-keyshortcuts="R"
        title={scanning ? 'Scanning…' : wait > 0 ? 'Just scanned: ready again in a moment' : 'Fetch the board now (shortcut: R)'}
        className={cn(
          'tap inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded border border-line-strong px-2.5 font-sans text-sm text-fg hover:bg-surface-2',
          'disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent',
        )}
      >
        {scanning ? (
          <>
            <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none">
              <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
              <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            Scanning…
          </>
        ) : (
          'Scan now'
        )}
      </button>
      <span className="num hidden whitespace-nowrap text-muted min-[1100px]:inline" role="status" title={latencyMs !== null ? `Last scan took ${latencyMs} ms` : undefined}>
        {error ? <span className="text-down">Disconnected</span> : agoText}
        {latencyMs !== null && <span className="hidden text-subtle min-[1600px]:inline"> · {latencyMs} ms</span>}
      </span>
    </div>
  );
}

/** Amber bar under the top bar while no automatic updates are coming (Manual mode, or frozen). */
export function PausedBar({ frozen, updatedAt, onScan, onResume, scanning, lastScanAt }: { frozen: boolean; updatedAt: number | null; onScan: () => void; onResume: () => void; scanning: boolean; lastScanAt: number | null }) {
  const now = useSecond();
  const scanDisabled = scanning || cooldownLeft(lastScanAt, Date.now()) > 0;
  const ago = updatedAt === null ? null : Math.max(0, Math.floor((now - updatedAt) / 1000));
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/40 bg-warning-soft px-3 py-1.5 text-sm text-warning">
      <span>
        <span aria-hidden>❚❚ </span>
        <strong className="font-semibold">Paused</strong> — Scan now to update
        <span className="num font-mono text-xs">
          {ago !== null && ` · board from ${ago < 60 ? `${ago}s` : `${Math.floor(ago / 60)}m ${ago % 60}s`} ago`}
          {frozen ? ' · frozen (Space to resume)' : ' · Manual mode'}
        </span>
      </span>
      <span className="ml-auto flex gap-2">
        <button type="button" onClick={onScan} disabled={scanDisabled} className="tap h-[26px] rounded border border-warning/60 px-2 text-xs text-warning hover:bg-warning/10 disabled:opacity-60">
          Scan now
        </button>
        <button type="button" onClick={onResume} className="tap h-[26px] rounded border border-warning/60 px-2 text-xs text-warning hover:bg-warning/10">
          {frozen ? 'Resume updates' : 'Switch to Live'}
        </button>
      </span>
    </div>
  );
}
