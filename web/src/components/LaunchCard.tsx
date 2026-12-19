import { dataAge, pumpfunSubtitle } from '../lib/display';
import { useState } from 'react';
import type { Launch, LaunchStatus } from '../../../shared/types';
import { useMoney } from '../lib/currency';
import { StarButton } from '../lib/watchlist';
import { compact, countdown, formatUsd, shortAddress, timeAgo } from '../lib/format';
import { ChainChip, SafetyBadge } from './Badges';
import { SignalChip } from './Signals';

export const STATUS_META: Record<LaunchStatus, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-sky-500/10 text-sky-300' },
  live: { label: 'Live', className: 'bg-emerald-500/10 text-emerald-400' },
  graduating: { label: 'Graduating soon', className: 'bg-amber-500/10 text-amber-400' },
  graduated: { label: 'Graduated', className: 'bg-emerald-500/10 text-emerald-400' },
  'sale-open': { label: 'Sale open', className: 'bg-emerald-500/10 text-emerald-400' },
};

export function StatusPill({ status }: { status: LaunchStatus }) {
  const s = STATUS_META[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.className}`}>{s.label}</span>;
}

export function LaunchAvatar({ launch, size = 40 }: { launch: Launch; size?: number }) {
  const label = (launch.ticker ?? launch.name ?? '?').replace(/^\$/, '').slice(0, 2).toUpperCase();
  return launch.imageUrl ? (
    <img src={launch.imageUrl} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-xl bg-slate-800 object-cover shadow-md" style={{ width: size, height: size }} />
  ) : (
    <div className="grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-800 text-sm font-bold text-slate-100 shadow-md" style={{ width: size, height: size }}>
      {label}
    </div>
  );
}

/** The time line of a card: countdown, age, or sale window. */
export function LaunchTiming({ launch, now }: { launch: Launch; now: number }) {
  const at = launch.launchAt ? Date.parse(launch.launchAt) : null;
  const end = launch.endsAt ? Date.parse(launch.endsAt) : null;
  const approx = launch.launchTimeConfidence === 'approx' ? ' (approx.)' : '';

  if (launch.kind === 'token-sale') {
    const round = launch.sale?.round ?? 'Token sale';
    const help = roundHelp(round);
    const what = `${round}${help ? ` = ${help}` : ''}`;
    const day = (ms: number) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    if (launch.status === 'sale-open') {
      if (end && end > now) return <Timing big={`Sale ends in ${countdown(end - now)}`} small={`${what} · closes ${day(end)}`} tone="live" left={end - now} />;
      return <Timing big="Sale open now" small={`${what} · ${at ? `open since ${day(at)}` : launch.sale?.dateText ?? 'no end date listed'}`} tone="live" />;
    }
    if (at && at > now) return <Timing big={`Sale starts in ${countdown(at - now)}`} small={`${what} · opens ${day(at)}`} tone="soon" left={at - now} />;
    return <Timing big="Sale date not announced yet" small={what} tone="none" />;
  }
  if (launch.kind === 'pumpfun') {
    return <Timing big={at ? `Created ${timeAgo(launch.launchAt, now)}` : 'Live'} small={pumpfunSubtitle(launch.status)} tone="live" />;
  }
  if (at === null) return <Timing big="Time not announced" small="Watch the posts for the CA" tone="none" />;
  if (at > now) return <Timing big={`Launches in ${countdown(at - now)}`} small={`${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · from “${launch.launchTimeText}”${approx}`} tone="soon" left={at - now} />;
  return <Timing big={`Launched ${timeAgo(launch.launchAt, now)}`} small={`from “${launch.launchTimeText}”${approx}`} tone="live" />;
}

/** Plain-words meaning of a sale round. */
export function roundHelp(round: string): string | null {
  if (/\bIEO\b/i.test(round)) return 'sale run by an exchange';
  if (/\bIDO\b/i.test(round)) return 'sale on a launchpad';
  if (/\bICO\b/i.test(round)) return 'sale run by the project';
  if (/\bICM\b/i.test(round)) return 'community sale';
  if (/pre-?sale/i.test(round)) return 'early sale before the token exists';
  if (/private/i.test(round)) return 'private round for selected buyers';
  if (/\bTGE\b/i.test(round)) return 'the day the token is created and starts trading';
  if (/binance wallet/i.test(round)) return 'sale inside Binance Wallet';
  return null;
}

const HOUR = 3_600_000;

/**
 * Countdown line. `left` (ms until the moment) adds urgency: under 2 h it turns
 * orange, under 15 min red and pulsing.
 */
function Timing({ big, small, tone, left }: { big: string; small: string; tone: 'soon' | 'live' | 'none'; left?: number }) {
  const urgency = left === undefined ? 'none' : left < HOUR / 4 ? 'critical' : left < 2 * HOUR ? 'warn' : 'none';
  const color =
    urgency === 'critical'
      ? 'text-red-400 animate-pulse'
      : urgency === 'warn'
        ? 'text-orange-300'
        : tone === 'soon'
          ? 'text-sky-200'
          : tone === 'live'
            ? 'text-emerald-200'
            : 'text-ink-300';
  return (
    <div>
      <div className={`num flex items-center gap-2 text-xl font-semibold leading-tight transition-colors duration-500 ${color}`}>
        {urgency !== 'none' && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${urgency === 'critical' ? 'bg-red-500/15 text-red-300' : 'bg-orange-500/15 text-orange-200'}`}
          >
            {urgency === 'critical' ? 'Now' : 'Soon'}
          </span>
        )}
        {big}
      </div>
      {small && <div className="mt-0.5 truncate text-xs text-ink-400">{small}</div>}
    </div>
  );
}

