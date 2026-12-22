/**
 * Pop-up price chart on TradingView Lightweight Charts™ (Apache-2.0). Candles (with wicks) are built from the same
 * in-browser history as the tiles; nothing is invented: intervals with no data stay empty slots.
 *
 * - Crosshair with an OHLC legend top-left; time and price axes; drag to pan, wheel / pinch to zoom, double-click to
 *   reset; "Jump to latest" when scrolled back; "Auto scale" after dragging the price axis; Log scale (remembered).
 * - Our scaling: the visible price range is the robust body-based range, so a single reversing spike is drawn
 *   clipped (noted above the chart, true values in the legend) and can't flatten the rest. Level shifts show fully.
 * - Live: only the changed last candles are updated (series.update), the chart is not rebuilt each refresh.
 * - Accessible: the canvas is hidden from assistive tech; the chart region has a text summary and the keyboard
 *   readout (arrow keys move a cursor candle by candle, Home / End, + / − zoom), announced politely.
 * - Round 2: range buttons (15m–All, those longer than the data disabled), Volume and MA 20 toggles (remembered),
 *   Reset view, a collapse marker (from the drawn candles only), Telegram channel and trust named on hover.
 * - Attribution: TradingView's logo stays on the chart (attributionLogo), and the notice with a link is shown below.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  ColorType,
  CrosshairMode,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { axisMoney, CHART_RANGES, collapseAt, rangeAvailable, sma, toChartBars, visibleRange, type ChartBar } from '../../lib/chartData';
import { buildCandles, chainOpens, fillCandles, isFlat, MIN_CANDLES, realCount, StableRange, type Candle, type History } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { type Unit } from '../board/format';
import { candleText, COLLECTING_TEXT } from './Candles';

const LOG_KEY = 'hc-chart-log';
const VOL_KEY = 'hc-chart-vol';
const MA_KEY = 'hc-chart-ma';
const readFlag = (k: string, d: boolean) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : v === '1';
  } catch {
    return d;
  }
};
const writeFlag = (k: string, v: boolean) => {
  try {
    localStorage.setItem(k, v ? '1' : '0');
  } catch {
    /* not remembered */
  }
};

/** A CSS colour token ("r g b") as a canvas colour. */
function token(name: string, alpha = 1): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const rgb = v ? v.split(/[\s,]+/).join(', ') : '128, 128, 128';
  return alpha === 1 ? `rgb(${rgb})` : `rgba(${rgb}, ${alpha})`;
}
const clockOf = (sec: number, seconds: boolean) => new Date(sec * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });

export interface ProChartProps {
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
  /** A faint lime price line where the signal fired (chart price units), labelled e.g. "SIG 90". */
  signalLine?: { p: number; label: string } | null;
  /** The candle under the crosshair or keyboard cursor (the latest otherwise), for an OHLC readout outside the chart. */
  onReadout?: (c: Candle | null) => void;
  /** Hide the in-chart OHLC legend (when the readout is shown in a toolbar). */
  legendOutside?: boolean;
  /** The board flags the coin as collapsed: mark where the drawn candles fall 80% from their high, if they do. */
  collapsed?: boolean;
}

