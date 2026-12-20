/**
 * Market-cap area chart from the in-browser history (plain SVG, no library). Fewer than 3 points: a calm
 * "Collecting live data…" state, never a made-up line. Decorative for screen readers: the numbers beside it carry
 * the information, and the caller gives a text summary.
 */
import { memo } from 'react';
import { chartPaths, MIN_POINTS, type CoinState, type Point } from '../../lib/coinView';
import { cn } from '../../ui/cn';

const STROKE: Record<CoinState, string> = {
  signal: 'rgb(var(--c-blip-signal))',
  warn: 'rgb(var(--c-blip-warn))',
  danger: 'rgb(var(--c-blip-danger))',
  neutral: 'rgb(var(--c-muted))',
};

const W = 300;

function AreaChartView({
  points,
  state,
  height,
  markers,
  className,
}: {
  points: Point[] | undefined;
  state: CoinState;
  height: number;
  /** Event times (ms) to mark with a vertical line, when they fall inside the chart's time span. */
  markers?: { t: number; label: string; kind: 'signal' | 'telegram' }[];
  className?: string;
}) {
  const pts = points ?? [];
  const p = chartPaths(pts, W, height);
  if (!p) {
    return (
      <div className={cn('grid place-items-center rounded border border-dashed border-line text-xs text-subtle', className)} style={{ height }}>
        <span>
          Collecting live data… <span className="num">{pts.length}</span>/{MIN_POINTS}
        </span>
      </div>
    );
  }
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const inside = (markers ?? []).filter((m) => m.t >= t0 && m.t <= t1);
  const id = `g${state}`;
  return (
    <div className={cn('relative', className)} style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={STROKE[state]} stopOpacity="0.28" />
            <stop offset="1" stopColor={STROKE[state]} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={p.area} fill={`url(#${id})`} />
        <path d={p.line} fill="none" stroke={STROKE[state]} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {inside.map((m) => {
          const x = ((m.t - t0) / (t1 - t0 || 1)) * W;
          return <line key={`${m.kind}${m.t}`} x1={x} x2={x} y1={0} y2={height} stroke={m.kind === 'signal' ? STROKE.signal : 'rgb(var(--c-subtle))'} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      {/* Latest point: an HTML dot so it stays round when the chart stretches. */}
      <span className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(p.last.x / W) * 100}%`, top: p.last.y, background: STROKE[state] }} />
    </div>
  );
}

export const AreaChart = memo(AreaChartView);
