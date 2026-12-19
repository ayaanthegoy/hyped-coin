import { checkState, SAFETY_LABEL } from '../lib/display';
import type { Chain, SafetyGrade } from '../../../shared/types';
import { usePlan } from '../lib/plan';
import { LockedScore } from './Locked';

/** Soft pill colours per chain (brand hues at low opacity). */
const CHAIN_STYLE: Record<string, { label: string; className: string }> = {
  solana: { label: 'Solana', className: 'bg-gradient-to-r from-[#9945ff]/20 to-[#14f195]/15 text-[#d9c2ff]' },
  ethereum: { label: 'Ethereum', className: 'bg-[#627eea]/15 text-[#a9b9f5]' },
  base: { label: 'Base', className: 'bg-[#0052ff]/15 text-[#8fb0ff]' },
  bnb: { label: 'BNB Chain', className: 'bg-[#f0b90b]/10 text-[#f3cf5c]' },
  'bnb chain': { label: 'BNB Chain', className: 'bg-[#f0b90b]/10 text-[#f3cf5c]' },
  'binance coin': { label: 'BNB Chain', className: 'bg-[#f0b90b]/10 text-[#f3cf5c]' },
};

const pill = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold';

/** Simplified brand marks (12 px) so chains can be told apart at a glance. */
function ChainLogo({ chain }: { chain: string }) {
  const c = 'h-3 w-3 shrink-0';
  switch (chain) {
    case 'solana':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden>
          <defs>
            <linearGradient id="sol-g" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#9945ff" />
              <stop offset="1" stopColor="#14f195" />
            </linearGradient>
          </defs>
          <path fill="url(#sol-g)" d="M6 4h15l-3 3.5H3zM3 10.25h15l3 3.5H6zM6 16.5h15l-3 3.5H3z" />
        </svg>
      );
    case 'ethereum':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden>
          <path fill="#a9b9f5" d="M12 2 5.5 12.3 12 16l6.5-3.7z" />
          <path fill="#7f95e8" d="M12 17.3 5.5 13.6 12 22l6.5-8.4z" />
        </svg>
      );
    case 'base':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden>
          <circle cx="12" cy="12" r="10" fill="#0052ff" />
          <path fill="#fff" d="M12 6.2a5.8 5.8 0 1 0 5.7 6.8H11v-2h6.7A5.8 5.8 0 0 0 12 6.2z" />
        </svg>
      );
    case 'bnb':
    case 'bnb chain':
    case 'binance coin':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden>
          <path fill="#f0b90b" d="m12 3 2.6 2.6L12 8.2 9.4 5.6zM5.6 9.4 8.2 12l-2.6 2.6L3 12zm12.8 0L21 12l-2.6 2.6-2.6-2.6zM12 9.4l2.6 2.6-2.6 2.6L9.4 12zm0 6.4 2.6 2.6L12 21l-2.6-2.6z" />
        </svg>
      );
    default:
      return null;
  }
}

export function ChainBadge({ chain }: { chain: Chain }) {
  return <ChainChip chain={chain} />;
}

/** Any chain name: known chains get their brand tint, others a neutral pill. */
export function ChainChip({ chain }: { chain: string | null }) {
  if (!chain) return null;
  const style = CHAIN_STYLE[chain.toLowerCase()];
  return (
    <span className={`${pill} ${style?.className ?? 'bg-slate-700/40 text-slate-300'}`}>
      <ChainLogo chain={chain.toLowerCase()} />
      {style?.label ?? chain}
    </span>
  );
}

const GRADE_STYLE: Record<SafetyGrade, { label: string; className: string; dot: string }> = {
  // Study I: green coins rugged no less often than yellow (8.0% vs 4.7%) and most died within 24 h, so neither is shown as safer.
  green: { label: SAFETY_LABEL.green, className: 'bg-slate-500/10 text-ink-300', dot: 'bg-ink-400' },
  yellow: { label: SAFETY_LABEL.yellow, className: 'bg-slate-500/10 text-ink-300', dot: 'bg-ink-400' },
  red: { label: SAFETY_LABEL.red, className: 'bg-red-500/10 text-red-400', dot: 'bg-red-400' },
};

/** Safety badge: soft pill, score + label (never colour alone). */
export function SafetyBadge({
  safety,
  size = 'sm',
  title = 'Safety score',
  since,
  onRetry,
}: {
  safety: { score: number; grade: SafetyGrade } | null;
  size?: 'sm' | 'lg';
  title?: string;
  /** When the coin first appeared: a check still missing an hour later shows as failed (Phase 1.11). */
  since?: string | null;
  onRetry?: () => void;
}) {
  const { info } = usePlan();
  // Free plan: scores are stripped by the server and shown as a locked chip.
  if (info && !info.safety) return <LockedScore size={size} />;
  if (!safety && checkState(false, since, Date.now()) === 'failed') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRetry?.();
        }}
        title="The check has not finished after an hour. Retry asks the server to refresh this tab now."
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
      >
        Check failed — retry
      </button>
    );
  }
  if (!safety) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-700/30 px-3 py-1 text-xs font-medium text-slate-400">
        <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-slate-400" />
        Scanning…
      </span>
    );
  }
  const g = GRADE_STYLE[safety.grade];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold ${g.className} ${size === 'lg' ? 'px-4 py-1.5 text-sm' : 'px-3 py-1 text-xs'}`}
      title={`${title} ${safety.score}/100: ${g.label}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
      <span className="num">Safety {safety.score}</span>
      <span className="font-medium opacity-90">{g.label}</span>
    </span>
  );
}

export function TrendPill({ pct, trend }: { pct: number; trend: 'rising' | 'falling' | 'flat' }) {
  const arrow = trend === 'rising' ? '▲' : trend === 'falling' ? '▼' : '▬';
  const cls = trend === 'rising' ? 'bg-emerald-500/10 text-emerald-400' : trend === 'falling' ? 'bg-red-500/10 text-red-400' : 'bg-slate-700/30 text-slate-400';
  return (
    <span className={`num rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`} title="Velocity change vs. the previous 5-minute window">
      {arrow} {pct > 0 ? '+' : ''}
      {pct}%
    </span>
  );
}
