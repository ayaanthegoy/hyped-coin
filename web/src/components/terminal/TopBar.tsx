/**
 * Top bar (46 px, bg-2): the candle-H and wordmark, flat section tabs, search with a working "/" shortcut, and in
 * mono on the right the SOL price (flashes on a real change), the tested odds at 95, the board's round-trip
 * latency, and the one lime primary button on this screen: Alerts. Below 900 px it wraps to more rows.
 */
import { type ReactNode, type RefObject } from 'react';
import { useFlash, useSecond, useUnchangedFor } from '../../hooks/useLive';
import { cn } from '../../ui/cn';
import { Menu, type MenuItem } from '../../ui/Menu';
import { TIER_RESULTS } from '../Signals';
import { WalletButton } from '../WalletButton';
import { Wordmark } from './Logo';

export type Section = 'pulse' | 'signals' | 'callers' | 'record';
export const SECTIONS: { key: Section; label: string }[] = [
  { key: 'pulse', label: 'Pulse' },
  { key: 'signals', label: 'Signals' },
  { key: 'callers', label: 'Callers' },
  { key: 'record', label: 'Track record' },
];

export function TopBar({
  section,
  onSection,
  query,
  onQuery,
  searchRef,
  solUsd,
  solUsdAt,
  latencyMs,
  live,
  onAlerts,
  alertsNeedElite,
  menu,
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
  latencyMs: number | null;
  live: boolean;
  onAlerts: () => void;
  alertsNeedElite: boolean;
  menu: MenuItem[];
  /** Rail toggle, shown when the right rail is a drawer (narrower screens). */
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
  return (
    <header className="z-sticky shrink-0 border-b border-line bg-bg-2">
      <div className="flex min-h-[46px] flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-1.5 min-[900px]:flex-nowrap min-[900px]:py-0">
        <Wordmark />
        <nav aria-label="Sections" className="order-3 -mx-1 flex w-full overflow-x-auto min-[900px]:order-none min-[900px]:mx-0 min-[900px]:w-auto">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-current={section === s.key ? 'page' : undefined}
              onClick={() => onSection(s.key)}
              className={cn('tap h-[30px] min-w-[40px] whitespace-nowrap rounded px-2.5 text-sm', section === s.key ? 'bg-raised font-medium text-fg' : 'text-muted hover:text-fg')}
            >
              {s.label}
            </button>
          ))}
          {nav}
        </nav>
        <div className="order-4 flex w-full items-center min-[900px]:order-none min-[900px]:w-[300px] min-[900px]:shrink">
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
        <div className="ml-auto flex shrink-0 items-center gap-3 font-mono text-xs">
          <span
            className="hidden whitespace-nowrap text-muted min-[1100px]:inline"
            title={solStale !== null ? `The SOL price is ${solStale} min old (it normally refreshes every 5 min), so it is hidden. SOL values may be out of date.` : 'SOL/USDC from DexScreener, refreshed by the server every 5 min'}
          >
            SOL{' '}
            <span ref={solRef} className={cn('num rounded-chip px-0.5', solStale !== null ? 'text-warning' : 'text-fg-2')}>
              {solStale !== null ? `stale ${solStale}m` : solUsd ? `$${solUsd.toFixed(2)}` : '–'}
            </span>
          </span>
          <span className="hidden whitespace-nowrap text-muted xl:inline" title={`In testing, ${TIER_RESULTS[95].doubled} of coins at signal 95 doubled within 24 h. Most did not.`}>
            Odds@95 <span className="text-fg-2">{TIER_RESULTS[95].doubled}</span> /24h
          </span>
          <span className="hidden whitespace-nowrap text-muted min-[1100px]:inline" title="Round trip of the last board refresh">
            <span aria-hidden className={live ? 'text-up' : 'text-down'}>
              ●
            </span>{' '}
            <span className="num">{latencyMs !== null ? `${latencyMs} ms` : '– ms'}</span>
            <span className="sr-only"> board round trip</span>
          </span>
          {rail}
          <button type="button" onClick={onAlerts} className="tap h-[30px] whitespace-nowrap rounded bg-accent px-3 font-sans text-sm font-semibold text-accent-on hover:brightness-95">
            Alerts{alertsNeedElite ? ' · Elite' : ''}
          </button>
          <Menu label="More" button={<span className="font-sans text-sm text-muted">More</span>} items={menu} />
          <span className="hidden sm:inline">
            <WalletButton />
          </span>
        </div>
      </div>
    </header>
  );
}
