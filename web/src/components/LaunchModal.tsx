/**
 * Full details of one launch: where to buy, who owns it, links, sale terms,
 * the safety / due-diligence breakdown and the posts it was found in.
 */
import { safetyHeadline } from '../lib/display';
import { type ReactNode, useEffect, useState } from 'react';
import type { Launch, LaunchDetail, LaunchLink } from '../../../shared/types';
import { useNow } from '../hooks/useNow';
import { CurrencyToggle, useMoney } from '../lib/currency';
import { compact, formatUsd, GRADE_META, timeAgo } from '../lib/format';
import { ChainChip, SafetyBadge } from './Badges';
import { LaunchAvatar, LaunchTiming, StatusPill } from './LaunchCard';
import { FactorList, ScoreRing } from './SecurityModal';
import { usePlan } from '../lib/plan';
import { LockedScore } from './Locked';
import { SignalPanel, TelegramPanel } from './Signals';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">{title}</h3>
      {children}
    </section>
  );
}

function LinkList({ links, primary }: { links: LaunchLink[]; primary?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) => (
        <a
          key={l.url + l.label}
          href={l.url}
          target="_blank"
          rel="noreferrer"
          className={
            primary
              ? 'rounded-lg bg-[#5f6fe0] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#7c8cff]'
              : 'rounded-lg bg-ink-800 px-3 py-1.5 text-sm text-ink-300 ring-1 ring-ink-700 hover:text-ink-100'
          }
        >
          {l.label} ↗
        </a>
      ))}
    </div>
  );
}

