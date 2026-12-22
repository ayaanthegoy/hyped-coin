/**
 * Pump.fun screen as a trader terminal. Top bar (sections, search, scan control, Alerts, Settings); a "Paused" bar
 * while no automatic updates come; the columns (On the curve, Final stretch, Graduated: shown and ordered per Settings), each
 * with its own filters, sort, presets and scroll; a 372 px right rail with the signals feed and trades tape; a
 * status bar. Columns re-sort live and hold their order while the pointer or focus is inside. Filters and the view
 * are kept in this browser and travel in the link; a coin's pop-up has its own URL (/coin/<mint>).
 *
 * Widths: 1280+ columns and rail; 900-1279 columns, rail as a drawer; under 900 the columns become tabs.
 * Keys: / search, R scan now, Space freeze, Esc closes panels (cards: arrows, Enter, "." actions; see Column).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { useAlerts } from '../../hooks/useAlerts';
import { useBoardFeed } from '../../hooks/useBoardFeed';
import { setFlashEnabled } from '../../hooks/useLive';
import { decodeSetup, defaultColumn, defaultSetup, encodeSetup, parsePresets, removeChip, type BoardSetup, type ColumnKey, type ColumnSetup, type Preset } from '../../lib/boardFilters';
import { capNote } from '../../lib/display';
import { displayName } from '../../lib/coinView';
import { gapMs, isPaused } from '../../lib/scan';
import { defaultSettings, hideCoin, loadSettings, saveSettings, unhideCoin, visibleColumns, type Settings } from '../../lib/settings';
import { columnLists, feedEvents, mergeFeed, STAGES, trapTotal, type FeedEvent, type FeedMemory } from '../../lib/terminal';
import { usePlan } from '../../lib/plan';
import { toggleCoin, useWatchlist, watchedMints } from '../../lib/watchlist';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { cn } from '../../ui/cn';
import { useToast } from '../../ui/Toast';
import { AlertsModal } from '../AlertsModal';
import { ChannelTrustPage, MethodologyPage, TopSignals } from '../Signals';
import { AlertsPanel } from '../terminal/AlertsPanel';
import { Column } from '../terminal/Column';
import type { CardAction } from '../terminal/CoinCard';
import { FilterPanel } from '../terminal/FilterPanel';
import { RightRail } from '../terminal/RightRail';
import { PausedBar, ScanControl } from '../terminal/ScanControl';
import { SettingsPanel } from '../terminal/SettingsPanel';
import { StatusBar } from '../terminal/StatusBar';
import { TopBar, type Section } from '../terminal/TopBar';
import { CoinPopup } from './CoinPopup';
import { CoinTable } from './CoinTable';
import { decodeView, defaultView, encodeView as enc, type ViewSetup } from './viewSetup';

/** v5 (round 4, 22 Dec): setups carry a version; older saved setups and links fall back to the current defaults. */
const SETUP_KEY = 'hc-board-setup-v5';
const VIEW_KEY = 'hc-board-view-v3';
const PRESETS_KEY = 'hc-board-presets-v2';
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
const readKey = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const coinFromPath = () => /^\/coin\/([1-9A-HJ-NP-Za-km-z]{20,64})\/?$/.exec(window.location.pathname)?.[1] ?? null;
const typing = (t: EventTarget | null) => Boolean((t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]'));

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
  const { ids: watchIds, toggle: toggleWatchId } = useWatchlist();
  const watched = useMemo(() => watchedMints(watchIds), [watchIds]);
  const toggleWatch = useCallback((mint: string) => toggleCoin(watchIds, toggleWatchId, mint), [watchIds, toggleWatchId]);
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [setup, setSetup] = useState<BoardSetup>(() => load(SETUP_KEY, 'board', decodeSetup, defaultSetup));
  const [view, setView] = useState<ViewSetup>(() => load(VIEW_KEY, 'view', (s) => decodeView(s), defaultView));
  const [presets, setPresetsState] = useState<Preset[]>(() => parsePresets(readKey(PRESETS_KEY)));
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<Section>('pulse');
  const [filterAt, setFilterAt] = useState<{ col: ColumnKey; field: string | null } | null>(null);
  const [alertsFor, setAlertsFor] = useState<{ coin: { mint: string; name: string } | null } | null>(null);
  const [serverAlerts, setServerAlerts] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [railSeenAt, setRailSeenAt] = useState(() => Date.now());
  const [tableLimit, setTableLimit] = useState(TABLE_STEP);
  const [openMint, setOpenMint] = useState<string | null>(coinFromPath);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const memory = useRef<FeedMemory>(new Map());
  const firstFeed = useRef(true);
  const orders = useRef<Record<ColumnKey, { current: string[] | null }>>({ new: { current: null }, stretch: { current: null }, graduated: { current: null } });
  const searchRef = useRef<HTMLInputElement>(null);
  const columns = useMedia('(min-width: 900px)');
  const wide = useMedia('(min-width: 1280px)');
  const railInline = wide && settings.rail;
  const safetyLocked = info ? !info.safety : false;
  const stage = view.stage;
  const unit = settings.unit;

  const setSettings = useCallback((s: Settings) => {
    setSettingsState(s);
    saveSettings(s);
  }, []);
  useEffect(() => setFlashEnabled(settings.flash), [settings.flash]);
  const setPresets = (p: Preset[]) => {
    setPresetsState(p);
    save(PRESETS_KEY, JSON.stringify(p));
  };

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

  const anyPanel = Boolean(filterAt || alertsFor || settingsOpen || serverAlerts || openMint);
  // Keys: "/" search, R scan now, Space freeze. Never while typing; Space never on a focused control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === '/') {
        e.preventDefault();
        setSection('pulse');
        searchRef.current?.focus();
      } else if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
        e.preventDefault();
        feed.scanNow();
      } else if (e.key === ' ' && !anyPanel && !(e.target as HTMLElement).closest('button, a, [role="tab"], [role="menuitem"], [role="radio"], summary')) {
        e.preventDefault();
        feed.setFrozen(!feed.frozen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feed, anyPanel]);

  // Signals feed: real board changes only (lib/terminal feedEvents).
  useEffect(() => {
    if (!data) return;
    const fresh = feedEvents(data.rows, now, memory.current, firstFeed.current, displayName);
    firstFeed.current = false;
    setEvents((f) => mergeFeed(f, fresh, 40));
  }, [data, now]);

  const rows = data?.rows ?? [];
  const historyOf = useCallback((m: string) => feed.history.get(m), [feed.history]);
  const hiddenCoins = useMemo(() => new Set(settings.hiddenCoins.map((h) => h.mint)), [settings.hiddenCoins]);
  const lists = useMemo(
    () => columnLists(rows, setup, query, now, historyOf, { feedUp: data?.tradeFeed ?? null, gap: gapMs(feed.mode), safetyLocked, hiddenCoins, only: view.watchOnly ? watched : null }),
    [rows, setup, query, now, feed.mode, safetyLocked, hiddenCoins, view.watchOnly, watched], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const byMint = useMemo(() => new Map(rows.map((r) => [r.mint, r])), [rows]);
  // Coins on screen (any column's current order) and the open coin keep their history if they leave the board.
  feed.setShown(new Set([...Object.values(orders.current).flatMap((o) => o.current ?? []), ...(openMint ? [openMint] : [])]));
  const shownCols = visibleColumns(settings);
  const trapsHidden = shownCols.reduce((a, k) => a + trapTotal(lists[k].traps), 0);

  const alerts = useAlerts({ rows: data?.rows ?? null, now, watched, historyOf, sound: settings.sound, toast: show, onOpen: openCoin });

  const updateCol = (k: ColumnKey, s: ColumnSetup) => setSetup((x) => ({ ...x, [k]: s }));
  const onFilters = useCallback((k: ColumnKey, field: string | null) => setFilterAt({ col: k, field }), []);
  const onRemoveChip = useCallback((k: ColumnKey, id: string) => setSetup((x) => ({ ...x, [k]: { ...x[k], filters: removeChip(x[k].filters, id) } })), []);
  const onClearFilters = useCallback((k: ColumnKey) => setSetup((x) => ({ ...x, [k]: defaultColumn(k) })), []);
  const copyLink = () =>
    navigator.clipboard
      .writeText(window.location.href.replace(/\/coin\/[^/#]+/, ''))
      .then(() => show('Link copied: it opens the board with these filters'))
      .catch(() => show('Could not copy: your browser blocked clipboard access'));

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onAction = useCallback(
    (a: CardAction, r: BoardRow) => {
      const name = displayName(r);
      if (a === 'watch') {
        toggleWatch(r.mint);
        show(watched.has(r.mint) ? `Removed ${name} from your watchlist` : `Watching ${name}`);
      } else if (a === 'hide') {
        setSettings(hideCoin(settingsRef.current, r.mint, name));
        show(`Hid ${name}. Unhide it in Settings.`, { label: 'Undo', run: () => setSettings(unhideCoin(settingsRef.current, r.mint)) });
      } else if (a === 'copy') {
        navigator.clipboard
          .writeText(r.mint)
          .then(() => show(`Copied ${name}’s address`))
          .catch(() => show('Could not copy: your browser blocked clipboard access'));
      } else if (a === 'pump') window.open(`https://pump.fun/coin/${r.mint}`, '_blank', 'noopener,noreferrer');
      else if (a === 'alert') setAlertsFor({ coin: { mint: r.mint, name } });
    },
    [toggleWatch, watched, show, setSettings],
  );

  const openRow = openMint ? byMint.get(openMint) ?? feed.lastRows.get(openMint) ?? null : null;
  const connState = feed.error ? 'error' : frozen ? 'frozen' : data ? 'connected' : 'connecting';
  const tabMode = !columns || view.layout === 'table';
  const tabStages = STAGES.filter((s) => shownCols.includes(s.key)).sort((a, b) => shownCols.indexOf(a.key) - shownCols.indexOf(b.key));
  const curStage = shownCols.includes(stage) ? stage : shownCols[0];
  const paused = isPaused(feed.mode, frozen);
  const freshEvents = events.filter((e) => e.t > railSeenAt).length;

  const colProps = (k: ColumnKey) => {
    const s = STAGES.find((x) => x.key === k)!;
    return {
      stage: k,
      title: s.title,
      hint: s.hint,
      list: lists[k],
      setup: setup[k],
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
      onRemoveChip,
      onClearFilters,
      onAction,
      watched,
      density: settings.density,
      candleMs: settings.cardCandleMs,
      frozen,
      orderRef: orders.current[k],
      watchOnly: view.watchOnly,
      holdOnHover: settings.holdOnHover,
    };
  };

  const skeleton = (
    <div role="status" aria-busy="true" className="space-y-2 p-2">
      <span className="sr-only">Loading coins</span>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} aria-hidden className={cn('rounded border border-line bg-surface', settings.density === 'compact' ? 'h-[96px]' : 'h-[132px]')} />
      ))}
    </div>
  );
  const gridCols = shownCols.length === 1 ? 'grid-cols-1' : shownCols.length === 2 ? 'grid-cols-2' : 'grid-cols-3';

  const board = !data ? (
    feed.error ? (
      <p role="alert" className="m-3 rounded border border-down/60 bg-danger-soft p-4 text-sm text-down">
        ✕ {feed.error}{' '}
        <button type="button" className="underline" onClick={feed.scanNow}>
          Try again
        </button>
      </p>
    ) : tabMode ? (
      skeleton
    ) : (
      <div className={cn('grid min-h-0 flex-1', gridCols)}>
        {shownCols.map((k) => (
          <div key={k} className="border-r border-line last:border-r-0">
            <div className="flex h-[38px] items-center border-b border-line px-3 text-sm font-semibold">{STAGES.find((s) => s.key === k)!.title}</div>
            {skeleton}
          </div>
        ))}
      </div>
    )
  ) : tabMode ? (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Stage" className="flex shrink-0 border-b border-line bg-bg-2 px-1">
        {tabStages.map((s, i) => (
          <button
            key={s.key}
            role="tab"
            id={`tab-${s.key}`}
            aria-selected={curStage === s.key}
            aria-controls="stage-panel"
            tabIndex={curStage === s.key ? 0 : -1}
            onClick={() => setView((v) => ({ ...v, stage: s.key }))}
            onKeyDown={(e) => {
              const n = e.key === 'ArrowRight' ? (i + 1) % tabStages.length : e.key === 'ArrowLeft' ? (i + tabStages.length - 1) % tabStages.length : null;
              if (n === null) return;
              e.preventDefault();
              setView((v) => ({ ...v, stage: tabStages[n].key }));
              document.getElementById(`tab-${tabStages[n].key}`)?.focus();
            }}
            className={cn('tap -mb-px h-10 flex-1 whitespace-nowrap border-b-2 px-2 text-sm', curStage === s.key ? 'border-accent font-semibold text-fg' : 'border-transparent text-muted hover:text-fg')}
          >
            {s.title} <span className="num font-mono text-2xs text-subtle">{lists[s.key].sorted.length}</span>
          </button>
        ))}
      </div>
      <div id="stage-panel" role="tabpanel" aria-labelledby={`tab-${curStage}`} className="flex min-h-0 flex-1 flex-col">
        {view.layout === 'table' ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <div className="mb-2 flex items-center gap-2">
              <button type="button" onClick={() => onFilters(curStage, null)} className="tap h-8 rounded border border-line-strong px-2.5 text-sm text-fg-2 hover:text-fg">
                Filters for {STAGES.find((s) => s.key === curStage)!.title}
              </button>
              <span className="num font-mono text-2xs text-subtle">
                {lists[curStage].sorted.length} of {lists[curStage].total}
              </span>
            </div>
            <CoinTable rows={lists[curStage].sorted.slice(0, tableLimit)} history={feed.history} now={now} unit={unit} solUsd={data.solUsd} safetyLocked={safetyLocked} caption={`${STAGES.find((s) => s.key === curStage)!.title} coins`} onOpen={openCoin} />
            {lists[curStage].sorted.length > tableLimit && (
              <Button size="sm" className="mt-2 w-full" onClick={() => setTableLimit((n) => n + TABLE_STEP)}>
                Show {TABLE_STEP} more
              </Button>
            )}
          </div>
        ) : (
          <Column key={curStage} {...colProps(curStage)} header={false} />
        )}
      </div>
    </div>
  ) : (
    <div className={cn('grid min-h-0 flex-1', gridCols)}>
      {shownCols.map((k) => (
        <Column key={k} {...colProps(k)} />
      ))}
    </div>
  );

  const rail = <RightRail feed={events} loaded={Boolean(data)} onOpen={openCoin} />;
  const fc = filterAt ? setup[filterAt.col] : null;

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
        scan={<ScanControl mode={feed.mode} onMode={feed.setMode} frozen={frozen} scanning={feed.scanning} lastScanAt={feed.lastScanAt} updatedAt={data ? now : null} latencyMs={feed.latencyMs} error={Boolean(feed.error)} onScan={feed.scanNow} />}
        onAlerts={() => {
          setAlertsFor({ coin: null });
          alerts.markSeen();
        }}
        alertsOn={alerts.on}
        alertsFiredNew={alerts.unseen}
        onSettings={() => setSettingsOpen(true)}
        onCopyLink={copyLink}
        upgrade={info && info.plan !== 'elite' ? { label: `Upgrade to ${info.plan === 'free' ? 'Pro' : 'Elite'}`, href: upgradeLink(info.plan === 'free' ? 'pro' : 'elite') } : null}
        nav={nav}
        rail={
          !railInline && section === 'pulse' ? (
            <button
              type="button"
              aria-expanded={railOpen}
              aria-controls="rail-drawer"
              title="Signals fired, new warnings and traps, as they happen"
              onClick={() => {
                setRailOpen((o) => !o);
                setRailSeenAt(Date.now());
              }}
              className={cn('tap h-[30px] whitespace-nowrap rounded border px-2.5 font-sans text-sm', railOpen ? 'border-line-input bg-raised text-fg' : 'border-line-strong text-fg-2 hover:text-fg')}
            >
              Signals feed{freshEvents ? ` · ${freshEvents} new` : ''}
            </button>
          ) : undefined
        }
      />
      {paused && section === 'pulse' && (
        <PausedBar
          frozen={frozen}
          updatedAt={data ? now : null}
          onScan={feed.scanNow}
          scanning={feed.scanning}
          lastScanAt={feed.lastScanAt}
          onResume={() => {
            if (frozen) feed.setFrozen(false);
            else feed.setMode('live');
          }}
        />
      )}

      {section === 'pulse' ? (
        <div className="relative flex min-h-0 flex-1">
          <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col focus:outline-none">
            <h1 className="sr-only">Pump.fun coins</h1>
            {data && data.tradeFeed === false && (
              <p role="status" className="shrink-0 border-b border-line bg-warning-soft px-3 py-1.5 text-xs text-warning">
                ! The live trade feed is reconnecting. Prices still update, but buyers, wallet numbers and “no trades in 5 min” are paused until it is back.
              </p>
            )}
            {curStage === 'new' && tabMode && capNote(data?.newestCap, data?.tracked) && <p className="shrink-0 px-3 py-1 text-2xs text-subtle">{capNote(data?.newestCap, data?.tracked)}</p>}
            {board}
          </main>
          {railInline ? (
            <aside aria-label="Signals and trades" className="hidden w-[372px] shrink-0 border-l border-line min-[1280px]:block">
              {rail}
            </aside>
          ) : (
            railOpen && (
              <aside id="rail-drawer" aria-label="Signals and trades" className="absolute inset-y-0 right-0 z-drawer w-full max-w-[372px] border-l border-line-strong" onKeyDown={(e) => e.key === 'Escape' && setRailOpen(false)}>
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
        onUnit={(u) => setSettings({ ...settings, unit: u })}
        layout={view.layout}
        onLayout={(l) => setView((v) => ({ ...v, layout: l }))}
        watchOnly={view.watchOnly}
        watchCount={watched.size}
        onWatchOnly={(on) => setView((v) => ({ ...v, watchOnly: on }))}
      />

      {filterAt && fc && (
        <FilterPanel
          column={filterAt.col}
          title={STAGES.find((s) => s.key === filterAt.col)!.title}
          setup={fc}
          onChange={(s) => updateCol(filterAt.col, s)}
          onApplyAll={() => {
            setSetup(() => ({ new: JSON.parse(JSON.stringify(fc)), stretch: JSON.parse(JSON.stringify(fc)), graduated: JSON.parse(JSON.stringify(fc)) }) as BoardSetup);
            show('Copied these filters and sort to all three columns');
          }}
          onClose={() => setFilterAt(null)}
          list={lists[filterAt.col]}
          focusField={filterAt.field}
          presets={presets}
          onPresets={setPresets}
          safetyLocked={safetyLocked}
        />
      )}

      {alertsFor && (
        <AlertsPanel
          rules={alerts.rules}
          onRules={alerts.setRules}
          fired={alerts.fired}
          onClearHistory={alerts.clearHistory}
          coin={alertsFor.coin}
          onOpen={(m) => {
            setAlertsFor(null);
            openCoin(m);
          }}
          onClose={() => setAlertsFor(null)}
          onServerAlerts={() => {
            setAlertsFor(null);
            setServerAlerts(true);
          }}
        />
      )}
      {serverAlerts && <AlertsModal onClose={() => setServerAlerts(false)} />}

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          onCopyLink={copyLink}
          onResetFilters={() => {
            setSetup(defaultSetup());
            show('Filters reset to the defaults');
          }}
          onResetAll={() => {
            setSettings(defaultSettings());
            setSetup(defaultSetup());
            setView(defaultView());
            feed.setMode('live');
            feed.setFrozen(false);
            show('All settings reset. Your alert rules and presets are kept.');
          }}
        />
      )}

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
