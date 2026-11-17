/**
 * Scan-mode tab bar with a sliding highlight. Each dashboard picks its own tab;
 * the server scans whatever tabs are open. Tabs outside the visitor's plan show
 * a lock and open an upgrade panel. Descriptions sit behind an ⓘ tooltip.
 */
import type { ScanMode } from '../../../shared/types';
import { modePlan } from '../../../shared/types';
import { usePlan } from '../lib/plan';
import { InfoTip, SURFACE } from './Controls';
import { LockIcon, PlanChip } from './Locked';

export const MODE_META: Record<ScanMode, { icon: string; label: string; short: string; sub: string; cost: string }> = {
  hype: { icon: '🔥', label: 'Hype Feed', short: 'Hype', sub: 'Coins already trading that are trending on X.', cost: 'Live X scan' },
  'x-launches': { icon: '🚀', label: 'Upcoming Launches', short: 'Launches', sub: 'Memecoin launch announcements on X, with countdowns.', cost: 'Live X scan' },
  pumpfun: { icon: '💊', label: 'Pump.fun', short: 'Pump.fun', sub: 'New pump.fun coins, plus coins about to graduate to PumpSwap.', cost: 'Live feed' },
  'token-sales': { icon: '🏦', label: 'Token Sales', short: 'Sales', sub: 'Presales, ICOs, IDOs and IEOs: open now and upcoming.', cost: 'Live feed' },
};

const MODES = Object.keys(MODE_META) as ScanMode[];

export function ModeTabs({ mode, onChanged }: { mode: ScanMode | null; onChanged: (mode: ScanMode) => void }) {
  const { canOpen, info } = usePlan();
  const index = mode ? MODES.indexOf(mode) : -1;

  return (
    <nav aria-label="What to scan" className="space-y-2">
      <div role="tablist" className={`relative grid grid-cols-4 p-1 ${SURFACE}`}>
        {/* Sliding marker: one column wide, moved by transform. */}
        {index >= 0 && (
          <div
            aria-hidden
            className="hc-tab-marker absolute inset-y-1 left-1 rounded-xl transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)]"
            style={{ width: 'calc((100% - 0.5rem) / 4)', transform: `translateX(${index * 100}%)` }}
          />
        )}
        {MODES.map((m) => {
          const meta = MODE_META[m];
          const active = m === mode;
          const locked = Boolean(info) && !canOpen(m);
          return (
            <button
              key={m}
              role="tab"
              aria-selected={active}
              aria-describedby={`tab-tip-${m}`}
              onClick={() => m !== mode && onChanged(m)}
              data-lock-label={locked ? modePlan(m).toUpperCase() : undefined}
              className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-sm font-semibold transition-colors duration-200 ${
                active ? 'text-ink-950' : locked ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span aria-hidden className={locked && !active ? 'grayscale' : ''}>
                {meta.icon}
              </span>
              <span className="hidden sm:inline">{meta.label}</span>
              <span className="sm:hidden">{meta.short}</span>
              {locked ? (
                <span className="inline-flex items-center gap-1">
                  <LockIcon className="h-3.5 w-3.5" />
                  <PlanChip plan={modePlan(m)} className={`hidden lg:inline ${active ? '!bg-ink-950/15 !text-ink-950 !ring-ink-950/30' : ''}`} />
                </span>
              ) : (
                <InfoTip id={`tab-tip-${m}`}>
                  {meta.sub} <span className="text-slate-400">({meta.cost})</span>
                </InfoTip>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
