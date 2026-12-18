import type { Launch, ScanMode, ScannerStats } from '../../../shared/types';
import type { ConnectionState } from '../hooks/useLiveFeed';
import { timeAgo } from '../lib/format';
import { SURFACE } from './Controls';
import { GasChip } from './GasChip';
import { WalletButton } from './WalletButton';
import { usePlan } from '../lib/plan';
import { LockIcon, PlanChip } from './Locked';
import { useEffects } from '../lib/effects';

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
    { label: 'Red flags', value: risky, sub: 'rugged about 4× as often in tests', locked: safetyLocked },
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
}: {
  stats: ScannerStats | null;
  state: ConnectionState;
  mode: ScanMode | null;
  launches: Launch[];
  safetyLocked?: boolean;
}) {
  const { info, upgradeLink } = usePlan();
  const fx = useEffects();
  const s = STATE_META[state];
  const source = stats?.sources[0];
  const cooling = source?.cooldownUntil && Date.parse(source.cooldownUntil) > Date.now();

  return (
    <header className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 64 64" className="h-11 w-11 shrink-0 drop-shadow-[0_0_14px_rgba(198,255,61,0.35)]" aria-hidden>
            <defs>
              <linearGradient id="hcm" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#C6FF3D" />
                <stop offset="1" stopColor="#3DF0FF" />
              </linearGradient>
              <linearGradient id="hcs" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#C6FF3D" stopOpacity="0" />
                <stop offset="1" stopColor="#C6FF3D" stopOpacity=".55" />
              </linearGradient>
            </defs>
            <circle cx="32" cy="32" r="22" fill="none" stroke="url(#hcm)" strokeWidth="2.5" />
            <g className="hc-sweep-mark">
              <path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill="url(#hcs)" />
            </g>
            <path d="M24 21v22M40 21v22M24 32h16" stroke="#C6FF3D" strokeWidth="4" strokeLinecap="round" />
            <circle cx="46" cy="20" r="3" fill="#FF3DCB" />
          </svg>
          <div>
            <h1 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-slate-50">
              HypedCoin <span className="text-lime-300 [text-shadow:0_0_20px_rgba(198,255,61,0.45)]">Scanner</span>
              {info && <PlanChip plan={info.plan} />}
            </h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">Social hype × on-chain safety · Solana · Base · Ethereum</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <GasChip />
          {stats && (
            <>
              <span className="rounded-full bg-slate-900/60 px-3 py-1.5 text-slate-400 shadow-sm">
                Source: <span className="text-ink-100">{SOURCE_LABEL[mode ?? 'hype'](source?.mode === 'live')}</span>
              </span>
              <span className="rounded-full bg-slate-900/60 px-3 py-1.5 text-slate-400 shadow-sm">
                Safety data:{' '}
                <span className="text-ink-100">
                  {safetyLocked ? (
                    <a href={upgradeLink('pro')} className="font-semibold text-lime-300 hover:text-lime-200">
                      Locked · Pro
                    </a>
                  ) : mode === 'token-sales' ? (
                    'Sale listings'
                  ) : mode && mode !== 'hype' ? (
                    'On-chain + post checks'
                  ) : stats.securityMode === 'live' ? (
                    'On-chain'
                  ) : (
                    'Simulated'
                  )}
                </span>
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-900/60 px-3 py-1.5 text-slate-100 shadow-sm">
            {/* Heartbeat: a soft ping ring behind the dot while the live stream is up. */}
            <span className="relative flex h-2.5 w-2.5">
              {state === 'live' && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${s.dot} opacity-40`} />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${s.dot}`} />
            </span>
            {s.label}
            {stats?.lastScanAt && <span className="text-slate-400">· scanned {timeAgo(stats.lastScanAt)}</span>}
          </span>
          <button
            type="button"
            onClick={fx.toggle}
            title={fx.enabled ? 'Turn off background animations (faster on older computers)' : 'Turn animations back on'}
            className="rounded-full bg-slate-900/60 px-3 py-1.5 text-slate-400 shadow-sm transition-colors hover:text-slate-100"
          >
            Effects: <span className={fx.enabled ? 'text-lime-300' : 'text-slate-200'}>{fx.enabled ? 'On' : 'Off'}</span>
          </button>
          {info && info.plan !== 'elite' && (
            <a href={upgradeLink(info.plan === 'free' ? 'pro' : 'elite')} data-lock="buy" data-lock-label={info.plan === 'free' ? 'PRO' : 'ELITE'} className="hc-btn-lime hc-btn-sm">
              Upgrade to {info.plan === 'free' ? 'Pro' : 'Elite'}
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
    </header>
  );
}
