/**
 * Contact panel: the strongest current signal, or the coin picked on the radar. Only real fields: no candles or
 * buy-pressure bar unless the data exists. A coin with red flags or a collapse never looks like a clean
 * opportunity: danger border and tier, flags listed first.
 */
import type { BoardRow } from '../../../../shared/types';
import { usePlan } from '../../lib/plan';
import { activeTier, displayName, realWarnings, redFlag, type Contact, type SonarEvent } from '../../lib/sonar';
import { useWatchlist } from '../../lib/watchlist';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { IconInfo } from '../../ui/icons';
import { useToast } from '../../ui/Toast';
import { Tooltip } from '../../ui/Tooltip';
import { age, money, pct } from '../board/format';
import { TIER_RESULTS } from '../Signals';

const ODDS_NOTE = 'First estimate from Study I days 5–8: the share of coins at this signal that doubled within 24 h. Not financial advice.';

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'signal' | 'danger' | 'warn' }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className={cn('num font-mono text-lg', tone === 'signal' ? 'text-accent-fg' : tone === 'danger' ? 'text-danger' : tone === 'warn' ? 'text-warning' : 'text-fg')}>{value}</dd>
    </div>
  );
}

function agoText(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
}

export function ContactPanel({
  contact,
  picked,
  now,
  solUsd,
  last,
  onOpen,
  onBack,
}: {
  contact: Contact | null;
  /** A coin chosen on the radar (overrides the strongest signal). */
  picked: BoardRow | null;
  now: number;
  solUsd: number | null;
  last: SonarEvent | null;
  onOpen: (mint: string) => void;
  onBack: () => void;
}) {
  const { info, upgradeLink } = usePlan();
  const { ids, toggle } = useWatchlist();
  const { show } = useToast();
  const row = picked ?? contact?.row ?? null;
  const sig = picked ? null : contact?.sig ?? null;
  const mint = row?.mint ?? contact?.mint ?? null;

  if (!mint) {
    return (
      <section aria-labelledby="contact-h" className="rounded-lg border border-line bg-surface p-5">
        <h2 id="contact-h" className="font-mono text-xs tracking-[0.08em] text-subtle">
          CONTACT
        </h2>
        <p className="mt-3 text-lg font-semibold text-fg">No signal firing right now.</p>
        <p className="mt-1 text-sm text-muted">
          {last ? `Last: ${last.name} ${last.tier ?? ''}, ${agoText(now - last.at)} ago.` : 'None in the last 6 hours on this board.'} In testing, most coins stay at a tier for only a minute or two, so this is often empty.
        </p>
      </section>
    );
  }

  const tier = row ? activeTier(row, now) : contact?.tier ?? null;
  const flagged = row ? redFlag(row) : false;
  const collapsed = Boolean(row?.collapsed);
  const danger = flagged || collapsed;
  const warns = row ? realWarnings(row) : [];
  const name = row ? displayName(row) : sig ? displayName({ symbol: sig.symbol, name: sig.name, mint: sig.mint }) : mint.slice(0, 6);
  const fullName = row?.name ?? sig?.name ?? null;
  const fired = picked ? null : contact?.firedAt ?? null;
  const safetyLocked = info ? !info.safety : false;
  const watchId = `pumpfun:${mint}`;
  const watching = ids.has(watchId);

  // Status line: graduated / curve %, age, Telegram calls.
  const stage = row ? (row.stage === 'graduated' ? 'graduated' : row.curvePct !== null ? `curve ${Math.round(row.curvePct)}%` : 'on the curve') : sig ? `curve ${Math.round(sig.signal.bondingPct)}%` : '';
  const ageText = row ? `${age(row.createdAt, now)} old` : sig ? `${sig.signal.ageMin}m old` : '';
  const calls = row?.telegram ? row.telegram.calls.length : sig?.telegram ? sig.telegram.calls.length : 0;
  const status = [stage, ageText, calls ? `${calls} Telegram call${calls === 1 ? '' : 's'}` : 'no Telegram calls'].filter(Boolean).join(' · ');
  const mc = row ? (row.mcIssue ? null : row.mcUsd) : sig && solUsd ? sig.signal.marketCapSol * solUsd : null;
  const buys = row?.buys5m ?? null;
  const sells = row?.sells5m ?? null;
  const flow = buys !== null && sells !== null && buys + sells > 0 ? { buys, sells, share: buys / (buys + sells) } : null;

  const head = picked
    ? 'SELECTED ON RADAR'
    : `● CONTACT${fired ? ` · SIGNAL FIRED ${agoText(now - fired).toUpperCase()} AGO` : ''}`;

  return (
    <section
      aria-labelledby="contact-h"
      className={cn(
        'rounded-lg border p-5',
        danger ? 'border-danger-line bg-danger-soft' : warns.length ? 'border-warning-line bg-warning-soft' : tier ? 'border-blip-signal bg-accent-soft' : 'border-line-strong bg-surface',
      )}
    >
      <div className="flex items-center gap-2">
        <h2 id="contact-h" className={cn('font-mono text-xs tracking-[0.08em]', danger ? 'text-danger' : warns.length ? 'text-warning' : 'text-accent-fg')}>
          {head}
        </h2>
        {picked && (
          <button type="button" onClick={onBack} className="ml-auto h-6 rounded px-1 text-xs text-muted underline hover:text-fg">
            Back to strongest signal
          </button>
        )}
      </div>

      {danger && (
        <ul className="mt-3 space-y-1 rounded border border-danger-line p-2 text-sm text-danger" aria-label="Red flags">
          {flagged && <li>✕ Red flags · safety {row!.safety!.score} of 100</li>}
          {collapsed && <li>✕ Collapsed: {Math.round(row!.drawdownPct ?? 80)}% below its highest seen market cap</li>}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {tier ? (
          <span className={cn('num font-mono text-[56px] font-bold leading-none', danger ? 'text-danger' : warns.length ? 'text-warning' : 'text-accent-fg')}>
            <span className="sr-only">Signal </span>
            {tier}
          </span>
        ) : (
          <span className="font-mono text-sm text-subtle">No signal now</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-2xl font-bold text-fg">
            {name}
            {fullName && fullName !== name && <span className="ml-2 text-sm font-normal text-muted">{fullName}</span>}
          </p>
          <p className="text-sm text-muted">{status}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
        <Metric label="Market cap" value={row?.mcIssue ? 'Data inconsistent' : money(mc, 'usd', solUsd)} />
        {row?.change5m != null && <Metric label="5 min change" value={pct(row.change5m)} tone={row.change5m > 0 ? 'signal' : row.change5m < 0 ? 'danger' : undefined} />}
        {row?.drawdownPct != null && <Metric label="From peak" value={row.drawdownPct >= 1 ? `−${Math.round(row.drawdownPct)}%` : 'At peak'} tone={row.drawdownPct >= 50 ? 'danger' : undefined} />}
        {tier && TIER_RESULTS[tier] && (
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-xs text-subtle">Doubled in testing</dt>
            <dd className="num flex items-center gap-1 font-mono text-lg text-fg">
              {TIER_RESULTS[tier].doubled}
              <Tooltip text={ODDS_NOTE}>
                <button type="button" aria-label="About this figure" className="grid h-6 w-6 place-items-center rounded text-subtle hover:text-fg">
                  <IconInfo className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </dd>
          </div>
        )}
        {safetyLocked ? (
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-xs text-subtle">Red flags</dt>
            <dd className="text-sm">
              <a href={upgradeLink('pro')} className="text-accent-fg underline">
                Safety needs Pro
              </a>
            </dd>
          </div>
        ) : (
          <Metric label="Red flags" value={flagged ? '✕ Yes' : row?.safety ? '✓ None' : 'Not checked'} tone={flagged ? 'danger' : row?.safety ? 'signal' : undefined} />
        )}
      </dl>

      {warns.length > 0 && (
        <div className="mt-3 rounded border border-warning-line p-2 text-sm text-warning">
          <p className="font-semibold">! {warns.length} untested warning{warns.length === 1 ? '' : 's'} (not part of the tested safety score)</p>
          <ul className="mt-1 list-disc pl-5">
            {warns.map((w) => (
              <li key={w.key}>{w.text}</li>
            ))}
          </ul>
        </div>
      )}

      {flow && (
        <div className="mt-3">
          <div className="flex h-1.5 overflow-hidden rounded-sm" aria-hidden>
            <div className="bg-blip-signal" style={{ width: `${flow.share * 100}%` }} />
            <div className="flex-1 bg-blip-danger" />
          </div>
          <p className="num mt-1 font-mono text-xs text-subtle">
            Last 5 min: {flow.buys} buys · {flow.sells} sells
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={danger || warns.length ? 'secondary' : 'primary'} onClick={() => onOpen(mint)}>
          Open coin
        </Button>
        <Button
          onClick={() =>
            navigator.clipboard
              .writeText(mint)
              .then(() => show('Address copied'))
              .catch(() => show('Could not copy: your browser blocked clipboard access'))
          }
        >
          Copy address
        </Button>
        <Button aria-pressed={watching} onClick={() => toggle(watchId)}>
          {watching ? '★ Watching' : '☆ Watch'}
        </Button>
      </div>
    </section>
  );
}
