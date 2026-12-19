/**
 * Pump.fun header: wordmark, a one-line summary (only figures we have), the scan control (live / Freeze, new coins
 * waiting), Alerts, plan badge and account. Wraps to two rows on narrow screens; never scrolls sideways.
 */
import { useState, type ReactNode } from 'react';
import { usePlan } from '../../lib/plan';
import { AlertsModal } from '../AlertsModal';
import { PlanChip } from '../Locked';
import { WalletButton } from '../WalletButton';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';

export function SonarHeader({
  tracked,
  onBoard,
  error,
  frozen,
  onFreeze,
  pending,
  onShowPending,
  nav,
}: {
  tracked: number | null;
  onBoard: number | null;
  error: string | null;
  frozen: boolean;
  onFreeze: (v: boolean) => void;
  pending: number;
  onShowPending: () => void;
  nav?: ReactNode;
}) {
  const { info, upgradeLink } = usePlan();
  const [alerts, setAlerts] = useState(false);
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-2.5 sm:px-6 sm:py-3 lg:px-8">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-0.5">
        <h1 className="whitespace-nowrap text-lg font-bold tracking-[0.02em] text-fg sm:text-xl">
          HYPEDCOIN <span className="text-accent-fg">SONAR</span>
        </h1>
        {info && <PlanChip plan={info.plan} className="self-center" />}
        <p className="num font-mono text-xs text-subtle">
          {tracked !== null ? `${tracked.toLocaleString('en-US')} coins tracked in 24 h` : 'Loading…'}
          {onBoard !== null && <span className="hidden sm:inline">{` · ${onBoard.toLocaleString('en-US')} on this board`}</span>}
        </p>
      </div>
      {nav}
      <div className="flex w-full flex-wrap items-center gap-1.5 sm:ml-auto sm:w-auto sm:gap-2">
        <span className={cn('num font-mono text-xs', error ? 'text-danger' : frozen ? 'text-warning' : 'text-accent-fg')}>
          {error ? `✕ ${error}` : frozen ? '❚❚ Frozen' : '● Live'}
        </span>
        {pending > 0 && !frozen && (
          <Button size="sm" variant="secondary" onClick={onShowPending}>
            <span>
              {pending} new<span className="hidden sm:inline"> coin{pending === 1 ? '' : 's'}</span> — show
            </span>
          </Button>
        )}
        <Button size="sm" variant="secondary" aria-pressed={frozen} onClick={() => onFreeze(!frozen)} title={frozen ? 'Resume live updates' : 'Stop all updates, including the radar and tape'}>
          Freeze
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setAlerts(true)}>
          Alerts{info && !info.alerts && <PlanChip plan="elite" className="ml-1" />}
        </Button>
        {info && info.plan !== 'elite' && (
          <a href={upgradeLink(info.plan === 'free' ? 'pro' : 'elite')} className="tap inline-flex h-8 items-center whitespace-nowrap rounded bg-accent px-3 text-xs font-semibold text-accent-on hover:brightness-110">
            Upgrade<span className="hidden sm:inline">&nbsp;to {info.plan === 'free' ? 'Pro' : 'Elite'}</span>
          </a>
        )}
        <WalletButton />
      </div>
      {alerts && <AlertsModal onClose={() => setAlerts(false)} />}
    </header>
  );
}
