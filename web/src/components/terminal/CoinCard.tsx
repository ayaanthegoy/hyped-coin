/**
 * One coin card in a board column (terminal brief section 4). Flat: surface, 1 px line, a 2 px left edge in the
 * status colour, 3 px radius. Row 1 logo, name and age, reason; market cap with its 1-minute change (sign always);
 * the signal number. Row 2 the 30 s candle chart. Row 3 the stats. A 2 px curve bar on the bottom edge.
 * The whole card is one button (the name, stretched) that opens the pop-up; arrow keys move between cards (Column).
 * Memoised on what it shows, so a board refresh only re-renders cards whose values changed.
 */
import { memo, useEffect, useRef, useState } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { useFlash, useSecond } from '../../hooks/useLive';
import { changeOver, displayName, flatText, mcView, reasonLine, tileNameDetail, trapReason, type CoinState, type History } from '../../lib/coinView';
import { since, signedPct } from '../../lib/terminal';
import type { Density } from '../../lib/settings';
import { cn } from '../../ui/cn';
import { money, type Unit } from '../board/format';
import { TileChart } from '../coins/Candles';
import { CoinLogo } from '../coins/CoinLogo';

export const CARD_CANDLE_MS = 30_000;
export type CardAction = 'watch' | 'hide' | 'copy' | 'pump' | 'alert';
export type CardStatus = 'signal' | 'warn' | 'trap' | 'none';

const EDGE: Record<CardStatus, string> = { signal: 'before:bg-accent', warn: 'before:bg-warning', trap: 'before:bg-down', none: 'before:bg-line-strong' };
const REASON: Record<CardStatus, string> = { signal: 'text-fg-2', warn: 'text-warning', trap: 'text-down', none: 'text-subtle' };
const NUM: Record<CardStatus, string> = { signal: 'text-accent', warn: 'text-warning', trap: 'text-down', none: 'text-subtle' };

export function cardStatus(r: BoardRow, state: CoinState): CardStatus {
  if (trapReason(r) || state === 'danger') return 'trap';
  if (state === 'warn') return 'warn';
  if (state === 'signal') return 'signal';
  return 'none';
}

function Age({ t }: { t: number | null }) {
  const now = useSecond();
  return <>{t === null ? '' : since(t, now)}</>;
}

export interface CardProps {
  row: BoardRow;
  /** SOL price in USD (always, whatever the unit): converts the recorder's SOL history for the card chart. */
  rate?: number | null;
  history: History | undefined;
  ver: number;
  openedAt: number;
  /** Computed by the column from the board time: the card itself never needs the clock to re-render. */
  state: CoinState;
  tier: number | null;
  quiet: boolean;
  gone: boolean;
  unit: Unit;
  /** Only passed in SOL mode (in USD it would re-render every card whenever SOL moves). */
  solUsd: number | null;
  safetyLocked: boolean;
  onOpen: (mint: string) => void;
  onAction: (action: CardAction, row: BoardRow) => void;
  /** Open the actions menu (right-click) at a point; focus returns to `back` after. */
  onMenu: (mint: string, at: { x: number; y: number }, back: HTMLElement | null) => void;
  watched: boolean;
  density: Density;
  candleMs: number;
  /** Board time, for the accessible name only (signal freshness); not compared by memo. */
  now: number;
}

function IconStar({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4">
      <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Hover / focus actions (Watch, Hide, Alert): over the chart (Comfortable) or the reason line (Compact),
 * so the name, price, signal, address and links stay visible. Copy and pump.fun are always on the card itself.
 */
function Actions({ row, watched, onAction, density }: { row: BoardRow; watched: boolean; onAction: CardProps['onAction']; density: Density }) {
  const b = 'tap inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-chip border border-line-strong bg-surface-2 px-1.5 font-sans text-2xs text-fg-2 hover:border-line-input hover:text-fg';
  const name = displayName(row);
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-10 flex gap-1 rounded bg-surface p-0.5 opacity-0 transition-opacity duration-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 motion-reduce:transition-none',
        density === 'compact' ? 'left-[54px] top-[20px]' : 'right-1.5 top-[50px]',
      )}
    >
      <button type="button" className={b} aria-pressed={watched} aria-label={watched ? `Watching ${name} (press to stop)` : `Watch ${name}`} onClick={() => onAction('watch', row)}>
        <IconStar filled={watched} />
        {watched ? 'Watching' : 'Watch'}
      </button>
      <button type="button" className={b} aria-label={`Hide ${name}`} title="Hide this coin (unhide in Settings)" onClick={() => onAction('hide', row)}>
        Hide
      </button>
      <button type="button" className={b} aria-label={`Alert me about ${name}`} onClick={() => onAction('alert', row)}>
        Alert
      </button>
    </div>
  );
}

