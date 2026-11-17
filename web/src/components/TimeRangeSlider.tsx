/**
 * Two-handle time slider: drag the handles to keep only coins whose time falls
 * between them. Stops are offsets from "now" (negative = in the past); the two
 * ends are open ("Oldest" / "Newest" or "Latest"), so the full range shows everything.
 */
import { SURFACE } from './Controls';

export interface TimeStop {
  /** Offset from now in ms; ±Infinity for the open ends. */
  ms: number;
  /** Tick label, e.g. "1h", "Now", "+10m". */
  label: string;
  /** Wording in the summary line, e.g. "1 h ago", "in 10 min". */
  text: string;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const ago = (ms: number, label: string, text: string): TimeStop => ({ ms: -ms, label, text });
const ahead = (ms: number, label: string, text: string): TimeStop => ({ ms, label, text });
const NOW: TimeStop = { ms: 0, label: 'Now', text: 'now' };

/** Coins by age (Hype Feed, pump.fun): oldest on the left, newest on the right. */
export const AGE_STOPS: TimeStop[] = [
  { ms: Number.NEGATIVE_INFINITY, label: 'Oldest', text: 'the oldest' },
  ago(DAY, '24h ago', '24 h ago'),
  ago(12 * HOUR, '12h ago', '12 h ago'),
  ago(6 * HOUR, '6h ago', '6 h ago'),
  ago(3 * HOUR, '3h ago', '3 h ago'),
  ago(2 * HOUR, '2h ago', '2 h ago'),
  ago(HOUR, '1h ago', '1 h ago'),
  ago(30 * MIN, '30m ago', '30 min ago'),
  ago(15 * MIN, '15m ago', '15 min ago'),
  ago(10 * MIN, '10m ago', '10 min ago'),
  ago(5 * MIN, '5m ago', '5 min ago'),
  ago(MIN, '1m ago', '1 min ago'),
  { ms: 0, label: 'Newest', text: 'the newest' },
];

/** Launch times (X launches): already launched on the left, furthest-out launches on the right. */
export const LAUNCH_STOPS: TimeStop[] = [
  { ms: Number.NEGATIVE_INFINITY, label: 'Oldest', text: 'the oldest' },
  ago(6 * HOUR, '6h ago', '6 h ago'),
  ago(HOUR, '1h ago', '1 h ago'),
  ago(10 * MIN, '10m ago', '10 min ago'),
  NOW,
  ahead(10 * MIN, 'in 10m', 'in 10 min'),
  ahead(30 * MIN, 'in 30m', 'in 30 min'),
  ahead(HOUR, 'in 1h', 'in 1 h'),
  ahead(3 * HOUR, 'in 3h', 'in 3 h'),
  ahead(6 * HOUR, 'in 6h', 'in 6 h'),
  ahead(12 * HOUR, 'in 12h', 'in 12 h'),
  ahead(DAY, 'in 24h', 'in 24 h'),
  { ms: Number.POSITIVE_INFINITY, label: 'Furthest ahead', text: 'the furthest ahead' },
];

/** Sale dates (token sales). */
export const SALE_STOPS: TimeStop[] = [
  { ms: Number.NEGATIVE_INFINITY, label: 'Oldest', text: 'the oldest' },
  ago(90 * DAY, '90d ago', '90 days ago'),
  ago(30 * DAY, '30d ago', '30 days ago'),
  ago(7 * DAY, '7d ago', '7 days ago'),
  ago(DAY, '1d ago', '1 day ago'),
  NOW,
  ahead(DAY, 'in 1d', 'in 1 day'),
  ahead(3 * DAY, 'in 3d', 'in 3 days'),
  ahead(7 * DAY, 'in 7d', 'in 7 days'),
  ahead(30 * DAY, 'in 30d', 'in 30 days'),
  ahead(90 * DAY, 'in 90d', 'in 90 days'),
  { ms: Number.POSITIVE_INFINITY, label: 'Furthest ahead', text: 'the furthest ahead' },
];

export type Range = [number, number];

export const fullRange = (stops: TimeStop[]): Range => [0, stops.length - 1];

/**
 * Is a time (ISO, may be null) inside the selected range? Items without a
 * time only show while the slider covers everything.
 */
export function inRange(iso: string | null, stops: TimeStop[], [a, b]: Range, now: number): boolean {
  if (a === 0 && b === stops.length - 1) return true;
  if (!iso) return false;
  const t = Date.parse(iso) - now;
  // The "Newest" end of an age scale is "now"; let a minute of clock skew through.
  const hi = stops[b].ms === 0 ? 60_000 : stops[b].ms;
  return t >= stops[a].ms && t <= hi;
}

/**
 * Sales: is the sale open at any moment inside the selected range? Open sales
 * with no start count as "since forever", no end as "until further notice".
 */
export function windowInRange(
  start: string | null,
  end: string | null,
  open: boolean,
  stops: TimeStop[],
  [a, b]: Range,
  now: number,
): boolean {
  if (a === 0 && b === stops.length - 1) return true;
  const s = start ? Date.parse(start) : open ? Number.NEGATIVE_INFINITY : null;
  const e = end ? Date.parse(end) : open ? Number.POSITIVE_INFINITY : s;
  if (s === null || e === null) return false; // upcoming sale with no date yet
  return s <= now + stops[b].ms && e >= now + stops[a].ms;
}

export function TimeRangeSlider({
  stops,
  value,
  onChange,
  title,
  caption,
  summary = (from, to) => `${from} → ${to}`,
}: {
  stops: TimeStop[];
  value: Range;
  onChange: (r: Range) => void;
  title: string;
  /** One line saying what the slider filters on. */
  caption?: string;
  /** Wording of the selected range, e.g. "Sales open between now and in 7 days". */
  summary?: (from: string, to: string) => string;
}) {
  const [a, b] = value;
  const last = stops.length - 1;
  const pct = (i: number) => (i / last) * 100;
  const full = a === 0 && b === last;

  return (
    <div className={`px-5 pb-2.5 pt-4 ${SURFACE}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          <span className="font-semibold uppercase tracking-wider text-slate-300">{title}</span>
          {caption && <span className="ml-2 text-slate-500">· {caption}</span>}
        </span>
        <span className="text-slate-400" aria-live="polite">
          {full ? 'Showing everything (drag the handles to narrow it)' : <span className="font-semibold text-slate-100">{summary(stops[a].text, stops[b].text)}</span>}
          {!full && (
            <button onClick={() => onChange([0, last])} className="ml-3 rounded-full bg-slate-800/70 px-2.5 py-0.5 text-blue-300 transition-colors hover:bg-slate-700/70">
              Reset
            </button>
          )}
        </span>
      </div>

      <div className="time-range relative mt-3 h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-800" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-400 shadow-[0_0_10px_rgba(198,255,61,0.35)] transition-[left,width] duration-150"
          style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }}
        />
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={a}
          aria-label="Oldest time shown"
          aria-valuetext={stops[a].text}
          onChange={(e) => onChange([Math.min(Number(e.target.value), b - 1), b])}
          style={{ zIndex: a > last - 2 ? 5 : 3 }}
        />
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={b}
          aria-label="Newest time shown"
          aria-valuetext={stops[b].text}
          onChange={(e) => onChange([a, Math.max(Number(e.target.value), a + 1)])}
          style={{ zIndex: 4 }}
        />
      </div>

      <div className="relative mt-1.5 h-4 text-[10px] text-slate-500">
        {stops.map((s, i) => (
          <button
            key={s.label}
            type="button"
            onClick={() => (i <= a ? onChange([i, b]) : i >= b ? onChange([a, i]) : onChange(i - a < b - i ? [i, b] : [a, i]))}
            className={`absolute -translate-x-1/2 whitespace-nowrap transition-colors hover:text-slate-100 ${i === 0 || i === last ? 'font-semibold text-slate-300' : 'hidden sm:block'} ${
              i >= a && i <= b ? 'text-slate-200' : ''
            }`}
            style={{ left: `${pct(i)}%`, transform: i === 0 ? 'none' : i === last ? 'translateX(-100%)' : undefined }}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
