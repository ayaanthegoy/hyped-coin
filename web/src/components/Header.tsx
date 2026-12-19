import type { ReactNode } from 'react';
import type { Launch, ScanMode, ScannerStats } from '../../../shared/types';
import type { ConnectionState } from '../hooks/useLiveFeed';
import { timeAgo } from '../lib/format';
import { SURFACE } from './Controls';
import { GasChip } from './GasChip';
import { WalletButton } from './WalletButton';
import { usePlan } from '../lib/plan';
import { LockIcon, PlanChip } from './Locked';

const STATE_META: Record<ConnectionState, { label: string; dot: string }> = {
  live: { label: 'Live', dot: 'bg-emerald-400' },
  polling: { label: 'Polling', dot: 'bg-amber-400' },
  connecting: { label: 'Connecting', dot: 'bg-amber-400' },
  offline: { label: 'Backend offline', dot: 'bg-rose-500' },
};

/** Metric tile: big number first, muted label and hint underneath. */
function StatTile({ label, value, sub, locked }: { label: string; value: string | number; sub?: string; locked?: boolean }) {
  const { upgradeLink } = usePlan();
  const body = (
    <>
      <div className={`num font-display text-3xl font-bold tracking-tight ${locked ? 'text-slate-500' : 'text-slate-50'}`}>
        {locked ? <LockIcon className="h-7 w-7 text-lime-300" /> : value}
      </div>
      <div className="mt-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{locked ? 'Unlock with Pro →' : sub}</div>}
    </>
  );
  const cls = `hc-stat block px-5 py-4 transition-all duration-300 ease-in-out hover:bg-slate-900/70 border border-white/5 ${SURFACE}`;
  return locked ? (
    <a href={upgradeLink('pro')} data-lock="buy" data-lock-label="UNLOCK" className={`${cls} ring-1 ring-lime-400/20 hover:ring-lime-400/50`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * Phase 1.7: the "rugged about 4× as often" figure comes from the pump.fun study (Study I) only, so other tabs
 * describe the flag without it.
 */
export function redFlagSub(mode: Exclude<ScanMode, 'hype'>): string {
  return mode === 'pumpfun' ? 'rugged about 4× as often in tests' : 'from the automated checks (not tested on this tab)';
}

/** Stat tiles for the launch tabs. */
function launchTiles(mode: Exclude<ScanMode, 'hype'>, launches: Launch[], safetyLocked: boolean): { label: string; value: number; sub: string; locked?: boolean }[] {
  const now = Date.now();
  const risky = launches.filter((l) => l.safety?.grade === 'red').length;
  const second =
    mode === 'x-launches'
      ? { label: 'Next hour', value: launches.filter((l) => l.launchAt && Date.parse(l.launchAt) > now && Date.parse(l.launchAt) <= now + 3_600_000).length, sub: 'announced to launch' }
      : mode === 'pumpfun'
        ? { label: 'Graduating soon', value: launches.filter((l) => l.status === 'graduating').length, sub: 'about to list on PumpSwap' }
        : { label: 'Open now', value: launches.filter((l) => l.status === 'sale-open').length, sub: 'sales you can join' };
  return [
    { label: mode === 'token-sales' ? 'Sales tracked' : 'Launches tracked', value: launches.length, sub: 'shown below' },
    second,
    { label: 'Red flags', value: risky, sub: redFlagSub(mode), locked: safetyLocked },
    mode === 'pumpfun'
      ? { label: 'Called on Telegram', value: launches.filter((l) => l.telegram).length, sub: 'by tracked channels, last 48 h' }
      : { label: 'Checked', value: launches.filter((l) => l.safety).length, sub: 'on-chain check done' },
  ];
}

const SOURCE_LABEL: Record<ScanMode, (live: boolean) => string> = {
  hype: (live) => (live ? 'Live X scan' : 'Simulator'),
  'x-launches': (live) => (live ? 'Live X scan (launch posts)' : 'Simulator (launch posts)'),
  pumpfun: () => 'pump.fun feed (free)',
  'token-sales': () => 'ICO Drops (free)',
};

export function Header({
  stats,
  state,
  mode,
  launches,
  safetyLocked = false,
  nav,
  links,
}: {
  stats: ScannerStats | null;
  state: ConnectionState;
  mode: ScanMode | null;
  launches: Launch[];
  safetyLocked?: boolean;
  nav?: ReactNode;
  links?: ReactNode;
}) {
  const { info, upgradeLink } = usePlan();
  const s = STATE_META[state];
  const source = stats?.sources[0];
  const cooling = source?.cooldownUntil && Date.parse(source.cooldownUntil) > Date.now();

  return (
    <header className="space-y-4">
      <div className="-mx-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-ink-700 px-4 pb-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden>
            <rect width="24" height="24" rx="6" fill="#4c7cf0" />
            <path d="M8 6.5v11M16 6.5v11M8 12h8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <h1 className="text-[15px] font-semibold tracking-tight text-ink-100">HypedCoin</h1>
          {info && <PlanChip plan={info.plan} />}
        </div>

        {nav}

        <div className="ml-auto flex items-center gap-3 text-[12px]">
          <span className="hidden items-center gap-3 md:flex">{links}</span>
          {mode && mode !== 'pumpfun' && <GasChip />}
          {stats && mode !== 'pumpfun' && (
            <span className="text-ink-400" title={safetyLocked ? 'Safety data needs Pro' : undefined}>
              {SOURCE_LABEL[mode ?? 'hype'](source?.mode === 'live')}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-ink-300" title={stats?.lastScanAt ? `Last scan ${timeAgo(stats.lastScanAt)}` : undefined}>
            <span className={`inline-block h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
            {s.label}
          </span>
          {info && info.plan !== 'elite' && (
            <a href={upgradeLink(info.plan === 'free' ? 'pro' : 'elite')} className="whitespace-nowrap rounded-md bg-blue-500 px-3 py-1.5 font-medium text-accent-on hover:bg-blue-400">
              Upgrade<span className="hidden sm:inline"> to {info.plan === 'free' ? 'Pro' : 'Elite'}</span>
            </a>
          )}
          <WalletButton />
        </div>
      </div>

      {state === 'offline' && (
        <div className="rounded-2xl bg-red-500/10 px-4 py-2.5 text-xs text-red-200 shadow-[0_8px_30px_rgb(0,0,0,0.12)]">
          The scanner backend isn't running, so nothing is being scanned. Start it from the <code>hypedcoin-scanner</code> folder with{' '}
          <code className="rounded bg-ink-800 px-1">npm run dev</code> (on WSL it can take 1–2 minutes before it answers).
        </div>
      )}

      {(mode === 'hype' || mode === 'x-launches') && (cooling || source?.lastError) && (
        <div className="rounded-2xl bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 shadow-[0_8px_30px_rgb(0,0,0,0.12)]">
          {cooling ? `X scanning is paused until ${new Date(source!.cooldownUntil!).toLocaleTimeString()}${source!.lastError ? ` (${source!.lastError})` : ''}.` : `${source!.lastError}`}
        </div>
      )}

      {mode !== 'pumpfun' && (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {mode && mode !== 'hype' ? (
          launchTiles(mode, launches, safetyLocked).map((t) => <StatTile key={t.label} label={t.label} value={t.value} sub={t.sub} locked={t.locked} />)
        ) : (
          <>
            <StatTile label="Tokens tracked" value={stats?.trackedTokens ?? '–'} sub="deduplicated by contract" />
            <StatTile label="High hype" value={stats?.highHypeTokens ?? '–'} sub="pass the noise filter" />
            <StatTile label="Tweets / min" value={stats?.tweetsPerMinute ?? '–'} sub="last 5 minutes" />
            <StatTile label="Mentions" value={stats?.mentionsInWindow ?? '–'} sub="last 60 minutes" />
          </>
        )}
      </div>
      )}
    </header>
  );
}