function Rows({ rows }: { rows: [string, string | null | undefined][] }) {
  const shown = rows.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
      {shown.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-ink-400">{k}</dt>
          <dd className="num break-words text-ink-100">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LaunchModal({ launch, onClose }: { launch: Launch; onClose: () => void }) {
  const now = useNow(1000);
  const [full, setFull] = useState<Launch | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/launches/${encodeURIComponent(launch.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: LaunchDetail | null) => !cancelled && d && setFull(d.launch))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [launch.id, launch.updatedAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const l = full ?? launch;
  const money = useMoney();
  const m = (v: string | null | undefined) => (v ? money(v, l.chain, v) : null);
  const { info } = usePlan();
  const safetyLocked = Boolean(info && !info.safety);
  const safety = l.safety;
  const grade = safety ? GRADE_META[safety.grade] : null;
  const o = l.owner;

  const copy = async () => {
    if (!l.ca) return;
    await navigator.clipboard.writeText(l.ca).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-title"
        className="w-full max-w-3xl animate-fade-in rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-700 p-5">
          <div className="flex min-w-0 gap-3">
            <LaunchAvatar launch={l} size={48} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="launch-title" className="text-lg font-semibold text-ink-100">
                  {l.name ?? l.ticker ?? 'Unnamed'} {l.ticker && <span className="font-mono text-sm text-ink-400">${l.ticker}</span>}
                </h2>
                <ChainChip chain={l.chain} />
                <StatusPill status={l.status} />
              </div>
              {l.ca ? (
                <button onClick={copy} className="mt-1 max-w-full truncate font-mono text-xs text-ink-400 hover:text-ink-100" title="Copy contract address">
                  {l.ca} {copied ? '✓ copied' : '⧉'}
                </button>
              ) : (
                <p className="mt-1 text-xs text-ink-400">Contract address not posted yet: never buy a CA from DMs or replies, only from the project's own account.</p>
              )}
              {l.description && <p className="mt-2 line-clamp-3 text-sm text-ink-300">{l.description}</p>}
            </div>
          </div>
          <button autoFocus onClick={onClose} className="rounded-lg p-2 text-ink-400 hover:bg-ink-800 hover:text-ink-100" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="space-y-6 p-5">
          <LaunchTiming launch={l} now={now} />

          {l.signal && <SignalPanel signal={l.signal} now={now} />}
          {l.telegram && <TelegramPanel activity={l.telegram} now={now} />}

          <Section title="Where to buy">
            {l.whereToBuy.length ? <LinkList links={l.whereToBuy} primary /> : <p className="text-sm text-ink-400">Not announced yet.</p>}
          </Section>

          <Section title={l.kind === 'token-sale' ? 'Team & backers' : 'Who owns it'}>
            <div className="space-y-2 text-sm text-ink-300">
              <p className="text-ink-100">{o.summary}</p>
              <Rows
                rows={[
                  ['X account', o.handle ? `@${o.handle}` : null],
                  ['Followers', o.followers !== null ? compact(o.followers) : null],
                  ['Account age', o.accountAgeDays !== null ? `${o.accountAgeDays} days` : null],
                  ['Verified', o.verified ? 'Yes' : null],
                  ['Creator wallet', o.wallet],
                  ['Coins by this wallet', o.coinsCreated !== null ? `${o.coinsCreated} (seen this session)` : null],
                ]}
              />
              {o.walletUrl && (
                <a href={o.walletUrl} target="_blank" rel="noreferrer" className="text-xs text-[#b3bcff] hover:underline">
                  View creator wallet on Solscan ↗
                </a>
              )}
              {l.backers.length > 0 && <p>Investors: {l.backers.join(', ')}</p>}
            </div>
          </Section>

          {l.links.length > 0 && (
            <Section title="Website & socials">
              <LinkList links={l.links} />
            </Section>
          )}

          <Section title="Key facts">
            {(l.marketCapUsd !== null || l.sale) && (
              <div className="-mt-1 mb-1 flex justify-end">
                <CurrencyToggle />
              </div>
            )}
            <Rows
              rows={[
                ['Platform', l.platform],
                [l.kind === 'token-sale' ? 'Sale starts' : 'Launch time', l.launchAt ? new Date(l.launchAt).toLocaleString() : null],
                ['Sale ends', l.endsAt ? new Date(l.endsAt).toLocaleString() : null],
                ['Time source', l.launchTimeText ? `“${l.launchTimeText}”${l.launchTimeConfidence === 'approx' ? ' (approx.)' : ''}` : null],
                ['Bonding curve', l.bondingCurvePct !== null ? `${l.bondingCurvePct}%` : null],
                ['Market cap', l.marketCapUsd !== null ? money(l.marketCapUsd, l.chain, formatUsd(l.marketCapUsd)) : null],
                ['Round', l.sale?.round],
                ['Token price', m(l.sale?.price)],
                ['Raise goal', m(l.sale?.goal)],
                ['Raised', m(l.sale?.raised)],
                ['Valuation', m(l.sale?.valuation)],
                ['Category', l.sale?.categories.join(', ')],
                ['Posts', l.hype ? String(l.hype.posts) : null],
                ['Accounts posting', l.hype ? String(l.hype.uniqueAccounts) : null],
                ['Bot-like posts', l.hype ? `${Math.round(l.hype.botRatio * 100)}%` : null],
              ]}
            />
            {l.sale?.vesting && <p className="mt-2 text-sm text-ink-300">Unlock / vesting: {l.sale.vesting}</p>}
          </Section>

          {safetyLocked && (
            <Section title="Safety Score">
              <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-slate-950/40 p-4 ring-1 ring-lime-400/20">
                <LockedScore size="lg" />
                <p className="min-w-0 flex-1 text-sm text-ink-300">
                  Liquidity lock, mint authority, holder concentration, project age and honeypot checks are included in <b className="text-lime-300">Pro</b>.
                </p>
              </div>
            </Section>
          )}
          {safety && grade && (
            <>
              <Section title={safety.title}>
                <div className="flex flex-wrap items-center gap-5">
                  <ScoreRing score={safety.score} color={grade.color} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <SafetyBadge safety={safety} size="lg" title={safety.title} />
                    <p className="text-sm font-medium text-ink-100">{safetyHeadline(safety)}</p>
                    <p className="text-xs text-ink-400">
                      {safety.onChain ? 'Includes live on-chain checks (RugCheck / GoPlus)' : l.kind === 'token-sale' ? 'From the public sale listing' : 'From posts and listing data (no contract to check yet)'} · checked{' '}
                      {timeAgo(safety.checkedAt, now)}
                      {safety.unknownCount > 0 && ` · ${safety.unknownCount} unverified`}
                    </p>
                  </div>
                </div>
              </Section>
              <FactorList factors={safety.factors} />
            </>
          )}

          {l.posts.length > 0 && (
            <Section title="Posts">
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {l.posts.map((p) => (
                  <li key={p.id} className="rounded-lg bg-ink-900/70 px-3 py-2 ring-1 ring-ink-800">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <a href={p.url} target="_blank" rel="noreferrer" className="font-medium text-ink-100 hover:underline">
                        @{p.authorHandle}
                      </a>
                      <span className="num text-ink-400">{compact(p.authorFollowers)} followers</span>
                      {p.authorVerified && <span className="text-sky-300">✓</span>}
                      {p.isBotLike && <span className="rounded bg-rose-500/15 px-1.5 text-rose-300">bot-like / copy-paste</span>}
                      <span className="ml-auto text-ink-400">{timeAgo(p.createdAt, now)}</span>
                    </div>
                    <p className="mt-1 break-words text-sm text-ink-300">{p.text}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Found on">
            <LinkList links={l.sources} />
          </Section>

          <p className="border-t border-ink-700 pt-4 text-[11px] leading-relaxed text-ink-400">
            Automated checks, not financial advice. New launches are the riskiest coins there are: most go to zero, and a good score can't rule out a
            rug. Never send money to a wallet address from a post or DM.
          </p>
        </div>
      </div>
    </div>
  );
}
