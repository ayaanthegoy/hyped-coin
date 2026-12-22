/**
 * Top bar (46 px, bg-2): the candle-H and wordmark, flat section tabs, search with a working "/" shortcut, the scan
 * control (mode, Scan now, last update), the SOL price and the tested odds at 95 in mono, then the buttons, each
 * saying what it does: the signals feed (when the rail is a drawer), "Alerts · N on" (the one lime button),
 * Settings, "Copy link". Below 1280 px the sections move to a second row; below 900 it wraps further.
 */
import { type ReactNode, type RefObject } from 'react';
import { useFlash, useSecond, useUnchangedFor } from '../../hooks/useLive';
import { cn } from '../../ui/cn';
import { TIER_RESULTS } from '../Signals';
import { WalletButton } from '../WalletButton';
import { Wordmark } from './Logo';

export type Section = 'pulse' | 'signals' | 'callers' | 'record';
export const SECTIONS: { key: Section; label: string; hint: string }[] = [
  { key: 'pulse', label: 'Pulse', hint: 'The live board: coins on the curve, in the final stretch and graduated' },
  { key: 'signals', label: 'Signals', hint: 'Coins at a current signal, from the server’s list' },
  { key: 'callers', label: 'Callers', hint: 'Telegram channels and how much to trust their calls' },
  { key: 'record', label: 'Track record', hint: 'How the signal was tested and what it scored' },
];

function IconGear() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="8" cy="8" r="2.2" />
      <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" strokeLinecap="round" />
    </svg>
  );
}

export function TopBar({
  section,
  onSection,
  query,
  onQuery,
  searchRef,
  solUsd,
  solUsdAt,
  scan,
  onAlerts,
  alertsOn,
  alertsFiredNew,
  onSettings,
  onCopyLink,
  upgrade,
  rail,
  nav,
}: {
  section: Section;
  onSection: (s: Section) => void;
  query: string;
  onQuery: (q: string) => void;
  searchRef: RefObject<HTMLInputElement>;
  solUsd: number | null;
  /** When the server fetched solUsd (sent from the post-26 Dec deploy, LIVE_DATA_PLAN B7). */
  solUsdAt: string | null;
  /** The scan control (mode, Scan now, last update). */
  scan: ReactNode;
  onAlerts: () => void;
  /** Alert rules switched on. */
  alertsOn: number;
  /** Alerts fired since the panel was last opened. */
  alertsFiredNew: number;
  onSettings: () => void;
  onCopyLink: () => void;
  upgrade: { label: string; href: string } | null;
  /** Signals feed toggle, shown when the right rail is a drawer (narrower screens). */
  rail?: ReactNode;
  /** Other scan modes, only when beta tabs are built in. */
  nav?: ReactNode;
}) {
  const solRef = useFlash<HTMLSpanElement>(solUsd);
  // The server refreshes the SOL price every 5 min and keeps the last one if a refresh fails. With its fetch time
  // (solUsdAt) the price is stale past 5 min; until the server sends it, no change for 11 min (two missed refreshes).
  // Stale: the price is hidden and its age shown instead.
  const unchanged = useUnchangedFor(solUsd, 11 * 60_000);
  const now = useSecond();
  const fetchedAt = solUsdAt ? Date.parse(solUsdAt) : NaN;
  const solStale = Number.isFinite(fetchedAt) ? (solUsd !== null && now - fetchedAt > 5 * 60_000 ? Math.floor((now - fetchedAt) / 60_000) : null) : unchanged;
  const btn = 'tap inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded border border-line-strong px-2.5 font-sans text-sm text-fg-2 hover:bg-surface-2 hover:text-fg';
  return (
    <header className="z-sticky shrink-0 border-b border-line bg-bg-2">
      <div className="flex min-h-[46px] flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 min-[1280px]:flex-nowrap min-[1280px]:py-0">
        <Wordmark />
        <nav aria-label="Sections" className="order-3 -mx-1 flex w-full overflow-x-auto min-[1280px]:order-none min-[1280px]:mx-0 min-[1280px]:w-auto">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-current={section === s.key ? 'page' : undefined}
              onClick={() => onSection(s.key)}
              title={s.hint}
              className={cn('tap h-[30px] min-w-[40px] whitespace-nowrap rounded px-2.5 text-sm', section === s.key ? 'bg-raised font-medium text-fg' : 'text-muted hover:text-fg')}
            >
              {s.label}
            </button>
          ))}
          {nav}
        </nav>
        <div className="order-4 flex w-full items-center min-[900px]:order-none min-[900px]:w-auto min-[900px]:min-w-[140px] min-[900px]:max-w-[300px] min-[900px]:flex-1">
          <label htmlFor="coin-search" className="sr-only">
            Search ticker, name or mint (shortcut: /)
          </label>
          <div className="relative w-full">
            <input
              id="coin-search"
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search ticker, name or mint"
              className="tap h-[30px] w-full rounded border border-line-input bg-bg px-2.5 pr-8 text-sm text-fg placeholder:text-subtle"
            />
            <kbd aria-hidden className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 rounded-chip border border-line-strong px-1 font-mono text-2xs text-muted">
              /
            </kbd>
          </div>
        </div>
        {scan}
        <div className="ml-auto flex shrink-0 items-center gap-2 font-mono text-xs">
          <span
            className="hidden whitespace-nowrap text-muted min-[1520px]:inline"
            title={solStale !== null ? `The SOL price is ${solStale} min old (it normally refreshes every 5 min), so it is hidden. SOL values may be out of date.` : 'SOL/USDC from DexScreener, refreshed by the server every 5 min'}
          >
            SOL{' '}
            <span ref={solRef} className={cn('num rounded-chip px-0.5', solStale !== null ? 'text-warning' : 'text-fg-2')}>
              {solStale !== null ? `stale ${solStale}m` : solUsd ? `$${solUsd.toFixed(2)}` : '–'}
            </span>
          </span>
          <span className="hidden whitespace-nowrap text-muted min-[1720px]:inline" title={`In testing, ${TIER_RESULTS[95].doubled} of coins at signal 95 doubled within 24 h. Most did not.`}>
            Odds@95 <span className="text-fg-2">{TIER_RESULTS[95].doubled}</span> /24h
          </span>
          {rail}
          <button type="button" onClick={onAlerts} title="Your alert rules, delivery and the alerts fired" className="tap h-[30px] whitespace-nowrap rounded bg-accent px-3 font-sans text-sm font-semibold text-accent-on hover:brightness-95">
            Alerts · {alertsOn} on{alertsFiredNew > 0 && <span className="ml-1 rounded-chip bg-accent-on px-1 font-mono text-2xs text-accent">{alertsFiredNew} new</span>}
          </button>
          <button type="button" onClick={onSettings} className={btn} title="Display, columns, sound and hidden coins">
            <IconGear />
            Settings
          </button>
          <button type="button" onClick={onCopyLink} className={cn(btn, 'hidden min-[1600px]:inline-flex')} title="Copy a link that opens the board with your filters">
            Copy link
          </button>
          {upgrade && (
            <a href={upgrade.href} className={cn(btn, 'hidden min-[1280px]:inline-flex')}>
              {upgrade.label}
            </a>
          )}
          <span className="hidden sm:inline">
            <WalletButton />
          </span>
        </div>
      </div>
    </header>
  );
}
