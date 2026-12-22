/**
 * Coin pop-up right rail (round 4): everything the old coin pop-up (LaunchModal + SignalPanel + TelegramPanel +
 * FactorList on master) showed, from the same data (GET /api/launches/pumpfun:<mint>, plus /api/coin/:mint for the
 * fresher signal), in the terminal style. Order: Signal → Safety score breakdown → Who is buying → Who owns it →
 * Telegram calls → Key facts → Where to buy. Every section collapses and starts open.
 *
 * Risk and safety wording is the old, tested text, unchanged. Where a coin has no detail record (DexScreener rows,
 * or recorder coins the launch list no longer holds), a section falls back to the board's own fields and says so.
 */
import type { ReactNode } from 'react';
import type { BoardRow, Launch, LaunchLink, PumpSignal, TelegramActivity, WalletInfo } from '../../../../shared/types';
import { conditionText, flowNote, pumpfunSubtitle, safetyChip, safetyHeadline, SIGNAL_FRESH_MS, signalView } from '../../lib/display';
import { compact, formatUsd, timeAgo } from '../../lib/format';
import { realWarnings, redFlag } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { IconExternal } from '../../ui/icons';
import { TIER_RESULTS } from '../Signals';
import { money, sol as solText, type Unit } from '../board/format';
import { oddsSentence } from '../terminal/RightRail';

export type LaunchState = { launch: Launch | null; status: 'loading' | 'ok' | 'none' | 'locked' };

/** Collapsible rail section (opens by default): a native disclosure, so keyboard and screen readers get it free. */
export function RailSection({ title, aside, children, className, id }: { title: string; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <details open className={cn('group border-b border-line', className)} id={id}>
      <summary className="tap flex cursor-pointer list-none items-baseline justify-between gap-3 px-4 py-2.5 hover:bg-surface [&::-webkit-details-marker]:hidden">
        <h3 className="label-caps flex items-baseline gap-1.5 font-mono text-subtle">
          <span aria-hidden className="inline-block w-2 text-fg-2 transition-transform group-open:rotate-90 motion-reduce:transition-none">
            ›
          </span>
          {title}
        </h3>
        {aside && <span className="text-right font-mono text-2xs text-subtle">{aside}</span>}
      </summary>
      <div className="px-4 pb-3">{children}</div>
    </details>
  );
}

const Note = ({ children, tone = 'text-subtle' }: { children: ReactNode; tone?: string }) => <p className={cn('mt-2 text-2xs leading-relaxed', tone)}>{children}</p>;

