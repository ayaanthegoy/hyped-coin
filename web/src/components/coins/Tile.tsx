/**
 * One coin tile: logo and identity, market cap with its 1-minute change, a live market-cap chart (most of the tile),
 * the bonding curve, one stats row and one reason line. The whole tile is one real button (the ticker, stretched
 * over the tile) that opens the pop-up; nothing else inside is interactive.
 */
import { memo } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { changeText, flatText, mcView, badgeText, changeOver, coinState, displayName, reasonLine, tileNameDetail, type CoinState, type History } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { age, money, type Unit } from '../board/format';
import { TileChart } from './Candles';
import { CoinLogo } from './CoinLogo';


/** Tile candles: 30 seconds, fixed width, newest at the right. */
export const TILE_CANDLE_MS = 30_000;

export const STAGE_LABEL: Record<BoardRow['stage'], string> = { new: 'New', stretch: 'Final stretch', graduated: 'Graduated' };

export const BORDER: Record<CoinState, string> = { signal: 'border-blip-signal/70', warn: 'border-warning-line/70', danger: 'border-danger-line', neutral: 'border-line' };
export const BADGE: Record<CoinState, string> = {
  signal: 'bg-accent-soft text-accent-fg',
  warn: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-2 text-subtle',
};
const REASON: Record<CoinState, string> = { signal: 'text-muted', warn: 'text-warning', danger: 'text-danger', neutral: 'text-subtle' };

function TileView({
  row,
  history,
  ver,
  openedAt,
  quiet = false,
  now,
  unit,
  solUsd,
  safetyLocked,
  onOpen,
  gone = false,
}: {
  row: BoardRow;
  history: History | undefined;
  /** Changes whenever the coin's history changes (the history object itself is updated in place). */
  ver: number;
  openedAt: number;
  /** No trade in about 5 minutes: compact tile without a chart. */
  quiet?: boolean;
  now: number;
  unit: Unit;
  solUsd: number | null;
  safetyLocked: boolean;
  onOpen: (mint: string) => void;
  /** The coin is no longer on the board: the tile shows its last values and says so. */
  gone?: boolean;
}) {
  const state = coinState(row, now);
  const name = displayName(row);
  const ch1m = changeOver(history, 60_000);
  const reason = reasonLine(row, safetyLocked);
  const calls = row.telegram?.calls.length ?? 0;
  const badge = badgeText(row, now);
  const mv = mcView(row);
  return (
    <article className={cn('relative flex flex-col gap-2 rounded-lg border bg-surface p-3 transition-colors hover:bg-surface-2', BORDER[state])}>
      <div className="flex items-start gap-2.5">
        <CoinLogo mint={row.mint} image={row.image} label={name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold leading-tight text-fg">
            <button
              type="button"
              onClick={() => onOpen(row.mint)}
              className="text-left after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
            >
              {name}
              <span className="sr-only">{tileNameDetail(row, now).replace(', open details', `${gone ? ', left the board, last values' : ''}${quiet ? ', quiet, no trades in 5 minutes' : ''}, open details`)}</span>
            </button>
          </h3>
          <p className="truncate text-xs text-subtle">
            {row.name && row.name !== name ? `${row.name} · ` : ''}
            <span className="num">{age(row.createdAt, now)}</span> · {STAGE_LABEL[row.stage]}
          </p>
        </div>
        <span aria-hidden className={cn('num shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-xs font-semibold', badge === 'No signal' ? 'bg-surface-2 font-normal text-subtle' : BADGE[state])}>
          {badge}
        </span>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2" aria-hidden>
        {mv === 'hidden' ? (
          <span className="text-sm text-subtle">Market cap hidden: price data inconsistent</span>
        ) : mv === 'mayhem-not-sent' ? (
          <span className="text-sm text-subtle">Mayhem coin: market cap not on the board yet</span>
        ) : (
          <span className="num font-mono text-xl font-semibold text-fg">{money(row.mcUsd, unit, solUsd)}</span>
        )}
        {ch1m !== null && (
          <span className={cn('num whitespace-nowrap font-mono text-sm', ch1m > 0 ? 'text-accent-fg' : ch1m < 0 ? 'text-danger' : 'text-subtle')}>
            {changeText(ch1m)} <span className="text-subtle">1m</span>
          </span>
        )}
        {gone ? (
          <span className="ml-auto whitespace-nowrap text-xs text-warning">left the board</span>
        ) : (
          (mv === 'ok' || mv === 'curve-unknown') && <span className="ml-auto whitespace-nowrap text-xs text-subtle">{row.source === 'dexscreener' ? 'updates ~1 min' : 'market cap'}</span>
        )}
      </div>

      {quiet ? (
        <p className="rounded border border-dashed border-line px-3 py-2 text-xs text-subtle" aria-hidden>
          Quiet · no trades in 5 min
        </p>
      ) : mv === 'hidden' || mv === 'mayhem-not-sent' ? (
        <div aria-hidden className="grid h-[140px] place-items-center rounded border border-dashed border-line px-4 text-center text-xs text-subtle">
          {mv === 'hidden' ? 'Chart paused while the market cap is unreliable' : "Chart starts once the board sends this coin's market cap"}
        </div>
      ) : (
        <TileChart history={history} ver={ver} intervalMs={TILE_CANDLE_MS} height={140} flatText={flatText(row, history, now)} openedAt={openedAt} unit={unit} solUsd={solUsd} />
      )}

      <div aria-hidden>
        {row.stage === 'graduated' ? (
          <p className="text-xs text-subtle">Graduated to PumpSwap</p>
        ) : row.curvePct !== null && mv === 'ok' ? (
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-accent/70" style={{ width: `${Math.min(100, row.curvePct)}%` }} />
            </div>
            <span className="num font-mono text-xs text-muted">curve {Math.round(row.curvePct)}%</span>
          </div>
        ) : (
          <p className="text-xs text-subtle">curve unknown</p>
        )}
      </div>

      <p className="flex flex-wrap gap-x-3 font-mono text-xs text-muted" aria-hidden>
        {row.buys5m !== null && row.sells5m !== null && (
          <span>
            <span className="num">
              {row.buys5m}/{row.sells5m}
            </span>{' '}
            <span className="text-subtle">buys/sells 5m</span>
          </span>
        )}
        {row.buyers !== null && (
          <span>
            <span className="num">{row.buyers}</span> <span className="text-subtle">buyer{row.buyers === 1 ? '' : 's'}</span>
          </span>
        )}
        <span>
          <span className="num">{calls}</span> <span className="text-subtle">TG call{calls === 1 ? '' : 's'}</span>
        </span>
      </p>

      <p className={cn('truncate text-xs', REASON[reason.tone])} title={reason.text}>
        {reason.text}
      </p>
    </article>
  );
}

export const Tile = memo(TileView);
