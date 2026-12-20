/**
 * Pump.fun screen: a board of live coin tiles (or a table), one stage at a time. Tiles update in place and never
 * reorder under the reader; new coins wait behind "N new · show"; Freeze stops every update. Filters, sort and
 * presets per stage are kept in this browser and travel in the link; a coin's pop-up has its own URL (/coin/<mint>).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { BOARD_MS, useBoardFeed } from '../../hooks/useBoardFeed';
import { activeChips, type BoardSetup, type ColumnKey, decodeSetup, defaultSetup, encodeSetup, matches, SORTS, type SortKey } from '../../lib/boardFilters';
import { capNote, matchesQuery } from '../../lib/display';
import { isDead, passesTier, stableOrder, TIER_OPTIONS, type TierFilter } from '../../lib/coinView';
import { usePlan } from '../../lib/plan';
import { useWatchlist } from '../../lib/watchlist';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { cn } from '../../ui/cn';
import { Segmented } from '../../ui/Tabs';
import { useToast } from '../../ui/Toast';
import { AlertsModal } from '../AlertsModal';
import { FilterPanel } from '../board/FilterPanel';
import type { Unit } from '../board/format';
import { PlanChip } from '../Locked';
import { WalletButton } from '../WalletButton';
import { CoinPopup } from './CoinPopup';
import { CoinTable } from './CoinTable';
import { Tile } from './Tile';
import { decodeView, defaultView, encodeView as enc, type ViewSetup } from './viewSetup';

const STAGES: { key: ColumnKey; title: string; hint: string }[] = [
  { key: 'new', title: 'New', hint: 'Newest coins on the bonding curve' },
  { key: 'stretch', title: 'Final stretch', hint: 'Bonding curve 70% or more: close to graduating' },
  { key: 'graduated', title: 'Graduated', hint: 'Moved to PumpSwap; trades like any Solana token' },
];
type Preset = { name: string; setup: BoardSetup; view?: ViewSetup };
const PAGE = 24;
const SETUP_KEY = 'hc-board-setup';
const VIEW_KEY = 'hc-board-view';
const PRESETS_KEY = 'hc-board-presets';
const UNIT_KEY = 'hc-board-unit';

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

export function CoinsScreen({ nav, footerLinks }: { nav?: ReactNode; footerLinks?: ReactNode }) {
  const feed = useBoardFeed();
  const { data, now, frozen } = feed;
  const { info, upgradeLink } = usePlan();
  const { ids: watched } = useWatchlist();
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
  const [filtering, setFiltering] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [page, setPage] = useState(0);
  const [openMint, setOpenMint] = useState<string | null>(coinFromPath);
  const [showTick, setShowTick] = useState(0);
  const orders = useRef<Record<ColumnKey, string[] | null>>({ new: null, stretch: null, graduated: null });
  const orderKey = useRef<Record<ColumnKey, string>>({ new: '', stretch: '', graduated: '' });
  const searchRef = useRef<HTMLInputElement>(null);
  const safetyLocked = info ? !info.safety : false;
  const stage = view.stage;
  const col = setup[stage];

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

  // Rows per stage after filters, tier, dead and search, sorted.
  const rows = data?.rows ?? [];
  const lists = useMemo(() => {
    const out = {} as Record<ColumnKey, { sorted: BoardRow[]; total: number; dead: number }>;
    for (const s of STAGES) {
      const inStage = rows.filter((r) => r.stage === s.key);
      const c = setup[s.key];
      const sorter = SORTS.find((x) => x.key === c.sort) ?? SORTS[0];
      let dead = 0;
      const sorted = inStage
        .filter((r) => {
          if (!view.showDead && isDead(r)) {
            dead++;
            return false;
          }
          return matches(r, c.filters, now) && passesTier(r, view.tier, now) && (!query.trim() || matchesQuery(query, [r.name, r.symbol, r.mint]));
        })
        .sort((a, b) => sorter.get(b) - sorter.get(a));
      out[s.key] = { sorted, total: inStage.length, dead };
    }
    return out;
  }, [rows, setup, view.tier, view.showDead, query, now]);

  // Stable order: rebuilt only when the reader changes the view or presses "show".
  const key = JSON.stringify([col, view.tier, view.showDead, query, showTick]);
  const list = lists[stage];
  const rebuild = orderKey.current[stage] !== key;
  const { order, pending } = stableOrder(orders.current[stage], list.sorted.map((r) => r.mint), rebuild);
  orders.current[stage] = order;
  orderKey.current[stage] = key;
  useEffect(() => setPage(0), [key, stage]);
  const byMint = useMemo(() => new Map(rows.map((r) => [r.mint, r])), [rows]);
  const pages = Math.max(1, Math.ceil(order.length / PAGE));
  const pg = Math.min(page, pages - 1);
  const visible = order
    .slice(pg * PAGE, pg * PAGE + PAGE)
    .map((m) => byMint.get(m) ?? feed.lastRows.get(m))
    .filter((r): r is BoardRow => Boolean(r));

  // Chart history only for coins in view, watched coins and the open coin.
  const visibleKey = visible.map((r) => r.mint).join(',');
  useEffect(() => {
    const keep = new Set(visibleKey ? visibleKey.split(',') : []);
    for (const id of watched) if (id.startsWith('pumpfun:')) keep.add(id.slice(8));
    if (openMint) keep.add(openMint);
    feed.setKeep(keep);
  }, [visibleKey, watched, openMint, feed.setKeep]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateCol = (patch: Partial<BoardSetup[ColumnKey]>) => setSetup((s) => ({ ...s, [stage]: { ...s[stage], ...patch } }));
  const chips = activeChips(col.filters).length + (view.tier ? 1 : 0) + (view.showDead ? 1 : 0);
  const sortLabel = SORTS.find((s) => s.key === col.sort)?.label ?? 'Newest';
  const openRow = openMint ? byMint.get(openMint) ?? feed.lastRows.get(openMint) ?? null : null;
  const savePresets = (next: Preset[]) => {
    setPresets(next);
    save(PRESETS_KEY, JSON.stringify(next));
  };
  const status = feed.error ? `✕ ${feed.error}` : frozen ? '❚❚ Frozen' : '● Live';

  return (
    <div>
      <header className="sticky top-0 z-sticky border-b border-line bg-bg">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden>
              <rect width="24" height="24" rx="6" fill="rgb(var(--c-accent))" />
              <path d="M8 6.5v11M16 6.5v11M8 12h8" stroke="rgb(var(--c-on-accent))" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <h1 className="whitespace-nowrap text-lg font-bold tracking-tight">HypedCoin</h1>
            {info && <PlanChip plan={info.plan} className="hidden sm:inline" />}
          </div>
          {nav}
          <span role="status" className={cn('num whitespace-nowrap font-mono text-xs', feed.error ? 'text-danger' : frozen ? 'text-warning' : 'text-accent-fg')}>
            {status}
            {!feed.error && !frozen && <span className="hidden sm:inline"> · every {BOARD_MS / 1000} s</span>}
          </span>

          <div className="order-last flex w-full items-center gap-2 lg:order-none lg:ml-auto lg:w-auto">
            <label htmlFor="coin-search" className="shrink-0 text-xs text-subtle">
              Search <kbd className="hidden font-mono lg:inline">/</kbd>
            </label>
            <input
              id="coin-search"
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, ticker or address"
              className="tap h-9 min-w-0 flex-1 rounded border border-line-strong bg-surface px-3 text-sm placeholder:text-subtle lg:w-64 lg:flex-none"
            />
            <Button size="md" onClick={() => setFiltering(true)} aria-haspopup="dialog">
              Filters{chips ? ` · ${chips}` : ''}
              <span className="hidden sm:inline"> · {sortLabel}</span>
            </Button>
          </div>

          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Button size="sm" className="hidden w-[7.5rem] sm:inline-flex" disabled={!pending.length || frozen} onClick={() => setShowTick((n) => n + 1)}>
              {pending.length ? `${pending.length} new · show` : 'No new coins'}
            </Button>
            <Button size="sm" className="hidden sm:inline-flex" aria-pressed={frozen} onClick={() => feed.setFrozen(!frozen)} title={frozen ? 'Resume live updates' : 'Stop all updates and requests'}>
              Freeze
            </Button>
            <Button size="sm" className="hidden sm:inline-flex" onClick={() => setAlerts(true)}>
              Alerts{info && !info.alerts && <PlanChip plan="elite" className="ml-1" />}
            </Button>
            {info && info.plan !== 'elite' && (
              <a href={upgradeLink(info.plan === 'free' ? 'pro' : 'elite')} className="tap hidden h-8 items-center whitespace-nowrap rounded bg-accent px-3 text-xs font-semibold text-accent-on hover:brightness-110 sm:inline-flex">
                Upgrade
              </a>
            )}
            <WalletButton />
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8" role="tablist" aria-label="Stage">
          {STAGES.map((s) => (
            <button
              key={s.key}
              role="tab"
              id={`tab-${s.key}`}
              aria-selected={stage === s.key}
              aria-controls="coin-panel"
              tabIndex={stage === s.key ? 0 : -1}
              title={s.hint}
              onClick={() => setView((v) => ({ ...v, stage: s.key }))}
              onKeyDown={(e) => {
                const i = STAGES.findIndex((x) => x.key === stage);
                const n = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : null;
                if (n === null) return;
                e.preventDefault();
                setView((v) => ({ ...v, stage: STAGES[n].key }));
                document.getElementById(`tab-${STAGES[n].key}`)?.focus();
              }}
              className={cn('tap -mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', stage === s.key ? 'border-accent font-semibold text-fg' : 'border-transparent text-muted hover:text-fg')}
            >
              {s.title} <span className="num font-mono text-xs text-subtle">{lists[s.key].sorted.length}</span>
            </button>
          ))}
        </div>
      </header>

      <main id="main" tabIndex={-1} className="space-y-3 px-4 py-4 focus:outline-none sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-subtle">
          <p className="num">
            Showing {order.length} of {list.total} {STAGES.find((s) => s.key === stage)!.title.toLowerCase()} coins
            {list.dead > 0 && ` · ${list.dead} dead hidden (no trades, no volume)`}
            {view.tier ? ` · signal ${view.tier}+ only` : ''}
          </p>
          {stage === 'new' && capNote(data?.newestCap, data?.tracked) && <p>{capNote(data?.newestCap, data?.tracked)}</p>}
          <div className="flex items-center gap-2 sm:hidden">
            <Button size="sm" disabled={!pending.length || frozen} onClick={() => setShowTick((n) => n + 1)}>
              {pending.length ? `${pending.length} new · show` : 'No new coins'}
            </Button>
            <Button size="sm" aria-pressed={frozen} onClick={() => feed.setFrozen(!frozen)}>
              Freeze
            </Button>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Segmented label="View as" hideLabel value={view.layout} onChange={(l) => setView((v) => ({ ...v, layout: l }))} options={[{ value: 'tiles', label: 'Tiles' }, { value: 'table', label: 'Table' }]} />
            <Segmented label="Values in" hideLabel value={unit} onChange={setUnit} options={[{ value: 'usd', label: 'USD' }, { value: 'sol', label: 'SOL' }]} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                navigator.clipboard
                  .writeText(window.location.href.replace(/\/coin\/[^/#]+/, ''))
                  .then(() => show('Link copied: it opens the board with these filters'))
                  .catch(() => show('Could not copy: your browser blocked clipboard access'))
              }
            >
              Copy link
            </Button>
          </div>
        </div>

        {data && data.tradeFeed === false && (
          <p role="status" className="rounded border border-warning-line bg-warning-soft px-3 py-2 text-xs text-warning">
            The live trade feed is reconnecting. Prices still update, but 5-minute volume, buys and sells, and wallet numbers are paused until it is back.
          </p>
        )}

        <section id="coin-panel" role="tabpanel" aria-labelledby={`tab-${stage}`}>
          {!data ? (
            feed.error ? (
              <p role="alert" className="rounded border border-danger-line bg-danger-soft p-6 text-sm text-danger">
                ✕ {feed.error}
              </p>
            ) : (
              <div role="status" aria-busy="true" className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
                <span className="sr-only">Loading coins</span>
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} aria-hidden className="h-[330px] rounded-lg border border-line bg-surface" />
                ))}
              </div>
            )
          ) : !visible.length ? (
            <div className="rounded-lg border border-line bg-surface p-8 text-center text-sm text-muted">
              {list.total ? (
                <>
                  No coin matches this stage's filters.{' '}
                  <button
                    type="button"
                    className="min-h-6 text-accent-fg underline"
                    onClick={() => {
                      updateCol({ filters: defaultSetup()[stage].filters });
                      setView((v) => ({ ...v, tier: 0, showDead: false }));
                      setQuery('');
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                'No coins at this stage right now.'
              )}
            </div>
          ) : view.layout === 'tiles' ? (
            <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))]" aria-label="Coins">
              {visible.map((r) => (
                <li key={r.mint}>
                  <Tile row={r} points={feed.history.get(r.mint)} now={now} unit={unit} solUsd={data.solUsd} safetyLocked={safetyLocked} onOpen={openCoin} />
                </li>
              ))}
            </ul>
          ) : (
            <CoinTable rows={visible} history={feed.history} now={now} unit={unit} solUsd={data.solUsd} safetyLocked={safetyLocked} caption={`${STAGES.find((s) => s.key === stage)!.title} coins, page ${pg + 1} of ${pages}`} onOpen={openCoin} />
          )}
        </section>

        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-center gap-3">
            <Button size="sm" disabled={pg === 0} onClick={() => setPage(pg - 1)}>
              Previous
            </Button>
            <span className="num text-sm text-muted">
              Page {pg + 1} of {pages}
            </span>
            <Button size="sm" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>
              Next
            </Button>
          </nav>
        )}

        <footer className="space-y-2 border-t border-line pt-4 text-xs text-subtle">
          <p>
            Charts start when this page opens (up to 10 minutes per coin). Odds: share of coins at each signal that doubled within 24 h, first estimate from Study I days 5–8 (all
            coins: 1.9%). Not financial advice: most new coins go to zero.
          </p>
          {footerLinks && <p className="flex flex-wrap gap-4">{footerLinks}</p>}
        </footer>
      </main>

      {filtering && (
        <FilterPanel
          title={STAGES.find((s) => s.key === stage)!.title}
          filters={col.filters}
          onChange={(f) => updateCol({ filters: f })}
          onApplyAll={() => setSetup((s) => ({ new: { ...s.new, filters: col.filters }, stretch: { ...s.stretch, filters: col.filters }, graduated: { ...s.graduated, filters: col.filters } }))}
          onClose={() => setFiltering(false)}
          shown={order.length}
          total={list.total}
        >
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">View</h3>
            <label className="flex items-center justify-between gap-3 text-[13px]">
              Sort by
              <select value={col.sort} onChange={(e) => updateCol({ sort: e.target.value as SortKey })} className="tap h-9 rounded border border-line-strong bg-surface px-2 text-sm">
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
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input type="checkbox" checked={view.showDead} onChange={(e) => setView((v) => ({ ...v, showDead: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[rgb(var(--c-accent))]" />
              <span>
                Show dead coins
                <span className="block text-[11px] text-ink-400">No trades and no volume in the last 5 minutes (only coins where the trade feed can tell).</span>
              </span>
            </label>
          </section>
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Presets</h3>
            <div className="flex gap-2">
              <input
                aria-label="Preset name"
                placeholder="Name this setup"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                className="tap h-9 min-w-0 flex-1 rounded border border-line-strong bg-surface px-2 text-sm placeholder:text-subtle"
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
                  <li key={p.name} className="inline-flex items-center rounded border border-line-strong">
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
                setView((v) => ({ ...defaultView(), stage: v.stage, layout: v.layout }));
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
          <CoinPopup row={openRow} points={feed.history.get(openMint)} now={now} unit={unit} solUsd={data?.solUsd ?? null} frozen={frozen} onClose={closeCoin} />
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
      <a href={`https://pump.fun/coin/${mint}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-8 items-center text-sm text-accent-fg underline">
        Open it on pump.fun ↗
      </a>
    </Dialog>
  );
}
