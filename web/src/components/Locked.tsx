/**
 * Plan locks: the locked Safety Score chip (Free plan), the full-tab upsell
 * shown when a tab isn't in the plan, and small plan badges.
 */
import type { Plan, ScanMode } from '../../../shared/types';
import { PLAN_LABEL } from '../../../shared/types';
import { usePlan } from '../lib/plan';
import { MODE_META } from './ModeTabs';

export function LockIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={className}>
      <path fillRule="evenodd" d="M10 1.5a4.5 4.5 0 0 0-4.5 4.5v2H5a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2h-.5V6A4.5 4.5 0 0 0 10 1.5ZM13 8V6a3 3 0 1 0-6 0v2h6Z" clipRule="evenodd" />
    </svg>
  );
}

export function PlanChip({ plan, className = '' }: { plan: Plan; className?: string }) {
  const style = plan === 'elite' ? 'bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-400/30' : plan === 'pro' ? 'bg-lime-400/15 text-lime-300 ring-lime-400/30' : 'bg-slate-700/40 text-slate-300 ring-slate-500/30';
  return <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest ring-1 ${style} ${className}`}>{PLAN_LABEL[plan]}</span>;
}

/** Free plan: the score is hidden. Clicking it opens checkout (and never opens the card behind it). */
export function LockedScore({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const { upgradeLink } = usePlan();
  return (
    <a
      href={upgradeLink('pro')}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      data-lock="buy"
      data-lock-label="UNLOCK"
      title="Safety Scores are included in Pro. Click to upgrade."
      className={`hc-locked-score group/lock inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-800/80 font-semibold text-slate-300 ring-1 ring-lime-400/30 transition-all duration-300 hover:bg-lime-400 hover:text-ink-950 hover:ring-lime-300 ${
        size === 'lg' ? 'px-4 py-1.5 text-sm' : 'px-3 py-1 text-xs'
      }`}
    >
      <LockIcon className="h-3.5 w-3.5 text-lime-300 transition-colors group-hover/lock:text-ink-950" />
      <span className="blur-[3px] group-hover/lock:hidden" aria-hidden>
        88
      </span>
      <span className="hidden group-hover/lock:inline">Unlock score</span>
      <span className="sr-only">Safety Score locked: upgrade to Pro to see it</span>
    </a>
  );
}

/** Whole-tab lock (tab not in the plan). */
export function LockedPanel({ mode, requiredPlan }: { mode: ScanMode; requiredPlan: Exclude<Plan, 'free'> }) {
  const { upgradeLink, info } = usePlan();
  const meta = MODE_META[mode];
  return (
    <section className="hc-locked relative overflow-hidden rounded-3xl bg-slate-900/60 px-6 py-14 text-center ring-1 ring-lime-400/20 sm:px-12">
      <div className="hc-radar pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 opacity-40" aria-hidden />
      <div className="relative mx-auto flex max-w-xl flex-col items-center gap-5">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-lime-400/10 text-lime-300 ring-1 ring-lime-400/40 shadow-[0_0_40px_rgba(198,255,61,0.25)]">
          <LockIcon className="h-8 w-8" />
        </span>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">
          {meta.icon} {meta.label} · <PlanChip plan={requiredPlan} />
        </p>
        <h2 className="font-display text-3xl font-bold leading-tight tracking-tight text-slate-50 sm:text-4xl">
          This radar is part of <span className="text-lime-300 [text-shadow:0_0_30px_rgba(198,255,61,0.4)]">{PLAN_LABEL[requiredPlan]}</span>.
        </h2>
        <p className="text-sm text-slate-400">
          {meta.sub} Your {PLAN_LABEL[info?.plan ?? 'free']} plan includes {info?.modes.map((m) => MODE_META[m].label).join(', ') || 'Pump.fun'}.
        </p>
        <a href={upgradeLink(requiredPlan)} data-lock="buy" data-lock-label="UPGRADE" className="hc-btn-lime">
          Upgrade to {PLAN_LABEL[requiredPlan]} <span aria-hidden>→</span>
        </a>
      </div>
    </section>
  );
}
