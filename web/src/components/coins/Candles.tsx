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
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { buildCandles, candleMove, changeText, isFlat, layoutCandles, MIN_CANDLES, rescaleFrom, spanText, StableRange, type Candle, type CandleBar, type History, type Range } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { money, type Unit } from '../board/format';

const UP = 'rgb(var(--c-blip-signal))';
const DOWN = 'rgb(var(--c-blip-danger))';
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
    ro.observe(el);
    setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const clock = (t: number, seconds: boolean) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });

function startLabel(h: History, openedAt: number): string {
  return Math.abs(h.start - openedAt) <= 10_000 ? 'You opened the page here' : 'Tracking started here';
}

function Collecting({ height, n, className }: { height: number; n: number; className?: string }) {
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
    el.style.transition = 'none';
    el.style.transform = `matrix(1,0,0,${a},0,${b})`;
    void el.getBoundingClientRect();
    el.style.transition = 'transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1)';
    el.style.transform = 'none';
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
  o: { tick: number; reset: string; log?: boolean; held?: Range | null },
) {
  const stable = useRef(new StableRange());
  if (!width) return null;
  const first = layoutCandles(candles, intervalMs, width, height, candleW, gap, offset, 3, { log: o.log });
  if (!first || !first.bars.length) return first;
  const range = o.held ?? stable.current.update(first.target, o.tick, o.reset);
  return range === first.target ? first : layoutCandles(candles, intervalMs, width, height, candleW, gap, offset, 3, { log: o.log, range });
}

