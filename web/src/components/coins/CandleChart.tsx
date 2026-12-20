/**
 * Candlestick chart (plain SVG) built from the market caps this page received: green when a candle closed at or
 * above its open, red when below. A candle from one sample is a thin bar. Under 2 candles: a calm collecting
 * state, never a made-up chart. Flat series sit centred and say why. Decorative for screen readers: the numbers
 * beside it carry the information, and callers give a text summary.
 */
import { memo } from 'react';
import { buildCandles, candleGeometry, isFlat, MIN_CANDLES, type Point } from '../../lib/coinView';
import { cn } from '../../ui/cn';

const UP = 'rgb(var(--c-blip-signal))';
const DOWN = 'rgb(var(--c-blip-danger))';
const W = 300;

export const COLLECTING_TEXT = 'Chart builds from when you opened the page. Full history coming soon.';

function CandleChartView({
  points,
  intervalMs,
  slots,
  height,
  flatText,
  markers,
  className,
  minSlots = 6,
}: {
  points: Point[] | undefined;
  intervalMs: number;
  /** Most intervals the chart width holds (newest at the right). The chart spans from the first sample, at least `minSlots`. */
  slots: number;
  minSlots?: number;
  height: number;
  /** Shown over a series whose price never moved ("No trades yet", …). */
  flatText?: string | null;
  markers?: { t: number; kind: 'signal' | 'telegram' }[];
  className?: string;
}) {
  const pts = points ?? [];
  const candles = buildCandles(pts, intervalMs);
  const span = candles.length ? Math.round((candles[candles.length - 1].t - candles[0].t) / intervalMs) + 1 : 0;
  const n = Math.min(slots, Math.max(minSlots, span));
  const g = candleGeometry(candles, intervalMs, W, height, n);
  if (!g) {
    return (
      <div className={cn('grid place-items-center rounded border border-dashed border-line px-4 text-center text-xs leading-relaxed text-subtle', className)} style={{ height }}>
        <span>
          {COLLECTING_TEXT}
          <span className="num mt-1 block font-mono">
            {candles.length}/{MIN_CANDLES} candles
          </span>
        </span>
      </div>
    );
  }
  const flat = isFlat(pts);
  const slotW = W / n;
  const tEnd = candles[candles.length - 1].t;
  const mx = (t: number) => (n - 1 - (tEnd - Math.floor(t / intervalMs) * intervalMs) / intervalMs) * slotW + slotW / 2;
  return (
    <div className={cn('relative', className)} style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {(markers ?? [])
          .filter((m) => m.t >= candles[0].t && m.t <= tEnd + intervalMs)
          .map((m) => (
            <line key={`${m.kind}${m.t}`} x1={mx(m.t)} x2={mx(m.t)} y1={0} y2={height} stroke={m.kind === 'signal' ? UP : 'rgb(var(--c-subtle))'} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          ))}
        <line x1={0} x2={W} y1={g.lastY} y2={g.lastY} stroke="rgb(var(--c-line-strong))" strokeOpacity={0.45} strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
        {g.bars.map((b, i) => {
          const col = flat ? 'rgb(var(--c-muted))' : b.up ? UP : DOWN;
          const cx = b.x + b.w / 2;
          return b.single ? (
            <rect key={i} x={cx - 0.75} y={b.bodyTop - 0.75} width={1.5} height={Math.max(1.5, b.bodyH)} fill={col} />
          ) : (
            <g key={i}>
              <line x1={cx} x2={cx} y1={b.wickTop} y2={b.wickBottom} stroke={col} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              <rect x={b.x} y={b.bodyTop} width={b.w} height={b.bodyH} fill={col} />
            </g>
          );
        })}
      </svg>
      {flat && flatText && <span className="absolute inset-x-0 top-2 text-center text-xs text-subtle">{flatText}</span>}
    </div>
  );
}

export const CandleChart = memo(CandleChartView);
