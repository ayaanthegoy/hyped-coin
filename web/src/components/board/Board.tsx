/**
 * Pump.fun board: three live columns (New / Final stretch / Graduated) of compact rows, each column with its own
 * filters, sort and pause. Setups are kept in this browser, can be saved as named presets, and travel in the link.
 */
import { capNote } from '../../lib/display';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardResponse, BoardRow } from '../../../../shared/types';
import {
  activeChips,
  type BoardSetup,
  type ColumnKey,
  decodeSetup,
  defaultSetup,
  encodeSetup,
  matches,
  removeChip,
  SORTS,
  type SortKey,
} from '../../lib/boardFilters';
import { Drawer } from './Drawer';
import { FilterPanel } from './FilterPanel';
import type { Unit } from './format';
import { IconFilter, IconLink, IconPause, IconPlay, IconX } from './icons';
import { Row } from './Row';

const COLUMNS: { key: ColumnKey; title: string; hint: string }[] = [
  { key: 'new', title: 'New', hint: 'Newest coins on the bonding curve' },
  { key: 'stretch', title: 'Final stretch', hint: 'Bonding curve 70% or more: close to graduating' },
  { key: 'graduated', title: 'Graduated', hint: 'Moved to PumpSwap; trades like any Solana token' },
];

const SETUP_KEY = 'hc-board-setup';
const PRESETS_KEY = 'hc-board-presets';
const UNIT_KEY = 'hc-board-unit';
const REFRESH_MS = 3_000;

type Preset = { name: string; setup: BoardSetup };

function loadSetup(): BoardSetup {
  const m = window.location.hash.match(/board=([^&]+)/);
  if (m) {
    const s = decodeSetup(m[1]);
    if (s) return s;
  }
  try {
    const s = localStorage.getItem(SETUP_KEY);
    if (s) return decodeSetup(s) ?? defaultSetup();
  } catch {
    /* storage blocked */
  }
  return defaultSetup();
}

function loadPresets(): Preset[] {
  try {
    return JSON.parse(localStorage.getItem(PRESETS_KEY) ?? '[]') as Preset[];
  } catch {
    return [];
  }
}

