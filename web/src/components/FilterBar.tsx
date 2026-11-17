import type { ReactNode } from 'react';
import type { Chain } from '../../../shared/types';
import { CHAIN_META } from '../lib/format';
import { PillSelect, SearchPill } from './Controls';

export interface Filters {
  chain: Chain | 'all';
  highHypeOnly: boolean;
  minSafety: 0 | 50 | 80;
  search: string;
  /** Only starred tokens. */
  watchOnly?: boolean;
}

export function FilterBar({
  filters,
  onChange,
  shown,
  total,
  controls,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  shown: number;
  total: number;
  /** Scan controls, kept flush at the end of the row. */
  controls?: ReactNode;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <PillSelect
        label="Chain"
        value={filters.chain}
        onChange={(chain) => set({ chain })}
        options={[{ value: 'all' as const, label: 'All chains' }, ...(Object.keys(CHAIN_META) as Chain[]).map((c) => ({ value: c, label: CHAIN_META[c].label }))]}
      />

      <button
        type="button"
        onClick={() => set({ highHypeOnly: !filters.highHypeOnly })}
        aria-pressed={filters.highHypeOnly}
        className={`rounded-full px-3.5 py-1.5 text-xs font-medium shadow-sm transition-all duration-200 ${
          filters.highHypeOnly ? 'bg-[#7c8cff]/20 text-[#c3cbff] shadow-[0_0_12px_rgba(198,255,61,0.25)]' : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
        }`}
      >
        🔥 High Hype only
      </button>

      <button
        type="button"
        onClick={() => set({ watchOnly: !filters.watchOnly })}
        aria-pressed={Boolean(filters.watchOnly)}
        className={`rounded-full px-3.5 py-1.5 text-xs font-medium shadow-sm transition-all duration-200 ${
          filters.watchOnly ? 'bg-amber-400/15 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.25)]' : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
        }`}
      >
        ★ Watchlist
      </button>

      <PillSelect
        label="Minimum safety"
        value={filters.minSafety}
        onChange={(minSafety) => set({ minSafety })}
        options={[
          { value: 0 as const, label: 'Any safety' },
          { value: 50 as const, label: 'Safety ≥ 50' },
          { value: 80 as const, label: 'Safety ≥ 80' },
        ]}
      />

      <div className="ml-auto flex flex-wrap items-center gap-3">
        <span className="num text-xs text-slate-400">
          {shown} of {total}
        </span>
        <SearchPill value={filters.search} onChange={(search) => set({ search })} placeholder="Search name, ticker, CA…" />
        {controls}
      </div>
    </div>
  );
}