function Rows({ rows }: { rows: [string, string | null | undefined][] }) {
  const shown = rows.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      {shown.map(([k, v]) => (
        <div key={k} className="flex min-w-0 flex-col-reverse">
          <dt className="label-caps font-mono text-subtle">{k}</dt>
          <dd className="num break-words font-mono text-sm text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function LinkList({ links, primary }: { links: LaunchLink[]; primary?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((l) => (
        <a
          key={l.url + l.label}
          href={l.url}
          target="_blank"
          rel="noreferrer"
          className={cn(
            'inline-flex min-h-[28px] items-center gap-1 rounded border px-2 text-xs',
            primary ? 'border-line-input bg-surface-2 text-fg hover:bg-raised' : 'border-line-strong text-fg-2 hover:bg-surface-2 hover:text-fg',
          )}
        >
          {l.label} <IconExternal className="h-3 w-3" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}

// ── Signal ───────────────────────────────────────────────────────────────────
const ODDS_LABEL = 'First estimate from Study I days 5–8 · all coins: 1.9%';

export function SignalSection({ row, signal, tier, now }: { row: BoardRow; signal: PumpSignal | null; tier: number | null; now: number }) {
  const flagged = redFlag(row);
  const real = realWarnings(row);
  const result = tier ? TIER_RESULTS[tier] : null;
  const doubled = result ? Number.parseInt(result.doubled, 10) : null;
  const sv = signalView(row, now);
  const why = signal?.why ?? null;
  const reached = Boolean(tier);
  const stale = signal ? now - Date.parse(signal.at) > SIGNAL_FRESH_MS : false;
  const ago = (iso: string) => timeAgo(iso, now);
  const edge = flagged || row.collapsed ? 'before:bg-down' : real.length && tier ? 'before:bg-warning' : tier ? 'before:bg-accent' : 'before:bg-line-strong';
  return (
    <RailSection title="Signal" aside={signal ? `${signal.version} · updated ${ago(signal.at)}` : undefined} className={cn('relative before:absolute before:inset-y-0 before:left-0 before:w-[2px]', edge)}>
      {tier ? (
        <div className="flex items-end gap-3">
          <span className={cn('num font-mono text-signal font-semibold leading-none', flagged || row.collapsed ? 'text-down' : real.length ? 'text-warning' : 'text-accent')}>
            <span className="sr-only">Signal </span>
            {tier}
          </span>
          <span className="pb-0.5">
            <span className="block text-sm font-semibold">{flagged || row.collapsed ? '✕ Signal with red flags' : real.length ? '! Signal with untested warnings' : row.signalPeak === tier ? 'Signal fired' : 'Signal now'}</span>
            <span className="num block font-mono text-2xs text-subtle">
              {row.signalPeak === tier && row.signalPeakAt ? `fired ${ago(row.signalPeakAt)}` : row.signalAt ? `checked ${ago(row.signalAt)}` : ''}
            </span>
          </span>
        </div>
      ) : (
        <p className="text-sm text-fg-2">{sv ? sv.text : 'No signal right now. Most new coins never get one.'}</p>
      )}
      {signal?.peak && signal.peak.score !== (tier ?? 0) && (
        <p className="num mt-1 font-mono text-2xs text-subtle">
          Reached {signal.peak.score} {ago(signal.peak.at)}.
        </p>
      )}
      {signal && (
        <p className="num mt-1 font-mono text-2xs text-subtle">
          {signal.ageMin} min old · curve {signal.bondingPct}% · market cap {solText(signal.marketCapSol)}
        </p>
      )}
      {result && doubled !== null && tier && (
        <div className="mt-3 space-y-1.5">
          <p className="text-sm text-fg">{oddsSentence(tier)}</p>
          <div className="flex h-1 overflow-hidden bg-raised" aria-hidden>
            <div className={flagged || row.collapsed ? 'bg-down' : real.length ? 'bg-warning' : 'bg-accent'} style={{ width: `${doubled}%` }} />
          </div>
          <p className="flex justify-between font-mono text-2xs text-subtle" aria-hidden>
            <span>doubled {doubled}%</span>
            <span>didn’t {100 - doubled}%</span>
          </p>
          <p className="text-2xs text-subtle">
            {ODDS_LABEL}
            {tier === 95 ? ` · ${result.detail}` : ''}
          </p>
          {(flagged || row.collapsed) && <p className="text-sm font-semibold text-down">✕ This coin has {flagged ? 'red flags' : 'collapsed'}. The odds above were not measured on coins like this, so don't rely on them.</p>}
          {!flagged && !row.collapsed && real.length > 0 && <p className="text-sm text-warning">! It also has untested warnings, which these odds don't account for.</p>}
        </div>
      )}
      {why && why.conditions.length > 0 && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-xs font-semibold text-fg-2">{reached && why.tier === tier ? `Why it scored ${tier}` : `What a ${why.tier} signal needs`}</h4>
            {signal && <span className="font-mono text-2xs text-subtle">checked against current values {ago(signal.at)}</span>}
          </div>
          {stale && signal && <p className="mt-1 text-2xs text-warning">Not re-checked for {ago(signal.at).replace(' ago', '')}: these ticks may no longer hold (lapsed).</p>}
          <ul className="mt-1 space-y-0.5 text-xs">
            {why.conditions.map((c) => (
              <li key={c.text} className={c.met ? 'text-fg' : 'text-subtle'}>
                <span aria-hidden className={c.met ? 'text-up' : 'text-subtle'}>
                  {c.met ? '✓ ' : '✕ '}
                </span>
                <span className="sr-only">{c.met ? 'Met: ' : 'Not met: '}</span>
                {conditionText(c.text)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Note>Even at the highest signal, more than half of coins did not double. A signal means better odds than average, not a sure thing.</Note>
    </RailSection>
  );
}

// ── Safety score breakdown ───────────────────────────────────────────────────
const STATUS: Record<string, { mark: string; word: string; tone: string; bar: string }> = {
  pass: { mark: '✓', word: 'Pass', tone: 'text-up', bar: 'bg-up' },
  warn: { mark: '!', word: 'Caution', tone: 'text-warning', bar: 'bg-warning' },
  fail: { mark: '✕', word: 'Fail', tone: 'text-down', bar: 'bg-down' },
  unknown: { mark: '?', word: 'Unverified', tone: 'text-subtle', bar: 'bg-line-strong' },
};

/** Top 10 holders' share, read from the "Top Holders" check's own text (the scorer writes the number there). */
export function top10FromSafety(safety: Launch['safety']): number | null {
  const f = safety?.factors.find((x) => x.key === 'holders');
  const m = f?.reasoning.match(/Top 10 wallets (?:hold|control) (\d+(?:\.\d+)?)% of supply/);
  return m ? Number(m[1]) : null;
}

export function SafetySection({
  row,
  launch,
  state,
  locked,
  upgradeHref,
  wallets,
  now,
  unit,
  solUsd,
}: {
  row: BoardRow;
  launch: Launch | null;
  state: LaunchState['status'];
  locked: boolean;
  upgradeHref: string;
  wallets: WalletInfo | null;
  now: number;
  unit: Unit;
  solUsd: number | null;
}) {
  const s = launch?.safety ?? null;
  const flagged = redFlag(row);
  const warns = row.warnings ?? [];
  const top3 = wallets?.top3Share ?? row.top3Share;
  const top3Partial = Boolean(wallets?.partial) && wallets?.top3Share != null;
  const top3Warn = top3 !== null && top3 >= 0.5;
  const creatorSold = wallets?.creatorSoldSol ?? row.creatorSoldSol;
  const m = (v: number | null) => money(v, unit, solUsd);
  return (
    <RailSection title={s ? s.title : 'Safety score'} aside={s ? `checked ${timeAgo(s.checkedAt, now)}` : undefined}>
      {locked ? (
        <div className="flex items-start gap-3">
          <span className="num font-mono text-xl text-subtle" aria-hidden>
            ??
          </span>
          <p className="min-w-0 flex-1 text-sm text-fg-2">
            Liquidity lock, mint authority, holder concentration, project age and honeypot checks are included in{' '}
            <a href={upgradeHref} className="font-semibold text-accent underline">
              Pro
            </a>
            .
          </p>
        </div>
      ) : s ? (
        <>
          <div className="flex items-start gap-3">
            <span className={cn('num font-mono text-[28px] font-semibold leading-none', s.grade === 'red' ? 'text-down' : 'text-fg')}>
              {s.score}
              <span className="text-xs font-normal text-subtle">/100</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-xs font-semibold', s.grade === 'red' ? 'text-down' : 'text-fg-2')}>{safetyChip(s, row.collapsed)}</p>
              <p className="mt-0.5 text-sm text-fg">{safetyHeadline(s, row.collapsed)}</p>
            </div>
          </div>
          <p className="mt-1.5 text-2xs text-subtle">
            {s.onChain ? 'Includes live on-chain checks (RugCheck / GoPlus)' : 'From posts and listing data (no contract to check yet)'} · checked {timeAgo(s.checkedAt, now)}
            {s.unknownCount > 0 && ` · ${s.unknownCount} unverified`}
          </p>
          <ul className="mt-3 space-y-2">
            {s.factors.map((f) => {
              const st = STATUS[f.status] ?? STATUS.unknown;
              return (
                <li key={f.key} className="rounded border border-line bg-surface p-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-fg">
                      <span aria-hidden className={cn('mr-1.5 font-mono', st.tone)}>
                        {st.mark}
                      </span>
                      {f.label} <span className={cn('font-normal', st.tone)}>· {st.word}</span>
                    </span>
                    <span className="num shrink-0 font-mono text-xs text-fg-2">
                      {f.points}/{f.maxPoints} pts
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden bg-raised" aria-hidden>
                    <div className={cn('h-full', st.bar)} style={{ width: `${(f.points / f.maxPoints) * 100}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg-2">{f.reasoning}</p>
                </li>
              );
            })}
          </ul>
        </>
      ) : row.safety ? (
        <>
          <p className="text-sm text-fg">{safetyChip(row.safety, row.collapsed)}</p>
          <Note>{state === 'loading' ? 'Loading the check-by-check breakdown…' : 'The check-by-check breakdown isn’t available for this coin (no detail record on the server). The score is the board’s.'}</Note>
        </>
      ) : (
        <p className="text-sm text-subtle">{state === 'loading' ? 'Loading…' : 'Not checked yet.'}</p>
      )}

      {/* Other evidence on this coin (from the board): collapse, untested warnings, top 3 buyers, creator sold. */}
      {(row.collapsed || warns.length > 0 || top3Warn || creatorSold !== null) && (
        <ul className="mt-3 border-t border-line pt-2">
          {row.collapsed && (
            <li className="py-0.5 text-sm text-down">
              ✕ Collapsed: {Math.round(row.drawdownPct ?? 80)}% below the highest market cap the dashboard has seen{row.peakMcUsd != null ? ` (${m(row.peakMcUsd)})` : ''}.
            </li>
          )}
          {warns.map((x) => (
            <li key={x.key} className="flex items-baseline gap-2 py-0.5 text-sm">
              <span aria-hidden className={cn('w-3 font-mono', x.neutral ? 'text-subtle' : 'text-warning')}>
                {x.neutral ? '?' : '!'}
              </span>
              <span className="min-w-0 flex-1 text-fg-2">{x.text}</span>
              {!x.neutral && <span className="font-mono text-xs text-warning">untested</span>}
            </li>
          ))}
          {top3Warn && (
            <li className="flex items-baseline gap-2 py-0.5 text-sm">
              <span aria-hidden className="w-3 font-mono text-warning">
                !
              </span>
              <span className="min-w-0 flex-1 text-fg-2">
                Top 3 buyers bought {Math.round(top3! * 100)}% of the SOL{top3Partial ? ' (early trades missing)' : ''}
              </span>
              <span className="font-mono text-xs text-warning">untested</span>
            </li>
          )}
        </ul>
      )}
      {flagged && row.safety && <Note tone="text-down">✕ Red flags: safety {row.safety.score} of 100. Only a red result is a tested warning, and this is one.</Note>}
      {top3Warn && (
        <Note>
          Top 3 buyers: the 3 biggest buying wallets’ share of all SOL bought on the bonding curve, from the trade feed. The curve and pools aren’t counted as buyers. It is not a holdings share. The 50% cut-off is untested: it has not yet been tested against outcomes, and it is not part of the safety score.
        </Note>
      )}
      {warns.length > 0 && <Note>Untested warnings are new checks, not yet tested against outcomes, and not part of the safety score.</Note>}
    </RailSection>
  );
}

// ── Who is buying ────────────────────────────────────────────────────────────
const sol = (v: number) => `${v >= 100 ? Math.round(v) : v.toFixed(1)} SOL`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Wallet facts with a plain reading of each (the old pop-up's rows and notes, unchanged). */
export function walletRows(w: WalletInfo): { label: string; value: string; note: string; warn: boolean }[] {
  return [
    { label: 'Buyers', value: String(w.buyers), note: `${w.sellers} wallets have sold`, warn: false },
    { label: 'Bought / sold', value: `${sol(w.boughtSol)} / ${sol(w.soldSol)}`, note: flowNote(w), warn: w.soldSol > w.boughtSol },
    { label: 'Top 3 buyers', value: pct(w.top3Share), note: w.top3Share >= 0.5 ? 'a few wallets did most of the buying' : 'buying is spread out', warn: w.top3Share >= 0.5 },
    { label: 'Snipers', value: String(w.snipers), note: w.snipers ? `${sol(w.sniperSol)} bought in the first moments` : 'no first-moment buys', warn: w.sniperSol >= 5 },
    { label: 'Creator sold', value: w.creatorSoldSol ? sol(w.creatorSoldSol) : 'No', note: w.creatorSoldSol ? 'the creator has sold some' : 'the creator has not sold', warn: w.creatorSoldSol > 0 },
    { label: 'Bot buyers', value: String(w.botBuyers), note: 'wallets buying 20+ coins an hour', warn: w.buyers > 0 && w.botBuyers / w.buyers >= 0.3 },
  ];
}

export function BuyersSection({ row, wallets }: { row: BoardRow; wallets: WalletInfo | null }) {
  const fallback: [string, string | null][] = [
    ['Buyers', row.buyers !== null ? String(row.buyers) : null],
    ['Top 3 buyers', row.top3Share !== null ? pct(row.top3Share) : null],
    ['Sniper buys', row.sniperSol !== null ? sol(row.sniperSol) : null],
    ['Creator sold', row.creatorSoldSol !== null ? (row.creatorSoldSol ? sol(row.creatorSoldSol) : 'No') : null],
    ['Bot buyers', row.botShare !== null ? pct(row.botShare) : null],
  ];
  return (
    <RailSection title="Who is buying" aside={wallets ? (wallets.partial ? 'early trades missing (recorder restarted)' : 'from on-chain trades') : 'from the board'}>
      {wallets ? (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {walletRows(wallets).map((r) => (
              <div key={r.label} className="flex min-w-0 flex-col">
                <dt className="label-caps order-1 font-mono text-subtle">{r.label}</dt>
                <dd className={cn('num order-2 font-mono text-sm font-medium', r.warn ? 'text-warning' : 'text-fg')}>{r.value}</dd>
                <dd className="order-3 text-2xs text-subtle">{r.note}</dd>
              </div>
            ))}
          </dl>
          <Note>Wallet facts are shown as evidence. They are not part of the score until the current study tests them.</Note>
        </>
      ) : fallback.some(([, v]) => v) ? (
        <>
          <Rows rows={fallback} />
          <Note>The trade-by-trade wallet breakdown isn’t available for this coin; these are the board’s counts.</Note>
        </>
      ) : (
        <p className="text-sm text-subtle">No wallet data for this coin. The trade feed has not seen trades in it, or it is priced from DexScreener.</p>
      )}
    </RailSection>
  );
}

// ── Who owns it ──────────────────────────────────────────────────────────────
export function OwnerSection({ row, launch }: { row: BoardRow; launch: Launch | null }) {
  const o = launch?.owner ?? null;
  const wallet = o?.wallet ?? row.creator ?? null;
  const walletUrl = o?.walletUrl ?? (row.creator ? `https://solscan.io/account/${row.creator}` : null);
  return (
    <RailSection title={launch?.kind === 'token-sale' ? 'Team & backers' : 'Who owns it'}>
      <div className="space-y-2 text-sm text-fg-2">
        {o && <p className="text-fg">{o.summary}</p>}
        <Rows
          rows={[
            ['X account', o?.handle ? `@${o.handle}` : null],
            ['Followers', o?.followers != null ? compact(o.followers) : null],
            ['Account age', o?.accountAgeDays != null ? `${o.accountAgeDays} days` : null],
            ['Verified', o?.verified ? 'Yes' : null],
            ['Creator wallet', wallet],
            ['Coins by this wallet', o?.coinsCreated != null ? `${o.coinsCreated} (seen this session)` : row.creatorCoins !== null ? String(row.creatorCoins) : null],
          ]}
        />
        {walletUrl && (
          <a href={walletUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-1 text-xs text-fg-2 underline hover:text-fg">
            View creator wallet on Solscan <IconExternal className="h-3 w-3" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
        {launch && launch.backers.length > 0 && <p>Investors: {launch.backers.join(', ')}</p>}
        {!o && !wallet && <p className="text-subtle">The creator isn’t known for this coin.</p>}
      </div>
    </RailSection>
  );
}

// ── Telegram calls ───────────────────────────────────────────────────────────
export function TelegramSection({ activity, now }: { activity: TelegramActivity | null; now: number }) {
  const calls = activity?.calls ?? [];
  return (
    <RailSection title="Telegram calls" aside={activity && calls.length ? `Telegram hype ${activity.hype}` : undefined}>
      {calls.length === 0 ? (
        <p className="text-xs text-subtle">No tracked channel has called this coin in the last 48 hours.</p>
      ) : (
        <ul className="space-y-1.5">
          {calls.map((c) => (
            <li key={c.channel + c.at} className="rounded border border-line bg-surface px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noreferrer" className="font-semibold text-fg underline-offset-2 hover:underline">
                    {c.channel}
                  </a>
                ) : (
                  <span className="font-semibold text-fg">{c.channel}</span>
                )}
                <span className="num text-fg-2" title="How the channel's past calls behaved (collapses, late calls, spike-and-dump). Not how often it picks winners.">
                  trust {c.trust ?? 'not rated'}
                </span>
                <span className={cn('num rounded-chip px-1', c.risk >= 40 ? 'bg-danger-soft text-down' : c.risk >= 20 ? 'bg-warning-soft text-warning' : 'bg-raised text-fg-2')}>call risk {c.risk}</span>
                {c.deleted && <span className="rounded-chip bg-danger-soft px-1 text-down">post deleted</span>}
                {c.reposts.length > 0 && (
                  <span className="num rounded-chip bg-raised px-1 text-info" title="The same channel posted this coin again">
                    posted {c.reposts.length + 1} times
                  </span>
                )}
                <span className="ml-auto text-subtle">{timeAgo(c.at, now)}</span>
              </div>
              {c.reposts.length > 0 && (
                <p className="mt-1 flex flex-wrap gap-x-2 font-mono text-2xs text-subtle">
                  <span>Also posted:</span>
                  {c.reposts.map((r) =>
                    r.url ? (
                      <a key={r.at + r.url} href={r.url} target="_blank" rel="noreferrer" className="num underline-offset-2 hover:text-fg hover:underline">
                        {timeAgo(r.at, now)}
                      </a>
                    ) : (
                      <span key={r.at} className="num">
                        {timeAgo(r.at, now)}
                      </span>
                    ),
                  )}
                </p>
              )}
              {(c.signals.length > 0 || c.info.length > 0) && (
                <ul className="mt-1 space-y-0.5 text-xs">
                  {c.signals.map((s) => (
                    <li key={s} className="text-warning">
                      Risk signal: {s}
                    </li>
                  ))}
                  {c.info.map((s) => (
                    <li key={s} className="text-subtle">
                      {s}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </RailSection>
  );
}

// ── Key facts ────────────────────────────────────────────────────────────────
export function FactsSection({ row, launch, unit, solUsd }: { row: BoardRow; launch: Launch | null; unit: Unit; solUsd: number | null }) {
  const l = launch;
  return (
    <RailSection title="Key facts">
      <Rows
        rows={[
          ['Platform', l?.platform ?? (row.source === 'dexscreener' ? 'pump.fun (via DexScreener)' : 'pump.fun')],
          ['Status', l?.kind === 'pumpfun' ? pumpfunSubtitle(l.status) : null],
          [l?.kind === 'token-sale' ? 'Sale starts' : 'Launch time', l?.launchAt ? new Date(l.launchAt).toLocaleString() : row.createdAt ? new Date(row.createdAt).toLocaleString() : null],
          ['Time source', l?.launchTimeText ? `“${l.launchTimeText}”${l.launchTimeConfidence === 'approx' ? ' (approx.)' : ''}` : null],
          ['Bonding curve', l?.bondingCurvePct != null ? `${l.bondingCurvePct}%` : row.curvePct !== null ? `${row.curvePct}%` : null],
          ['Market cap', row.mcUsd !== null ? money(row.mcUsd, unit, solUsd) : l?.marketCapUsd != null ? formatUsd(l.marketCapUsd) : null],
          ['Posts', l?.hype ? String(l.hype.posts) : null],
          ['Accounts posting', l?.hype ? String(l.hype.uniqueAccounts) : null],
          ['Bot-like posts', l?.hype ? `${Math.round(l.hype.botRatio * 100)}%` : null],
        ]}
      />
      <Note>Market cap is the board’s live value{row.source === 'dexscreener' ? ' (from DexScreener)' : ''}.</Note>
    </RailSection>
  );
}

// ── Where to buy (and the coin's own links) ──────────────────────────────────
export function BuySection({ row, launch, now }: { row: BoardRow; launch: Launch | null; now: number }) {
  // Without a detail record: the same pump.fun and DexScreener pages, built from the address.
  const where: LaunchLink[] = launch?.whereToBuy.length
    ? launch.whereToBuy
    : [
        { label: 'pump.fun', url: `https://pump.fun/coin/${row.mint}` },
        ...(row.source === 'dexscreener' || row.createdAt === null || now - row.createdAt >= 2 * 60_000 ? [{ label: 'DexScreener', url: `https://dexscreener.com/solana/${row.mint}` }] : []),
      ];
  const socials: LaunchLink[] = launch?.links.length
    ? launch.links
    : [
        ...(row.socials.web ? [{ label: 'Website', url: row.socials.web }] : []),
        ...(row.socials.x ? [{ label: 'X', url: row.socials.x }] : []),
        ...(row.socials.telegram ? [{ label: 'Telegram group', url: row.socials.telegram }] : []),
      ];
  return (
    <RailSection title="Where to buy">
      <LinkList links={where} primary />
      <h4 className="label-caps mt-3 font-mono text-subtle">Website & socials</h4>
      <div className="mt-1.5">{socials.length ? <LinkList links={socials} /> : <p className="text-2xs text-subtle">{row.socialsKnown ? 'No website, X or Telegram listed.' : 'Links not looked up for this coin.'}</p>}</div>
      <h4 className="label-caps mt-3 font-mono text-subtle">Found on</h4>
      <div className="mt-1.5">
        <LinkList links={[...(launch?.sources.length ? launch.sources : [{ label: row.source === 'dexscreener' ? 'DexScreener' : 'pump.fun', url: row.source === 'dexscreener' ? `https://dexscreener.com/solana/${row.mint}` : `https://pump.fun/coin/${row.mint}` }]), { label: 'Solscan', url: `https://solscan.io/token/${row.mint}` }]} />
      </div>
    </RailSection>
  );
}

// ── Posts (X), when the detail has any ───────────────────────────────────────
export function PostsSection({ launch, now }: { launch: Launch | null; now: number }) {
  if (!launch?.posts.length) return null;
  return (
    <RailSection title="Posts" aside={String(launch.posts.length)}>
      <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {launch.posts.map((p) => (
          <li key={p.id} className="rounded border border-line bg-surface px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <a href={p.url} target="_blank" rel="noreferrer" className="font-medium text-fg hover:underline">
                @{p.authorHandle}
              </a>
              <span className="num text-subtle">{compact(p.authorFollowers)} followers</span>
              {p.authorVerified && <span className="text-info">✓</span>}
              {p.isBotLike && <span className="rounded-chip bg-danger-soft px-1 text-down">bot-like / copy-paste</span>}
              <span className="ml-auto text-subtle">{timeAgo(p.createdAt, now)}</span>
            </div>
            <p className="mt-1 break-words text-sm text-fg-2">{p.text}</p>
          </li>
        ))}
      </ul>
    </RailSection>
  );
}

/** The old pop-up's closing line (risk wording, unchanged). */
export const RAIL_FOOTER = 'Automated checks, not financial advice. New launches are the riskiest coins there are: most go to zero, and a good score can’t rule out a rug. Never send money to a wallet address from a post or DM.';
