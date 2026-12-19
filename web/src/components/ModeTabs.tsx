/**
 * Scan-mode tabs in the top bar. Tabs outside the visitor's plan show a lock and the plan they need;
 * each tab's description is its tooltip.
 */
import type { ScanMode } from '../../../shared/types';
import { modePlan } from '../../../shared/types';
import { usePlan } from '../lib/plan';
import { LockIcon } from './Locked';
import { visibleModes } from '../lib/flags';

export const MODE_META: Record<ScanMode, { icon: string; label: string; short: string; sub: string; cost: string }> = {
  hype: { icon: '', label: 'Hype Feed', short: 'Hype', sub: 'Coins already trading that are trending on X.', cost: 'Live X scan' },
  'x-launches': { icon: '', label: 'Upcoming Launches', short: 'Launches', sub: 'Memecoin launch announcements on X, with countdowns.', cost: 'Live X scan' },
  pumpfun: { icon: '', label: 'Pump.fun', short: 'Pump.fun', sub: 'New pump.fun coins, coins close to graduating, and graduated coins.', cost: 'Live feed' },
  'token-sales': { icon: '', label: 'Token Sales', short: 'Sales', sub: 'Presales, ICOs, IDOs and IEOs: open now and upcoming.', cost: 'Live feed' },
};

/** Hype Feed, Upcoming Launches and Token Sales are hidden unless built with SHOW_BETA_TABS=true. */
const MODES = visibleModes(Object.keys(MODE_META) as ScanMode[]);

export function ModeTabs({ mode, onChanged }: { mode: ScanMode | null; onChanged: (mode: ScanMode) => void }) {
  const { canOpen, info } = usePlan();
  return (
    <nav aria-label="Sections" className="-mb-3 flex items-stretch gap-1 overflow-x-auto [scrollbar-width:none] max-sm:order-last max-sm:-mx-1 max-sm:w-full">
      <div role="tablist" className="flex">
        {MODES.map((m) => {
          const meta = MODE_META[m];
          const active = m === mode;
          const locked = Boolean(info) && !canOpen(m);
          return (
            <button
              key={m}
              role="tab"
              aria-selected={active}
              title={`${meta.sub}${locked ? ` Needs ${modePlan(m)}.` : ''}`}
              onClick={() => m !== mode && onChanged(m)}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-[13px] font-medium transition-colors ${
                active ? 'border-blue-500 text-ink-100' : 'border-transparent text-ink-400 hover:text-ink-100'
              }`}
            >
              <span className="hidden sm:inline">{meta.label}</span>
              <span className="sm:hidden">{meta.short}</span>
              {locked && (
                <span className="inline-flex items-center gap-0.5 text-[11px] text-ink-400">
                  <LockIcon className="h-3 w-3" />
                  {modePlan(m) === 'elite' ? 'Elite' : 'Pro'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