// ── Compact: names first (round 4) ──────────────────────────────────────────
/** One ResizeObserver for every compact name row (cheap with hundreds of cards). */
const rowWatch = new Map<Element, () => void>();
let rowObserver: ResizeObserver | null = null;
function watchRow(el: Element, f: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  rowObserver ??= new ResizeObserver((entries) => entries.forEach((e) => rowWatch.get(e.target)?.()));
  rowWatch.set(el, f);
  rowObserver.observe(el);
  return () => {
    rowWatch.delete(el);
    rowObserver?.unobserve(el);
  };
}
let addrWidth = 52; // the compact address button plus its gap, measured when one is on screen

/**
 * Whether the compact address fits without cutting the name below 6 characters: the row's width, minus the age and
 * star and the address, must leave room for the whole name or for 6 of its characters and an ellipsis.
 */
export function addressFits(rowW: number, othersW: number, nameW: number, nameLen: number, addrW: number): boolean {
  const left = rowW - othersW - addrW;
  if (left >= nameW) return true;
  const perChar = nameLen > 0 ? nameW / nameLen : 8;
  return left >= perChar * 6 + 8;
}

function useAddressFits(on: boolean, name: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [fits, setFits] = useState(true);
  const checkRef = useRef<() => void>(() => undefined);
  // Also after every render: the age text grows ("9m" → "10m") without the row changing size.
  useEffect(() => checkRef.current());
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) {
      checkRef.current = () => undefined;
      return setFits(true);
    }
    const check = () => {
      const btn = el.querySelector<HTMLElement>('[data-card]');
      const addr = el.querySelector<HTMLElement>('[data-addr]');
      if (!btn) return;
      if (addr) addrWidth = addr.offsetWidth + 6;
      let others = 0;
      for (const c of Array.from(el.children) as HTMLElement[]) if (c !== btn && !c.hasAttribute('data-addr') && c.offsetParent !== null) others += c.offsetWidth + 6;
      setFits(addressFits(el.clientWidth, others, btn.scrollWidth, name.length, addrWidth));
    };
    checkRef.current = check;
    check();
    return watchRow(el, check);
  }, [on, name]);
  return [ref, fits] as const;
}

/** Shortened address (3Z6g…6XLL) that copies the full address; its own button, so it never opens the pop-up. */
function CopyAddress({ mint, name, head = false }: { mint: string; name: string; head?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const short = `${mint.slice(0, 4)}…${mint.slice(-4)}`;
  const flash = (s: 'copied' | 'failed') => {
    setState(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1500);
  };
  return (
    <>
      <button
        type="button"
        data-addr=""
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(mint).then(
            () => flash('copied'),
            () => flash('failed'),
          );
        }}
        aria-label={`${short}: copy ${name}’s full address`}
        title="Copy the full address"
        className={cn('tap relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded-chip font-mono text-2xs hover:text-fg-2', state === 'copied' ? 'text-up' : state === 'failed' ? 'text-down' : 'text-subtle')}
      >
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : head ? `${mint.slice(0, 4)}…` : short}
        <svg aria-hidden viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="5" y="5" width="9" height="9" rx="1.5" />
          <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" />
        </svg>
      </button>
      <span className="sr-only" aria-live="polite" data-addr="">
        {state === 'copied' ? 'Address copied' : state === 'failed' ? 'Could not copy the address' : ''}
      </span>
    </>
  );
}

/** pump.fun always; DexScreener once the coin is 2 min old (DexScreener lists pump.fun coins within about a minute). */
function CardLinks({ row, name, now }: { row: BoardRow; name: string; now: number }) {
  const dex = row.source === 'dexscreener' || row.createdAt === null || now - row.createdAt >= 2 * 60_000;
  const a = 'tap relative z-10 whitespace-nowrap text-fg-2 underline-offset-2 hover:text-fg hover:underline';
  return (
    <span className="flex shrink-0 items-center gap-2.5 font-mono text-label">
      <a href={`https://pump.fun/coin/${row.mint}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className={a} aria-label={`pump.fun ↗: open ${name} on pump.fun in a new tab`}>
        pump.fun ↗
      </a>
      {dex && (
        <a href={`https://dexscreener.com/solana/${row.mint}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className={a} aria-label={`DexScreener ↗: open ${name} on DexScreener in a new tab`}>
          DexScreener ↗
        </a>
      )}
    </span>
  );
}

