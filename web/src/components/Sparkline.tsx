/**
 * Single-series hype sparkline (no legend: the card names the series).
 * 2px line in the accent, soft area fill, and a hover crosshair + readout.
 */
import { useId, useState } from 'react';
import type { HypeSample } from '../../../shared/types';

interface Props {
  samples: HypeSample[];
  width?: number;
  height?: number;
}

export function Sparkline({ samples, width = 132, height = 40 }: Props) {
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);

  if (samples.length < 2) {
    return <div style={{ width, height }} className="grid place-items-center text-[10px] text-ink-400">collecting…</div>;
  }

  const pad = 3;
  const values = samples.map((s) => s.hypeScore);
  const max = Math.max(10, ...values);
  const x = (i: number) => pad + (i / (samples.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(values.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;
  const last = values.length - 1;
  const active = hover ?? last;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * width;
    setHover(Math.max(0, Math.min(last, Math.round(((rel - pad) / (width - pad * 2)) * last))));
  };

  const at = new Date(samples[active].t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="relative" style={{ width, height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        className="overflow-visible"
        role="img"
        aria-label={`Hype score history, latest ${values[last]}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && <line x1={x(active)} x2={x(active)} y1={0} y2={height} stroke="#7d8799" strokeWidth={1} strokeDasharray="2 2" />}
        <circle cx={x(active)} cy={y(values[active])} r={3.5} fill="var(--accent)" stroke="#11151d" strokeWidth={2} />
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink-700 px-2 py-1 text-[11px] text-ink-100 shadow-lg">
          <span className="num font-semibold">Hype {values[active]}</span>
          <span className="text-ink-300"> · {samples[active].velocity} tw/min · {at}</span>
        </div>
      )}
    </div>
  );
}
