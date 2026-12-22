/**
 * Status bar (26 px, mono 11 px, bg-2): connection, when the board last updated (counts up), coins on the board,
 * coins tracked and traps hidden (all real), the view controls (freeze, USD / SOL, cards / table), and the odds
 * caveat on the right.
 */
import { useSecond } from '../../hooks/useLive';
import { cn } from '../../ui/cn';
import type { Unit } from '../board/format';

function Updated({ at }: { at: number | null }) {
  const now = useSecond();
  if (at === null) return <>waiting for the board</>;
  const s = Math.max(0, (now - at) / 1000);
  return (
    <>
      <span className="hidden md:inline">board updated </span>
      {Math.floor(s)}s ago
    </>
  );
}

const toggle = (on: boolean) => cn('tap h-[20px] rounded-chip px-1.5', on ? 'bg-raised text-fg' : 'text-muted hover:text-fg');

export function StatusBar({
  state,
  updatedAt,
  tracked,
  onBoard,
  trapsHidden,
  frozen,
  onFreeze,
  unit,
  onUnit,
  layout,
  onLayout,
  watchOnly,
  watchCount,
  onWatchOnly,
}: {
  state: 'connected' | 'frozen' | 'error' | 'connecting';
  updatedAt: number | null;
  tracked: number | null;
  onBoard: number;
  trapsHidden: number;
  frozen: boolean;
  onFreeze: () => void;
  unit: Unit;
  onUnit: (u: Unit) => void;
  layout: 'tiles' | 'table';
  onLayout: (l: 'tiles' | 'table') => void;
  watchOnly: boolean;
  watchCount: number;
  onWatchOnly: (on: boolean) => void;
}) {
  return (
    // One line at every width: lower-priority items drop out as it narrows (counts below 1400 px, the odds source
    // below 1024, Cards / Table below 768); "not financial advice" always stays.
    <footer className="flex h-[26px] shrink-0 flex-nowrap items-center gap-x-2.5 overflow-hidden whitespace-nowrap border-t border-line bg-bg-2 px-2 font-mono text-2xs text-muted sm:gap-x-4 sm:px-3">
      <span role="status" className="whitespace-nowrap">
        <span aria-hidden className={state === 'connected' ? 'text-up' : state === 'error' ? 'text-down' : 'text-warning'}>
          ●
        </span>{' '}
        <span className="sr-only sm:not-sr-only">{state === 'connected' ? 'connected' : state === 'frozen' ? 'frozen: no updates' : state === 'error' ? 'disconnected' : 'connecting'}</span>
      </span>
      <span className="num hidden whitespace-nowrap min-[360px]:inline">
        <Updated at={updatedAt} />
      </span>
      <span className="num hidden whitespace-nowrap min-[1400px]:inline">
        {onBoard.toLocaleString('en-US')} on the board{tracked != null ? ` · ${tracked.toLocaleString('en-US')} tracked (24 h)` : ''} · {trapsHidden.toLocaleString('en-US')} traps hidden by filters
      </span>
      <span className="flex items-center gap-1">
        <button type="button" aria-pressed={frozen} onClick={onFreeze} className={toggle(frozen)} title={frozen ? 'Resume live updates' : 'Stop all updates and requests'}>
          {frozen ? 'Resume' : 'Freeze'}
        </button>
        <button type="button" aria-pressed={watchOnly} onClick={() => onWatchOnly(!watchOnly)} className={toggle(watchOnly)} title={watchOnly ? 'Show all coins again' : 'Show only the coins you watch, in every column'}>
          {watchOnly ? `Watchlist only · ${watchCount}` : `Watchlist · ${watchCount}`}
        </button>
        <span aria-hidden className="hidden text-line-strong sm:inline">
          |
        </span>
        <span role="group" aria-label="Values in" className="flex">
          <button type="button" aria-pressed={unit === 'usd'} onClick={() => onUnit('usd')} className={toggle(unit === 'usd')}>
            USD
          </button>
          <button type="button" aria-pressed={unit === 'sol'} onClick={() => onUnit('sol')} className={toggle(unit === 'sol')}>
            SOL
          </button>
        </span>
        <span aria-hidden className="hidden text-line-strong md:inline">
          |
        </span>
        <span role="group" aria-label="View as" className="hidden md:flex">
          <button type="button" aria-pressed={layout === 'tiles'} onClick={() => onLayout('tiles')} className={toggle(layout === 'tiles')}>
            Cards
          </button>
          <button type="button" aria-pressed={layout === 'table'} onClick={() => onLayout('table')} className={toggle(layout === 'table')}>
            Table
          </button>
        </span>
      </span>
      <span className="ml-auto shrink-0 text-subtle">
        <span className="hidden lg:inline">odds: first estimate, Study I days 5–8 · </span>not financial advice
      </span>
    </footer>
  );
}
