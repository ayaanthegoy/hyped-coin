import type { Token } from '../../../shared/types';
import { compact, timeAgo } from '../lib/format';
import { ChainBadge, SafetyBadge, TrendPill } from './Badges';
import { StarButton } from '../lib/watchlist';
import { CopyAddress } from './LaunchCard';
import { Sparkline } from './Sparkline';

function Avatar({ token }: { token: Token }) {
  const label = (token.symbol ?? token.address.slice(2, 4)).slice(0, 2).toUpperCase();
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-800 text-sm font-bold text-slate-100 shadow-md">
      {label}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div title={hint}>
      <div className="text-[10px] uppercase tracking-wide text-ink-400">{label}</div>
      <div className="num text-sm font-medium text-ink-100">{value}</div>
    </div>
  );
}

export function TokenCard({ token, rank, onOpen, dimmed = false }: { token: Token; rank: number; onOpen: () => void; dimmed?: boolean }) {
  const { hype } = token;
  const sentiment = hype.sentiment > 0.2 ? 'Bullish' : hype.sentiment < -0.2 ? 'Bearish' : 'Mixed';

  return (
    // A div, not a button: it contains its own copy button (buttons can't nest).
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      className={`group relative cursor-pointer flex w-full animate-fade-in flex-col gap-4 rounded-2xl bg-slate-900/50 p-5 text-left transition-all duration-300 ease-in-out hover:-translate-y-1 hover:bg-slate-900/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
        hype.isHighHype
          ? 'shadow-[0_8px_30px_rgba(198,255,61,0.16)] hover:shadow-[0_14px_44px_rgba(198,255,61,0.28)]'
          : 'shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-[0_14px_40px_rgba(198,255,61,0.14)]'
      } ${dimmed ? 'opacity-25 saturate-50 hover:opacity-60' : 'opacity-100'}`}
    >
      {/* Header: identity + safety */}
      <div className="flex items-start gap-3">
        <Avatar token={token} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold text-ink-100">{token.name ?? 'Unknown token'}</span>
            <span className="text-xs text-ink-400">#{rank}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs text-ink-300">${token.symbol ?? '???'}</span>
            <ChainBadge chain={token.chain} />
            {hype.isHighHype && (
              <span className="rounded-full bg-[#7c8cff]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#c3cbff]">
                🔥 High Hype
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <StarButton id={token.id} name={token.name ?? token.symbol ?? 'this token'} />
          <SafetyBadge safety={token.safety} />
        </div>
      </div>

      {/* Hype score + meter + sparkline */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="num text-3xl font-extrabold leading-none tracking-tight text-slate-50">{hype.hypeScore}</span>
            <span className="text-xs text-ink-400">hype</span>
            <TrendPill pct={hype.velocityChangePct} trend={hype.trend} />
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--accent-track)' }}>
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${hype.hypeScore}%`, background: 'var(--accent)' }} />
          </div>
          <div className="num mt-1.5 text-xs text-ink-300">
            <span className="font-semibold text-ink-100">{hype.velocity}</span> tweets/min
          </div>
        </div>
        <Sparkline samples={token.hypeHistory} />
      </div>

      {/* Social stats */}
      <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-950/40 px-3 py-2.5">
        <Stat label="Accounts" value={String(hype.uniqueAuthors)} hint="Unique accounts, last 30 min" />
        <Stat label="Reach" value={compact(hype.weightedReach)} hint="Followers of non-bot accounts" />
        <Stat label="Mood" value={sentiment} hint={`Sentiment ${hype.sentiment}`} />
        <Stat label="Bots" value={`${Math.round(hype.botRatio * 100)}%`} hint="Share of bot/spam-like mentions" />
      </div>

      {/* Prominent handles */}
      <div className="flex min-h-[26px] flex-wrap gap-1.5">
        {token.topCallers.slice(0, 3).map((c) => (
          <span
            key={c.handle}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs ${
              c.isAlphaCaller ? 'bg-amber-500/10 text-amber-300' : 'bg-slate-800/70 text-slate-300'
            }`}
            title={`${c.mentions} mention${c.mentions > 1 ? 's' : ''}${c.isAlphaCaller ? ' · tracked alpha caller' : ''}`}
          >
            {c.isAlphaCaller && <span aria-label="alpha caller">★</span>}@{c.handle}
            {c.verified && <span className="text-sky-300" aria-label="verified">✓</span>}
            <span className="num text-ink-400">{compact(c.followers)}</span>
          </span>
        ))}
        {!token.topCallers.length && <span className="text-xs text-ink-400">Only bot-like accounts so far</span>}
      </div>

      <div className="flex items-center justify-between border-t border-white/5 pt-3 text-[11px] text-slate-500">
        <CopyAddress address={token.address} />
        <span>first seen {timeAgo(token.firstSeenAt)}</span>
        <span className="text-slate-400 transition-colors group-hover:text-blue-300">Security breakdown →</span>
      </div>
    </div>
  );
}
