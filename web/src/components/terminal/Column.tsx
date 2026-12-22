/**
 * One board column (On the curve, Final stretch, Graduated). Header: the name, "N of M" shown, a "paused" chip while the order
 * is held, and "Filters · N"; under it the active filters as chips that read like settings (each opens the panel at
 * its field; ✕ removes it). Then the column's own scrolling list of cards.
 *
 * Pause: while the pointer is over the column, or keyboard focus is inside it, the order on screen is held
 * (lib/terminal holdOrder) and a "paused" chip shows; values keep updating. Leaving resumes live ordering.
 * Keyboard: Up / Down move between cards in the column, Left / Right to the same place in the next column,
 * Home / End to the first and last card, Enter opens, "." opens the card's actions (also right-click).
 */
import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { activeChips, type ColumnKey, type ColumnSetup } from '../../lib/boardFilters';
import { activeTier, coinState, displayName, type History } from '../../lib/coinView';
import type { Density } from '../../lib/settings';
import { chipsThatFit, holdOrder, type ColumnList } from '../../lib/terminal';
import { cn } from '../../ui/cn';
import type { Unit } from '../board/format';
import { CoinCard, type CardAction } from './CoinCard';

const STEP = 30;

export function Chip({ children, onClick, title, tone = 'neutral', className }: { children: ReactNode; onClick?: () => void; title?: string; tone?: 'neutral' | 'signal'; className?: string }) {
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
  byMint: Map<string, BoardRow>;
  lastRows: Map<string, BoardRow>;
  history: Map<string, History>;
  openedAt: number;
  now: number;
  unit: Unit;
  solUsd: number | null;
  safetyLocked: boolean;
  onOpen: (mint: string) => void;
  /** Open this column's filters, scrolled to a field (null: top). */
  onFilters: (stage: ColumnKey, field: string | null) => void;
  onRemoveChip: (stage: ColumnKey, id: string) => void;
  onClearFilters: (stage: ColumnKey) => void;
  onAction: (action: CardAction, row: BoardRow) => void;
  watched: ReadonlySet<string>;
  density: Density;
  candleMs: number;
  /** Whether the column header's name is shown (in tab mode the tab carries the name). */
  header?: boolean;
  frozen: boolean;
  orderRef: { current: string[] | null };
  /** Watchlist view: an empty column says so. */
  watchOnly?: boolean;
  /** Settings → "Hold order while hovering" (on by default). Keyboard focus always holds the order. */
  holdOnHover?: boolean;
}

export const ACTIONS: { key: CardAction; label: (watched: boolean) => string }[] = [
  { key: 'watch', label: (w) => (w ? 'Stop watching' : 'Watch (add to watchlist)') },
  { key: 'hide', label: () => 'Hide this coin' },
  { key: 'copy', label: () => 'Copy address' },
  { key: 'pump', label: () => 'Open on pump.fun ↗' },
  { key: 'alert', label: () => 'Alert me about this coin…' },
];

/** The card actions as a menu (right-click or "."): arrow keys, Enter, Esc; focus returns to the card. */
function CardMenu({ at, row, watched, onPick, onClose }: { at: { x: number; y: number }; row: BoardRow; watched: boolean; onPick: (a: CardAction) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [onClose]);
  const onKey = (e: KeyboardEvent) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const left = Math.min(at.x, window.innerWidth - 236);
  const top = Math.min(at.y, window.innerHeight - 230);
  return (
    <div ref={ref} role="menu" aria-label={`Actions for ${displayName(row)}`} onKeyDown={onKey} className="fixed z-menu w-[228px] rounded border border-line-strong bg-surface-2 py-1 text-sm" style={{ left, top }}>
      {ACTIONS.map((a) => (
        <button key={a.key} type="button" role="menuitem" tabIndex={-1} onClick={() => onPick(a.key)} className="tap flex h-8 w-full items-center px-3 text-left text-fg-2 hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none">
          {a.label(watched)}
        </button>
      ))}
    </div>
  );
}

type ChipItem = { id: string; text: string; field: string };
const CHIP_GAP = 4;
const chipCls = 'inline-flex shrink-0 items-center rounded-chip border border-line-strong font-mono text-2xs text-muted';

/**
 * The active filters on up to two lines. When they don't all fit, the ones that do are shown and the rest collapse into
 * "+N more", which opens the filters panel. Widths come from an invisible copy of every chip (not focusable).
 */