/** One-click copy of a contract address (doesn't open the card). */
export function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        await navigator.clipboard.writeText(address).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1_500);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      title={`Copy contract address ${address}`}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono transition-colors duration-200 ${
        copied ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800/70 text-slate-300 hover:bg-blue-500/20 hover:text-blue-200'
      }`}
    >
      {copied ? '✓ Copied' : <>⧉ {shortAddress(address)}</>}
    </button>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div title={hint} className="min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-ink-400">{label}</div>
      <div className="num truncate text-sm font-medium text-ink-100">{value}</div>
    </div>
  );
}

function Facts({ launch }: { launch: Launch }) {
  const money = useMoney();
  if (launch.kind === 'pumpfun') {
    return (
      <div className="space-y-2 rounded-xl bg-slate-950/40 px-3 py-2.5">
        <div>
          <div className="flex justify-between text-[10px] uppercase tracking-wide text-ink-400">
            <span>Bonding curve</span>
            <span className="num text-ink-100">{launch.bondingCurvePct ?? 0}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--accent-track)' }}>
            <div className="h-full rounded-full" style={{ width: `${launch.bondingCurvePct ?? 0}%`, background: (launch.bondingCurvePct ?? 0) >= 70 ? 'var(--status-warning)' : 'var(--accent)' }} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Fact label="Market cap" value={money(launch.marketCapUsd, launch.chain, formatUsd(launch.marketCapUsd))} />
          <Fact label="Creator" value={launch.owner.wallet ? shortAddress(launch.owner.wallet) : '–'} hint={launch.owner.wallet ?? undefined} />
          <Fact label="Its coins" value={launch.owner.coinsCreated ? String(launch.owner.coinsCreated) : '–'} hint="Coins this wallet created that the scanner has seen this session" />
        </div>
      </div>
    );
  }
  if (launch.kind === 'token-sale') {
    const s = launch.sale;
    return (
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/40 px-3 py-2.5">
        <Fact label="Price" value={s?.price ? money(s.price, launch.chain, s.price) : '–'} />
        <Fact label="Goal" value={s?.goal || s?.raised ? money(s.goal ?? s.raised, launch.chain, (s.goal ?? s.raised)!) : '–'} />
        <Fact label="Valuation" value={s?.valuation ? money(s.valuation, launch.chain, s.valuation) : '–'} />
      </div>
    );
  }
  const h = launch.hype;
  return (
    <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-950/40 px-3 py-2.5">
      <Fact label="Accounts" value={String(h?.uniqueAccounts ?? 0)} hint="Different accounts posting about it" />
      <Fact label="Posts" value={String(h?.posts ?? 0)} />
      <Fact label="Reach" value={compact(h?.reach ?? 0)} hint="Followers of non-bot accounts" />
      <Fact label="Bots" value={`${Math.round((h?.botRatio ?? 0) * 100)}%`} hint="Share of bot-like or copy-paste posts" />
    </div>
  );
}

export function LaunchCard({ launch, now, onOpen, dimmed = false, onRetry }: { launch: Launch; now: number; onOpen: () => void; dimmed?: boolean; onRetry?: () => void }) {
  const fresh = dataAge(launch.updatedAt, launch.kind, now);
  const ownerLine =
    launch.kind === 'x-launch'
      ? `${launch.owner.summary}${launch.owner.accountAgeDays !== null ? ` · ${launch.owner.accountAgeDays}d old` : ''}${launch.owner.followers !== null ? ` · ${compact(launch.owner.followers)} followers` : ''}`
      : launch.owner.summary;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      aria-disabled={dimmed || undefined}
      className={`group flex w-full animate-fade-in cursor-pointer flex-col gap-3 rounded-2xl bg-slate-900/50 p-5 text-left shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all duration-300 ease-in-out hover:-translate-y-1 hover:bg-slate-900/80 hover:shadow-[0_14px_40px_rgba(198,255,61,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
        dimmed ? 'opacity-25 saturate-50 hover:opacity-60' : 'opacity-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <LaunchAvatar launch={launch} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-ink-100">{launch.name ?? launch.ticker ?? 'Unnamed'}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            {launch.ticker && <span className="font-mono text-xs text-ink-300">${launch.ticker}</span>}
            <ChainChip chain={launch.chain} />
            <StatusPill status={launch.status} />
            {launch.platform && <span className="text-[11px] text-ink-400">on {launch.platform}</span>}
            {launch.signal && launch.signal.score > 0 && <SignalChip signal={launch.signal} />}
            {launch.telegram && (
              <span className="num rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300" title={`${launch.telegram.calls.length} channel(s), ${launch.telegram.calls.reduce((n, c) => n + 1 + c.reposts.length, 0)} post(s)`}>
                TG {launch.telegram.calls.reduce((n, c) => n + 1 + c.reposts.length, 0)}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <StarButton id={launch.id} name={launch.name ?? launch.ticker ?? 'this coin'} />
          <SafetyBadge safety={launch.safety} title={launch.safety?.title} since={launch.firstSeenAt} onRetry={onRetry} />
        </div>
      </div>

      <LaunchTiming launch={launch} now={now} />
      {fresh?.stale && (
        <p className="rounded-md bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200" role="status">
          Stale: {fresh.text.replace('Data as of ', 'last updated ')}. Times and status above may have changed.
        </p>
      )}
      <Facts launch={launch} />

      <p className="truncate text-xs text-ink-300" title={ownerLine}>
        <span className="text-ink-400">{launch.kind === 'token-sale' ? 'Backers: ' : 'Owner: '}</span>
        {ownerLine}
      </p>
      {fresh && (
        <p className={`num text-[11px] ${fresh.stale ? 'text-amber-300' : 'text-ink-400'}`} title={new Date(launch.updatedAt).toLocaleString()}>
          {fresh.text}
        </p>
      )}

      {/* Where to buy + links; clicks here open the link, not the card. */}
      <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
        {launch.whereToBuy.slice(0, 3).map((b) => (
          <a
            key={b.url + b.label}
            href={b.url}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200 transition-colors duration-200 hover:bg-blue-500/30"
          >
            {b.label} ↗
          </a>
        ))}
        {launch.links.slice(0, 3).map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="rounded-full bg-slate-800/70 px-3 py-1 text-xs text-slate-300 transition-colors duration-200 hover:bg-slate-700/70 hover:text-slate-100">
            {l.label} ↗
          </a>
        ))}
        {!launch.whereToBuy.length && !launch.links.length && <span className="text-xs text-ink-400">No links found yet</span>}
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-white/5 pt-3 text-[11px] text-slate-500">
        {launch.ca ? <CopyAddress address={launch.ca} /> : <span className="font-mono">CA not posted yet</span>}
        <span>seen {timeAgo(launch.firstSeenAt, now)}</span>
        <span className="text-slate-400 transition-colors group-hover:text-blue-300">Full details →</span>
      </div>
    </div>
  );
}
