import { matchesQuery } from './lib/display';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ScanMode } from '../../shared/types';
import { FilterBar, type Filters } from './components/FilterBar';
import { Header } from './components/Header';
import { LaunchView } from './components/LaunchView';
import { ModeTabs } from './components/ModeTabs';
import { ScanControls } from './components/ScanControls';
import { SecurityModal } from './components/SecurityModal';
import { AGE_STOPS, fullRange, inRange, type Range, TimeRangeSlider } from './components/TimeRangeSlider';
import { TokenCard } from './components/TokenCard';
import { useLiveFeed } from './hooks/useLiveFeed';
import { useNow } from './hooks/useNow';
import { useWatchlist } from './lib/watchlist';
import { usePlan } from './lib/plan';
import { LockedPanel } from './components/Locked';
import { ChannelTrustPage, MethodologyPage } from './components/Signals';
import { CoinsScreen } from './components/coins/CoinsScreen';
import { BootSkeleton } from './components/terminal/BootSkeleton';
import { visibleModes } from './lib/flags';
import { SkipLink } from './ui/States';

const MODE_KEY = 'hc-mode';

export default function App() {
  const { info, canOpen } = usePlan();
  // Each dashboard has its own tab, remembered per browser. Locked tabs can be opened (they show the upgrade panel) but aren't remembered.
  const [mode, setModeState] = useState<ScanMode | null>(null);
  useEffect(() => {
    if (!info) return;
    setModeState((cur) => {
      if (cur) return cur;
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(MODE_KEY);
      } catch {
        /* storage blocked */
      }
      const modes = visibleModes(info.modes);
      return saved && modes.includes(saved as ScanMode) ? (saved as ScanMode) : modes[0] ?? 'pumpfun';
    });
  }, [info]);
  const setMode = useCallback(
    (m: ScanMode) => {
      setModeState(m);
      if (canOpen(m)) {
        try {
          localStorage.setItem(MODE_KEY, m);
        } catch {
          /* storage blocked */
        }
      }
    },
    [canOpen],
  );
  const { snapshot, state } = useLiveFeed(mode, info ? `${info.plan}:${info.signedIn}` : '');
  const [filters, setFilters] = useState<Filters>({ chain: 'all', highHypeOnly: false, minSafety: 0, search: '' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState<'trust' | 'method' | null>(null);
  const closePage = useCallback(() => setPage(null), []);
  const [range, setRange] = useState<Range>(() => fullRange(AGE_STOPS));
  const now = useNow(5_000);
  const { ids: watched } = useWatchlist();
  const closeModal = useCallback(() => setSelectedId(null), []);

  const allTokens = snapshot?.tokens ?? [];
  // Right after a switch the snapshot may still hold the previous mode's launches.
  const launches = snapshot && snapshot.mode === mode ? snapshot.launches : [];

  // Server already sorts by velocity; filtering keeps that order. The time slider dims
  // (rather than removes) coins outside its window: matches first, faded ones after.
  const { cards, tokens } = useMemo(() => {
    const base = allTokens.filter(
      (t) =>
        (filters.chain === 'all' || t.chain === filters.chain) &&
        (!filters.highHypeOnly || t.hype.isHighHype) &&
        (!filters.watchOnly || watched.has(t.id)) &&
        (!filters.minSafety || t.safety?.grade !== 'red') &&
        matchesQuery(filters.search, [t.name, t.symbol, t.address, t.projectHandle]),
    );
    const yes = base.filter((t) => inRange(t.firstSeenAt, AGE_STOPS, range, now));
    const no = base.filter((t) => !inRange(t.firstSeenAt, AGE_STOPS, range, now));
    return { cards: [...yes.map((t) => ({ t, dim: false })), ...no.map((t) => ({ t, dim: true }))], tokens: yes };
  }, [allTokens, filters, watched, range, now]);

  const controls = <ScanControls mode={mode} lastScanAt={snapshot?.stats.lastScanAt ?? null} />;

  // Look the selected token up in the live snapshot so the modal updates too.
  const selected = selectedId ? allTokens.find((t) => t.id === selectedId) ?? null : null;

  const locked = snapshot && snapshot.mode === mode ? snapshot.locked : null;
  const nav = visibleModes(info?.modes ?? []).length > 1 ? <ModeTabs mode={mode} onChanged={setMode} /> : null;
  const pageLinks = (
    <>
      <button onClick={() => setPage('trust')} className="min-h-6 text-subtle underline hover:text-fg">
        Channel trust
      </button>
      <button onClick={() => setPage('method')} className="min-h-6 text-subtle underline hover:text-fg">
        Methodology
      </button>
    </>
  );
  const pages = (
    <>
      {page === 'trust' && <ChannelTrustPage onClose={closePage} />}
      {page === 'method' && <MethodologyPage onClose={closePage} />}
    </>
  );

  // Until the plan is known, the screen isn't: show the terminal's frame (never the older dashboard) first.
  if (mode === null) return <BootSkeleton />;

  // Pump.fun: the coin tiles screen has its own header, main and footer.
  if (mode === 'pumpfun' && !(locked && locked.requiredPlan !== 'free')) {
    return (
      <>
        <SkipLink />
        <CoinsScreen nav={nav} footerLinks={pageLinks} />
        {pages}
      </>
    );
  }

  return (
    <>
    <SkipLink />
    <div className="relative z-10 mx-auto max-w-[1720px] space-y-4 px-4 py-3 sm:px-6 lg:px-8">
      <Header
        stats={snapshot?.stats ?? null}
        state={state}
        mode={mode}
        launches={launches}
        safetyLocked={info ? !info.safety : false}
        nav={nav}
        links={
          <>
            <button onClick={() => setPage('trust')} className="text-ink-400 hover:text-ink-100">
              Channel trust
            </button>
            <button onClick={() => setPage('method')} className="text-ink-400 hover:text-ink-100">
              Methodology
            </button>
          </>
        }
      />

      <main id="main" tabIndex={-1} className="space-y-4 focus:outline-none">
      {mode && locked && locked.requiredPlan !== 'free' ? (
        <LockedPanel mode={mode} requiredPlan={locked.requiredPlan} />
      ) : mode && mode !== 'hype' && mode !== 'pumpfun' ? (
        <LaunchView key={mode} mode={mode} launches={launches} error={snapshot?.mode === mode ? snapshot.launchSourceError : null} controls={controls} />
      ) : (
        <section className="space-y-4">
          <TimeRangeSlider
            stops={AGE_STOPS}
            value={range}
            onChange={setRange}
            title="First seen"
            caption="when the scanner first spotted the coin"
            summary={(from, to) => `Coins first seen between ${from} and ${to}`}
          />
          <FilterBar filters={filters} onChange={setFilters} shown={tokens.length} total={allTokens.length} controls={controls} />

          {!snapshot ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="hc-skeleton h-[300px] rounded-2xl" />
              ))}
            </div>
          ) : cards.length ? (
            <>
              {!tokens.length && <p className="text-center text-xs text-slate-400">Nothing in this time window: the faded cards are outside it.</p>}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {cards.map(({ t, dim }, i) => (
                  <TokenCard key={t.id} token={t} rank={i + 1} dimmed={dim} onOpen={() => setSelectedId(t.id)} />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-slate-900/30 p-12 text-center text-sm text-slate-400">
              {allTokens.length ? 'No tokens match these filters.' : 'Scanning X for new tokens… the first results appear after one scan cycle.'}
            </div>
          )}
        </section>
      )}

      </main>

      {selected && <SecurityModal token={selected} onClose={closeModal} />}
      {pages}
    </div>
    </>
  );
}
