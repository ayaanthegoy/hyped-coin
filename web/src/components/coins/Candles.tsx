/**
 * Candlestick charts (plain SVG) from the prices this page received: green when a candle closed at or above its
 * open, red when below. Candles have a fixed narrow width and fill from the right edge leftwards; a few candles are
 * never stretched across the chart. A candle from one sample is a thin bar. Under 2 candles: a calm collecting
 * state. The first candle this page recorded is marked "You opened the page here".
 *
 * Scale: from candle bodies in view (robustRange), so one spike can't flatten the rest; a much bigger candle is drawn
 * clipped with a "↕" marker, its true move in the readout. The range is held steady between refreshes (StableRange)
 * and glides to a new range over 250 ms (instant with reduced motion).
 *
 * TileChart: the most recent candles that fit. PanChart (pop-up): pan, zoom, keyboard, hover and focus readout.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { buildCandles, candleMove, changeText, fillCandles, isFlat, layoutCandles, priceAt, realCount, MIN_CANDLES, rescaleFrom, spanText, StableRange, type Candle, type CandleBar, type History, type Range } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { money, type Unit } from '../board/format';

const UP = 'rgb(var(--c-up))';
const DOWN = 'rgb(var(--c-down))';
const FLAT = 'rgb(var(--c-muted))';
export const COLLECTING_TEXT = 'Chart builds from when you opened the page. Full history coming soon.';

/** Width of an element in CSS pixels, kept up to date. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el); // reports the first size too, without forcing a layout here
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const clock = (t: number, seconds: boolean) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });

/** Money for a candle price (its own measure × the candle's USD ratio). */
export const candleMoney = (c: Candle, v: number, unit: Unit, solUsd: number | null) => money(v * c.r, unit, solUsd);

/**
 * One candle in words: time, open, high, low, close, % change, and trades / volume when known. Used by the tile
 * tooltip, the pop-up legend and the keyboard readout, so all three say the same.
 */
export function candleText(c: Candle, intervalMs: number, unit: Unit, solUsd: number | null, extra = ''): string {
  const m = (v: number) => candleMoney(c, v, unit, solUsd);
  if (c.filled) return `${clock(c.t, intervalMs < 60_000)} · no change seen in this slot · shown at the previous close ${m(c.c)}${extra}`;
  const parts = [`${clock(c.t, intervalMs < 60_000)}`, `open ${m(c.o)}`, `high ${m(c.h)}`, `low ${m(c.l)}`, `close ${m(c.c)}`, changeText(candleMove(c))];
  if (c.k !== undefined) parts.push(`${c.k} trade${c.k === 1 ? '' : 's'}`);
  if (c.vol !== undefined) parts.push(`${c.vol < 10 ? c.vol.toFixed(2) : Math.round(c.vol)} SOL volume`);
  else if (c.k === undefined) parts.push(c.src === 'snapshots' ? (c.n < 2 ? 'one recorder snapshot' : `${c.n} recorder snapshots`) : c.n < 2 ? 'one sample' : `${c.n} samples`);
  if (c.src) parts.push(`from the server’s ${c.src === 'trades' ? 'trade feed' : c.src === 'snapshots' ? 'snapshots' : 'board record'}, before you opened the page`);
  return parts.join(' · ') + extra;
}

function startLabel(h: History, openedAt: number): string {
  if (h.seededUntil) return 'Server history starts here';
  return Math.abs(h.start - openedAt) <= 10_000 ? 'You opened the page here' : 'Tracking started here';
}

function Collecting({ height, n, className, compact = false }: { height: number; n: number; className?: string; compact?: boolean }) {
  if (compact)
    return (
      <div className={cn('flex items-center justify-center gap-2 border border-dashed border-line px-2 text-center font-mono text-2xs text-subtle', className)} style={{ height }}>
        <span>Collecting candles</span>
        <span className="num">
          {Math.min(n, MIN_CANDLES)}/{MIN_CANDLES}
        </span>
      </div>
    );
  return (
    <div className={cn('grid place-items-center rounded border border-dashed border-line px-4 text-center text-xs leading-relaxed text-subtle', className)} style={{ height }}>
      <span>
        {COLLECTING_TEXT}
        <span className="num mt-1 block font-mono">
          {Math.min(n, MIN_CANDLES)}/{MIN_CANDLES} candles
        </span>
      </span>
    </div>
  );
}

function Bars({ bars, flat }: { bars: CandleBar[]; flat: boolean }) {
  return (
    <>
      {bars.map((b) => {
        const col = flat ? FLAT : b.up ? UP : DOWN;
        const cx = b.x + b.w / 2;
        if (b.filled) return <rect key={b.i} x={b.x} y={b.bodyTop + b.bodyH / 2 - 0.75} width={b.w} height={1.5} fill={FLAT} />;
        return b.single ? (
          <rect key={b.i} x={cx - 0.75} y={b.bodyTop} width={1.5} height={Math.max(2, b.bodyH)} fill={col} />
        ) : (
          <g key={b.i}>
            <line x1={cx} x2={cx} y1={b.wickTop} y2={b.wickBottom} stroke={col} strokeWidth={1} />
            <rect x={b.x} y={b.bodyTop} width={b.w} height={b.bodyH} fill={col} />
          </g>
        );
      })}
    </>
  );
}