// ── Tile ────────────────────────────────────────────────────────────────────
export function TileChart({ history, ver, intervalMs, height, flatText, openedAt }: { history: History | undefined; ver: number; intervalMs: number; height: number; flatText: string | null; openedAt: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const candles = useMemo(() => (history ? buildCandles(history.runs, intervalMs) : []), [history, ver, intervalMs]); // eslint-disable-line react-hooks/exhaustive-deps
  const L = useSteadyLayout(candles, intervalMs, width, height, 7, 3, 0, { tick: ver, reset: String(intervalMs) });
  const flat = isFlat(history);
  const shownFrom = L?.firstVisible != null ? candles[L.firstVisible].t : null;
  const atStart = L && L.firstVisible === 0 && history;
  return (
    <div>
      <div ref={ref} className="relative" style={{ height }} aria-hidden>
        {candles.length < MIN_CANDLES ? (
          <Collecting height={height} n={candles.length} />
        ) : L ? (
          <svg width={width} height={height} className="absolute inset-0">
            <line x1={0} x2={width} y1={L.y(candles[candles.length - 1].c)} y2={L.y(candles[candles.length - 1].c)} stroke="rgb(var(--c-line-strong))" strokeOpacity={0.45} strokeWidth={0.75} />
            {atStart && <line x1={L.xOf(candles[0].t) - 2} x2={L.xOf(candles[0].t) - 2} y1={0} y2={height} stroke="rgb(var(--c-subtle))" strokeOpacity={0.5} strokeDasharray="2 3" />}
            <Rescale range={L.range} height={height}>
              <Bars bars={L.bars} flat={flat} />
            </Rescale>
            <ClipMarks bars={L.bars} height={height} />
          </svg>
        ) : null}
        {L && flat && flatText && <span className="absolute inset-x-0 top-1 text-center text-xs text-subtle">{flatText}</span>}
      </div>
      {L && shownFrom !== null && (
        <p className="mt-0.5 flex justify-between font-mono text-[11px] text-subtle" aria-hidden>
          <span>{atStart && history ? (startLabel(history, openedAt) === 'You opened the page here' ? '↑ page opened' : '↑ tracking started') : ''}</span>
          <span>
            {intervalMs / 1000}s candles · {spanText(L.tEnd + intervalMs - shownFrom)}
          </span>
        </p>
      )}
    </div>
  );
}

// ── Pop-up: pan and zoom ──────────────────────────────────────────────────────
const ZOOMS = [4, 6, 8, 10, 14, 18, 24];
const LOG_KEY = 'hc-chart-log';

export function PanChart({
  history,
  ver,
  intervalMs,
  height,
  flatText,
  openedAt,
  markers,
  unit,
  solUsd,
  label,
}: {
  history: History | undefined;
  ver: number;
  intervalMs: number;
  height: number;
  flatText: string | null;
  openedAt: number;
  markers: { t: number; label: string; kind: 'signal' | 'telegram' }[];
  unit: Unit;
  solUsd: number | null;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const [zi, setZi] = useState(3);
  const [offset, setOffset] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [announce, setAnnounce] = useState('');
  const [log, setLog] = useState(() => {
    try {
      return localStorage.getItem(LOG_KEY) === '1';
    } catch {
      return false;
    }
  });
  /** Manual zoom holds the price range until "Auto" or "Jump to latest". */
  const [held, setHeld] = useState<Range | null>(null);
  const [dragging, setDragging] = useState(false);
  const helpId = useId();
  const candleW = ZOOMS[zi];
  const gap = Math.max(2, Math.round(candleW * 0.3));
  const slot = candleW + gap;
  const candles = useMemo(() => (history ? buildCandles(history.runs, intervalMs) : []), [history, ver, intervalMs]); // eslint-disable-line react-hooks/exhaustive-deps
  const AXIS = 22;
  const plotH = height - AXIS;
  const tEnd = candles.length ? candles[candles.length - 1].t : 0;
  const span = candles.length ? Math.round((tEnd - candles[0].t) / intervalMs) + 1 : 0;
  const slots = width ? Math.max(1, Math.floor(width / slot)) : 1;
  const maxOffset = Math.max(0, span - slots);
  const off = Math.min(offset, maxOffset);
  const L = useSteadyLayout(candles, intervalMs, width, plotH, candleW, gap, off, { tick: ver, reset: `${intervalMs}|${zi}|${off}|${log}`, log, held });
  const flat = isFlat(history);
  const drawn = useRef<Range | null>(null);
  drawn.current = L?.bars.length ? L.range : drawn.current;

  // New candles arrive at the right; when scrolled back, keep the same candles in view.
  const lastEnd = useRef(tEnd);
  useEffect(() => {
    if (tEnd > lastEnd.current && offset > 0) setOffset((o) => o + Math.round((tEnd - lastEnd.current) / intervalMs));
    lastEnd.current = tEnd;
  }, [tEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  // Interval change: back to latest.
  useEffect(() => {
    setOffset(0);
    setCursor(null);
    setHeld(null);
  }, [intervalMs]);
  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, log ? '1' : '0');
    } catch {
      /* private mode: not remembered */
    }
    setHeld(null);
  }, [log]);

  const pan = useCallback((dSlots: number) => setOffset((o) => Math.max(0, Math.min(maxOffset, o + dSlots))), [maxOffset]);
  const zoom = useCallback((dir: 1 | -1) => {
    setHeld((h) => h ?? drawn.current);
    setZi((z) => Math.max(0, Math.min(ZOOMS.length - 1, z + dir)));
  }, []);
  const toLatest = () => {
    setOffset(0);
    setCursor(null);
    setHeld(null);
  };

  // Wheel: pan; ctrl + wheel (and trackpad pinch, which browsers send as ctrl + wheel): zoom. Non-passive to stop page scroll.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) zoom(e.deltaY < 0 ? 1 : -1);
      else pan(Math.round((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY) / slot) || (e.deltaY > 0 ? 1 : -1));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [pan, zoom, slot, L !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drag to pan; two pointers to pinch-zoom.
  const pointers = useRef(new Map<number, number>());
  const drag = useRef<{ x: number; off: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, e.clientX);
    if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, off };
      setDragging(true);
    }
    else {
      const xs = [...pointers.current.values()];
      pinch.current = Math.abs(xs[0] - xs[1]);
      drag.current = null;
    }
  };
  const indexAt = (clientX: number) => {
    if (!L || !svgRef.current) return null;
    const x = clientX - svgRef.current.getBoundingClientRect().left;
    let best: number | null = null;
    let d = Infinity;
    for (const b of L.bars) {
      const dd = Math.abs(b.x + b.w / 2 - x);
      if (dd < d) {
        d = dd;
        best = b.i;
      }
    }
    return d <= slot ? best : null;
  };
  const onMove = (e: RPointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, e.clientX);
    if (pinch.current !== null && pointers.current.size === 2) {
      const xs = [...pointers.current.values()];
      const dist = Math.abs(xs[0] - xs[1]);
      if (dist > pinch.current * 1.25) {
        zoom(1);
        pinch.current = dist;
      } else if (dist < pinch.current / 1.25) {
        zoom(-1);
        pinch.current = dist;
      }
      return;
    }
    if (drag.current) {
      const d = Math.round((e.clientX - drag.current.x) / slot);
      setOffset(Math.max(0, Math.min(maxOffset, drag.current.off + d)));
      return;
    }
    setHover(indexAt(e.clientX));
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) {
      drag.current = null;
      setDragging(false);
    }
  };

  const usd = (c: Candle, v: number) => money(v * c.r, unit, solUsd);
  const bigClipped = new Set((L?.bars ?? []).filter((b) => b.big && (b.clipTop || b.clipBottom)).map((b) => candles[b.i].t));
  const describe = (c: Candle) =>
    `${clock(c.t, intervalMs < 60_000)}: open ${usd(c, c.o)}, high ${usd(c, c.h)}, low ${usd(c, c.l)}, close ${usd(c, c.c)}, ${changeText(candleMove(c))}${c.n < 2 ? ' (one sample)' : ''}${bigClipped.has(c.t) ? ' (big move, drawn clipped)' : ''}`;

  const moveCursor = (i: number) => {
    const n = Math.max(0, Math.min(candles.length - 1, i));
    setCursor(n);
    setAnnounce(describe(candles[n]));
    // Keep the cursor's candle in view.
    const k = Math.round((tEnd - candles[n].t) / intervalMs);
    if (k < off) setOffset(k);
    else if (k >= off + slots) setOffset(Math.min(maxOffset, k - slots + 1));
  };
  const onKey = (e: KeyboardEvent) => {
    if (!candles.length) return;
    const cur = cursor ?? candles.length - 1;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => moveCursor(cursor === null ? cur : cur - 1),
      ArrowRight: () => moveCursor(cur + 1),
      Home: () => moveCursor(0),
      End: () => {
        moveCursor(candles.length - 1);
        toLatest();
      },
      '+': () => zoom(1),
      '=': () => zoom(1),
      '-': () => zoom(-1),
    };
    const f = keys[e.key];
    if (!f) return;
    e.preventDefault();
    f();
  };

  const sel = hover ?? cursor;
  const selC = sel !== null ? candles[sel] : null;
  const selBar = sel !== null && L ? L.bars.find((b) => b.i === sel) : undefined;
  const firstT = candles[0]?.t;
  const showStart = L && firstT !== undefined && L.bars.some((b) => b.i === 0);
  const tickEvery = Math.max(1, Math.ceil(90 / slot));
  const shownFrom = L?.firstVisible != null ? candles[L.firstVisible].t : null;

  if (candles.length < MIN_CANDLES) return <Collecting height={height} n={candles.length} />;

  return (
    <div>
      <p className={cn('mb-1 min-h-[2.5rem] font-mono text-[11px] leading-5 sm:min-h-[1.25rem] sm:truncate', selC ? 'text-fg' : 'text-subtle')} aria-hidden title={selC ? describe(selC) : undefined}>
        {selC ? describe(selC) : 'Hover, or focus the chart and use the arrow keys, to read a candle'}
      </p>
      <div
        ref={ref}
        role="group"
        aria-roledescription="chart"
        aria-label={`${label}. ${candles.length} candles of ${intervalMs / 1000} seconds since ${clock(candles[0].t, false)}.`}
        aria-describedby={helpId}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
        className="relative cursor-grab touch-none select-none rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:cursor-grabbing"
        style={{ height }}
      >
        <p id={helpId} className="sr-only">
          Left and right arrows read one candle at a time, Home and End jump to the first and latest, plus and minus zoom. Drag or scroll to move back in time; Control and scroll, or pinch, to zoom.
        </p>
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>
        {L && (
          <svg ref={svgRef} width={width} height={height} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)} aria-hidden>
            {/* price labels */}
            <text x={4} y={12} className="fill-subtle font-mono text-[10px]">
              {selC ? '' : money(L.hi * candles[candles.length - 1].r, unit, solUsd)}
            </text>
            <text x={4} y={plotH - 4} className="fill-subtle font-mono text-[10px]">
              {selC ? '' : money(L.lo * candles[candles.length - 1].r, unit, solUsd)}
            </text>
            <line x1={0} x2={width} y1={L.y(candles[candles.length - 1].c)} y2={L.y(candles[candles.length - 1].c)} stroke="rgb(var(--c-line-strong))" strokeOpacity={0.45} strokeWidth={0.75} />
            {markers
              .filter((m) => m.t >= candles[0].t && m.t <= tEnd + intervalMs)
              .map((m) => {
                const x = L.xOf(Math.floor(m.t / intervalMs) * intervalMs) + candleW / 2;
                return x >= 0 && x <= width ? <line key={`${m.kind}${m.t}`} x1={x} x2={x} y1={0} y2={plotH} stroke={m.kind === 'signal' ? UP : 'rgb(var(--c-subtle))'} strokeDasharray="3 3" /> : null;
              })}
            {showStart && (() => {
              const x = L.xOf(firstT!) - gap / 2;
              // Nothing was recorded before this line, so the label sits in that empty space (left of it); when the
              // line is near the left edge, it goes above the chart on the right of the line instead.
              const left = x > 160;
              return (
                <g>
                  <line x1={x} x2={x} y1={0} y2={plotH} stroke="rgb(var(--c-subtle))" strokeOpacity={0.6} strokeDasharray="2 3" />
                  <text x={left ? x - 6 : x + 6} y={left ? plotH - 6 : 12} textAnchor={left ? 'end' : 'start'} className="fill-subtle text-[10px]">
                    {left ? `${history ? startLabel(history, openedAt) : ''} →` : `← ${history ? startLabel(history, openedAt) : ''}`}
                  </text>
                </g>
              );
            })()}
            <Rescale range={L.range} height={plotH} instant={dragging}>
              <Bars bars={L.bars} flat={flat} />
            </Rescale>
            <ClipMarks bars={L.bars} height={plotH} bigLabel />
            {selBar && <rect x={selBar.x - gap / 2} y={0} width={slot} height={plotH} fill="rgb(var(--c-fg))" fillOpacity={0.07} />}
            {/* time axis */}
            <line x1={0} x2={width} y1={plotH} y2={plotH} stroke="rgb(var(--c-line))" />
            {L.bars
              .filter((b) => Math.round((tEnd - candles[b.i].t) / intervalMs) % tickEvery === 0)
              .map((b) => (
                <text key={`t${b.i}`} x={b.x + b.w / 2} y={height - 6} textAnchor="middle" className="fill-subtle font-mono text-[10px]">
                  {clock(candles[b.i].t, intervalMs < 60_000)}
                </text>
              ))}
          </svg>
        )}
        {L && flat && flatText && <span className="pointer-events-none absolute inset-x-0 top-1 text-center text-xs text-subtle">{flatText}</span>}
      </div>
      {shownFrom !== null && (
        <p className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-subtle">
          <span>
            Showing {spanText(L!.tEnd + intervalMs - shownFrom).replace('last ', '')}
            {off > 0 ? `, ending ${clock(L!.tEnd - off * intervalMs + intervalMs, intervalMs < 60_000)}` : ' up to now'} · {candles.length} candles collected
          </span>
          <span className="flex gap-1">
            {off > 0 && (
              <button type="button" onClick={toLatest} className="tap h-7 rounded border border-accent px-2 text-xs font-medium text-accent-fg">
                Jump to latest →
              </button>
            )}
            {held && (
              <button type="button" onClick={() => setHeld(null)} className="tap h-7 rounded border border-line-strong px-2 text-xs" title="Price scale is held after zooming; Auto fits it to the candles in view again">
                Auto scale
              </button>
            )}
            <button type="button" aria-pressed={log} onClick={() => setLog((v) => !v)} className={cn('tap h-7 rounded border px-2 text-xs', log ? 'border-accent text-accent-fg' : 'border-line-strong')} title="Logarithmic price scale: equal heights for equal % moves">
              Log
            </button>
            <button type="button" className="tap h-7 rounded border border-line-strong px-2 font-mono" onClick={() => zoom(-1)} aria-label="Zoom out" disabled={zi === 0}>
              −
            </button>
            <button type="button" className="tap h-7 rounded border border-line-strong px-2 font-mono" onClick={() => zoom(1)} aria-label="Zoom in" disabled={zi === ZOOMS.length - 1}>
              +
            </button>
          </span>
        </p>
      )}
    </div>
  );
}