export default function ProChart({ history, ver, intervalMs, height, flatText, openedAt, markers, unit, solUsd, label, signalLine = null, onReadout, legendOutside = false, collapsed = false }: ProChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const maRef = useRef<ISeriesApi<'Line'> | null>(null);
  const [showVol, setShowVol] = useState(() => readFlag(VOL_KEY, true));
  const [showMa, setShowMa] = useState(() => readFlag(MA_KEY, false));
  const [range, setRange] = useState<string>('All');
  const sigLineRef = useRef<IPriceLine | null>(null);
  // The SIG label is drawn on the price axis; within 20 px of the current-price label it would overlap it, so it is
  // hidden there and named in the caption instead. Checked after each redraw (data, scroll, zoom, rescale).
  const [sigClash, setSigClash] = useState(false);
  const placeSig = useRef(() => {});
  placeSig.current = () => {
    const s = seriesRef.current;
    const pl = sigLineRef.current;
    const last = live.current.candles[live.current.candles.length - 1];
    if (!s || !pl || !last || !signalLine) return setSigClash(false);
    const ys = s.priceToCoordinate(signalLine.p);
    const yl = s.priceToCoordinate(last.c);
    const clash = ys !== null && yl !== null && Math.abs(ys - yl) < 20;
    pl.applyOptions({ axisLabelVisible: !clash, title: clash ? '' : signalLine.label });
    setSigClash(clash);
  };
  const schedulePlace = () => requestAnimationFrame(() => placeSig.current());
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const helpId = useId();
  const [log, setLog] = useState(() => {
    try {
      return localStorage.getItem(LOG_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [legend, setLegend] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [announce, setAnnounce] = useState('');
  const [scrolledBack, setScrolledBack] = useState(false);
  const scrolledRef = useRef(false);
  const [manualScale, setManualScale] = useState(false);
  const [clipped, setClipped] = useState(0);

  // Empty slots filled with flat grey bars at the previous close, so the candles sit side by side with no blank gaps.
  const candles = useMemo(() => (history ? chainOpens(fillCandles(buildCandles(history.runs, intervalMs), intervalMs)) : []), [history, ver, intervalMs]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useMemo(() => toChartBars(candles, intervalMs), [candles, intervalMs]);
  const flat = isFlat(history);

  // Live values for callbacks the chart holds on to.
  const live = useRef({ candles, data, log, unit, solUsd, ver, intervalMs });
  live.current = { candles, data, log, unit, solUsd, ver, intervalMs };
  const stable = useRef(new StableRange());
  const lastSet = useRef<{ interval: number; first: number; len: number } | null>(null);

  const ratio = () => {
    const cs = live.current.candles;
    return cs.length ? cs[cs.length - 1].r : 1;
  };
  // Visible price span (chart units), from our autoscale: the axis gets enough decimals for narrow ranges.
  const spanRef = useRef<number | undefined>(undefined);
  // Ticks in the padding under zero get no label (a market cap can't be negative).
  const fmt = (p: number) => p < 0 ? '' : axisMoney(p * ratio(), live.current.unit, live.current.solUsd, spanRef.current !== undefined ? spanRef.current * ratio() : undefined);

  // Create the chart once.
  const ready = realCount(candles) >= MIN_CANDLES;
  useEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    const up = token('--c-up');
    const down = token('--c-down');
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: token('--c-bg') },
        textColor: token('--c-muted'),
        fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace',
        fontSize: 11,
        attributionLogo: true,
      },
      grid: { vertLines: { color: token('--c-grid') }, horzLines: { color: token('--c-grid') } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: token('--c-line-strong'), labelBackgroundColor: token('--c-surface-3') }, horzLine: { color: token('--c-line-strong'), labelBackgroundColor: token('--c-surface-3') } },
      rightPriceScale: { borderColor: token('--c-line'), scaleMargins: { top: 0.16, bottom: 0.06 }, mode: live.current.log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
      timeScale: {
        borderColor: token('--c-line'),
        timeVisible: true,
        secondsVisible: live.current.intervalMs < 60_000,
        rightOffset: 2,
        barSpacing: 8,
        minBarSpacing: 2,
        maxBarSpacing: 24,
        tickMarkFormatter: (time: Time) => clockOf(Number(time), live.current.intervalMs < 60_000),
      },
      localization: { timeFormatter: (time: Time) => clockOf(Number(time), true), priceFormatter: fmt },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      borderUpColor: up,
      borderDownColor: down,
      wickUpColor: up,
      wickDownColor: down,
      // Current price: dashed line, label in the last candle's colour (the library's default colour).
      priceLineStyle: LineStyle.Dashed,
      priceLineWidth: 1,
      priceFormat: { type: 'custom', formatter: fmt, minMove: 1e-6 },
      // Our robust range for what is in view (held steady between refreshes); clipped big moves counted for the note.
      autoscaleInfoProvider: () => {
        const r = chart.timeScale().getVisibleLogicalRange();
        const L = live.current;
        if (!r) return null;
        const v = visibleRange(L.candles, L.data.index, r.from, r.to, L.log);
        if (!v) return null;
        const f = L.log ? Math.log : (x: number) => x;
        const inv = L.log ? Math.exp : (x: number) => x;
        const held = stable.current.update({ lo: f(v.min), hi: f(v.max) }, L.ver, `${L.intervalMs}|${L.log}|${Math.round(r.from)}|${Math.round(r.to)}`);
        queueMicrotask(() => setClipped(v.big.size));
        // A market cap is never below zero: the fitted range (and its padding) stops at 0.
        const lo = Math.max(0, inv(held.lo));
        spanRef.current = L.log ? undefined : inv(held.hi) - lo;
        return { priceRange: { minValue: lo, maxValue: inv(held.hi) } };
      },
    });
    // Volume, only where it is known (the server's trade-level history); a separate scale along the bottom.
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 }, visible: false });
    volRef.current = vol;
    maRef.current = chart.addSeries(LineSeries, { color: token('--c-info', 0.9), lineWidth: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false, visible: false, autoscaleInfoProvider: () => null });
    chartRef.current = chart;
    seriesRef.current = series;
    markersRef.current = createSeriesMarkers(series, []);
    lastSet.current = null;

    chart.subscribeCrosshairMove((p) => {
      if (p.logical === undefined || p.logical === null) return setLegend(null);
      const i = live.current.data.index[Math.round(p.logical)];
      setLegend(i !== undefined && i >= 0 ? i : null);
    });
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r) return;
      scrolledRef.current = r.to < live.current.data.bars.length - 1.5;
      setScrolledBack(scrolledRef.current);
      schedulePlace();
    });
    // Hide the canvases from assistive tech: the region's summary and readout describe the chart.
    el.querySelectorAll('canvas, table').forEach((n) => n.setAttribute('aria-hidden', 'true'));
    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      volRef.current = null;
      maRef.current = null;
      sigLineRef.current = null;
      markersRef.current = null;
    };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Data: full set when the interval or the start changes; otherwise only the changed tail (live update).
  useEffect(() => {
    const s = seriesRef.current;
    const chart = chartRef.current;
    if (!s || !chart) return;
    const bars = data.bars;
    const first = bars.length ? bars[0].time : 0;
    const prev = lastSet.current;
    const grey = token('--c-muted');
    const toTime = (b: ChartBar, j: number) => {
      const ci = data.index[j];
      const filled = ci !== undefined && ci >= 0 && candles[ci]?.filled;
      return filled ? { ...b, time: b.time as UTCTimestamp, color: grey, borderColor: grey, wickColor: grey } : { ...b, time: b.time as UTCTimestamp };
    };
    if (!prev || prev.interval !== intervalMs || prev.first !== first || bars.length < prev.len) {
      s.setData(bars.map((b, j) => toTime(b, j)));
      chart.timeScale().applyOptions({ secondsVisible: intervalMs < 60_000 });
      // First view: few candles are fitted to the width (capped at 24 px a bar); otherwise the latest bars.
      if (!prev || prev.interval !== intervalMs || (prev.first !== first && !scrolledRef.current)) {
        const ts = chart.timeScale();
        if (bars.length * 8 + 24 < ts.width()) ts.fitContent();
        else ts.scrollToRealTime();
      }
    } else {
      for (let i = Math.max(0, prev.len - 1); i < bars.length; i++) s.update(toTime(bars[i], i));
    }
    lastSet.current = { interval: intervalMs, first, len: bars.length };
    const v = volRef.current;
    if (v) {
      const up = token('--c-up', 0.45);
      const down = token('--c-down', 0.45);
      v.setData(
        candles
          .filter((c) => c.vol !== undefined && c.vol > 0)
          .map((c) => ({ time: (c.t / 1000) as UTCTimestamp, value: c.vol!, color: c.c >= c.o ? up : down })),
      );
    }
    maRef.current?.setData(sma(candles, 20).map((x) => ({ time: (x.t / 1000) as UTCTimestamp, value: x.v })));
  }, [data, intervalMs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signal price line ("SIG 90"), at the market cap where the signal fired.
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    if (sigLineRef.current) {
      s.removePriceLine(sigLineRef.current);
      sigLineRef.current = null;
    }
    if (signalLine)
      sigLineRef.current = s.createPriceLine({ price: signalLine.p, color: token('--c-accent', 0.55), lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: signalLine.label, axisLabelColor: token('--c-surface-3'), axisLabelTextColor: token('--c-accent') });
    schedulePlace();
  }, [signalLine?.p, signalLine?.label, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // After every data change the scale may move: re-check the SIG label.
  useEffect(() => {
    schedulePlace();
  }, [data, ver]); // eslint-disable-line react-hooks/exhaustive-deps

  // OHLC readout for a toolbar outside the chart.
  useEffect(() => {
    onReadout?.(candles.length ? candles[legend ?? candles.length - 1] ?? null : null);
  }, [legend, candles, onReadout]);

  // A series that never moved is drawn grey (as on the tiles), not as green "up" candles.
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    const up = flat ? token('--c-muted') : token('--c-up');
    const down = flat ? token('--c-muted') : token('--c-down');
    s.applyOptions({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
  }, [flat, ready]);

  // Markers: our signal and Telegram events, and where this page started recording.
  useEffect(() => {
    const m = markersRef.current;
    if (!m || !candles.length) return;
    const buckets = candles.map((c) => c.t);
    const at = (t: number) => {
      const b = Math.floor(t / intervalMs) * intervalMs;
      return buckets.find((x) => x >= b) ?? null;
    };
    const out: SeriesMarker<Time>[] = [];
    for (const e of markers) {
      if (e.t < candles[0].t || e.t > candles[candles.length - 1].t + intervalMs) continue;
      const t = at(e.t);
      if (t === null) continue;
      out.push({ time: (t / 1000) as UTCTimestamp, position: 'aboveBar', shape: 'arrowDown', color: e.kind === 'signal' ? token('--c-accent') : token('--c-info'), text: '' });
    }
    const cAt = collapsed ? collapseAt(candles) : null;
    if (cAt !== null) out.push({ time: (cAt / 1000) as UTCTimestamp, position: 'belowBar', shape: 'square', color: token('--c-down'), text: '' });
    const seededTo = history?.seededUntil;
    const opened = seededTo ? at(seededTo) : history && Math.abs(history.start - openedAt) <= 10_000 ? at(openedAt) : null;
    if (opened !== null) out.push({ time: (opened / 1000) as UTCTimestamp, position: 'belowBar', shape: 'circle', color: token('--c-subtle'), text: '', size: 0.5 });
    out.sort((a, b) => Number(a.time) - Number(b.time));
    m.setMarkers(out);
  }, [candles, markers, intervalMs, history, openedAt, collapsed]);

  // Volume and MA 20 (remembered).
  useEffect(() => {
    writeFlag(VOL_KEY, showVol);
    volRef.current?.applyOptions({ visible: showVol });
  }, [showVol, ready]);
  useEffect(() => {
    writeFlag(MA_KEY, showMa);
    maRef.current?.applyOptions({ visible: showMa });
  }, [showMa, ready]);

  // Log scale (remembered).
  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, log ? '1' : '0');
    } catch {
      /* private mode: not remembered */
    }
    seriesRef.current?.priceScale().applyOptions({ mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal, autoScale: true });
    setManualScale(false);
  }, [log, ready]);

  // Interval change: cursor and readout reset.
  useEffect(() => {
    setCursor(null);
    setLegend(null);
  }, [intervalMs]);

  const checkManual = () => {
    const s = seriesRef.current;
    if (s) setManualScale(!s.priceScale().options().autoScale);
  };
  const autoScale = () => {
    seriesRef.current?.priceScale().applyOptions({ autoScale: true });
    setManualScale(false);
  };
  const toLatest = () => {
    chartRef.current?.timeScale().scrollToRealTime();
    autoScale();
    setCursor(null);
  };
  const reset = () => {
    chartRef.current?.timeScale().fitContent();
    autoScale();
    setRange('All');
  };
  const applyRange = (label: string, ms: number | null) => {
    const ts = chartRef.current?.timeScale();
    if (!ts || !candles.length) return;
    setRange(label);
    if (ms === null) ts.fitContent();
    else {
      const end = candles[candles.length - 1].t + intervalMs;
      ts.setVisibleRange({ from: ((end - ms) / 1000) as UTCTimestamp, to: (end / 1000) as UTCTimestamp });
    }
    autoScale();
  };

  // Keyboard readout: a cursor candle the crosshair follows.
  const moveCursor = (ci: number) => {
    const chart = chartRef.current;
    const s = seriesRef.current;
    if (!chart || !s || !candles.length) return;
    const i = Math.max(0, Math.min(candles.length - 1, ci));
    const c = candles[i];
    setCursor(i);
    setLegend(i);
    setAnnounce(candleText(c, intervalMs, unit, solUsd));
    const bar = data.index.indexOf(i);
    const r = chart.timeScale().getVisibleLogicalRange();
    if (r && (bar < r.from || bar > r.to)) {
      const w = r.to - r.from;
      chart.timeScale().setVisibleLogicalRange({ from: bar - w / 2, to: bar + w / 2 });
    }
    chart.setCrosshairPosition(c.c, (c.t / 1000) as UTCTimestamp, s);
  };
  const zoom = (dir: 1 | -1) => {
    const ts = chartRef.current?.timeScale();
    if (!ts) return;
    const bs = ts.options().barSpacing;
    ts.applyOptions({ barSpacing: Math.max(2, Math.min(40, dir > 0 ? bs * 1.25 : bs / 1.25)) });
  };
  const onKey = (e: KeyboardEvent) => {
    if (!candles.length) return;
    const cur = cursor ?? candles.length - 1;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => moveCursor(cursor === null ? cur : cur - 1),
      ArrowRight: () => moveCursor(cur + 1),
      Home: () => moveCursor(0),
      End: () => {
        toLatest();
        moveCursor(candles.length - 1);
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

  if (!ready) {
    return (
      <div className="grid place-items-center rounded border border-dashed border-line px-4 text-center text-xs leading-relaxed text-subtle" style={{ height }}>
        <span>
          {COLLECTING_TEXT}
          <span className="num mt-1 block font-mono">
            {Math.min(realCount(candles), MIN_CANDLES)}/{MIN_CANDLES} candles
          </span>
        </span>
      </div>
    );
  }

  const shown = legend ?? candles.length - 1;
  const lc = candles[shown];
  // Events inside the hovered candle (Telegram calls name the channel and its trust).
  const notes = legend !== null && lc ? markers.filter((e) => e.t >= lc.t && e.t < lc.t + intervalMs).map((e) => e.label) : [];
  const cAt = collapsed ? collapseAt(candles) : null;
  if (legend !== null && lc && cAt === lc.t) notes.push('Collapsed: closed 80%+ below the high');
  const hasVol = candles.some((c) => c.vol !== undefined && c.vol > 0);
  const first = candles[0];
  const lastC = candles[candles.length - 1];
  const lo = Math.min(...candles.map((c) => c.l));
  const hi = Math.max(...candles.map((c) => c.h));
  const summary = `${label}. ${candles.length} candles of ${intervalMs / 1000} seconds from ${clockOf(first.t / 1000, false)} to ${clockOf(lastC.t / 1000, false)}. Latest close ${fmt(lastC.c)}; lowest ${fmt(lo)}, highest ${fmt(hi)}.`;

  return (
    <div>
      <div
        role="group"
        aria-roledescription="chart"
        aria-label={summary}
        aria-describedby={helpId}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
        onPointerUp={checkManual}
        onWheel={checkManual}
        onDoubleClick={reset}
        className="relative rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        style={{ height }}
      >
        <p id={helpId} className="sr-only">
          Left and right arrows read one candle at a time, Home and End jump to the first and latest, plus and minus zoom. Drag to move back in time, scroll or pinch to zoom, double-click to reset.
        </p>
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>
        <div ref={box} className="absolute inset-0" aria-hidden />
        {/* OHLC legend, top-left (crosshair or keyboard cursor; latest candle otherwise) */}
        <div className="pointer-events-none absolute left-2 top-1 z-10 max-w-[calc(100%-5rem)] rounded bg-bg/80 px-1.5 py-0.5 font-mono text-[11px] leading-snug text-fg" aria-hidden>
          {lc && !legendOutside ? candleText(lc, intervalMs, unit, solUsd) : ''}
          {notes.length > 0 && <span className="block text-fg-2">{notes.join(' · ')}</span>}
          {clipped > 0 && <span className="block text-subtle">↕ {clipped} candle{clipped === 1 ? '' : 's'} outside the fitted range, drawn clipped · scroll or Log to see all</span>}
          {flat && flatText && <span className="block text-subtle">{flatText}</span>}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
        <span role="group" aria-label="Time range" className="flex gap-0.5">
          {CHART_RANGES.map((r) => {
            const ok = rangeAvailable(candles, r.ms);
            return (
              <button
                key={r.label}
                type="button"
                aria-pressed={range === r.label}
                disabled={!ok}
                onClick={() => applyRange(r.label, r.ms)}
                title={ok ? (r.ms === null ? 'Show all the history' : `Show the last ${r.label}`) : `No data yet: this coin's history is shorter than ${r.label}`}
                className={cn('tap h-7 rounded px-2 font-mono text-xs', range === r.label ? 'bg-raised text-fg' : 'text-muted hover:text-fg', 'disabled:cursor-not-allowed disabled:text-subtle disabled:opacity-60 disabled:hover:text-subtle')}
              >
                {r.label}
              </button>
            );
          })}
        </span>
        <span className="ml-auto flex flex-wrap gap-1">
          {scrolledBack && (
            <button type="button" onClick={toLatest} className="tap h-7 rounded border border-accent px-2 text-xs font-medium text-accent-fg">
              Jump to latest →
            </button>
          )}
          {manualScale && (
            <button type="button" onClick={autoScale} className="tap h-7 rounded border border-line-strong px-2 text-xs" title="Fit the price scale to the candles in view again">
              Auto scale
            </button>
          )}
          <button
            type="button"
            aria-pressed={showVol && hasVol}
            disabled={!hasVol}
            onClick={() => setShowVol((v) => !v)}
            className={cn('tap h-7 rounded border px-2 text-xs disabled:cursor-not-allowed disabled:opacity-60', showVol && hasVol ? 'border-accent text-accent-fg' : 'border-line-strong')}
            title={hasVol ? 'Trade volume bars along the bottom' : 'No volume data yet: volume is known only for trade history from before you opened the page'}
          >
            Volume
          </button>
          <button type="button" aria-pressed={showMa} onClick={() => setShowMa((v) => !v)} className={cn('tap h-7 rounded border px-2 text-xs', showMa ? 'border-accent text-accent-fg' : 'border-line-strong')} title="20-candle moving average of the closes (blue line)">
            MA 20
          </button>
          <button type="button" aria-pressed={log} onClick={() => setLog((v) => !v)} className={cn('tap h-7 rounded border px-2 text-xs', log ? 'border-accent text-accent-fg' : 'border-line-strong')} title="Logarithmic price scale: equal heights for equal % moves">
            {log ? 'Log' : 'Linear'}
          </button>
          <button type="button" onClick={reset} className="tap h-7 rounded border border-line-strong px-2 text-xs" title="Fit all candles and the price scale">
            Reset view
          </button>
          <button type="button" className="tap h-7 rounded border border-line-strong px-2 font-mono" onClick={() => zoom(-1)} aria-label="Zoom out">
            −
          </button>
          <button type="button" className="tap h-7 rounded border border-line-strong px-2 font-mono" onClick={() => zoom(1)} aria-label="Zoom in">
            +
          </button>
        </span>
      </div>
      <p className="mt-1 truncate text-xs text-subtle" title="Drag to pan, scroll to zoom, double-click to reset">
        <span aria-hidden>
          {sigClash && signalLine && <span className="text-accent">{signalLine.label} line at {fmt(signalLine.p)} · </span>}
          <span className="text-accent">▼</span> signal · <span className="text-info">▼</span> Telegram call (hover for channel and trust) · <span className="text-down">■</span> collapse · <span className="text-subtle">●</span> page opened
          {showMa && <> · <span className="text-info">—</span> MA 20</>} ·{' '}
        </span>
        {candles.length} candles · creator sales have no time, so no marker
      </p>
      <p className="mt-1 text-[11px] text-subtle">
        Chart: TradingView Lightweight Charts™ · Copyright © 2025 TradingView, Inc.{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-fg">
          tradingview.com
        </a>
      </p>
    </div>
  );
}
