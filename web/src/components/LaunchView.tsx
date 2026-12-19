/**
 * The launch tabs: filters (time window, chain, safety, search) and the grid
 * of launch cards. Low-safety launches stay visible unless a safety filter is
 * picked; they carry their red flags instead of being hidden.
 */
import { matchesQuery } from '../lib/display';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import type { Launch, ScanMode } from '../../../shared/types';
import { useNow } from '../hooks/useNow';
import { CurrencyToggle } from '../lib/currency';
import { useWatchlist } from '../lib/watchlist';
import { usePlan } from '../lib/plan';
import { PillSelect, SearchPill, Segmented } from './Controls';
import { LaunchCard } from './LaunchCard';
import { LaunchModal } from './LaunchModal';
import { TopSignals } from './Signals';
import { AGE_STOPS, fullRange, inRange, LAUNCH_STOPS, SALE_STOPS, type Range, type TimeStop, TimeRangeSlider, windowInRange } from './TimeRangeSlider';

type Mode = Exclude<ScanMode, 'hype'>;

const MIN = 60_000;

/** Status chips per tab (the time range is picked with the slider). */
const VIEWS: Record<Mode, { key: string; label: string; test: (l: Launch, now: number) => boolean }[]> = {
  'x-launches': [
    { key: 'all', label: 'All', test: () => true },
    { key: 'upcoming', label: 'Not launched yet', test: (l) => l.status === 'upcoming' },
    { key: 'live', label: 'Just launched', test: (l) => l.status === 'live' },
  ],
  pumpfun: [
    { key: 'all', label: 'All', test: () => true },
    { key: 'signal', label: 'Has signal', test: (l) => (l.signal?.score ?? 0) > 0 },
    { key: 'tg', label: 'Called on Telegram', test: (l) => Boolean(l.telegram) },
    { key: 'grad', label: 'Graduating soon', test: (l) => l.status === 'graduating' },
    { key: 'new', label: 'New', test: (l, now) => l.status !== 'graduating' && !!l.launchAt && now - Date.parse(l.launchAt) <= 10 * MIN },
    { key: 'socials', label: 'Has socials', test: (l) => l.links.length > 0 },
  ],
  'token-sales': [
    { key: 'all', label: 'All', test: () => true },
    { key: 'open', label: 'Open now', test: (l) => l.status === 'sale-open' },
    { key: 'upcoming', label: 'Upcoming', test: (l) => l.status === 'upcoming' },
  ],
};

/** Which time each tab's slider filters on. */
const SLIDER: Record<Mode, { stops: TimeStop[]; title: string; caption: string; summary: (from: string, to: string) => string }> = {
  'x-launches': {
    stops: LAUNCH_STOPS,
    title: 'Launch time',
    caption: 'left = already launched, right = launching later',
    summary: (from, to) => `Coins launching between ${from} and ${to}`,
  },
  pumpfun: {
    stops: AGE_STOPS,
    title: 'Created',
    caption: 'when the coin was made on pump.fun',
    summary: (from, to) => `Coins created between ${from} and ${to}`,
  },
  'token-sales': {
    stops: SALE_STOPS,
    title: 'When the sale is open',
    caption: 'left = sales in the past, right = sales starting later',
    summary: (from, to) => `Sales open at any time between ${from} and ${to}`,
  },
};

const EMPTY: Record<Mode, string> = {
  'x-launches': 'No launch announcements yet. Press Scan now, or turn on Auto-scan above; results appear after the scan finishes (30–90 s).',
  pumpfun: 'Loading the pump.fun feed…',
  'token-sales': 'Reading ICO Drops… the first load takes up to a minute.',
};

