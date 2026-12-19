/**
 * The radar: every coin in the loaded set as a blip. Distance = age (log scale, now → 24 h), bearing = a hash of the
 * mint (stable), size = market cap (log), colour and shape = state (● signal, ▲ untested warning, ✕ red flag or
 * collapsed, · nothing). SVG for the rings and blips (≤ 300 marks, redrawn only when data refreshes); labelled
 * blips are real buttons laid over it, one Tab stop with arrow keys between them. The sweep is decoration.
 */
import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { layoutBlips, radarSummary, RINGS, type Blip, type BlipState } from '../../lib/sonar';
import { cn } from '../../ui/cn';

const FILL: Record<BlipState, string> = {
  signal: 'rgb(var(--c-blip-signal))',
  danger: 'rgb(var(--c-blip-danger))',
  warn: 'rgb(var(--c-blip-warn))',
  neutral: 'rgb(var(--c-blip-neutral))',
};
const LABEL_CLS: Record<BlipState, string> = { signal: 'text-accent-fg', danger: 'text-danger', warn: 'text-warning', neutral: 'text-muted' };

function Mark({ b }: { b: Blip }) {
  const { x, y, size: s, state } = b;
  if (state === 'danger') {
    // Red safety flag: bold cross. Collapsed only: small thin cross, so hundreds of dead coins don't drown the rest.
    const k = b.flagged ? Math.min(7, Math.max(4, s)) : Math.min(3.2, Math.max(2.2, s * 0.6));
    return (
      <g stroke={FILL.danger} strokeWidth={b.flagged ? 2.4 : 1.3} strokeLinecap="round" opacity={b.flagged ? 1 : 0.8}>
        <line x1={x - k} y1={y - k} x2={x + k} y2={y + k} />
        <line x1={x - k} y1={y + k} x2={x + k} y2={y - k} />
      </g>
    );
  }
  if (state === 'warn') {
    const h = s * 1.25;
    return <polygon points={`${x},${y - h} ${x + h},${y + h * 0.8} ${x - h},${y + h * 0.8}`} fill={FILL.warn} />;
  }
  return <circle cx={x} cy={y} r={state === 'signal' ? s : Math.max(1.6, s * 0.75)} fill={FILL[state]} opacity={state === 'neutral' ? 0.9 : 1} />;
}

