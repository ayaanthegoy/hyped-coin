/**
 * Pump.fun screen as a trader terminal (brief: docs/design terminal references). Top bar; three columns (New,
 * Final stretch, Graduated), each with its own filters, sort and scroll; a 372 px right rail with the signals feed
 * and trades tape; a status bar. Columns re-sort live and hold their order while the pointer or focus is inside.
 * Filters, sort and presets per column are kept in this browser and travel in the link; a coin's pop-up has its own
 * URL (/coin/<mint>). Freeze stops every update.
 *
 * Widths: 1280+ columns and rail; 900-1279 columns, rail as a drawer; under 900 the columns become tabs.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBoardFeed } from '../../hooks/useBoardFeed';
import { type BoardSetup, type ColumnKey, decodeSetup, defaultSetup, encodeSetup, SORTS, type SortKey } from '../../lib/boardFilters';
import { capNote } from '../../lib/display';
import { displayName, TIER_OPTIONS, type TierFilter } from '../../lib/coinView';
import { columnLists, feedEvents, mergeFeed, STAGES, trapTotal, type FeedEvent, type FeedMemory } from '../../lib/terminal';
import { usePlan } from '../../lib/plan';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { cn } from '../../ui/cn';
import { Segmented } from '../../ui/Tabs';
import { useToast } from '../../ui/Toast';
import type { MenuItem } from '../../ui/Menu';
import { AlertsModal } from '../AlertsModal';
import { FilterPanel } from '../board/FilterPanel';
import type { Unit } from '../board/format';
import { ChannelTrustPage, MethodologyPage, TopSignals } from '../Signals';
import { Column } from '../terminal/Column';
import { RightRail } from '../terminal/RightRail';
import { StatusBar } from '../terminal/StatusBar';
import { TopBar, type Section } from '../terminal/TopBar';
import { CoinPopup } from './CoinPopup';
import { CoinTable } from './CoinTable';
import { decodeView, defaultView, encodeView as enc, type ViewSetup } from './viewSetup';

type Preset = { name: string; setup: BoardSetup; view?: ViewSetup };
/** v2 (20 Dec): new defaults (New sorted by signal then activity, traps hidden); older saved setups are not reused. */
const SETUP_KEY = 'hc-board-setup-v2';
const VIEW_KEY = 'hc-board-view-v2';
const PRESETS_KEY = 'hc-board-presets';
const UNIT_KEY = 'hc-board-unit';
const TABLE_STEP = 100;

function hashPart(key: string): string | null {
  const m = window.location.hash.match(new RegExp(`${key}=([^&]+)`));
  return m ? m[1] : null;
}
function load<T>(key: string, hashKey: string, parse: (s: string) => T | null, fallback: () => T): T {
  const h = hashPart(hashKey);
  if (h) {
    const v = parse(h);
    if (v) return v;
  }
  try {
    const s = localStorage.getItem(key);
    if (s) return parse(s) ?? fallback();
  } catch {
    /* storage blocked */
  }
  return fallback();
}
const save = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};
const coinFromPath = () => /^\/coin\/([1-9A-HJ-NP-Za-km-z]{20,64})\/?$/.exec(window.location.pathname)?.[1] ?? null;

function useMedia(q: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return on;
}