function Column({
  col,
  rows,
  total,
  note,
  setup,
  paused,
  newCount,
  now,
  unit,
  solUsd,
  selected,
  onOpen,
  onSort,
  onFilters,
  onChip,
  onClear,
  onPause,
  visible,
}: {
  col: (typeof COLUMNS)[number];
  rows: BoardRow[];
  total: number;
  note?: string | null;
  setup: BoardSetup[ColumnKey];
  paused: boolean;
  newCount: number;
  now: number;
  unit: Unit;
  solUsd: number | null;
  selected: string | null;
  onOpen: (mint: string) => void;
  onSort: (s: SortKey) => void;
  onFilters: () => void;
  onChip: (id: string) => void;
  onClear: () => void;
  onPause: () => void;
  visible: boolean;
}) {
  const chips = activeChips(setup.filters);
  return (
    <section aria-label={col.title} className={`${visible ? 'flex' : 'hidden'} min-w-0 flex-col rounded-lg border border-ink-700 bg-ink-900 lg:flex`}>
      <header className="space-y-2 border-b border-ink-700 px-3 py-2.5">
        {note && <p className="num text-[11px] text-ink-400">{note}</p>}
        <div className="flex items-center gap-2">
          <h2 className="whitespace-nowrap text-[14px] font-semibold text-ink-100" title={col.hint}>
            {col.title}
          </h2>
          <span className="num whitespace-nowrap text-[12px] text-ink-400">
            {rows.length}
            {rows.length !== total && <span> of {total}</span>}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <label className="sr-only" htmlFor={`sort-${col.key}`}>
              Sort {col.title}
            </label>
            <select
              id={`sort-${col.key}`}
              value={setup.sort}
              onChange={(e) => onSort(e.target.value as SortKey)}
              className="max-w-[9.5rem] rounded-md border border-ink-600 bg-ink-900 py-1 pl-2 pr-6 text-[12px] text-ink-100 focus:border-blue-500 focus:outline-none"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              onClick={onFilters}
              aria-label={`Filters for ${col.title}${chips.length ? ` (${chips.length} active)` : ''}`}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[12px] ${chips.length ? 'border-blue-500/60 text-blue-200' : 'border-ink-600 text-ink-100 hover:border-ink-400'}`}
            >
              <IconFilter className="h-3.5 w-3.5" />
              Filters{chips.length ? ` ${chips.length}` : ''}
            </button>
            <button
              onClick={onPause}
              aria-pressed={paused}
              aria-label={paused ? `Resume ${col.title}` : `Pause ${col.title}`}
              title={paused ? 'Resume live updates' : 'Pause: stop rows moving while you read'}
              className={`rounded-md border p-1 ${paused ? 'border-amber-500/60 text-amber-300' : 'border-ink-600 text-ink-300 hover:border-ink-400 hover:text-ink-100'}`}
            >
              {paused ? <IconPlay className="h-3.5 w-3.5" /> : <IconPause className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {chips.map((c) => (
              <button
                key={c.id}
                onClick={() => onChip(c.id)}
                aria-label={`Remove filter ${c.text}`}
                className="inline-flex items-center gap-1 rounded bg-ink-800 px-1.5 py-0.5 text-[11px] text-ink-100 hover:bg-ink-700"
              >
                {c.text}
                <IconX className="h-3 w-3 text-ink-400" />
              </button>
            ))}
            <button onClick={onClear} className="px-1 text-[11px] text-ink-400 hover:text-ink-100">
              Clear all
            </button>
          </div>
        )}
        {paused && (
          <button onClick={onPause} className="num w-full rounded bg-amber-500/10 py-1 text-[12px] text-amber-200 hover:bg-amber-500/15">
            Paused{newCount > 0 ? ` · ${newCount} new` : ''} · resume
          </button>
        )}
      </header>
      <div className="max-h-[calc(100vh-15rem)] min-h-[20rem] overflow-y-auto">
        {rows.length ? (
          rows.map((r) => <Row key={r.mint} row={r} now={now} unit={unit} solUsd={solUsd} selected={selected === r.mint} onOpen={onOpen} />)
        ) : (
          <p className="px-4 py-10 text-center text-[13px] text-ink-400">
            {total ? (
              <>
                No coin matches this column's filters.{' '}
                <button onClick={onClear} className="text-blue-300 hover:underline">
                  Clear filters
                </button>
              </>
            ) : (
              'No coins here right now.'
            )}
          </p>
        )}
      </div>
    </section>
  );
}

export function Board({ focus }: { focus?: { mint: string; n: number } | null } = {}) {
  const [data, setData] = useState<BoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<BoardSetup>(loadSetup);
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [presetName, setPresetName] = useState('');
  const [unit, setUnit] = useState<Unit>(() => (localStorage.getItem(UNIT_KEY) === 'sol' ? 'sol' : 'usd'));
  const [filtering, setFiltering] = useState<ColumnKey | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileCol, setMobileCol] = useState<ColumnKey>('new');
  const [paused, setPaused] = useState<Record<ColumnKey, string[] | null>>({ new: null, stretch: null, graduated: null });
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const lastRows = useRef<Map<string, BoardRow>>(new Map());

  // Open a coin picked outside the board (the strongest-signals strip).
  // A coin that isn't on the board opens on pump.fun instead of doing nothing.
  useEffect(() => {
    if (!focus) return;
    if (lastRows.current.has(focus.mint)) setSelected(focus.mint);
    else window.open(`https://pump.fun/coin/${focus.mint}`, '_blank', 'noreferrer');
  }, [focus]);

  // Live data.
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch('/api/board')
        .then(async (r) => {
          if (!r.ok) throw new Error(r.status === 403 ? 'Your plan does not include this board.' : `Server error ${r.status}`);
          return (await r.json()) as BoardResponse;
        })
        .then((d) => {
          if (stop) return;
          setData(d);
          setError(null);
          setNow(Date.now());
          for (const row of d.rows) lastRows.current.set(row.mint, row);
        })
        .catch((e: Error) => !stop && setError(e.message));
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, []);

  // Keep the setup in this browser and in the link.
  useEffect(() => {
    const enc = encodeSetup(setup);
    try {
      localStorage.setItem(SETUP_KEY, enc);
    } catch {
      /* storage blocked */
    }
    const isDefault = enc === encodeSetup(defaultSetup());
    const base = window.location.href.split('#')[0];
    window.history.replaceState(null, '', isDefault ? base : `${base}#board=${enc}`);
  }, [setup]);

  useEffect(() => {
    try {
      localStorage.setItem(UNIT_KEY, unit);
    } catch {
      /* storage blocked */
    }
  }, [unit]);

  const columns = useMemo(() => {
    const out = {} as Record<ColumnKey, { rows: BoardRow[]; total: number; fresh: number }>;
    const rows = data?.rows ?? [];
    for (const col of COLUMNS) {
      const inCol = rows.filter((r) => r.stage === col.key);
      const s = setup[col.key];
      const sorter = SORTS.find((x) => x.key === s.sort) ?? SORTS[0];
      const live = inCol.filter((r) => matches(r, s.filters, now)).sort((a, b) => sorter.get(b) - sorter.get(a));
      const frozen = paused[col.key];
      if (frozen) {
        // Paused: same coins in the same order, with their latest numbers.
        const byMint = new Map(inCol.map((r) => [r.mint, r]));
        const kept = frozen.map((m) => byMint.get(m) ?? lastRows.current.get(m)).filter((r): r is BoardRow => Boolean(r));
        const known = new Set(frozen);
        out[col.key] = { rows: kept, total: inCol.length, fresh: live.filter((r) => !known.has(r.mint)).length };
      } else out[col.key] = { rows: live, total: inCol.length, fresh: 0 };
    }
    return out;
  }, [data, setup, paused, now]);

  const updateCol = useCallback((key: ColumnKey, patch: Partial<BoardSetup[ColumnKey]>) => setSetup((s) => ({ ...s, [key]: { ...s[key], ...patch } })), []);
  const togglePause = (key: ColumnKey) => setPaused((p) => ({ ...p, [key]: p[key] ? null : columns[key].rows.map((r) => r.mint) }));
  const open = useCallback((mint: string) => setSelected(mint), []);
  const close = useCallback(() => setSelected(null), []);
  const selectedRow = selected ? data?.rows.find((r) => r.mint === selected) ?? lastRows.current.get(selected) ?? null : null;

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const next = [...presets.filter((p) => p.name !== name), { name, setup }];
    setPresets(next);
    setPresetName('');
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
  };
  const deletePreset = (name: string) => {
    const next = presets.filter((p) => p.name !== name);
    setPresets(next);
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
  };

  const filterCol = filtering ? COLUMNS.find((c) => c.key === filtering)! : null;

  return (
    <div className="space-y-3">
      {/* Toolbar: presets, link, units */}
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <label htmlFor="preset" className="text-ink-400">
          Preset
        </label>
        <select
          id="preset"
          value=""
          onChange={(e) => {
            const p = presets.find((x) => x.name === e.target.value);
            if (p) setSetup(p.setup);
          }}
          className="rounded-md border border-ink-600 bg-ink-900 py-1 pl-2 pr-6 text-ink-100 focus:border-blue-500 focus:outline-none"
        >
          <option value="">{presets.length ? 'Load a preset…' : 'No presets saved'}</option>
          {presets.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Preset name"
          placeholder="Name this setup"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && savePreset()}
          className="w-40 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-ink-100 placeholder:text-ink-400 focus:border-blue-500 focus:outline-none"
        />
        <button onClick={savePreset} disabled={!presetName.trim()} className="rounded-md border border-ink-600 px-2 py-1 text-ink-100 hover:border-ink-400 disabled:opacity-40">
          Save
        </button>
        {presets.map((p) => (
          <span key={p.name} className="inline-flex items-center gap-1 rounded bg-ink-800 pl-2 text-ink-100">
            <button onClick={() => setSetup(p.setup)} className="hover:underline">
              {p.name}
            </button>
            <button onClick={() => deletePreset(p.name)} aria-label={`Delete preset ${p.name}`} className="rounded p-1 text-ink-400 hover:text-ink-100">
              <IconX className="h-3 w-3" />
            </button>
          </span>
        ))}
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.href).catch(() => undefined);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-ink-600 px-2 py-1 text-ink-100 hover:border-ink-400"
          title="Copy a link that opens the board with these filters"
        >
          <IconLink className="h-3.5 w-3.5" />
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <button onClick={() => setSetup(defaultSetup())} className="rounded-md px-2 py-1 text-ink-400 hover:text-ink-100">
          Reset all
        </button>
        <div role="group" aria-label="Show values in" className="ml-auto inline-flex rounded-md border border-ink-600 p-0.5">
          {(['usd', 'sol'] as const).map((u) => (
            <button key={u} onClick={() => setUnit(u)} aria-pressed={unit === u} className={`rounded px-2 py-0.5 ${unit === u ? 'bg-ink-700 text-ink-100' : 'text-ink-400 hover:text-ink-100'}`}>
              {u.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="num text-ink-400" aria-live="polite">
          {error ? <span className="text-rose-300">{error}</span> : data ? `Live · updated ${Math.max(0, Math.round((Date.now() - Date.parse(data.generatedAt)) / 1000))}s ago` : 'Loading…'}
        </span>
      </div>

      {data && data.tradeFeed === false && (
        <p role="status" className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
          The live trade feed is reconnecting. Prices still update, but 5-minute volume, buys and sells, and wallet numbers are paused until it is back.
        </p>
      )}

      {/* Mobile: one column at a time */}
      <div role="tablist" aria-label="Column" className="flex gap-1 lg:hidden">
        {COLUMNS.map((c) => (
          <button
            key={c.key}
            role="tab"
            aria-selected={mobileCol === c.key}
            onClick={() => setMobileCol(c.key)}
            className={`flex-1 rounded-md px-2 py-1.5 text-[13px] ${mobileCol === c.key ? 'bg-ink-700 text-ink-100' : 'text-ink-400'}`}
          >
            {c.title} <span className="num text-ink-400">{columns[c.key].rows.length}</span>
          </button>
        ))}
      </div>

      <div className={`grid grid-cols-1 gap-3 lg:grid-cols-3 ${selectedRow ? 'min-[1900px]:mr-[452px]' : ''}`}>
        {COLUMNS.map((col) => (
          <Column
            key={col.key}
            col={col}
            rows={columns[col.key].rows}
            total={columns[col.key].total}
            note={col.key === 'new' ? capNote(data?.newestCap, data?.tracked) : null}
            setup={setup[col.key]}
            paused={Boolean(paused[col.key])}
            newCount={columns[col.key].fresh}
            now={now}
            unit={unit}
            solUsd={data?.solUsd ?? null}
            selected={selected}
            onOpen={open}
            onSort={(s) => updateCol(col.key, { sort: s })}
            onFilters={() => setFiltering(col.key)}
            onChip={(id) => updateCol(col.key, { filters: removeChip(setup[col.key].filters, id) })}
            onClear={() => updateCol(col.key, { filters: defaultSetup()[col.key].filters })}
            onPause={() => togglePause(col.key)}
            visible={mobileCol === col.key}
          />
        ))}
      </div>

      {filterCol && (
        <FilterPanel
          title={filterCol.title}
          filters={setup[filterCol.key].filters}
          onChange={(f) => updateCol(filterCol.key, { filters: f })}
          onApplyAll={() =>
            setSetup((s) => ({
              new: { ...s.new, filters: s[filterCol.key].filters },
              stretch: { ...s.stretch, filters: s[filterCol.key].filters },
              graduated: { ...s.graduated, filters: s[filterCol.key].filters },
            }))
          }
          onClose={() => setFiltering(null)}
          shown={columns[filterCol.key].rows.length}
          total={columns[filterCol.key].total}
        />
      )}

      {selectedRow && <Drawer row={selectedRow} now={now} unit={unit} solUsd={data?.solUsd ?? null} onClose={close} />}
    </div>
  );
}
