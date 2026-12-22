/**
 * Coin pop-up as a coin page (terminal-coin-reference). Full screen, modal (focus moves in and is trapped; Esc and ✕
 * close it; focus returns to the card). Keyed by the coin in the URL, so a refresh never closes it or changes the
 * coin; a coin that leaves the board keeps its last values.
 *
 * Header: ✕, logo, name, ticker, short mint with copy, ages, an inline stats strip (market cap flashes on a real
 * change), Watch, Alert and the one lime action. Left: toolbar (candle sizes, USD / SOL, OHLC readout), the chart
 * with a "SIG" line where the signal fired, then Trades / Holders / Top traders / Dev. Right rail: the signal panel
 * with the tested odds, checks (✓ ! ✕ with words), Telegram calls, links and the not-financial-advice line.
 * Under 1024 px the rail stacks under the chart. Fields without data are hidden or say why, never invented.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { BoardRow, PumpSignal, TelegramActivity } from '../../../../shared/types';
import { useFlash } from '../../hooks/useLive';
import { usePlan } from '../../lib/plan';
import { conditionText, drawdownWarn, safetyChip, signalView } from '../../lib/display';
import { activeTier, chartEvents, flatText, mcView, displayName, realWarnings, redFlag, fromWire, changeOver, type Candle, type History, type Run, type WireRun } from '../../lib/coinView';
import { signalLineFor, signedPct } from '../../lib/terminal';
import { useWatchlist } from '../../lib/watchlist';
import { cn } from '../../ui/cn';
import { useFocusTrap } from '../../ui/Dialog';
import { IconClose, IconCopy, IconExternal, IconStar } from '../../ui/icons';
import { useToast } from '../../ui/Toast';
import { AlertsModal } from '../AlertsModal';
import { TIER_RESULTS } from '../Signals';
import { age, money, sol, type Unit } from '../board/format';
import { oddsSentence } from '../terminal/RightRail';
import { candleMoney } from './Candles';
import { CoinLogo } from './CoinLogo';
import { STAGE_LABEL } from './labels';
// The charting library loads only when a pop-up opens (keeps the board's bundle small).
const ProChart = lazy(() => import('./ProChart'));

type Detail = { signal: PumpSignal | null; telegram: TelegramActivity | null };
const ODDS_LABEL = 'First estimate from Study I days 5–8 · all coins: 1.9%';
const ago = (t: number, now: number) => `${age(t, now)} ago`;
/**
 * Candle sizes the data supports. The board refreshes every 3 s, so 1-second candles would only repeat values
 * (measured 20 Dec, docs/LIVE_DATA_PLAN.md); 1s comes with the live trade stream (Part B). Not shown until then.
 */
const INTERVALS = [
  { ms: 15_000, label: '15s' },
  { ms: 30_000, label: '30s' },
  { ms: 60_000, label: '1m' },
  { ms: 300_000, label: '5m' },
];

const INTERVAL_KEY = 'hc-pop-interval';