export function LaunchView({ mode, launches, error, controls }: { mode: Mode; launches: Launch[]; error: string | null; controls?: ReactNode }) {
  const now = useNow(1000);
  const [win, setWin] = useState('all');
  const slider = SLIDER[mode];
  const [range, setRange] = useState<Range>(() => fullRange(slider.stops));
  const [chain, setChain] = useState('all');
  const [minSafety, setMinSafety] = useState(0);
  const { info } = usePlan();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const closeModal = useCallback(() => setSelectedId(null), []);
  const { ids: watched } = useWatchlist();

  const windows = VIEWS[mode];
  const activeWin = windows.find((w) => w.key === win) ?? windows[0];
  const chains = useMemo(() => [...new Set(launches.map((l) => l.chain).filter(Boolean) as string[])].sort(), [launches]);

  // Every filter except time removes cards; the time slider only dims them (matches first, dimmed after).
  const { cards, inWindow } = useMemo(() => {
    const base = launches.filter(
      (l) =>
        (win === 'watch' ? watched.has(l.id) : activeWin.test(l, now)) &&
        (chain === 'all' || l.chain === chain) &&
        (!minSafety || l.safety?.grade !== 'red') &&
        matchesQuery(search, [l.name, l.ticker, l.ca, l.owner.handle, l.platform]),
    );
    const fits = (l: Launch) =>
      mode === 'token-sales'
        ? windowInRange(l.launchAt, l.endsAt, l.status === 'sale-open', slider.stops, range, now)
        : inRange(l.launchAt, slider.stops, range, now);
    const yes = base.filter(fits);
    const no = base.filter((l) => !fits(l));
    return { cards: [...yes.map((l) => ({ l, dim: false })), ...no.map((l) => ({ l, dim: true }))], inWindow: yes };
  }, [launches, win, watched, activeWin, slider, range, mode, chain, minSafety, search, now]);

  const selected = selectedId ? launches.find((l) => l.id === selectedId) ?? null : null;
  // "Check failed — retry": ask the server to refresh this tab's source now (same request as Scan now).
  const retry = useCallback(() => {
    void fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode }) }).catch(() => undefined);
  }, [mode]);
  const risky = inWindow.filter((l) => l.safety?.grade === 'red').length;

  return (
    <section className="space-y-4">
      {error && <div className="rounded-2xl bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 shadow-[0_8px_30px_rgb(0,0,0,0.12)]">{error}</div>}

      {mode === 'pumpfun' && (
        <TopSignals
          onOpenMint={(mint) => {
            const hit = launches.find((l) => l.ca === mint);
            if (hit) setSelectedId(hit.id);
            else window.open(`https://pump.fun/coin/${mint}`, '_blank', 'noreferrer');
          }}
        />
      )}

      <TimeRangeSlider stops={slider.stops} value={range} onChange={setRange} title={slider.title} caption={slider.caption} summary={slider.summary} />

      {/* One flush action row: view, chain, safety, count, search, scan controls. */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Show"
          value={win === 'watch' ? 'watch' : activeWin.key}
          options={[...windows.map((w) => ({ value: w.key, label: w.label })), { value: 'watch', label: `★ Watchlist${watched.size ? ` (${watched.size})` : ''}` }]}
          onChange={setWin}
        />
        <PillSelect
          label="Chain"
          value={chain}
          onChange={setChain}
          options={[{ value: 'all', label: 'All chains' }, ...chains.map((c) => ({ value: c, label: c === 'bnb' ? 'BNB Chain' : c.charAt(0).toUpperCase() + c.slice(1) }))]}
        />
        {info?.safety !== false && (
          <PillSelect
          label="Safety check"
          value={minSafety}
          onChange={setMinSafety}
          options={[
            { value: 0, label: 'All coins' },
            { value: 50, label: 'Hide red flags' },
          ]}
        />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {mode !== 'x-launches' && <CurrencyToggle />}
          <span className="num text-xs text-slate-400">
            {inWindow.length} of {launches.length}
            {risky > 0 && <span className="text-red-400"> · {risky} with red flags</span>}
          </span>
          <SearchPill value={search} onChange={setSearch} placeholder="Search name, ticker, CA, @handle…" />
          {controls}
        </div>
      </div>

      {cards.length ? (
        <>
          {!inWindow.length && <p className="text-center text-xs text-slate-400">Nothing in this time window: the faded cards are outside it.</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map(({ l, dim }) => (
              <LaunchCard key={l.id} launch={l} now={now} dimmed={dim} onOpen={() => setSelectedId(l.id)} onRetry={retry} />
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-2xl bg-slate-900/30 p-12 text-center text-sm text-slate-400">{win === 'watch' && launches.length ? 'Nothing starred here yet: tap ☆ on a card to add it to your watchlist.' : launches.length ? 'Nothing matches these filters right now.' : EMPTY[mode]}</div>
      )}

      {selected && <LaunchModal launch={selected} onClose={closeModal} />}
    </section>
  );
}
