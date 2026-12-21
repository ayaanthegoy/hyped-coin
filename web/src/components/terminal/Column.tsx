/**
 * One board column (New, Final stretch, Graduated): a 38 px header with the name, count, the column's active filter
 * and "traps hidden" as chips (each opens the column's filter control), and its own scrolling list of cards.
 *
 * Pause: while the pointer is over the column, or keyboard focus is inside it, the order on screen is held
 * (lib/terminal holdOrder) and a "paused" chip shows; values keep updating. Leaving resumes live ordering.
 * Keyboard: Up / Down move between cards in the column, Left / Right to the same place in the next column,
 * Home / End to the first and last card, Enter opens (the card is a button).
 */
import { memo, useCallback, useRef, useState, type KeyboardEvent } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { activeChips, type ColumnSetup, type ColumnKey } from '../../lib/boardFilters';
import { activeTier, coinState, type History } from '../../lib/coinView';
import { holdOrder, trapTotal, type ColumnList } from '../../lib/terminal';
import { cn } from '../../ui/cn';
import type { Unit } from '../board/format';
import { CoinCard } from './CoinCard';

const STEP = 30;

export function Chip({ children, onClick, title, tone = 'neutral', className }: { children: React.ReactNode; onClick?: () => void; title?: string; tone?: 'neutral' | 'signal'; className?: string }) {
  const cls = cn('inline-flex h-[22px] items-center justify-center whitespace-nowrap rounded-chip border px-1.5 font-mono text-2xs', tone === 'signal' ? 'border-accent/50 text-accent' : 'border-line-strong text-muted', className);
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className={cn(cls, 'tap hover:border-line-input hover:text-fg')}>
      {children}
    </button>
  ) : (
    <span className={cls} title={title}>
      {children}
    </span>
  );
}

export interface ColumnProps {
  stage: ColumnKey;
  title: string;
  hint: string;
  list: ColumnList;
  setup: ColumnSetup;
  showTraps: boolean;
  byMint: Map<string, BoardRow>;
  lastRows: Map<string, BoardRow>;
  history: Map<string, History>;
  openedAt: number;
  now: number;
  unit: Unit;
  solUsd: number | null;
  safetyLocked: boolean;
  onOpen: (mint: string) => void;
  onFilters: (stage: ColumnKey) => void;
  /** Whether the column header is shown (in tab mode the tab carries the name). */
  header?: boolean;
  frozen: boolean;
  orderRef: { current: string[] | null };
}

function ColumnView({ stage, title, hint, list, setup, showTraps, byMint, lastRows, history, openedAt, now, unit, solUsd, safetyLocked, onOpen, onFilters, header = true, frozen, orderRef }: ColumnProps) {
  const [hover, setHover] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const [limit, setLimit] = useState(STEP);
  const paused = hover || focusIn;
  const order = holdOrder(orderRef.current, list.sorted.map((r) => r.mint), paused || frozen);
  orderRef.current = order;
  const visible = order
    .slice(0, limit)
    .map((m) => byMint.get(m) ?? lastRows.get(m))
    .filter((r): r is BoardRow => Boolean(r));
  const chips = activeChips(setup.filters);
  const traps = trapTotal(list.traps);
  const listRef = useRef<HTMLUListElement>(null);

  const onKey = useCallback((e: KeyboardEvent<HTMLUListElement>) => {
    const t = e.target as HTMLElement;
    if (!t.dataset.card) return;
    const cards = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-card]') ?? []);
    const i = cards.indexOf(t);
    let next: HTMLElement | undefined;
    if (e.key === 'ArrowDown') next = cards[i + 1];
    else if (e.key === 'ArrowUp') next = cards[i - 1];
    else if (e.key === 'Home') next = cards[0];
    else if (e.key === 'End') next = cards[cards.length - 1];
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const cols = Array.from(document.querySelectorAll<HTMLElement>('[data-column]'));
      const c = cols.indexOf(listRef.current!);
      const other = cols[c + (e.key === 'ArrowRight' ? 1 : -1)];
      const oc = other ? Array.from(other.querySelectorAll<HTMLElement>('[data-card]')) : [];
      next = oc[Math.min(i, oc.length - 1)];
    } else return;
    e.preventDefault();
    next?.focus();
    next?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <section
      aria-labelledby={`col-${stage}`}
      className="flex min-h-0 min-w-0 flex-col border-r border-line last:border-r-0"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocusIn(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocusIn(false)}
    >
      <div className="flex min-h-[38px] shrink-0 items-center gap-1.5 border-b border-line px-3">
        <h2 id={`col-${stage}`} className={cn('whitespace-nowrap text-sm font-semibold text-fg', !header && 'sr-only')} title={hint}>
          {title}
        </h2>
        {header && <span className="num font-mono text-2xs text-subtle">{list.sorted.length}</span>}
        <span className="ml-auto flex min-w-0 items-center gap-1 overflow-hidden">
          {paused && !frozen && (
            <Chip tone="signal" title="Order held while your pointer or focus is in this column; values still update">
              paused
            </Chip>
          )}
          <Chip onClick={() => onFilters(stage)} title={chips.length ? chips.map((c) => c.text).join(' · ') : 'No filter on this column: open filters'}>
            {chips.length ? `${chips[0].text}${chips.length > 1 ? ` +${chips.length - 1}` : ''}` : 'all coins'}
          </Chip>
          <Chip onClick={() => onFilters(stage)} title={showTraps ? 'Traps are shown in this column' : `${traps} traps hidden: red flags, collapsed and dead coins`}>
            {showTraps ? 'traps shown' : `${traps} traps hidden`}
          </Chip>
        </span>
      </div>
      <ul ref={listRef} data-column={stage} aria-label={`${title} coins`} onKeyDown={onKey} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2">
        {visible.map((r) => {
          const h = history.get(r.mint);
          return (
            // Off-screen cards skip style, layout and paint until scrolled near (no change on screen).
            <li key={r.mint} className="[contain-intrinsic-size:auto_140px] [content-visibility:auto]">
              <CoinCard
                row={r}
                history={h}
                ver={h?.ver ?? 0}
                openedAt={openedAt}
                state={coinState(r, now)}
                tier={activeTier(r, now)}
                quiet={list.quiet.has(r.mint)}
                gone={!byMint.has(r.mint)}
                unit={unit}
                solUsd={unit === 'sol' ? solUsd : null}
                safetyLocked={safetyLocked}
                onOpen={onOpen}
                now={now}
              />
            </li>
          );
        })}
        {!visible.length && (
          <li className="border border-dashed border-line p-4 text-center text-xs text-subtle">
            {list.total ? 'No coin matches this column’s filters.' : 'No coins at this stage right now.'}{' '}
            {list.total > 0 && (
              <button type="button" className="text-fg-2 underline" onClick={() => onFilters(stage)}>
                Open filters
              </button>
            )}
          </li>
        )}
        {order.length > limit && (
          <li>
            <button type="button" onClick={() => setLimit((n) => n + STEP)} className="h-9 w-full rounded border border-line-strong font-mono text-2xs text-muted hover:bg-surface-2 hover:text-fg">
              Show {Math.min(STEP, order.length - limit)} more · {order.length - limit} not shown
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

export const Column = memo(ColumnView);
