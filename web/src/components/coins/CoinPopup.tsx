/**
 * Coin pop-up: everything we know about one coin. Modal (focus moves in, is trapped, Esc / ✕ close it, focus returns
 * to the tile), full screen on phones. It is keyed by the coin in the URL, so a refresh never closes it or changes
 * the coin; a coin that leaves the board keeps its last values. Fields without data are hidden, never "–".
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { BoardRow, PumpSignal, TelegramActivity } from '../../../../shared/types';
import { usePlan } from '../../lib/plan';
import { conditionText, drawdownWarn, safetyChip, signalView } from '../../lib/display';
import { activeTier, badgeText, changeOver, changeText, chartEvents, flatText, mcView, coinState, displayName, realWarnings, redFlag, fromWire, type History, type Run, type WireRun } from '../../lib/coinView';
import { useWatchlist } from '../../lib/watchlist';
import { Button, IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { useFocusTrap } from '../../ui/Dialog';
import { IconClose, IconExternal } from '../../ui/icons';
import { useToast } from '../../ui/Toast';
import { AlertsModal } from '../AlertsModal';
import { TIER_RESULTS } from '../Signals';
import { age, changeTone, money, pct as rawPct, sol, type Unit } from '../board/format';
// The charting library loads only when a pop-up opens (keeps the board's bundle small).
const ProChart = lazy(() => import('./ProChart'));
import { CoinLogo } from './CoinLogo';

/** Percent change; a change that rounds to zero reads 0.0%, never −0.0%. */
const pct = (v: number | null, d = 1) => rawPct(v !== null && Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d);
import { BADGE, STAGE_LABEL } from './Tile';

type Detail = { signal: PumpSignal | null; telegram: TelegramActivity | null };
const ODDS_LABEL = 'First estimate from Study I days 5–8 · all coins: 1.9%';