/** Clip markers: a small notch where a candle runs past the edge; "↕" (pop-up: "↕ big move") on a clipped big candle. */
function ClipMarks({ bars, height, bigLabel = false }: { bars: CandleBar[]; height: number; bigLabel?: boolean }) {
  return (
    <>
      {bars
        .filter((b) => b.clipTop || b.clipBottom)
        .map((b) => {
          const cx = b.x + b.w / 2;
          const top = b.clipTop;
          const yEdge = top ? 0 : height;
          const d = top ? `M${cx - 3},4 L${cx},0 L${cx + 3},4 Z` : `M${cx - 3},${height - 4} L${cx},${height} L${cx + 3},${height - 4} Z`;
          return (
            <g key={`c${b.i}`}>
              <path d={d} fill="rgb(var(--c-fg))" fillOpacity={0.8} />
              {b.big && (
                <text x={cx + (bigLabel ? 6 : 5)} y={top ? 12 : yEdge - 6} textAnchor={cx > 90 ? 'end' : 'start'} dx={cx > 90 ? -10 : 0} className="fill-fg text-[10px]">
                  {bigLabel ? '↕ big move' : '↕'}
                </text>
              )}
            </g>
          );
        })}
    </>
  );
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Draws its children (made for `range`) and, when `range` changes, starts them where the previous range had put
 * them and glides to the new place over 250 ms: one CSS transform, no re-render per frame. Instant with reduced
 * motion, or when `instant` (dragging).
 */
function Rescale({ range, height, pad = 3, instant = false, children }: { range: Range; height: number; pad?: number; instant?: boolean; children: ReactNode }) {
  const g = useRef<SVGGElement>(null);
  const prev = useRef<Range | null>(null);
  useLayoutEffect(() => {
    const el = g.current;
    const from = prev.current;
    prev.current = range;
    if (!el || !from || (from.lo === range.lo && from.hi === range.hi) || instant || reducedMotion()) return;
    const { a, b } = rescaleFrom(from, range, height, pad);
    if (!isFinite(a) || !isFinite(b) || (Math.abs(a - 1) < 0.01 && Math.abs(b) < 0.5)) return;
    // Web Animations: no forced layout (a style write then a layout read per chart thrashed the board).
    el.animate?.([{ transform: `matrix(1,0,0,${a},0,${b})` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, [range.lo, range.hi]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <g ref={g} style={{ transformOrigin: '0 0' }}>
      {children}
    </g>
  );
}

/** Layout with a steady range: robust range of what is in view, held between refreshes (or `held` by the reader). */
function useSteadyLayout(
  candles: Candle[],
  intervalMs: number,
  width: number,
  height: number,
  candleW: number,
  gap: number,
  offset: number,
  o: { tick: number; reset: string; log?: boolean; held?: Range | null; fit?: number; even?: { min: number; max: number } },
) {
  const stable = useRef(new StableRange());
  if (!width) return null;
  const first = layoutCandles(candles, intervalMs, width, height, candleW, gap, offset, 3, { log: o.log, fit: o.fit, even: o.even });
  if (!first || !first.bars.length) return first;
  const range = o.held ?? stable.current.update(first.target, o.tick, o.reset);
  return range === first.target ? first : layoutCandles(candles, intervalMs, width, height, candleW, gap, offset, 3, { log: o.log, range, fit: o.fit, even: o.even });
}

// ── Tile ────────────────────────────────────────────────────────────────────
export function TileChart({
  history,
  ver,
  intervalMs,
  height,
  flatText,
  openedAt,
  unit,
  solUsd,
  compact = false,
  signalAt = null,
}: {
  history: History | undefined;
  ver: number;
  intervalMs: number;
  height: number;
  flatText: string | null;
  openedAt: number;
  unit: Unit;
  solUsd: number | null;
  /** Card chart: no caption under it, a dashed line at the last price, a one-line collecting state. */
  compact?: boolean;
  /** When the coin's current signal fired (only when known): a small lime tick at that moment. */
  signalAt?: number | null;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // Empty slots filled with flat dashes at the previous close: candles side by side, 1 px apart, 3–10 px wide.
  const candles = useMemo(() => (history ? fillCandles(buildCandles(history.runs, intervalMs), intervalMs) : []), [history, ver, intervalMs]); // eslint-disable-line react-hooks/exhaustive-deps
  const real = realCount(candles);
  const L = useSteadyLayout(candles, intervalMs, width, height, 3, 1, 0, { tick: ver, reset: String(intervalMs), even: { min: 3, max: 10 } });
  const flat = isFlat(history);
  const shownFrom = L?.firstVisible != null ? candles[L.firstVisible].t : null;
  const atStart = L && L.firstVisible === 0 && history;
  // Where the server's history ends and this page's own record begins.
  const seedX = L && history?.seededUntil ? L.xOf(Math.floor(history.seededUntil / intervalMs) * intervalMs) - 1.5 : null;
  const showSeed = seedX !== null && seedX > 4 && seedX < width - 4;
  const bar = hover !== null ? L?.bars.find((b) => b.i === hover) : undefined;
  // The market cap when this page opened (a faint level line), if the history reaches back that far.
  const openP = history && history.runs.length && history.runs[0].t0 <= openedAt ? priceAt(history.runs, openedAt) : null;
  const openY = L && openP !== null ? L.y(openP) : null;
  // The signal tick: only inside the drawn time span.
  const sigX = L && signalAt !== null && candles.length && signalAt >= candles[0].t && signalAt <= L.tEnd + intervalMs ? L.xOf(Math.floor(signalAt / intervalMs) * intervalMs) + 3 : null;
  const hc = bar ? candles[bar.i] : null;
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!L || e.pointerType === 'touch') return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best: CandleBar | null = null;
    for (const b of L.bars) if (!best || Math.abs(b.x + b.w / 2 - x) < Math.abs(best.x + best.w / 2 - x)) best = b;
    setHover(best && Math.abs(best.x + best.w / 2 - x) <= 10 ? best.i : null);
  };
  return (
    <div>
      <div ref={ref} className="relative" style={{ height }} aria-hidden onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {real < MIN_CANDLES ? (
          <Collecting height={height} n={real} compact={compact} />
        ) : L ? (
          <svg width={width} height={height} className="absolute inset-0">
            <line x1={0} x2={width} y1={L.y(candles[candles.length - 1].c)} y2={L.y(candles[candles.length - 1].c)} stroke={compact ? 'rgb(var(--c-muted))' : 'rgb(var(--c-line-strong))'} strokeOpacity={compact ? 0.55 : 0.45} strokeWidth={0.75} strokeDasharray={compact ? '2 2' : undefined} />
            {atStart && <line x1={L.xOf(candles[0].t) - 2} x2={L.xOf(candles[0].t) - 2} y1={0} y2={height} stroke="rgb(var(--c-subtle))" strokeOpacity={0.5} strokeDasharray="2 3" />}
            {showSeed && <line x1={seedX!} x2={seedX!} y1={0} y2={height} stroke="rgb(var(--c-subtle))" strokeOpacity={0.5} strokeDasharray="2 3" />}
            {openY !== null && <line x1={0} x2={width} y1={openY} y2={openY} stroke="rgb(var(--c-fg-2))" strokeOpacity={0.22} strokeWidth={1} />}
            {sigX !== null && sigX > 0 && sigX < width && <path d={`M${sigX - 3.5} 0 L${sigX + 3.5} 0 L${sigX} 5 Z`} fill="rgb(var(--c-accent))" />}
            {bar && (
              <>
                <line x1={bar.x + bar.w / 2} x2={bar.x + bar.w / 2} y1={0} y2={height} stroke="rgb(var(--c-fg-2))" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="2 2" />
                <line x1={0} x2={width} y1={L.y(candles[bar.i].c)} y2={L.y(candles[bar.i].c)} stroke="rgb(var(--c-fg-2))" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 2" />
              </>
            )}
            <Rescale range={L.range} height={height}>
              <Bars bars={L.bars} flat={flat} />
            </Rescale>
            <ClipMarks bars={L.bars} height={height} />
          </svg>
        ) : null}
        {L && flat && flatText && !hc && <span className={cn('absolute inset-x-0 top-0.5 text-center text-subtle', compact ? 'font-mono text-2xs' : 'text-xs')}>{flatText}</span>}
        {hc && bar && (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-1 z-10 max-w-[15rem] rounded border border-line-strong bg-bg px-2 py-1 font-mono text-[11px] leading-snug text-fg shadow-float"
            style={bar.x > width / 2 ? { right: Math.max(2, width - bar.x + 6) } : { left: Math.min(width - 150, bar.x + bar.w + 6) }}
          >
            {candleText(hc, intervalMs, unit, solUsd, bar.big && (bar.clipTop || bar.clipBottom) ? ' · big move, drawn clipped' : '')}
          </span>
        )}
      </div>
      {!compact && L && shownFrom !== null && (
        <p className="mt-0.5 flex justify-between font-mono text-[11px] text-subtle" aria-hidden>
          <span>{showSeed ? '← from the server' : atStart && history ? (startLabel(history, openedAt) === 'You opened the page here' ? '↑ page opened' : startLabel(history, openedAt) === 'Server history starts here' ? '↑ server history from here' : '↑ tracking started') : ''}</span>
          <span>
            {intervalMs / 1000}s candles · {spanText(L.tEnd + intervalMs - shownFrom)}
          </span>
        </p>
      )}
    </div>
  );
}