function ChipRow({ chips: all, label, countOf, onEdit, onRemove, onMore }: { chips: ChipItem[]; label: string; countOf: (id: string) => number; onEdit: (field: string) => void; onRemove: (id: string) => void; onMore: () => void }) {
  // The column's own filters (age < 1h, mcap ≥ $5K, …) first, then the hide toggles every column shares.
  const chips = [...all.filter((c) => c.text.startsWith('Filter:')), ...all.filter((c) => !c.text.startsWith('Filter:'))];
  const box = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(chips.length);
  const text = (c: ChipItem) => `${c.text}${countOf(c.id) ? ` (${countOf(c.id)})` : ''}`;
  const key = chips.map(text).join('|');
  useEffect(() => {
    const el = box.current;
    const m = measure.current;
    if (!el || !m) return;
    const calc = () => {
      const items = Array.from(m.children) as HTMLElement[];
      const more = items.pop();
      setFit(chipsThatFit(items.map((x) => x.offsetWidth), el.clientWidth, CHIP_GAP, more?.offsetWidth ?? 70, 2));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [key]);
  const shown = chips.slice(0, fit);
  const rest = chips.length - shown.length;
  return (
    <div className="px-3 pb-1.5">
      <div ref={box} className="relative">
      <div ref={measure} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex gap-1 whitespace-nowrap">
        {chips.map((c) => (
          <span key={c.id} className={chipCls}>
            <span className="h-[22px] pl-1.5 pr-1 leading-[22px]">{text(c)}</span>
            <span className="h-[22px] border-l border-line-strong px-1 leading-[22px]">✕</span>
          </span>
        ))}
        <span className={cn(chipCls, 'h-[22px] px-1.5')}>+{chips.length} more</span>
      </div>
      <ul aria-label={label} className="flex max-h-[52px] flex-wrap gap-1 overflow-hidden">
        {shown.map((c) => (
          <li key={c.id} className={chipCls}>
            <button type="button" onClick={() => onEdit(c.field)} title={`Edit: ${c.text}`} className="tap h-[22px] whitespace-nowrap pl-1.5 pr-1 hover:text-fg">
              {text(c)}
            </button>
            <button type="button" onClick={() => onRemove(c.id)} aria-label={`Remove: ${c.text}`} title="Remove this filter" className="tap h-[22px] border-l border-line-strong px-1 hover:text-fg">
              ✕
            </button>
          </li>
        ))}
        {rest > 0 && (
          <li className="shrink-0">
            <button type="button" onClick={onMore} title={chips.slice(fit).map((c) => text(c)).join(' · ')} className={cn(chipCls, 'tap h-[22px] px-1.5 text-fg-2 hover:border-line-input hover:text-fg')}>
              +{rest} more
            </button>
          </li>
        )}
      </ul>
      </div>
    </div>
  );
}

const IDLE_MS = 10_000;

function ColumnView(p: ColumnProps) {
  const { stage, title, hint, list, setup, byMint, lastRows, history, openedAt, now, unit, solUsd, safetyLocked, onOpen, onFilters, onRemoveChip, onClearFilters, onAction, watched, density, candleMs, header = true, frozen, orderRef, watchOnly, holdOnHover = true } = p;
  const [hover, setHoverState] = useState(false);
  const hoverRef = useRef(false);
  const idle = useRef<number | undefined>(undefined);
  const setHover = useCallback((on: boolean) => {
    if (hoverRef.current !== on) {
      hoverRef.current = on;
      setHoverState(on);
    }
    window.clearTimeout(idle.current);
    // Hold for at most 10 s without pointer movement over the column.
    if (on) idle.current = window.setTimeout(() => setHover(false), IDLE_MS);
  }, []);
  // The pointer can leave without a pointerleave (to another app, out of the window): resume on window blur, when the
  // pointer leaves the document, or when the page is hidden.
  useEffect(() => {
    const off = () => setHover(false);
    const offIfHidden = () => document.hidden && off();
    window.addEventListener('blur', off);
    document.documentElement.addEventListener('mouseleave', off);
    document.addEventListener('visibilitychange', offIfHidden);
    return () => {
      window.removeEventListener('blur', off);
      document.documentElement.removeEventListener('mouseleave', off);
      document.removeEventListener('visibilitychange', offIfHidden);
      window.clearTimeout(idle.current);
    };
  }, [setHover]);
  useEffect(() => {
    if (!holdOnHover) setHover(false);
  }, [holdOnHover, setHover]);
  const [focusIn, setFocusIn] = useState(false);
  const [limit, setLimit] = useState(STEP);
  const [menu, setMenu] = useState<{ mint: string; at: { x: number; y: number }; back: HTMLElement | null } | null>(null);
  const paused = (hover || focusIn) && !menu;
  const order = holdOrder(orderRef.current, list.sorted.map((r) => r.mint), paused || frozen || Boolean(menu));
  orderRef.current = order;
  const visible = order
    .slice(0, limit)
    .map((m) => byMint.get(m) ?? lastRows.get(m))
    .filter((r): r is BoardRow => Boolean(r));
  const chips = activeChips(setup.filters);
  const listRef = useRef<HTMLUListElement>(null);
  const hiddenTotal = list.hidden.trap + list.hidden.noMcap + list.hidden.noTrades + list.hidden.flat + list.hidden.filter;
  const countOf = (id: string) => (id === 'noTrades' ? list.hidden.noTrades : id === 'traps' ? list.hidden.trap : id === 'flat' ? list.hidden.flat : id === 'noMcap' ? list.hidden.noMcap : 0);

  const openMenu = useCallback((mint: string, at: { x: number; y: number }, back: HTMLElement | null) => setMenu({ mint, at, back }), []);
  const closeMenu = useCallback(() => {
    setMenu((m) => {
      m?.back?.focus();
      return null;
    });
  }, []);

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLUListElement>) => {
      const t = e.target as HTMLElement;
      if (!t.dataset.card) return;
      if (e.key === '.' || (e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
        e.preventDefault();
        const r = t.getBoundingClientRect();
        openMenu(t.dataset.card, { x: r.left + 12, y: r.bottom + 4 }, t);
        return;
      }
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
    },
    [openMenu],
  );

  const menuRow = menu ? byMint.get(menu.mint) ?? lastRows.get(menu.mint) : null;
  const why = [
    list.hidden.noTrades && `${list.hidden.noTrades} with no trades in 5 min`,
    list.hidden.flat && `${list.hidden.flat} with a flat market cap`,
    list.hidden.noMcap && `${list.hidden.noMcap} with no market cap`,
    list.hidden.trap && `${list.hidden.trap} traps`,
    list.hidden.filter && `${list.hidden.filter} by your other filters`,
  ].filter(Boolean);

  return (
    <section
      aria-labelledby={`col-${stage}`}
      className="flex min-h-0 min-w-0 flex-col border-r border-line last:border-r-0"
      onPointerEnter={(e) => holdOnHover && e.pointerType === 'mouse' && setHover(true)}
      onPointerMove={(e) => holdOnHover && e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocusIn(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocusIn(false)}
    >
      <div className="shrink-0 border-b border-line">
        <div className="flex h-[38px] items-center gap-1.5 px-3">
          <h2 id={`col-${stage}`} className={cn('whitespace-nowrap text-sm font-semibold text-fg', !header && 'sr-only')} title={hint}>
            {title}
          </h2>
          <span className="num whitespace-nowrap font-mono text-2xs text-subtle" title={`${list.sorted.length} shown of ${list.total} coins at this stage; ${hiddenTotal} hidden`}>
            {list.sorted.length}
            <span className="text-subtle"> of {list.total}</span>
          </span>
          <span className="ml-auto flex items-center gap-1">
            {paused && !frozen && (
              <Chip
                tone="signal"
                title={
                  hover
                    ? 'Cards stop re-sorting while your mouse is over this column, so nothing jumps under your cursor. Prices still update.'
                    : 'Cards stop re-sorting while keyboard focus is in this column, so nothing moves under the focused card. Prices still update.'
                }
              >
                {hover ? 'Order held · hovering' : 'Order held · focus'}
              </Chip>
            )}
            <button
              type="button"
              onClick={() => onFilters(stage, null)}
              title={`Filters and sort for ${title}`}
              className="tap inline-flex h-[24px] items-center whitespace-nowrap rounded border border-line-strong px-2 text-xs text-fg-2 hover:border-line-input hover:text-fg"
            >
              Filters{chips.length ? ` · ${chips.length}` : ''}
            </button>
          </span>
        </div>
        {chips.length > 0 && (
          <ChipRow chips={chips} label={`Active filters for ${title}`} countOf={countOf} onEdit={(field) => onFilters(stage, field)} onRemove={(id) => onRemoveChip(stage, id)} onMore={() => onFilters(stage, null)} />
        )}
      </div>
      <ul ref={listRef} data-column={stage} aria-label={`${title} coins`} onKeyDown={onKey} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2">
        {visible.map((r) => {
          const h = history.get(r.mint);
          return (
            // Off-screen cards skip style, layout and paint until scrolled near (no change on screen).
            <li key={r.mint} className={cn('[content-visibility:auto]', density === 'compact' ? '[contain-intrinsic-size:auto_96px]' : '[contain-intrinsic-size:auto_140px]')}>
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
                rate={solUsd}
                safetyLocked={safetyLocked}
                onOpen={onOpen}
                onAction={onAction}
                onMenu={openMenu}
                watched={watched.has(r.mint)}
                density={density}
                candleMs={candleMs}
                now={now}
              />
            </li>
          );
        })}
        {!visible.length && (
          <li className="border border-dashed border-line p-4 text-center text-xs leading-relaxed text-subtle">
            {watchOnly ? (
              <>No watched coins at this stage. Watch a coin from its card (★ Watch) or turn off the watchlist view.</>
            ) : list.total ? (
              <>
                No coins match your filters
                {why.length ? `: ${why.join(', ')} hidden` : ''}.{' '}
                <button type="button" className="text-fg-2 underline" onClick={() => onClearFilters(stage)}>
                  Clear filters
                </button>
              </>
            ) : (
              'No coins at this stage on the board right now. New coins appear here as the recorder sees them.'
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
      {menu && menuRow && (
        <CardMenu
          at={menu.at}
          row={menuRow}
          watched={watched.has(menuRow.mint)}
          onClose={closeMenu}
          onPick={(a) => {
            onAction(a, menuRow);
            closeMenu();
          }}
        />
      )}
    </section>
  );
}

export const Column = memo(ColumnView);