function RadarView({
  rows,
  now,
  seen,
  selected,
  onSelect,
  live,
}: {
  rows: BoardRow[];
  now: number;
  seen: Map<string, number>;
  selected: string | null;
  onSelect: (mint: string) => void;
  /** False when frozen: the sweep and pulses stop. */
  live: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(480);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Layout cost, readable in devtools as the "radar-layout" measure (old entries cleared, so they never pile up).
  const blips = useMemo(() => {
    const t = performance.now();
    const b = layoutBlips(rows, { size, now, seen, maxLabels: size < 400 ? 8 : 14 });
    performance.clearMeasures('radar-layout');
    performance.measure('radar-layout', { start: t, end: performance.now() });
    return b;
  }, [rows, size, now, seen]);

  const labelled = useMemo(() => blips.filter((b) => b.label).sort((a, b) => b.priority - a.priority), [blips]);
  const [focusIdx, setFocusIdx] = useState(0);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = labelled.length;
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    setFocusIdx(next);
    btns.current[next]?.focus();
  };
  const active = Math.min(focusIdx, Math.max(0, labelled.length - 1));
  const c = size / 2;
  const R = c - 12 * (size / 480);

  return (
    <figure className="m-0 w-full" aria-label="Radar" aria-describedby="radar-summary">
      <div ref={box} className="relative aspect-square w-full select-none" data-live={live}>
        <svg
          width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 h-full w-full" aria-hidden focusable="false">
          <circle cx={c} cy={c} r={c - 1} fill="rgb(var(--c-radar))" stroke="rgb(var(--c-ring))" />
          {RINGS.slice(0, -1).map((g) => (
            <circle key={g.label} cx={c} cy={c} r={g.r * R} fill="none" stroke="rgb(var(--c-ring))" strokeDasharray="2 4" />
          ))}
          <line x1={c} y1={1} x2={c} y2={size - 1} stroke="rgb(var(--c-ring))" opacity={0.7} />
          <line x1={1} y1={c} x2={size - 1} y2={c} stroke="rgb(var(--c-ring))" opacity={0.7} />
          {blips.map((b) => (
            <Mark key={b.mint} b={b} />
          ))}
          {blips
            .filter((b) => b.pulse)
            .map((b) => (
              <circle key={`p${b.mint}`} cx={b.x} cy={b.y} r={b.size + 3} fill="none" stroke={FILL[b.state]} strokeWidth={2} className="sonar-ping" />
            ))}
          {blips
            .filter((b) => b.mint === selected)
            .map((b) => (
              <circle key="sel" cx={b.x} cy={b.y} r={b.size + 6} fill="none" stroke="rgb(var(--c-fg))" strokeWidth={1.5} />
            ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full" aria-hidden>
          <div className="sonar-sweep absolute inset-0 rounded-full" />
        </div>
        <span aria-hidden className="num absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] font-semibold text-subtle">
          NOW
        </span>
        {RINGS.map((g) => (
          <span key={g.label} aria-hidden className="num absolute font-mono text-[11px] text-subtle" style={{ left: c + 6, top: c - g.r * R - 1 }}>
            {g.label}
          </span>
        ))}
        <div role="group" aria-label="Signals and flagged coins on the radar">
          {labelled.map((b, i) => {
            const right = b.x + b.size + 6 + b.label!.length * 7.2 <= size;
            // Visible text starts the accessible name; the symbol is hidden and said in words instead.
            const m = /^([✕!]) (.*)$/.exec(b.label!);
            const shown = m ? m[2] : b.label!;
            const name = (b.aria ?? '').split(', ')[0];
            const detail = (b.aria ?? '').slice(name.length);
            return (
              <button
                key={b.mint}
                ref={(el) => (btns.current[i] = el)}
                type="button"
                tabIndex={i === active ? 0 : -1}
                aria-pressed={selected === b.mint}
                onClick={() => {
                  setFocusIdx(i);
                  onSelect(b.mint);
                }}
                onKeyDown={(e) => onKey(e, i)}
                onFocus={() => setFocusIdx(i)}
                className={cn(
                  'num absolute flex h-6 items-center whitespace-nowrap rounded px-1 font-mono text-xs font-semibold hover:bg-surface-2/80',
                  LABEL_CLS[b.state],
                  selected === b.mint && 'bg-surface-2 text-fg',
                )}
                style={right ? { left: b.x + b.size + 2, top: b.y - 12 } : { right: size - (b.x - b.size - 2), top: b.y - 12 }}
              >
                {m && <span aria-hidden>{m[1]}&nbsp;</span>}
                {shown}
                <span className="sr-only">{detail}</span>
              </button>
            );
          })}
        </div>
      </div>
    </figure>
  );
}

export const Radar = memo(RadarView);

/** Text summary and key, shown under the radar (after the contact panel on phones). */
export function RadarCaption({ rows, now, tracked }: { rows: BoardRow[]; now: number; tracked?: number }) {
  const summary = radarSummary(rows, now, tracked);
  return (
    <div className="space-y-1">
      <p id="radar-summary" className="text-xs text-muted">
        {summary}
      </p>
      <p className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-subtle">
        <span>
          <span className="text-accent-fg" aria-hidden>●</span> signal now
        </span>
        <span>
          <span className="text-warning" aria-hidden>▲</span> untested warning
        </span>
        <span>
          <span className="text-danger" aria-hidden>✕</span> red flags or collapsed
        </span>
        <span>
          <span className="text-muted" aria-hidden>·</span> no signal
        </span>
        <span>distance = age · size = market cap</span>
      </p>
    </div>
  );
}
