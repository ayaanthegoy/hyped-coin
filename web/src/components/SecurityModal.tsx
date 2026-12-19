/**
 * Security Breakdown modal: the full automated reasoning behind a token's
 * Safety Score, the raw facts it was computed from, and recent tweets.
 */
import { safetyHeadline } from '../lib/display';
import { useEffect, useState } from 'react';
import { IntelPanel } from './IntelPanel';
import type { FactorStatus, Mention, SafetyFacts, Token, TokenDetail } from '../../../shared/types';
import { useMoney } from '../lib/currency';
import { CHAIN_META, compact, dexscreenerUrl, formatUsd, GRADE_META, timeAgo } from '../lib/format';
import { ChainBadge, SafetyBadge } from './Badges';
import { TelegramPanel } from './Signals';

export const STATUS_META: Record<FactorStatus, { icon: string; color: string; label: string }> = {
  pass: { icon: '✓', color: 'var(--status-good)', label: 'Pass' },
  warn: { icon: '!', color: 'var(--status-warning)', label: 'Caution' },
  fail: { icon: '✕', color: 'var(--status-critical)', label: 'Fail' },
  unknown: { icon: '?', color: '#7d8799', label: 'Unverified' },
};

export function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Safety score ${score} of 100`}>
      <circle cx="44" cy="44" r={r} fill="none" stroke={`color-mix(in srgb, ${color} 18%, #161b25)`} strokeWidth="8" />
      <circle
        cx="44"
        cy="44"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`}
        transform="rotate(-90 44 44)"
      />
      <text x="44" y="50" textAnchor="middle" className="fill-ink-100 text-[22px] font-semibold">
        {score}
      </text>
    </svg>
  );
}

/** Scored factor lines with their reasoning (used for tokens and launches). */
export function FactorList({ factors }: { factors: { key: string; label: string; status: FactorStatus; points: number; maxPoints: number; reasoning: string }[] }) {
  return (
    <ul className="space-y-2">
      {factors.map((f) => {
        const st = STATUS_META[f.status];
        return (
          <li key={f.key} className="flex gap-3 rounded-xl border border-ink-700 bg-ink-850 p-3">
            <span
              className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-ink-950"
              style={{ backgroundColor: st.color }}
              aria-hidden
            >
              {st.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink-100">
                  {f.label} <span className="font-normal text-ink-400">· {st.label}</span>
                </span>
                <span className="num text-xs text-ink-300">
                  {f.points}/{f.maxPoints} pts
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink-700">
                <div className="h-full rounded-full" style={{ width: `${(f.points / f.maxPoints) * 100}%`, backgroundColor: st.color }} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{f.reasoning}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function FactsGrid({ facts }: { facts: SafetyFacts }) {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const age = facts.projectAccount.ageDays;
  const rows: [string, string][] = [
    ['LP status', `${cap(facts.lp.status)}${facts.lp.lockedPct !== null ? ` (${facts.lp.lockedPct}%)` : ''}`],
    ['Mint authority', cap(facts.mintAuthority)],
    ...(facts.freezeAuthority ? ([['Freeze authority', cap(facts.freezeAuthority)]] as [string, string][]) : []),
    ['Top 10 holders', facts.top10HolderPct !== null ? `${facts.top10HolderPct}%` : 'Unknown'],
    ['Project X', facts.projectAccount.handle ? `@${facts.projectAccount.handle}` : 'None linked'],
    ['Account age', age !== null ? `${age} day${age === 1 ? '' : 's'}` : 'Unknown'],
    ...((facts.traps
      ? [
          ['Can sell', facts.traps.honeypot ? 'NO (honeypot)' : facts.traps.cannotSellAll ? 'Only part' : facts.traps.honeypot === false ? 'Yes' : 'Unknown'],
          ['Buy / sell tax', facts.traps.buyTax !== null || facts.traps.sellTax !== null ? `${facts.traps.buyTax ?? '?'}% / ${facts.traps.sellTax ?? '?'}%` : 'Unknown'],
        ]
      : []) as [string, string][]),
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] uppercase tracking-wide text-ink-400">{k}</dt>
          <dd className="num text-ink-100">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function MentionRow({ m }: { m: Mention }) {
  const tone = m.sentimentLabel === 'bullish' ? 'text-emerald-300' : m.sentimentLabel === 'bearish' ? 'text-rose-300' : 'text-ink-300';
  return (
    <li className="rounded-lg bg-ink-900/70 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-ink-100">@{m.authorHandle}</span>
        <span className="num text-ink-400">{compact(m.authorFollowers)} followers</span>
        {(m.engagement ?? 0) > 0 && <span className="num text-ink-400">· {compact(m.engagement ?? 0)} engagements{m.views ? ` · ${compact(m.views)} views` : ''}</span>}
        {m.isAlphaCaller && <span className="text-amber-300">★ alpha caller</span>}
        <span className={`capitalize ${tone}`}>{m.sentimentLabel}</span>
        {m.isBotLike && <span className="rounded bg-rose-500/15 px-1.5 text-rose-300">bot-like {Math.round(m.botScore * 100)}%</span>}
        <span className="ml-auto text-ink-400">{timeAgo(m.createdAt)}</span>
      </div>
      <p className="mt-1 break-words text-sm text-ink-300">{m.text}</p>
    </li>
  );
}

export function SecurityModal({ token, onClose }: { token: Token; onClose: () => void }) {
  const [detail, setDetail] = useState<TokenDetail | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/tokens/${encodeURIComponent(token.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setDetail(d))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token.id, token.hype.totalMentions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const safety = token.safety;
  const money = useMoney();
  const grade = safety ? GRADE_META[safety.grade] : null;

  const copy = async () => {
    await navigator.clipboard.writeText(token.address).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="w-full max-w-5xl animate-fade-in rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title */}
        <div className="flex items-start justify-between gap-4 border-b border-ink-700 p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="modal-title" className="text-lg font-semibold text-ink-100">
                {token.name ?? 'Unknown token'} <span className="font-mono text-sm text-ink-400">${token.symbol ?? '???'}</span>
              </h2>
              <ChainBadge chain={token.chain} />
            </div>
            <button onClick={copy} className="mt-1 max-w-full truncate font-mono text-xs text-ink-400 hover:text-ink-100" title="Copy contract address">
              {token.address} {copied ? '✓ copied' : '⧉'}
            </button>
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              <a className="text-blue-300 hover:underline" href={dexscreenerUrl(token.chain, token.address)} target="_blank" rel="noreferrer">
                DexScreener ↗
              </a>
              <a className="text-blue-300 hover:underline" href={CHAIN_META[token.chain].explorer(token.address)} target="_blank" rel="noreferrer">
                Explorer ↗
              </a>
              {token.projectHandle && (
                <a className="text-blue-300 hover:underline" href={`https://x.com/${token.projectHandle}`} target="_blank" rel="noreferrer">
                  @{token.projectHandle} ↗
                </a>
              )}
              <span className="text-ink-400">
                Price {money(token.priceUsd, token.chain, formatUsd(token.priceUsd))} · Liquidity {money(token.liquidityUsd, token.chain, formatUsd(token.liquidityUsd))}
              </span>
            </div>
          </div>
          <button autoFocus onClick={onClose} className="rounded-lg p-2 text-ink-400 hover:bg-ink-800 hover:text-ink-100" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="space-y-6 p-5">
          <IntelPanel token={token} />
          {token.telegram && <TelegramPanel activity={token.telegram} now={Date.now()} />}

          {!safety || !grade ? (
            <p className="text-sm text-ink-400">Security scan in progress. Results appear within a scan cycle or two.</p>
          ) : (
            <>
              {/* Verdict */}
              <section className="flex flex-wrap items-center gap-5">
                <ScoreRing score={safety.score} color={grade.color} />
                <div className="min-w-0 flex-1 space-y-2">
                  <SafetyBadge safety={safety} size="lg" />
                  <p className="text-sm font-medium text-ink-100">{safetyHeadline(safety)}</p>
                  <p className="text-xs text-ink-400">
                    {safety.source === 'mock' ? 'Simulated data' : 'Live on-chain data'} · checked {timeAgo(safety.checkedAt)}
                    {safety.unknownCount > 0 && ` · ${safety.unknownCount} factor${safety.unknownCount > 1 ? 's' : ''} unverified`}
                  </p>
                </div>
              </section>

              {/* Reasoning fragments */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Automated reasoning</h3>
                <FactorList factors={safety.factors} />
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Raw facts</h3>
                <FactsGrid facts={safety.facts} />
              </section>
            </>
          )}

          {detail && detail.topPosts.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Top posts · ranked by engagement</h3>
              <ul className="space-y-2">
                {detail.topPosts.map((m) => (
                  <MentionRow key={`top-${m.tweetId}`} m={m} />
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Recent mentions</h3>
            {detail ? (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {detail.recentMentions.map((m) => (
                  <MentionRow key={m.tweetId} m={m} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-400">Loading…</p>
            )}
          </section>

          <p className="border-t border-ink-700 pt-4 text-[11px] leading-relaxed text-ink-400">
            Automated heuristics, not financial advice. A high score can't rule out every scam (e.g. hidden contract logic, off-chain insider
            wallets). Always verify on-chain before buying.
          </p>
        </div>
      </div>
    </div>
  );
}