function CardView({ row, rate, history, ver, openedAt, state, tier, quiet, gone, unit, solUsd, safetyLocked, onOpen, onAction, onMenu, watched, density, candleMs, now }: CardProps) {
  const status = cardStatus(row, state);
  const name = displayName(row);
  const ch1m = changeOver(history, 60_000);
  const mv = mcView(row);
  const reason = reasonLine(row, safetyLocked);
  const calls = row.telegram?.calls.length ?? 0;
  const mcRef = useFlash<HTMLSpanElement>(mv === 'ok' || mv === 'curve-unknown' ? row.mcUsd : null);
  const sigText = status === 'trap' ? '✕' : tier ? String(tier) : '–';
  const sigLabel = status === 'trap' ? 'trap' : tier ? 'signal' : 'no sig';
  const graduated = row.stage === 'graduated';
  // Compact: the address hides when it would cut the name below 6 characters (copy stays in the card's menu).
  const [nameRow, addrFits] = useAddressFits(density === 'compact', name);
  return (
    <article
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(row.mint, { x: e.clientX, y: e.clientY }, e.currentTarget.querySelector<HTMLElement>('[data-card]'));
      }}
      className={cn(
        'group relative overflow-hidden rounded border border-line bg-surface py-[9px] pl-[12px] pr-[10px] transition-colors duration-100 hover:border-line-strong hover:bg-surface-2',
        "before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:content-['']",
        EDGE[status],
        density === 'compact' && 'py-[7px]',
      )}
    >
      <Actions row={row} watched={watched} onAction={onAction} density={density} />
      <div className="flex items-start gap-2.5">
        <CoinLogo image={row.image} size={34} />
        <div className="min-w-0 flex-1">
          <h3 ref={nameRow} className="flex min-w-0 items-baseline gap-1.5 leading-tight">
            <button
              type="button"
              data-card={row.mint}
              onClick={() => onOpen(row.mint)}
              className="truncate text-left text-name font-semibold text-fg after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus"
            >
              {name}
              <span className="sr-only">{tileNameDetail(row, now).replace(', open details', `${gone ? ', left the board, last values' : ''}${quiet ? ', quiet, no trades in 5 minutes' : ''}, open details`)}</span>
            </button>
            <span className="num shrink-0 font-mono text-2xs text-subtle" aria-hidden>
              <Age t={row.createdAt} />
            </span>
            {density === 'compact' && addrFits && <CopyAddress mint={row.mint} name={name} head />}
            {watched && (
              <span className="shrink-0 text-accent" title="On your watchlist">
                <IconStar filled />
                <span className="sr-only">, on your watchlist</span>
              </span>
            )}
          </h3>
          <p className={cn('mt-0.5 truncate text-xs', REASON[status])} title={reason.text} aria-hidden>
            {gone ? 'Left the board · last values' : quiet ? `Quiet · no trades in 5 min · ${reason.text}` : reason.text}
          </p>
        </div>
        <div className="shrink-0 text-right" aria-hidden>
          {mv === 'hidden' || mv === 'mayhem-not-sent' ? (
            <span className="block max-w-[6.5rem] text-2xs leading-tight text-subtle">{mv === 'hidden' ? 'Mcap hidden: data inconsistent' : 'Mcap not sent yet'}</span>
          ) : (
            <span ref={mcRef} className="num block rounded-chip px-0.5 font-mono text-name font-medium text-fg">
              {money(row.mcUsd, unit, solUsd)}
            </span>
          )}
          <span className={cn('num block font-mono text-2xs', ch1m === null ? 'text-subtle' : ch1m > 0 ? 'text-up' : ch1m < 0 ? 'text-down' : 'text-subtle')}>
            {ch1m === null ? '1m –' : `${signedPct(ch1m)} 1m`}
          </span>
        </div>
        <div className="flex w-[42px] shrink-0 flex-col items-end border-l border-line pl-2" aria-hidden>
          <span className={cn('num font-mono text-sig font-semibold', NUM[status])}>{sigText}</span>
          <span className="font-mono text-[9px] uppercase leading-3 tracking-[0.06em] text-subtle">{sigLabel}</span>
        </div>
      </div>

      {density === 'comfortable' && (
      <div className="mt-2" aria-hidden>
        {mv === 'hidden' || mv === 'mayhem-not-sent' ? (
          <div className="grid h-[46px] place-items-center border border-dashed border-line font-mono text-2xs text-subtle">{mv === 'hidden' ? 'Chart paused: market cap unreliable' : 'Chart starts when the board sends the market cap'}</div>
        ) : (
          <TileChart mint={row.mint} olderOk={row.source === 'recorder'} rate={rate ?? null} history={history} ver={ver} size={candleMs} now={now} height={46} flatText={flatText(row, history, now)} openedAt={openedAt} unit={unit} solUsd={solUsd} compact signalAt={tier && row.signalPeak === tier && row.signalPeakAt ? Date.parse(row.signalPeakAt) : null} />
        )}
      </div>
      )}

      <div className="mt-1.5 flex items-center gap-x-2.5 whitespace-nowrap font-mono text-label text-subtle">
        {/* One line high, wrapping: a stat that doesn't fit drops out whole instead of being cut mid-word. */}
        <p className="num flex h-[14px] min-w-0 flex-1 flex-wrap items-center gap-x-2.5 overflow-hidden leading-[14px]" aria-hidden>
        {row.buyers !== null && (
          <span title="Unique buyers seen by the trade feed (not holders)">
            Buyers <span className="text-fg-2">{row.buyers}</span>
          </span>
        )}
        {row.buys5m !== null && row.sells5m !== null && (
          <span title="Buys / sells in the last 5 minutes">
            Buys/sells <span className="text-up">{row.buys5m}</span>/<span className="text-down">{row.sells5m}</span>
          </span>
        )}
        {row.vol5mUsd !== null && (
          <span title="Volume in the last 5 minutes">
            Vol <span className="text-fg-2">{money(row.vol5mUsd, unit, solUsd)}</span>
          </span>
        )}
        <span title="Telegram calls from tracked channels">
          TG calls <span className="text-fg-2">{calls}</span>
        </span>
          {density === 'compact' && <span>{graduated ? 'graduated' : row.curvePct !== null && mv === 'ok' ? `curve ${Math.round(row.curvePct)}%` : 'curve unknown'}</span>}
        </p>
        {density === 'compact' ? <CardLinks row={row} name={name} now={now} /> : <span className="shrink-0" aria-hidden>{graduated ? 'graduated' : row.curvePct !== null && mv === 'ok' ? `curve ${Math.round(row.curvePct)}%` : 'curve unknown'}</span>}
      </div>
      {density === 'comfortable' && (
        <div className="mt-[3px] flex h-3 items-center justify-between leading-3">
          <CardLinks row={row} name={name} now={now} />
          <CopyAddress mint={row.mint} name={name} />
        </div>
      )}

      {!graduated && row.curvePct !== null && mv === 'ok' && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-line" aria-hidden>
          <div className="h-full bg-muted" style={{ width: `${Math.min(100, Math.max(0, row.curvePct))}%` }} />
        </div>
      )}
    </article>
  );
}

/** What a card shows, as one string: cards re-render only when this (or the chart version) changes. */
export function cardKey(r: BoardRow): string {
  return [
    r.mcUsd, r.curvePct, r.stage, r.buyers, r.buys5m, r.sells5m, r.vol5mUsd, r.signal, r.signalPeak, r.signalAt, r.signalPeakAt, r.safety?.score, r.safety?.grade,
    r.collapsed, r.drawdownPct, r.mcIssue, r.mayhem, r.image, r.name, r.symbol, r.createdAt, r.telegram?.calls.length, (r.warnings ?? []).map((w) => w.text).join('/'),
  ].join('|');
}

export const CoinCard = memo(CardView, (a, b) =>
  a.watched === b.watched && a.density === b.density && a.candleMs === b.candleMs && a.onAction === b.onAction && a.onMenu === b.onMenu &&
  a.ver === b.ver && a.state === b.state && a.tier === b.tier && a.quiet === b.quiet && a.gone === b.gone && a.unit === b.unit && a.solUsd === b.solUsd && a.rate === b.rate &&
  a.safetyLocked === b.safetyLocked && a.onOpen === b.onOpen && a.history === b.history && (a.row === b.row || cardKey(a.row) === cardKey(b.row)),
);