export function CoinsScreen({ nav }: { nav?: ReactNode; footerLinks?: ReactNode }) {
  const feed = useBoardFeed();
  const { data, now, frozen } = feed;
  const { info, upgradeLink } = usePlan();
  const { show } = useToast();
  const [setup, setSetup] = useState<BoardSetup>(() => load(SETUP_KEY, 'board', decodeSetup, defaultSetup));
  const [view, setView] = useState<ViewSetup>(() => load(VIEW_KEY, 'view', (s) => decodeView(s), defaultView));
  const [presets, setPresets] = useState<Preset[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PRESETS_KEY) ?? '[]') as Preset[];
    } catch {
      return [];
    }
  });
  const [presetName, setPresetName] = useState('');
  const [unit, setUnit] = useState<Unit>(() => (localStorage.getItem(UNIT_KEY) === 'sol' ? 'sol' : 'usd'));
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<Section>('pulse');
  const [filterCol, setFilterCol] = useState<ColumnKey | null>(null);
  const [alerts, setAlerts] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [tableLimit, setTableLimit] = useState(TABLE_STEP);
  const [openMint, setOpenMint] = useState<string | null>(coinFromPath);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const memory = useRef<FeedMemory>(new Map());
  const firstFeed = useRef(true);
  const orders = useRef<Record<ColumnKey, { current: string[] | null }>>({ new: { current: null }, stretch: { current: null }, graduated: { current: null } });
  const searchRef = useRef<HTMLInputElement>(null);
  const columns = useMedia('(min-width: 900px)');
  const railInline = useMedia('(min-width: 1280px)');
  const safetyLocked = info ? !info.safety : false;
  const stage = view.stage;

  // Setup and view in this browser and in the link.
  useEffect(() => {
    const s = encodeSetup(setup);
    const v = enc(view);
    save(SETUP_KEY, s);
    save(VIEW_KEY, v);
    const parts = [s !== encodeSetup(defaultSetup()) ? `board=${s}` : '', v !== enc(defaultView()) ? `view=${v}` : ''].filter(Boolean);
    const base = window.location.href.split('#')[0];
    window.history.replaceState(window.history.state, '', parts.length ? `${base}#${parts.join('&')}` : base);
  }, [setup, view]);
  useEffect(() => save(UNIT_KEY, unit), [unit]);

  // "/" focuses search unless the reader is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      setSection('pulse');
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Pop-up URL: /coin/<mint>; Back closes it.
  useEffect(() => {
    const onPop = () => setOpenMint(coinFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const openCoin = useCallback((mint: string) => {
    window.history.pushState({ coin: mint }, '', `/coin/${mint}${window.location.hash}`);
    setOpenMint(mint);
  }, []);
  const closeCoin = useCallback(() => {
    if (window.history.state?.coin) window.history.back();
    else window.history.replaceState(null, '', `/${window.location.hash}`);
    setOpenMint(null);
  }, []);

  // Signals feed: real board changes only (lib/terminal feedEvents).
  useEffect(() => {
    if (!data) return;
    const fresh = feedEvents(data.rows, now, memory.current, firstFeed.current, displayName);
    firstFeed.current = false;
    setEvents((f) => mergeFeed(f, fresh, 40));
  }, [data, now]);

  const rows = data?.rows ?? [];
  const lists = useMemo(
    () => columnLists(rows, setup, view, query, now, (m) => feed.history.get(m)),
    [rows, setup, view.tier, view.showTraps, view.activeOnly, query, now], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const byMint = useMemo(() => new Map(rows.map((r) => [r.mint, r])), [rows]);
  // Coins on screen (any column's current order) and the open coin keep their history if they leave the board.
  feed.setShown(new Set([...Object.values(orders.current).flatMap((o) => o.current ?? []), ...(openMint ? [openMint] : [])]));
  const trapsHidden = view.showTraps ? 0 : STAGES.reduce((a, s) => a + trapTotal(lists[s.key].traps), 0);

  const updateCol = (k: ColumnKey, patch: Partial<BoardSetup[ColumnKey]>) => setSetup((s) => ({ ...s, [k]: { ...s[k], ...patch } }));
  const onFilters = useCallback((k: ColumnKey) => setFilterCol(k), []);
  const savePresets = (next: Preset[]) => {
    setPresets(next);
    save(PRESETS_KEY, JSON.stringify(next));
  };
  const copyLink = () =>
    navigator.clipboard
      .writeText(window.location.href.replace(/\/coin\/[^/#]+/, ''))
      .then(() => show('Link copied: it opens the board with these filters'))
      .catch(() => show('Could not copy: your browser blocked clipboard access'));
  const menu: MenuItem[] = [
    ...(info && info.plan !== 'elite' ? [{ kind: 'action' as const, label: `Upgrade to ${info.plan === 'free' ? 'Pro' : 'Elite'}`, onSelect: () => window.location.assign(upgradeLink(info.plan === 'free' ? 'pro' : 'elite')) }] : []),
    { kind: 'action', label: 'Copy link to this view', onSelect: copyLink },
    { kind: 'action', label: 'Filters for this column', onSelect: () => setFilterCol(stage) },
  ];
  const openRow = openMint ? byMint.get(openMint) ?? feed.lastRows.get(openMint) ?? null : null;
  const connState = feed.error ? 'error' : frozen ? 'frozen' : data ? 'connected' : 'connecting';
  const tabMode = !columns || view.layout === 'table';

  const colProps = (k: ColumnKey) => {
    const s = STAGES.find((x) => x.key === k)!;
    return {
      stage: k,
      title: s.title,
      hint: s.hint,
      list: lists[k],
      setup: setup[k],
      showTraps: view.showTraps,
      byMint,
      lastRows: feed.lastRows,
      history: feed.history,
      openedAt: feed.openedAt,
      now,
      unit,
      solUsd: data?.solUsd ?? null,
      safetyLocked,
      onOpen: openCoin,
      onFilters,
      frozen,
      orderRef: orders.current[k],
    };
  };

  const skeleton = (
    <div role="status" aria-busy="true" className="space-y-2 p-2">
      <span className="sr-only">Loading coins</span>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} aria-hidden className="h-[132px] rounded border border-line bg-surface" />
      ))}
    </div>
  );

  const board = !data ? (
    feed.error ? (
      <p role="alert" className="m-3 rounded border border-down/60 bg-danger-soft p-4 text-sm text-down">
        ✕ {feed.error}
      </p>
    ) : tabMode ? (
      skeleton
    ) : (
      <div className="grid min-h-0 flex-1 grid-cols-3">
        {STAGES.map((s) => (
          <div key={s.key} className="border-r border-line last:border-r-0">
            <div className="flex h-[38px] items-center border-b border-line px-3 text-sm font-semibold">{s.title}</div>
            {skeleton}
          </div>
        ))}
      </div>
    )
  ) : tabMode ? (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Stage" className="flex shrink-0 border-b border-line bg-bg-2 px-1">
        {STAGES.map((s, i) => (
          <button
            key={s.key}
            role="tab"
            id={`tab-${s.key}`}
            aria-selected={stage === s.key}
            aria-controls="stage-panel"
            tabIndex={stage === s.key ? 0 : -1}
            onClick={() => setView((v) => ({ ...v, stage: s.key }))}
            onKeyDown={(e) => {
              const n = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : null;
              if (n === null) return;
              e.preventDefault();
              setView((v) => ({ ...v, stage: STAGES[n].key }));
              document.getElementById(`tab-${STAGES[n].key}`)?.focus();
            }}
            className={cn('tap -mb-px h-10 flex-1 whitespace-nowrap border-b-2 px-2 text-sm', stage === s.key ? 'border-accent font-semibold text-fg' : 'border-transparent text-muted hover:text-fg')}
          >
            {s.title} <span className="num font-mono text-2xs text-subtle">{lists[s.key].sorted.length}</span>
          </button>
        ))}
      </div>
      <div id="stage-panel" role="tabpanel" aria-labelledby={`tab-${stage}`} className="flex min-h-0 flex-1 flex-col">
        {view.layout === 'table' ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <CoinTable
              rows={lists[stage].sorted.slice(0, tableLimit)}
              history={feed.history}
              now={now}
              unit={unit}
              solUsd={data.solUsd}
              safetyLocked={safetyLocked}
              caption={`${STAGES.find((s) => s.key === stage)!.title} coins`}
              onOpen={openCoin}
            />
            {lists[stage].sorted.length > tableLimit && (
              <Button size="sm" className="mt-2 w-full" onClick={() => setTableLimit((n) => n + TABLE_STEP)}>
                Show {TABLE_STEP} more
              </Button>
            )}
          </div>
        ) : (
          <Column key={stage} {...colProps(stage)} header={false} />
        )}
      </div>
    </div>
  ) : (
    <div className="grid min-h-0 flex-1 grid-cols-3">
      {STAGES.map((s) => (
        <Column key={s.key} {...colProps(s.key)} />
      ))}
    </div>
  );

  const rail = <RightRail feed={events} loaded={Boolean(data)} onOpen={openCoin} />;
  const fc = filterCol ? setup[filterCol] : null;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar
        section={section}
        onSection={setSection}
        query={query}
        onQuery={(q) => {
          setQuery(q);
          setSection('pulse');
        }}
        searchRef={searchRef}
        solUsd={data?.solUsd ?? null}
        solUsdAt={data?.solUsdAt ?? null}
        latencyMs={feed.latencyMs}
        live={connState === 'connected'}
        onAlerts={() => setAlerts(true)}
        alertsNeedElite={Boolean(info && !info.alerts)}
        menu={menu}
        nav={nav}
        rail={
          !railInline && section === 'pulse' ? (
            <button type="button" aria-expanded={railOpen} aria-controls="rail-drawer" onClick={() => setRailOpen((o) => !o)} className={cn('tap h-[30px] whitespace-nowrap rounded border px-2.5 font-sans text-sm', railOpen ? 'border-line-input bg-raised text-fg' : 'border-line-strong text-muted hover:text-fg')}>
              Feed{events.length ? ` · ${events.length}` : ''}
            </button>
          ) : undefined
        }
      />

      {section === 'pulse' ? (
        <div className="relative flex min-h-0 flex-1">
          <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col focus:outline-none">
            <h1 className="sr-only">Pump.fun coins</h1>
            {data && data.tradeFeed === false && (
              <p role="status" className="shrink-0 border-b border-line bg-warning-soft px-3 py-1.5 text-xs text-warning">
                ! The live trade feed is reconnecting. Prices still update, but 5-minute volume, buys and sells, and wallet numbers are paused until it is back.
              </p>
            )}
            {stage === 'new' && tabMode && capNote(data?.newestCap, data?.tracked) && <p className="shrink-0 px-3 py-1 text-2xs text-subtle">{capNote(data?.newestCap, data?.tracked)}</p>}
            {board}
          </main>
          {railInline ? (
            <aside aria-label="Signals and trades" className="hidden w-[372px] shrink-0 border-l border-line min-[1280px]:block">
              {rail}
            </aside>
          ) : (
            railOpen && (
              <aside
                id="rail-drawer"
                aria-label="Signals and trades"
                className="absolute inset-y-0 right-0 z-drawer w-full max-w-[372px] border-l border-line-strong"
                onKeyDown={(e) => e.key === 'Escape' && setRailOpen(false)}
              >
                <button type="button" onClick={() => setRailOpen(false)} className="tap absolute right-2 top-1.5 z-10 h-[26px] rounded border border-line-strong bg-bg-2 px-2 text-xs text-muted hover:text-fg">
                  Close
                </button>
                {rail}
              </aside>
            )
          )}
        </div>
      ) : (
        <main id="main" tabIndex={0} aria-label="Page content" className="min-h-0 flex-1 overflow-y-auto focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
          {section === 'signals' && (
            <section className="mx-auto w-full max-w-4xl space-y-3 p-4 sm:p-6">
              <h1 className="text-xl font-semibold">Signals</h1>
              <p className="text-sm text-muted">Coins at a current signal, from the server’s list (refreshes every 15 s). In testing, 44% of coins at 95 doubled within 24 h. Most did not.</p>
              <TopSignals onOpenMint={openCoin} />
            </section>
          )}
          {section !== 'signals' && <h1 className="sr-only">{section === 'callers' ? 'Callers' : 'Track record'}</h1>}
          {section === 'callers' && <ChannelTrustPage inline onClose={() => setSection('pulse')} />}
          {section === 'record' && <MethodologyPage inline onClose={() => setSection('pulse')} />}
        </main>
      )}

      <StatusBar
        state={connState}
        updatedAt={data ? now : null}
        tracked={data?.tracked ?? null}
        onBoard={rows.length}
        trapsHidden={trapsHidden}
        frozen={frozen}
        onFreeze={() => feed.setFrozen(!frozen)}
        unit={unit}
        onUnit={setUnit}
        layout={view.layout}
        onLayout={(l) => setView((v) => ({ ...v, layout: l }))}
      />

      {filterCol && fc && (
        <FilterPanel
          title={STAGES.find((s) => s.key === filterCol)!.title}
          filters={fc.filters}
          onChange={(f) => updateCol(filterCol, { filters: f })}
          onApplyAll={() => setSetup((s) => ({ new: { ...s.new, filters: fc.filters }, stretch: { ...s.stretch, filters: fc.filters }, graduated: { ...s.graduated, filters: fc.filters } }))}
          onClose={() => setFilterCol(null)}
          shown={lists[filterCol].sorted.length}
          total={lists[filterCol].total}
        >
          <section className="space-y-3">
            <h3 className="label-caps text-subtle">View</h3>
            <label className="flex items-center justify-between gap-3 text-sm">
              Sort by
              <select value={fc.sort} onChange={(e) => updateCol(filterCol, { sort: e.target.value as SortKey })} className="tap h-8 rounded border border-line-input bg-bg px-2 text-sm">
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <Segmented
              label="Signal"
              value={String(view.tier)}
              onChange={(t) => setView((v) => ({ ...v, tier: Number(t) as TierFilter }))}
              options={TIER_OPTIONS.map((t) => ({ value: String(t), label: t ? `${t}+` : 'Any' }))}
            />
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" checked={view.activeOnly} onChange={(e) => setView((v) => ({ ...v, activeOnly: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[rgb(var(--c-accent))]" />
              <span>
                Active only
                <span className="block text-xs text-subtle">At least one trade in about the last 5 minutes.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" checked={view.showTraps} onChange={(e) => setView((v) => ({ ...v, showTraps: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[rgb(var(--c-accent))]" />
              <span>
                Show traps
                <span className="block text-xs text-subtle">Collapsed coins, coins with red flags, and dead coins (no trades and no volume in 5 minutes, only where the trade feed can tell). Hidden by default.</span>
              </span>
            </label>
            <p className="text-xs text-subtle">Signal, Active only and Show traps apply to all three columns.</p>
          </section>
          <section className="space-y-2">
            <h3 className="label-caps text-subtle">Presets</h3>
            <div className="flex gap-2">
              <input
                aria-label="Preset name"
                placeholder="Name this setup"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                className="tap h-8 min-w-0 flex-1 rounded border border-line-input bg-bg px-2 text-sm placeholder:text-subtle"
              />
              <Button
                size="sm"
                disabled={!presetName.trim()}
                onClick={() => {
                  const n = presetName.trim();
                  savePresets([...presets.filter((p) => p.name !== n), { name: n, setup, view }]);
                  setPresetName('');
                }}
              >
                Save
              </Button>
            </div>
            {presets.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <li key={p.name} className="inline-flex items-center rounded-chip border border-line-strong">
                    <button
                      type="button"
                      className="tap min-h-8 px-2 text-sm hover:underline"
                      onClick={() => {
                        setSetup(p.setup);
                        if (p.view) setView(p.view);
                      }}
                    >
                      {p.name}
                    </button>
                    <button type="button" aria-label={`Delete preset ${p.name}`} className="tap min-h-8 px-2 text-subtle hover:text-fg" onClick={() => savePresets(presets.filter((x) => x.name !== p.name))}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSetup(defaultSetup());
                setView((v) => ({ ...defaultView(), stage: v.stage, layout: v.layout, showTraps: v.showTraps, activeOnly: v.activeOnly }));
              }}
            >
              Reset all filters
            </Button>
          </section>
        </FilterPanel>
      )}

      {alerts && <AlertsModal onClose={() => setAlerts(false)} />}

      {openMint &&
        (openRow ? (
          <CoinPopup row={openRow} history={feed.history.get(openMint)} ver={feed.history.get(openMint)?.ver ?? 0} openedAt={feed.openedAt} now={now} unit={unit} solUsd={data?.solUsd ?? null} frozen={frozen} onClose={closeCoin} />
        ) : data ? (
          <MissingCoin mint={openMint} onClose={closeCoin} />
        ) : null)}
    </div>
  );
}

/** A linked coin that isn't on the board right now. */
function MissingCoin({ mint, onClose }: { mint: string; onClose: () => void }) {
  return (
    <Dialog title="Coin not on the board" onClose={onClose}>
      <p className="text-sm text-muted">This coin isn't on the board right now (it may be older than 24 hours or too small to track).</p>
      <a href={`https://pump.fun/coin/${mint}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-8 items-center text-sm text-fg underline">
        Open it on pump.fun ↗
      </a>
    </Dialog>
  );
}