function Card({ title, aside, children, tone }: { title: string; aside?: ReactNode; children: ReactNode; tone?: 'danger' | 'warn' }) {
  return (
    <section className={cn('rounded-lg border bg-surface p-4', tone === 'danger' ? 'border-danger-line' : tone === 'warn' ? 'border-warning-line' : 'border-line')}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="font-mono text-xs font-semibold tracking-[0.08em] text-subtle">{title.toUpperCase()}</h3>
        {aside && <span className="text-xs text-subtle">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, tone, big }: { label: string; value: string; tone?: string; big?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className={cn('num truncate font-mono', big ? 'text-2xl font-semibold' : 'text-base', tone ?? 'text-fg')}>{value}</dd>
    </div>
  );
}

const ago = (t: number, now: number) => `${age(t, now)} ago`;
/**
 * Candle intervals. The board refreshes every 3 s, so 1-second candles would only repeat values (measured 20 Dec,
 * see docs/LIVE_DATA_PLAN.md); they come with the live stream in Part B.
 */
const INTERVALS = [
  { ms: 15_000, label: '15s' },
  { ms: 30_000, label: '30s' },
  { ms: 60_000, label: '1m' },
  { ms: 300_000, label: '5m' },
];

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

export function CoinPopup({
  row,
  history,
  ver,
  openedAt,
  now,
  unit,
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
  const [interval, setIntervalMs] = useState(15_000);
  const ref = useRef<HTMLDivElement>(null);
  const wide = useWide();
  useFocusTrap(ref, !alerts, onClose);

  // Signal conditions, wallets and Telegram call details (refreshed with the board; never while frozen).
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

  // Older history from the recorder's snapshots (24 h, 1-minute then 5-minute), once per opening; none on servers
  // without it (404) and none for DexScreener rows (priced in USD, not recorded).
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
  const olderSpan = older?.length && chartHistory !== history ? chartHistory!.runs[0].t0 : null;

  const name = displayName(row);
  const state = coinState(row, now);
  const tier = activeTier(row, now);
  const flagged = redFlag(row);
  const warns = row.warnings ?? [];
  const real = realWarnings(row);
  const safetyLocked = info ? !info.safety : false;
  const watchId = `pumpfun:${row.mint}`;
  const watching = ids.has(watchId);
  const m = (v: number | null) => money(v, unit, solUsd);
  const samples = history ? history.runs.reduce((a, r) => a + r.n, 0) : 0;
  const mv = mcView(row);
  const dex = row.source === 'dexscreener';
  const ch1 = changeOver(history, 60_000);
  const w = detail?.signal?.wallets ?? null;
  const calls = detail?.telegram?.calls ?? [];
  const events = chartEvents(row);
  const sv = signalView(row, now);
  const why = detail?.signal?.why ?? null;
  const copy = () =>
    navigator.clipboard
      .writeText(row.mint)
      .then(() => show('Address copied'))
      .catch(() => show('Could not copy: your browser blocked clipboard access'));

  // ── Blocks ────────────────────────────────────────────────────────────────
  const chartBlock = (
    <section aria-labelledby="pop-market" className="space-y-3">
      <h3 id="pop-market" className="sr-only">
        Market
      </h3>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
        <Stat big label="Market cap" value={mv === 'hidden' ? 'Hidden' : mv === 'mayhem-not-sent' ? 'Not sent yet' : m(row.mcUsd)} tone={mv === 'hidden' || mv === 'mayhem-not-sent' ? 'text-subtle' : undefined} />
        {ch1 !== null && <Stat label="1 min change" value={changeText(ch1)} tone={changeTone(ch1)} />}
        {row.change5m !== null && <Stat label="5 min change" value={changeText(row.change5m)} tone={changeTone(row.change5m)} />}
        {row.drawdownPct != null && <Stat label="From peak" value={row.drawdownPct < 1 ? 'At peak' : `▼ −${Math.round(row.drawdownPct)}%`} tone={drawdownWarn(row.drawdownPct) ? 'text-danger' : undefined} />}
        {row.vol5mUsd !== null && <Stat label="5 min volume" value={m(row.vol5mUsd)} />}
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-subtle">
          {dex ? 'Price from DexScreener · updates about every minute' : 'Price from the live trade feed · board refreshes every 3 s'}
          {samples ? ` · ${samples} samples since ${history && Math.abs(history.start - openedAt) <= 10_000 ? 'you opened the page' : 'this page started tracking it'}` : ''}
          {history?.seededUntil ? ' · last 5 min before that from the server’s trade feed' : ''}
          {olderSpan ? ` · older candles from the recorder’s snapshots (every 1 min in the first hour, 5 min after) since ${new Date(olderSpan).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </span>
        <div role="group" aria-label="Candle interval" className="ml-auto flex gap-1">
          {INTERVALS.map((r) => (
            <button
              key={r.label}
              type="button"
              aria-pressed={interval === r.ms}
              onClick={() => setIntervalMs(r.ms)}
              className={cn('tap h-7 rounded border px-2 font-mono text-xs', interval === r.ms ? 'border-accent text-accent-fg' : 'border-line-strong text-muted hover:text-fg')}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      {mv === 'hidden' || mv === 'mayhem-not-sent' ? (
        <p className="grid place-items-center rounded border border-dashed border-line px-4 text-center text-sm text-subtle" style={{ height: wide ? 300 : 220 }}>
          {mv === 'hidden'
            ? "Chart paused: this coin's market cap and bonding curve can't both be right, and the market cap is the unreliable one."
            : 'Mayhem coin: its market cap is right but the board does not send it yet, so the chart can\'t start. Fix planned (docs/LIVE_DATA_PLAN.md).'}
        </p>
      ) : (
        <Suspense fallback={<div className="grid place-items-center rounded border border-dashed border-line text-xs text-subtle" style={{ height: wide ? 340 : 260 }}>Loading chart…</div>}>
        <ProChart
          history={chartHistory}
          ver={chartHistory?.ver ?? ver}
          intervalMs={interval}
          height={wide ? 340 : 260}
          markers={events}
          flatText={flatText(row, history, now)}
          openedAt={openedAt}
          unit={unit}
          solUsd={solUsd}
          label={`${name} market cap candles`}
        />
        </Suspense>
      )}
      <p className="sr-only">
        {history && history.runs.length ? `Market cap from ${m(Math.min(...history.runs.map((r) => r.v)))} to ${m(Math.max(...history.runs.map((r) => r.v)))} since this page started tracking it.` : 'The chart builds from when you opened the page.'}
      </p>
      {events.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-subtle">
          {events.map((e) => (
            <li key={`${e.kind}${e.t}`}>
              <span aria-hidden className={e.kind === 'signal' ? 'text-accent-fg' : ''}>
                ┊{' '}
              </span>
              {e.label} {ago(e.t, now)}
            </li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Stat label="Bonding curve" value={row.stage === 'graduated' ? 'Graduated' : row.curvePct !== null && mv === 'ok' ? `${row.curvePct.toFixed(1)}%` : 'Curve unknown'} />
        {row.buys5m !== null && row.sells5m !== null && <Stat label="Buys / sells 5 min" value={`${row.buys5m} / ${row.sells5m}`} />}
        {row.buyers !== null && <Stat label="Buyers" value={String(row.buyers)} />}
      </dl>
    </section>
  );

  const tradesBlock = (
    <Card title="Live trades">
      <p className="text-sm text-muted">Live trades coming soon.</p>
    </Card>
  );

  const result = tier ? TIER_RESULTS[tier] : null;
  const doubled = result ? Number.parseInt(result.doubled, 10) : null;
  const signalBlock = (
    <Card title="Signal" tone={flagged || row.collapsed ? 'danger' : real.length && tier ? 'warn' : undefined} aside={detail?.signal?.version}>
      <div className="flex items-baseline gap-3">
        {tier ? (
          <span className={cn('num font-mono text-5xl font-bold leading-none', flagged || row.collapsed ? 'text-danger' : real.length ? 'text-warning' : 'text-accent-fg')}>
            <span className="sr-only">Signal </span>
            {tier}
          </span>
        ) : (
          <span className="text-lg font-semibold text-muted">{sv ? sv.text : 'No signal'}</span>
        )}
        <span className="text-sm text-subtle">
          {tier && row.signalPeak === tier && row.signalPeakAt ? `fired ${ago(Date.parse(row.signalPeakAt), now)}` : tier && row.signalAt ? `checked ${ago(Date.parse(row.signalAt), now)}` : ''}
        </span>
      </div>
      {result && doubled !== null && (
        <div className="mt-3 space-y-1.5">
          <p className="text-sm text-fg">
            <b className="num">{result.doubled}</b> of coins at this signal doubled within 24 h in testing. Most did not.
          </p>
          <div className="relative h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className={cn('h-full rounded-full', flagged || row.collapsed ? 'bg-danger' : real.length ? 'bg-warning' : 'bg-accent')} style={{ width: `${doubled}%` }} />
            <span className="absolute inset-y-0 w-0.5 bg-fg" style={{ left: '1.9%' }} title="All coins: 1.9%" />
          </div>
          <p className="text-xs text-subtle">{ODDS_LABEL}</p>
          {(flagged || row.collapsed) && <p className="text-sm font-semibold text-danger">✕ This coin has {flagged ? 'red flags' : 'collapsed'}. The odds above were not measured on coins like this, so don't rely on them.</p>}
          {!flagged && !row.collapsed && real.length > 0 && <p className="text-sm text-warning">! It also has untested warnings, which these odds don't account for.</p>}
        </div>
      )}
      {why && why.conditions.length > 0 && (
        <div className="mt-3">
          <h4 className="text-xs font-semibold text-muted">{tier && why.tier === tier ? 'Why it scored' : `What tier ${why.tier} needs`}</h4>
          <ul className="mt-1 space-y-1 text-sm">
            {why.conditions.map((c) => (
              <li key={c.text} className={c.met ? 'text-fg' : 'text-subtle'}>
                <span aria-hidden>{c.met ? '✓ ' : '✗ '}</span>
                <span className="sr-only">{c.met ? 'Met: ' : 'Not met: '}</span>
                {conditionText(c.text)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );

  const riskBlock = (
    <Card title="Risk" tone={flagged || row.collapsed ? 'danger' : real.length ? 'warn' : undefined}>
      <ul className="space-y-2 text-sm">
        {flagged && <li className="font-semibold text-danger">✕ Red flags: safety {row.safety!.score} of 100. Only a red result is a tested warning, and this is one.</li>}
        {row.collapsed && (
          <li className="font-semibold text-danger">
            ✕ Collapsed: {Math.round(row.drawdownPct ?? 80)}% below the highest market cap the dashboard has seen{row.peakMcUsd != null ? ` (${m(row.peakMcUsd)})` : ''}.
          </li>
        )}
        {warns.map((x) => (
          <li key={x.key} className={x.neutral ? 'text-subtle' : 'text-warning'}>
            {x.neutral ? '? ' : '! '}
            {x.text} {!x.neutral && <span className="text-xs text-subtle">(untested)</span>}
          </li>
        ))}
        {safetyLocked ? (
          <li>
            <a href={upgradeLink('pro')} className="text-accent-fg underline">
              Safety scores are in Pro
            </a>
          </li>
        ) : row.safety ? (
          <li className="text-muted">
            <span className="num font-semibold text-fg">{safetyChip(row.safety, row.collapsed)}</span>: score of 100 from on-chain checks (holders, mint and freeze authority,
            liquidity). The check-by-check breakdown isn't on the board yet.
          </li>
        ) : (
          <li className="text-subtle">Safety not checked yet.</li>
        )}
      </ul>
      {warns.length > 0 && <p className="mt-2 text-xs text-subtle">Untested warnings are new checks, not yet tested against outcomes, and not part of the safety score.</p>}
    </Card>
  );

  const creatorSold = w?.creatorSoldSol ?? row.creatorSoldSol;
  const holdersRows: [string, string, string?][] = [];
  if (w) holdersRows.push(['Buyers / sellers', `${w.buyers} / ${w.sellers}`]);
  else if (row.buyers !== null) holdersRows.push(['Buyers', String(row.buyers)]);
  const top3 = w?.top3Share ?? row.top3Share;
  if (top3 !== null) holdersRows.push(['Top 3 buyers share', `${Math.round(top3 * 100)}%`, top3 >= 0.5 ? 'text-warning' : undefined]);
  if (w) holdersRows.push(['Snipers', `${w.snipers} · ${sol(w.sniperSol)}`]);
  else if (row.sniperSol !== null) holdersRows.push(['Sniper buys', sol(row.sniperSol)]);
  if (row.botShare !== null) holdersRows.push(['Bot buyers', `${Math.round(row.botShare * 100)}%`]);
  if (row.creatorCoins !== null) holdersRows.push(["Creator's coins", String(row.creatorCoins), row.creatorCoins >= 10 ? 'text-warning' : undefined]);
  if (creatorSold !== null) holdersRows.push(['Creator sold', creatorSold > 0 ? sol(creatorSold) : 'No', creatorSold > 0 ? 'text-warning' : undefined]);
  const holdersBlock = (
    <Card title="Holders and creator" aside={w?.partial ? 'early trades missing (recorder restart)' : undefined}>
      {holdersRows.length ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          {holdersRows.map(([k, v, tone]) => (
            <Stat key={k} label={k} value={v} tone={tone} />
          ))}
        </dl>
      ) : (
        <p className="text-sm text-subtle">No wallet data for this coin.</p>
      )}
      {row.creator && (
        <a href={`https://solscan.io/account/${row.creator}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-6 items-center gap-1 text-sm text-accent-fg underline">
          Creator wallet on Solscan <IconExternal className="h-3 w-3" />
        </a>
      )}
    </Card>
  );

  const tgBlock = (
    <Card title="Telegram calls" aside={calls.length ? `${calls.length}` : undefined}>
      {calls.length === 0 ? (
        <p className="text-sm text-subtle">No tracked channel has called this coin in the last 48 hours.</p>
      ) : (
        <ul className="space-y-2">
          {calls.map((c) => {
            const since = c.mcUsd && row.mcUsd ? ((row.mcUsd - c.mcUsd) / c.mcUsd) * 100 : null;
            return (
              <li key={c.channel + c.at} className="rounded border border-line p-2.5">
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-mono font-semibold text-fg">{c.channel}</span>
                  <span className="num ml-auto text-xs text-subtle">{ago(Date.parse(c.at), now)}</span>
                </div>
                <dl className="mt-1.5 grid grid-cols-4 gap-2">
                  {c.mcUsd !== null && <Stat label="MC at call" value={m(c.mcUsd)} />}
                  {since !== null && <Stat label="Since call" value={pct(since, 0)} tone={changeTone(since)} />}
                  {c.trust !== null && <Stat label="Trust" value={String(c.trust)} />}
                  <Stat label="Call risk" value={String(c.risk)} tone={c.risk >= 40 ? 'text-danger' : c.risk >= 20 ? 'text-warning' : undefined} />
                </dl>
                {c.signals.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5 text-xs text-warning">
                    {c.signals.map((s) => (
                      <li key={s}>Risk signal: {s}</li>
                    ))}
                  </ul>
                )}
                {c.reposts.length > 0 && <p className="mt-1 text-xs text-subtle">Posted {c.reposts.length + 1} times</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );

  const link = 'inline-flex min-h-8 items-center gap-1 rounded border border-line-strong px-2.5 text-sm text-fg hover:bg-surface-2';
  const linksBlock = (
    <Card title="Links">
      <div className="flex flex-wrap gap-2">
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
      {!row.socials.web && !row.socials.x && !row.socials.telegram && <p className="mt-2 text-xs text-subtle">{row.socialsKnown ? 'No website, X or Telegram listed.' : 'Links not looked up for this coin.'}</p>}
      <p className="mt-3 text-xs leading-relaxed text-subtle">Research data, not financial advice. Most new coins go to zero; a signal or a call is not a promise.</p>
    </Card>
  );

  return createPortal(
    <div className="fixed inset-0 z-dialog flex bg-black/70 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pop-title"
        tabIndex={-1}
        className="m-auto flex h-full w-full max-w-[1240px] flex-col border-line bg-bg text-fg shadow-float sm:h-[calc(100dvh-2rem)] sm:rounded-lg sm:border"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3">
          <CoinLogo mint={row.mint} image={row.image} label={name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 id="pop-title" className="truncate text-xl font-bold">
                {name}
              </h2>
              {row.name && row.name !== name && <span className="truncate text-sm text-muted">{row.name}</span>}
              <span className={cn('num rounded px-1.5 py-0.5 font-mono text-xs font-semibold', badgeText(row, now) === 'No signal' ? 'bg-surface-2 font-normal text-subtle' : BADGE[state])}>{badgeText(row, now)}</span>
              <span className="text-xs text-subtle">{STAGE_LABEL[row.stage]}</span>
            </div>
            <p className="num mt-0.5 font-mono text-xs text-subtle">
              {row.mint.slice(0, 4)}…{row.mint.slice(-4)}
              {row.createdAt ? ` · ${row.createdIsPool ? 'listed' : 'created'} ${ago(row.createdAt, now)} (${new Date(row.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-lg:order-last max-lg:w-full">
            <Button size="sm" onClick={copy}>
              Copy address
            </Button>
            <Button size="sm" aria-pressed={watching} onClick={() => toggle(watchId)}>
              {watching ? '★ Watching' : '☆ Watch'}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (!watching) toggle(watchId);
                setAlerts(true);
              }}
            >
              Alert
            </Button>
            <a href={`https://pump.fun/coin/${row.mint}`} target="_blank" rel="noreferrer" className="tap inline-flex h-8 items-center gap-1 rounded border border-line-strong px-3 text-xs font-medium hover:bg-surface-2">
              Open on pump.fun <IconExternal className="h-3 w-3" />
            </a>
          </div>
          <IconButton label="Close" onClick={onClose} className="self-start lg:order-last lg:self-center">
            <IconClose />
          </IconButton>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {wide ? (
            <div className="grid grid-cols-[minmax(0,1fr)_380px] gap-4">
              <div className="min-w-0 space-y-4">
                {chartBlock}
                {tradesBlock}
              </div>
              <div className="min-w-0 space-y-4">
                {signalBlock}
                {riskBlock}
                {holdersBlock}
                {tgBlock}
                {linksBlock}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {chartBlock}
              {signalBlock}
              {riskBlock}
              {tradesBlock}
              {holdersBlock}
              {tgBlock}
              {linksBlock}
            </div>
          )}
        </div>
      </div>
      {alerts && <AlertsModal onClose={() => setAlerts(false)} />}
    </div>,
    document.body,
  );
}