function useWide(): boolean {
  const q = '(min-width: 1024px)';
  const [on, setOn] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

const tone = (v: number | null) => (v === null || v === 0 ? 'text-fg' : v > 0 ? 'text-up' : 'text-down');

/** One stat in the header strip: 10.5 px uppercase label over a mono value. */
function Stat({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className="flex shrink-0 flex-col">
      <dt className="label-caps order-1 font-mono text-subtle">{label}</dt>
      <dd className={cn('num order-2 whitespace-nowrap font-mono text-sm', className)}>{children}</dd>
    </div>
  );
}

function RailSection({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('border-b border-line px-4 py-3', className)}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="label-caps font-mono text-subtle">{title}</h3>
        {aside && <span className="font-mono text-2xs text-subtle">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

type Mark = '✓' | '!' | '✕' | '?' | '·';
const MARK_TONE: Record<Mark, string> = { '✓': 'text-up', '!': 'text-warning', '✕': 'text-down', '?': 'text-subtle', '·': 'text-subtle' };
const MARK_WORD: Record<Mark, string> = { '✓': 'Passed: ', '!': 'Warning: ', '✕': 'Failed: ', '?': 'Unknown: ', '·': '' };
function Check({ mark, label, value, valueTone }: { mark: Mark; label: ReactNode; value?: ReactNode; valueTone?: string }) {
  return (
    <li className="flex items-baseline gap-2 py-1 text-sm">
      <span aria-hidden className={cn('w-3 shrink-0 font-mono', MARK_TONE[mark])}>
        {mark}
      </span>
      <span className="min-w-0 flex-1 text-fg-2">
        <span className="sr-only">{MARK_WORD[mark]}</span>
        {label}
      </span>
      {value !== undefined && <span className={cn('num shrink-0 text-right font-mono text-xs', valueTone ?? 'text-fg')}>{value}</span>}
    </li>
  );
}

type Tab = 'trades' | 'holders' | 'top' | 'dev';

export function CoinPopup({
  row,
  history,
  ver,
  openedAt,
  now,
  unit: boardUnit,
  solUsd,
  frozen,
  onClose,
}: {
  row: BoardRow;
  history: History | undefined;
  ver: number;
  openedAt: number;
  now: number;
  unit: Unit;
  solUsd: number | null;
  frozen: boolean;
  onClose: () => void;
}) {
  const { info, upgradeLink } = usePlan();
  const { ids, toggle } = useWatchlist();
  const { show } = useToast();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [alerts, setAlerts] = useState(false);
  const [interval, setIntervalState] = useState(() => {
    try {
      const v = Number(localStorage.getItem(INTERVAL_KEY));
      return INTERVALS.some((r) => r.ms === v) ? v : 15_000;
    } catch {
      return 15_000;
    }
  });
  const setIntervalMs = (ms: number) => {
    setIntervalState(ms);
    try {
      localStorage.setItem(INTERVAL_KEY, String(ms));
    } catch {
      /* not remembered */
    }
  };
  const [unit, setUnit] = useState<Unit>(boardUnit);
  const [tab, setTab] = useState<Tab>('trades');
  const [readout, setReadout] = useState<Candle | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wide = useWide();
  useFocusTrap(ref, !alerts, onClose, closeRef);

  // Signal conditions, wallets and Telegram call details (refreshed every 10 s; never while frozen).
  useEffect(() => {
    if (frozen) return;
    let stop = false;
    const load = () =>
      fetch(`/api/coin/${row.mint}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Detail | null) => !stop && d && setDetail(d))
        .catch(() => undefined);
    void load();
    const t = window.setInterval(load, 10_000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [row.mint, frozen]);

  // Older history from the recorder's snapshots (24 h), once per opening; none on servers without it (404) and
  // none for DexScreener rows.
  const [older, setOlder] = useState<Run[] | null>(null);
  useEffect(() => {
    if (row.source === 'dexscreener' || !solUsd) return;
    let stop = false;
    fetch(`/api/coin/${row.mint}/history`)
      .then((r) => (r.ok ? (r.json() as Promise<{ base: number; runs: WireRun[] }>) : null))
      .then((d) => !stop && d && setOlder(fromWire(d.runs, d.base, solUsd, 'snapshots')))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [row.mint]); // eslint-disable-line react-hooks/exhaustive-deps
  const chartHistory = useMemo<History | undefined>(() => {
    if (!older?.length) return history;
    const first = history?.runs[0]?.t0 ?? Infinity;
    const pre = older.filter((r) => r.t1 < first);
    if (!pre.length) return history;
    const runs = [...pre, ...(history?.runs ?? [])];
    return { runs, start: runs[0].t0, ver: (history?.ver ?? 0) + pre.length * 1e6, seededUntil: history?.seededUntil ?? (history?.runs[0]?.t0 ?? pre[pre.length - 1].t1 + 1) };
  }, [older, history, ver]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = displayName(row);
  const tier = activeTier(row, now);
  const flagged = redFlag(row);
  const warns = row.warnings ?? [];
  const real = realWarnings(row);
  const safetyLocked = info ? !info.safety : false;
  const watchId = `pumpfun:${row.mint}`;
  const watching = ids.has(watchId);
  const m = (v: number | null) => money(v, unit, solUsd);
  const mv = mcView(row);
  const dex = row.source === 'dexscreener';
  const ch1 = changeOver(history, 60_000);
  const w = detail?.signal?.wallets ?? null;
  const calls = detail?.telegram?.calls ?? [];
  const events = chartEvents(row);
  const sv = signalView(row, now);
  const why = detail?.signal?.why ?? null;
  const mcRef = useFlash<HTMLSpanElement>(mv === 'ok' || mv === 'curve-unknown' ? row.mcUsd : null);
  const onReadout = useCallback((c: Candle | null) => setReadout(c), []);
  const copy = () =>
    navigator.clipboard
      .writeText(row.mint)
      .then(() => show('Address copied'))
      .catch(() => show('Could not copy: your browser blocked clipboard access'));

  // "SIG" line: the current signal where it fired (see signalLineFor), only if the chart has that moment.
  const signalLine = useMemo(() => signalLineFor(row, chartHistory?.runs), [row.signal, row.signalPeak, row.signalPeakAt, chartHistory]); // eslint-disable-line react-hooks/exhaustive-deps

  const created = row.createdAt ? `${row.createdIsPool ? 'listed' : 'created'} ${ago(row.createdAt, now)}` : null;
  const stageText = row.stage === 'graduated' ? 'graduated' : row.curvePct !== null && mv === 'ok' ? `curve ${row.curvePct.toFixed(1)}%` : STAGE_LABEL[row.stage].toLowerCase();
  // Top 3 buyers: share of all SOL bought on the curve that came from the 3 biggest buying wallets (trade feed).
  // The curve and pools are not wallets in this count. `partial`: the feed started after the coin launched.
  const top3 = w?.top3Share ?? row.top3Share;
  const top3Partial = Boolean(w?.partial) && w?.top3Share != null;
  const top3Warn = top3 !== null && top3 >= 0.5;
  const creatorSold = w?.creatorSoldSol ?? row.creatorSoldSol;

  // ── Header ────────────────────────────────────────────────────────────────
  const btn = 'tap inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded border border-line-strong px-2.5 text-sm text-fg hover:bg-surface-2';
  const header = (
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-bg-2 px-3 py-2 xl:h-14 xl:flex-nowrap xl:py-0">
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" title="Close (Esc)" className="tap grid h-[30px] w-[30px] shrink-0 place-items-center rounded border border-line-strong text-muted hover:text-fg">
        <IconClose className="h-3.5 w-3.5" />
      </button>
      <div className="flex min-w-0 items-center gap-2.5">
        <CoinLogo image={row.image} size={34} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-baseline gap-2">
            <h2 id="pop-title" className="truncate text-[15px] font-bold leading-tight">
              {name}
            </h2>
            {row.name && row.name !== name && <span className="hidden truncate text-sm text-muted sm:inline">{row.name}</span>}
            <span className="num hidden shrink-0 whitespace-nowrap font-mono text-2xs text-subtle sm:inline">
              {row.mint.slice(0, 8)}…{row.mint.slice(-6)}
            </span>
            <button type="button" onClick={copy} aria-label="Copy address" title="Copy address" className="tap grid h-6 w-6 shrink-0 place-items-center rounded-chip text-subtle hover:text-fg">
              <IconCopy className="h-3 w-3" />
            </button>
          </div>
          <p className="num truncate font-mono text-2xs text-subtle">{[stageText, created].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <dl className="order-last flex w-full flex-wrap gap-x-5 gap-y-1 pb-1 xl:order-none xl:w-auto xl:flex-nowrap xl:pb-0">
        <Stat label="Mcap">
          {mv === 'hidden' ? (
            <span className="text-subtle">hidden</span>
          ) : mv === 'mayhem-not-sent' ? (
            <span className="text-subtle">not sent yet</span>
          ) : (
            <span ref={mcRef} className="rounded-chip px-0.5 font-medium text-fg">
              {m(row.mcUsd)}
            </span>
          )}
        </Stat>
        <Stat label="1m" className={tone(ch1)}>
          {ch1 === null ? '–' : signedPct(ch1)}
        </Stat>
        <Stat label="5m" className={tone(row.change5m)}>
          {row.change5m === null ? '–' : signedPct(row.change5m)}
        </Stat>
        {row.drawdownPct != null && (
          <Stat label="From peak" className={drawdownWarn(row.drawdownPct) ? 'text-down' : 'text-fg'}>
            {row.drawdownPct < 1 ? 'at peak' : `−${row.drawdownPct.toFixed(1)}%`}
          </Stat>
        )}
        {row.vol5mUsd !== null && <Stat label="Vol 5m">{m(row.vol5mUsd)}</Stat>}
        {(w?.buyers ?? row.buyers) !== null && <Stat label="Buyers">{w?.buyers ?? row.buyers}</Stat>}
        {top3 !== null && (
          <Stat label="Top 3 buyers" className={top3Warn ? 'text-warning' : 'text-fg'}>
            {top3Warn && <span aria-hidden>! </span>}
            {Math.round(top3 * 100)}%{top3Partial && <span className="text-2xs text-subtle"> partial</span>}
          </Stat>
        )}
      </dl>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button type="button" aria-pressed={watching} onClick={() => toggle(watchId)} className={btn}>
          <IconStar className={cn('h-3.5 w-3.5', watching && 'fill-current')} />
          {watching ? 'Watching' : 'Watch'}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (!watching) toggle(watchId);
            setAlerts(true);
          }}
        >
          Alert
        </button>
        <a href={`https://pump.fun/coin/${row.mint}`} target="_blank" rel="noreferrer" className="tap inline-flex h-[30px] items-center gap-1 whitespace-nowrap rounded bg-accent px-3 text-sm font-semibold text-accent-on hover:brightness-95">
          Trade on pump.fun <IconExternal className="h-3 w-3" />
          <span className="sr-only">(opens pump.fun in a new tab)</span>
        </a>
      </div>
    </div>
  );

  // ── Chart ─────────────────────────────────────────────────────────────────
  const tb = (on: boolean) => cn('tap h-[26px] min-w-[34px] rounded px-2 font-mono text-xs', on ? 'bg-raised text-fg' : 'text-muted hover:text-fg');
  const rc = readout;
  const chartH = wide ? 'max(260px, calc(100dvh - 56px - 40px - 250px))' : '300px';
  const chart = (
    <section aria-labelledby="pop-chart" className="flex min-w-0 flex-col">
      <h3 id="pop-chart" className="sr-only">
        Chart
      </h3>
      <div className="flex min-h-[40px] shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-1">
        <div role="group" aria-label="Candle size" className="flex gap-0.5">
          {INTERVALS.map((r) => (
            <button key={r.label} type="button" aria-pressed={interval === r.ms} onClick={() => setIntervalMs(r.ms)} className={tb(interval === r.ms)}>
              {r.label}
            </button>
          ))}
        </div>
        <span aria-hidden className="h-4 w-px bg-line-strong" />
        <span className="font-mono text-xs text-fg-2">Mcap</span>
        <div role="group" aria-label="Values in" className="flex gap-0.5">
          <button type="button" aria-pressed={unit === 'usd'} onClick={() => setUnit('usd')} className={tb(unit === 'usd')}>
            USD
          </button>
          <button type="button" aria-pressed={unit === 'sol'} onClick={() => setUnit('sol')} className={tb(unit === 'sol')}>
            SOL
          </button>
        </div>
        {rc && (
          <span className="num hidden whitespace-nowrap font-mono text-2xs text-subtle md:inline" aria-hidden>
            O <span className="text-fg-2">{candleMoney(rc, rc.o, unit, solUsd)}</span> H <span className="text-fg-2">{candleMoney(rc, rc.h, unit, solUsd)}</span> L{' '}
            <span className="text-fg-2">{candleMoney(rc, rc.l, unit, solUsd)}</span> C <span className={rc.c >= rc.o ? 'text-up' : 'text-down'}>{candleMoney(rc, rc.c, unit, solUsd)}</span> Vol{' '}
            <span className="text-fg-2">{rc.vol !== undefined ? `${rc.vol < 10 ? rc.vol.toFixed(2) : Math.round(rc.vol)} SOL` : '–'}</span>
          </span>
        )}
        <span className="ml-auto hidden font-mono text-2xs text-subtle lg:inline">{dex ? 'price from DexScreener · ~1 min' : 'live trade feed · board every 3 s'}</span>
      </div>
      <div className="px-2 pt-2">
        {mv === 'hidden' || mv === 'mayhem-not-sent' ? (
          <p className="grid place-items-center border border-dashed border-line px-4 text-center text-sm text-subtle" style={{ height: chartH }}>
            {mv === 'hidden'
              ? "Chart paused: this coin's market cap and bonding curve can't both be right, and the market cap is the unreliable one."
              : "Mayhem coin: its market cap is right but the board does not send it yet, so the chart can't start. Fix planned (docs/LIVE_DATA_PLAN.md)."}
          </p>
        ) : (
          wide ? (
            <div style={{ height: chartH }} className="flex flex-col">
              <ChartBox>{(h) => (
                <Suspense fallback={<div className="grid place-items-center border border-dashed border-line font-mono text-xs text-subtle" style={{ height: h }}>Loading chart…</div>}>
                  <ProChart
                    history={chartHistory}
                    ver={chartHistory?.ver ?? ver}
                    intervalMs={interval}
                    height={h}
                    markers={events}
                    flatText={flatText(row, history, now)}
                    openedAt={openedAt}
                    unit={unit}
                    solUsd={solUsd}
                    label={`${name} market cap candles`}
                    signalLine={signalLine}
                    onReadout={onReadout}
                    legendOutside={wide}
                    collapsed={Boolean(row.collapsed)}
                  />
                </Suspense>
              )}</ChartBox>
            </div>
          ) : (
            (() => {
              const h = 260;
              return (
                <Suspense fallback={<div className="grid place-items-center border border-dashed border-line font-mono text-xs text-subtle" style={{ height: h }}>Loading chart…</div>}>
                  <ProChart
                    history={chartHistory}
                    ver={chartHistory?.ver ?? ver}
                    intervalMs={interval}
                    height={h}
                    markers={events}
                    flatText={flatText(row, history, now)}
                    openedAt={openedAt}
                    unit={unit}
                    solUsd={solUsd}
                    label={`${name} market cap candles`}
                    signalLine={signalLine}
                    onReadout={onReadout}
                    legendOutside={wide}
                    collapsed={Boolean(row.collapsed)}
                  />
                </Suspense>
              );
            })()
          )
        )}
      </div>
    </section>
  );

  // ── Under the chart: Trades / Holders / Top traders / Dev ────────────────
  const tabs: { key: Tab; label: string }[] = [
    { key: 'trades', label: 'Trades' },
    { key: 'holders', label: `Holders${(w?.buyers ?? row.buyers) != null ? ` ${w?.buyers ?? row.buyers}` : ''}` },
    { key: 'top', label: 'Top traders' },
    { key: 'dev', label: 'Dev' },
  ];
  const empty = (title: string, body: string) => (
    <div className="m-3 border border-dashed border-line p-3 text-xs text-subtle" role="note">
      <p className="text-fg-2">{title}</p>
      <p className="mt-1">{body}</p>
    </div>
  );
  const kv = (rows: [string, ReactNode, string?][]) => (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 p-3 sm:grid-cols-3">
      {rows.map(([k, v, t]) => (
        <div key={k} className="flex flex-col-reverse">
          <dt className="label-caps font-mono text-subtle">{k}</dt>
          <dd className={cn('num font-mono text-sm', t ?? 'text-fg')}>{v}</dd>
        </div>
      ))}
    </dl>
  );
  const holderRows: [string, ReactNode, string?][] = [];
  if (w) holderRows.push(['Buyers / sellers', `${w.buyers} / ${w.sellers}`]);
  else if (row.buyers !== null) holderRows.push(['Buyers', String(row.buyers)]);
  if (w) holderRows.push(['Bought / sold', `${sol(w.boughtSol)} / ${sol(w.soldSol)}`]);
  if (top3 !== null) holderRows.push(['Top 3 buyers’ share of SOL bought', `${Math.round(top3 * 100)}%${top3Partial ? ' (partial)' : ''}`, top3Warn ? 'text-warning' : undefined]);
  if (w) holderRows.push(['Snipers', `${w.snipers} · ${sol(w.sniperSol)}`]);
  else if (row.sniperSol !== null) holderRows.push(['Sniper buys', sol(row.sniperSol)]);
  if (w) holderRows.push(['Bot buyers', String(w.botBuyers)]);
  else if (row.botShare !== null) holderRows.push(['Bot buyers', `${Math.round(row.botShare * 100)}%`]);
  const devRows: [string, ReactNode, string?][] = [];
  if (row.creatorCoins !== null) devRows.push(["Creator's coins", String(row.creatorCoins), row.creatorCoins >= 10 ? 'text-warning' : undefined]);
  if (creatorSold !== null) devRows.push(['Creator sold', creatorSold > 0 ? sol(creatorSold) : 'No', creatorSold > 0 ? 'text-warning' : undefined]);
  const under = (
    <section aria-label="Activity" className="flex min-h-0 flex-col border-t border-line">
      <div role="tablist" aria-label="Activity" className="flex shrink-0 items-center gap-0.5 border-b border-line px-2 py-1">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} id={`ptab-${t.key}`} aria-controls="ptab-panel" onClick={() => setTab(t.key)} className={tb(tab === t.key).replace('font-mono ', '')}>
            {t.label}
          </button>
        ))}
        {tab === 'trades' && <span className="ml-auto font-mono text-2xs text-subtle">live · newest first</span>}
      </div>
      <div id="ptab-panel" role="tabpanel" tabIndex={0} aria-labelledby={`ptab-${tab}`} className="min-h-0 overflow-y-auto">
        {tab === 'trades' && (
          <>
            <table className="w-full table-fixed font-mono text-2xs">
              <caption className="sr-only">Trades in this coin</caption>
              <thead>
                <tr className="label-caps text-subtle">
                  {['Time', 'Side', 'SOL', 'Mcap', 'Wallet', 'Tag'].map((h, i) => (
                    <th key={h} scope="col" className={cn('px-3 py-1.5 font-normal', i >= 2 && i <= 3 ? 'text-right' : 'text-left')}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            </table>
            {empty('Live trades arrive in the next update.', 'Per-trade rows for this coin need the live trade stream (Part B), which isn’t built yet. Nothing here is simulated. Buys and sells over the last 5 minutes are counted on the card.')}
          </>
        )}
        {tab === 'holders' && (holderRows.length ? <>{kv(holderRows)}{w?.partial && <p className="px-3 pb-3 text-xs text-warning">! Early trades missing (the recorder restarted after this coin launched).</p>}<p className="px-3 pb-3 text-xs text-subtle">Wallet counts from the trade feed. A full holder list isn’t available yet.</p></> : empty('No wallet data for this coin.', 'The trade feed has not seen trades in this coin, or it is priced from DexScreener.'))}
        {tab === 'top' && empty('Top traders aren’t available yet.', 'They need per-wallet profit and loss from the live trade stream (Part B). Nothing here is simulated.')}
        {tab === 'dev' && (
          <>
            {devRows.length ? kv(devRows) : empty('No creator data for this coin.', 'The creator’s history hasn’t been looked up.')}
            {row.creator && (
              <a href={`https://solscan.io/account/${row.creator}`} target="_blank" rel="noreferrer" className="mx-3 mb-3 inline-flex min-h-6 items-center gap-1 text-sm text-fg-2 underline">
                Creator wallet on Solscan <IconExternal className="h-3 w-3" />
              </a>
            )}
          </>
        )}
      </div>
    </section>
  );

  // ── Right rail ────────────────────────────────────────────────────────────
  const result = tier ? TIER_RESULTS[tier] : null;
  const doubled = result ? Number.parseInt(result.doubled, 10) : null;
  const panelEdge = flagged || row.collapsed ? 'before:bg-down' : real.length && tier ? 'before:bg-warning' : tier ? 'before:bg-accent' : 'before:bg-line-strong';
  const signalPanel = (
    <section aria-labelledby="pop-signal" className={cn('relative border-b border-line px-4 py-3 before:absolute before:inset-y-0 before:left-0 before:w-[2px]', panelEdge)}>
      <h3 id="pop-signal" className="sr-only">
        Signal
      </h3>
      {tier ? (
        <div className="flex items-end gap-3">
          <span className={cn('num font-mono text-signal font-semibold leading-none', flagged || row.collapsed ? 'text-down' : real.length ? 'text-warning' : 'text-accent')}>
            <span className="sr-only">Signal </span>
            {tier}
          </span>
          <span className="pb-0.5">
            <span className="block text-sm font-semibold">{flagged || row.collapsed ? '✕ Signal with red flags' : real.length ? '! Signal with untested warnings' : row.signalPeak === tier ? 'Signal fired' : 'Signal now'}</span>
            <span className="num block font-mono text-2xs text-subtle">
              {row.signalPeak === tier && row.signalPeakAt ? `fired ${ago(Date.parse(row.signalPeakAt), now)}` : row.signalAt ? `checked ${ago(Date.parse(row.signalAt), now)}` : ''}
              {detail?.signal?.version ? ` · ${detail.signal.version}` : ''}
            </span>
          </span>
        </div>
      ) : (
        <p className="text-lg font-semibold text-muted">{sv ? sv.text : 'No signal'}</p>
      )}
      {result && doubled !== null && tier && (
        <div className="mt-3 space-y-1.5">
          <p className="text-sm text-fg">{oddsSentence(tier)}</p>
          <div className="flex h-1 overflow-hidden bg-raised" aria-hidden>
            <div className={flagged || row.collapsed ? 'bg-down' : real.length ? 'bg-warning' : 'bg-accent'} style={{ width: `${doubled}%` }} />
          </div>
          <p className="flex justify-between font-mono text-2xs text-subtle" aria-hidden>
            <span>doubled {doubled}%</span>
            <span>didn’t {100 - doubled}%</span>
          </p>
          <p className="text-2xs text-subtle">{ODDS_LABEL}</p>
          {(flagged || row.collapsed) && <p className="text-sm font-semibold text-down">✕ This coin has {flagged ? 'red flags' : 'collapsed'}. The odds above were not measured on coins like this, so don't rely on them.</p>}
          {!flagged && !row.collapsed && real.length > 0 && <p className="text-sm text-warning">! It also has untested warnings, which these odds don't account for.</p>}
        </div>
      )}
      {why && why.conditions.length > 0 && (
        <div className="mt-3">
          <h4 className="text-xs text-muted">{tier && why.tier === tier ? 'Why:' : `What tier ${why.tier} needs:`}</h4>
          <ul className="mt-1 space-y-0.5 text-xs">
            {why.conditions.map((c) => (
              <li key={c.text} className={c.met ? 'text-fg-2' : 'text-subtle'}>
                <span aria-hidden className={c.met ? 'text-up' : 'text-subtle'}>
                  {c.met ? '✓ ' : '✕ '}
                </span>
                <span className="sr-only">{c.met ? 'Met: ' : 'Not met: '}</span>
                {conditionText(c.text)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );

  const checks = (
    <RailSection title="Checks">
      <ul>
        {safetyLocked ? (
          <Check
            mark="?"
            label={
              <a href={upgradeLink('pro')} className="text-fg underline">
                Safety scores are in Pro
              </a>
            }
          />
        ) : row.safety ? (
          <>
            <Check mark={flagged ? '✕' : '✓'} label="Red flags" value={flagged ? `yes · safety ${row.safety.score} of 100` : 'none'} valueTone={flagged ? 'text-down' : undefined} />
            <Check mark="·" label="Safety score" value={safetyChip(row.safety, row.collapsed)} />
          </>
        ) : (
          <Check mark="?" label="Safety" value="not checked yet" valueTone="text-subtle" />
        )}
        {row.collapsed && <Check mark="✕" label={`Collapsed: ${Math.round(row.drawdownPct ?? 80)}% below the highest market cap the dashboard has seen${row.peakMcUsd != null ? ` (${m(row.peakMcUsd)})` : ''}.`} />}
        {warns.map((x) => (
          <Check key={x.key} mark={x.neutral ? '?' : '!'} label={x.text} value={x.neutral ? undefined : 'untested'} valueTone="text-warning" />
        ))}
        {top3Warn && <Check mark="!" label={`Top 3 buyers bought ${Math.round(top3! * 100)}% of the SOL${top3Partial ? ' (early trades missing)' : ''}`} value="untested" valueTone="text-warning" />}
        {creatorSold !== null && <Check mark={creatorSold > 0 ? '!' : '✓'} label="Creator sold" value={creatorSold > 0 ? sol(creatorSold) : 'no'} valueTone={creatorSold > 0 ? 'text-warning' : undefined} />}
      </ul>
      {flagged && <p className="mt-2 text-xs text-down">✕ Red flags: safety {row.safety!.score} of 100. Only a red result is a tested warning, and this is one.</p>}
      {row.safety && !safetyLocked && <p className="mt-2 text-2xs text-subtle">Score of 100 from on-chain checks (holders, mint and freeze authority, liquidity). The check-by-check breakdown isn't on the board yet.</p>}
      {top3Warn && <p className="mt-1 text-2xs text-subtle">Top 3 buyers: the 3 biggest buying wallets’ share of all SOL bought on the bonding curve, from the trade feed. The curve and pools aren’t counted as buyers. It is not a holdings share. The 50% cut-off is untested: it has not yet been tested against outcomes, and it is not part of the safety score.</p>}
      {warns.length > 0 && <p className="mt-1 text-2xs text-subtle">Untested warnings are new checks, not yet tested against outcomes, and not part of the safety score.</p>}
    </RailSection>
  );

  const tg = (
    <RailSection title="Telegram calls" aside={calls.length ? String(calls.length) : undefined}>
      {calls.length === 0 ? (
        <p className="text-xs text-subtle">No tracked channel has called this coin in the last 48 hours.</p>
      ) : (
        <>
          <table className="w-full font-mono text-xs">
            <caption className="sr-only">Telegram calls for this coin</caption>
            <thead>
              <tr className="label-caps text-subtle">
                <th scope="col" className="py-1 text-left font-normal">Channel</th>
                <th scope="col" className="py-1 text-right font-normal">Trust</th>
                <th scope="col" className="py-1 text-right font-normal">Risk</th>
                <th scope="col" className="py-1 text-right font-normal">When</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c) => (
                <tr key={c.channel + c.at} className="border-t border-line">
                  <td className="py-1.5 text-fg">{c.channel}</td>
                  <td className="num py-1.5 text-right text-fg-2">{c.trust ?? '–'}</td>
                  <td className={cn('num py-1.5 text-right', c.risk >= 40 ? 'text-down' : c.risk >= 20 ? 'text-warning' : 'text-fg-2')}>{c.risk}</td>
                  <td className="num py-1.5 text-right text-subtle">{age(Date.parse(c.at), now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {calls.some((c) => c.signals.length) && (
            <ul className="mt-2 space-y-0.5 text-2xs text-warning">
              {calls.flatMap((c) => c.signals.map((s) => <li key={c.channel + s}>! {c.channel}: risk signal: {s}</li>))}
            </ul>
          )}
        </>
      )}
    </RailSection>
  );

  const link = 'inline-flex min-h-[26px] items-center gap-1 rounded border border-line-strong px-2 text-xs text-fg-2 hover:bg-surface-2 hover:text-fg';
  const links = (
    <RailSection title="Links">
      <div className="flex flex-wrap gap-1.5">
        {row.socials.web && (
          <a className={link} href={row.socials.web} target="_blank" rel="noreferrer">
            Website <IconExternal className="h-3 w-3" />
          </a>
        )}
        {row.socials.x && (
          <a className={link} href={row.socials.x} target="_blank" rel="noreferrer">
            X <IconExternal className="h-3 w-3" />
          </a>
        )}
        {row.socials.telegram && (
          <a className={link} href={row.socials.telegram} target="_blank" rel="noreferrer">
            Telegram group <IconExternal className="h-3 w-3" />
          </a>
        )}
        <a className={link} href={`https://dexscreener.com/solana/${row.mint}`} target="_blank" rel="noreferrer">
          DexScreener <IconExternal className="h-3 w-3" />
        </a>
        <a className={link} href={`https://solscan.io/token/${row.mint}`} target="_blank" rel="noreferrer">
          Solscan <IconExternal className="h-3 w-3" />
        </a>
      </div>
      {!row.socials.web && !row.socials.x && !row.socials.telegram && <p className="mt-2 text-2xs text-subtle">{row.socialsKnown ? 'No website, X or Telegram listed.' : 'Links not looked up for this coin.'}</p>}
    </RailSection>
  );

  const rail = (
    <>
      {signalPanel}
      {checks}
      {tg}
      {links}
      <p className="px-4 py-3 text-xs leading-relaxed text-subtle">Research data, not financial advice. Most new coins go to zero; a signal or a call is not a promise.</p>
    </>
  );

  return createPortal(
    <div className="fixed inset-0 z-dialog bg-bg lg:p-3">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="pop-title" tabIndex={-1} className="flex h-full w-full flex-col overflow-hidden border-line bg-bg text-fg lg:rounded lg:border">
        {header}
        {wide ? (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_372px]">
            <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto">
              {chart}
              {under}
            </div>
            <aside aria-label="Signal, checks and calls" className="min-h-0 overflow-y-auto border-l border-line bg-bg-2">
              {rail}
            </aside>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {chart}
            <div className="border-t border-line bg-bg-2">{rail}</div>
            {under}
          </div>
        )}
      </div>
      {alerts && <AlertsModal onClose={() => setAlerts(false)} />}
    </div>,
    document.body,
  );
}

/** Measures the space left for the chart (its toolbar and attribution sit outside), and renders it at that height. */
function ChartBox({ children }: { children: (height: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setH(Math.max(180, Math.floor(e.contentRect.height) - 64)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="min-h-0 flex-1">
      {h > 0 && children(h)}
    </div>
  );
}
