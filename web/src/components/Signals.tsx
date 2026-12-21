/**
 * Research-backed panels: the pump.fun hype signal (pf-hype-1) with its reasons, who is buying,
 * Telegram calls with channel trust and call risk, the "strongest signals now" strip,
 * channel trust cards and the methodology page. Every number shown here comes from a recorded,
 * test (pf-hype-1: a first, not fully clean test; Study III confirms); anything not yet confirmed says so.
 */
import { conditionText, flowNote, noSignalText, SIGNAL_FRESH_MS } from '../lib/display';
import { type ReactNode, useEffect, useState } from 'react';
import type { ChannelTrustCard, PumpSignal, SignalRow, TelegramActivity, WalletInfo } from '../../../shared/types';
import { timeAgo } from '../lib/format';
import { usePlan } from '../lib/plan';

/** Study I days 5–8 results (not a fully clean test: those days were viewed during design). Updated after Study III. */
export const TIER_RESULTS: Record<number, { doubled: string; detail: string }> = {
  95: { doubled: '44%', detail: '45 of 103 coins doubled within 24 h (95% range 35–53%)' },
  90: { doubled: '34%', detail: '34% doubled within 24 h' },
  80: { doubled: '30%', detail: '30% doubled within 24 h' },
  60: { doubled: '24%', detail: '24% doubled within 24 h' },
};

const TIER_STYLE: Record<number, string> = {
  95: 'bg-lime-400/15 text-lime-300 ring-lime-400/40',
  90: 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30',
  80: 'bg-sky-400/15 text-sky-300 ring-sky-400/30',
  60: 'bg-slate-400/10 text-slate-300 ring-slate-400/25',
  0: 'bg-slate-800/60 text-slate-500 ring-slate-700',
};

export function SignalChip({ signal, size = 'sm' }: { signal: PumpSignal | null | undefined; size?: 'sm' | 'lg' }) {
  if (!signal) return null;
  const s = signal.score;
  return (
    <span
      title={s ? `Hype signal ${s}: ${TIER_RESULTS[s]?.detail ?? ''} in testing` : 'No hype signal right now'}
      className={`num inline-flex items-center gap-1 rounded-chip font-semibold ring-1 ${TIER_STYLE[s] ?? TIER_STYLE[0]} ${size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-[11px]'}`}
    >
      <span className="uppercase tracking-wide opacity-70">Signal</span>
      {s || '–'}
    </span>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-400">{title}</h3>
        {aside && <span className="text-[11px] text-ink-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <span aria-label={ok ? 'met' : 'not met'} className={`mt-1 inline-block h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-lime-400' : 'bg-slate-600'}`} />
  );
}

const sol = (v: number) => `${v >= 100 ? Math.round(v) : v.toFixed(1)} SOL`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Wallet facts with a plain reading of each. */
function walletRows(w: WalletInfo): { label: string; value: string; note: string; warn: boolean }[] {
  return [
    { label: 'Buyers', value: String(w.buyers), note: `${w.sellers} wallets have sold`, warn: false },
    { label: 'Bought / sold', value: `${sol(w.boughtSol)} / ${sol(w.soldSol)}`, note: flowNote(w), warn: w.soldSol > w.boughtSol },
    { label: 'Top 3 buyers', value: pct(w.top3Share), note: w.top3Share >= 0.5 ? 'a few wallets did most of the buying' : 'buying is spread out', warn: w.top3Share >= 0.5 },
    { label: 'Snipers', value: String(w.snipers), note: w.snipers ? `${sol(w.sniperSol)} bought in the first moments` : 'no first-moment buys', warn: w.sniperSol >= 5 },
    { label: 'Creator sold', value: w.creatorSoldSol ? sol(w.creatorSoldSol) : 'No', note: w.creatorSoldSol ? 'the creator has sold some' : 'the creator has not sold', warn: w.creatorSoldSol > 0 },
    { label: 'Bot buyers', value: String(w.botBuyers), note: 'wallets buying 20+ coins an hour', warn: w.buyers > 0 && w.botBuyers / w.buyers >= 0.3 },
  ];
}

export function SignalPanel({ signal, now }: { signal: PumpSignal; now: number }) {
  const s = signal.score;
  const result = TIER_RESULTS[s];
  const reached = s > 0;
  const stale = now - Date.parse(signal.at) > SIGNAL_FRESH_MS;
  return (
    <div className="space-y-5">
      <Section title="Hype signal" aside={`${signal.version} · updated ${timeAgo(signal.at, now)}`}>
        <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-slate-950/40 p-4">
          <SignalChip signal={signal} size="lg" />
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            {reached ? (
              <p className="text-ink-100">
                In our first test, <b>{result.detail}</b> at this signal. That test is not fully clean; a live test of fresh coins runs until 25 December.
              </p>
            ) : (
              <p className="text-ink-300">No signal right now. Most new coins never get one.</p>
            )}
            {signal.peak && signal.peak.score !== s && (
              <p className="text-xs text-ink-400">
                Reached {signal.peak.score} {timeAgo(signal.peak.at, now)}.
              </p>
            )}
            <p className="text-xs text-ink-400">
              {signal.ageMin} min old · curve {signal.bondingPct}% · market cap {sol(signal.marketCapSol)}
            </p>
          </div>
        </div>
      </Section>

      <Section
        title={reached ? `Why it scored ${s}` : `What a ${signal.why.tier} signal needs`}
        aside={`checked against current values ${timeAgo(signal.at, now)}`}
      >
        {stale && (
          <p className="mb-2 text-xs text-amber-200">Not re-checked for {timeAgo(signal.at, now).replace(' ago', '')}: these ticks may no longer hold (lapsed).</p>
        )}
        <ul className="space-y-1.5">
          {signal.why.conditions.map((c) => (
            <li key={c.text} className={`flex gap-2 text-sm ${c.met ? 'text-ink-100' : 'text-ink-400'}`}>
              <Mark ok={c.met} />
              {conditionText(c.text)}
            </li>
          ))}
        </ul>
      </Section>

      {signal.wallets && (
        <Section title="Who is buying" aside={signal.wallets.partial ? 'early trades missing (recorder restarted)' : 'from on-chain trades'}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {walletRows(signal.wallets).map((r) => (
              <div key={r.label} className="min-w-0">
                <dt className="text-[11px] uppercase tracking-wide text-ink-400">{r.label}</dt>
                <dd className={`num text-sm font-medium ${r.warn ? 'text-amber-300' : 'text-ink-100'}`}>{r.value}</dd>
                <dd className="text-[11px] text-ink-400">{r.note}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-ink-400">Wallet facts are shown as evidence. They are not part of the score until the current study tests them.</p>
        </Section>
      )}

      <p className="text-[11px] leading-relaxed text-ink-400">
        Even at the highest signal, more than half of coins did not double. A signal means better odds than average, not a sure thing.
      </p>
    </div>
  );
}

export function TelegramPanel({ activity, now }: { activity: TelegramActivity; now: number }) {
  return (
    <Section title="Telegram calls" aside={`Telegram hype ${activity.hype}`}>
      <ul className="space-y-2">
        {activity.calls.map((c) => (
          <li key={c.channel + c.at} className="rounded-lg bg-ink-900/70 px-3 py-2 ring-1 ring-ink-800">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {c.url ? (
                <a href={c.url} target="_blank" rel="noreferrer" className="font-medium text-ink-100 hover:underline">
                  {c.channel}
                </a>
              ) : (
                <span className="font-medium text-ink-100">{c.channel}</span>
              )}
              <span className="num text-ink-400" title="How the channel's past calls behaved (collapses, late calls, spike-and-dump). Not how often it picks winners.">trust {c.trust ?? 'not rated'}</span>
              <span className={`num rounded px-1.5 ${c.risk >= 40 ? 'bg-rose-500/15 text-rose-300' : c.risk >= 20 ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-800 text-slate-300'}`}>call risk {c.risk}</span>
              {c.deleted && <span className="rounded bg-rose-500/15 px-1.5 text-rose-300">post deleted</span>}
              {c.reposts.length > 0 && (
                <span className="num rounded bg-sky-500/15 px-1.5 text-sky-300" title="The same channel posted this coin again">
                  posted {c.reposts.length + 1} times
                </span>
              )}
              <span className="ml-auto text-ink-400">{timeAgo(c.at, now)}</span>
            </div>
            {c.reposts.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-ink-400">
                <span>Also posted:</span>
                {c.reposts.map((r) =>
                  r.url ? (
                    <a key={r.at + r.url} href={r.url} target="_blank" rel="noreferrer" className="num hover:text-ink-100 hover:underline">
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
                  <li key={s} className="text-amber-200/90">
                    Risk signal: {s}
                  </li>
                ))}
                {c.info.map((s) => (
                  <li key={s} className="text-ink-400">
                    {s}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** "Strongest signals now" strip on the Pump.fun tab. */
export function TopSignals({ onOpenMint }: { onOpenMint?: (mint: string) => void }) {
  const [min, setMin] = useState(90);
  const [rows, setRows] = useState<SignalRow[] | null>(null);
  const [recording, setRecording] = useState(true);
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch(`/api/signals?min=${min}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { rows: SignalRow[]; recording: boolean } | null) => {
          if (stop || !d) return;
          setRows(d.rows);
          setRecording(d.recording);
        })
        .catch(() => undefined);
    void load();
    const t = window.setInterval(load, 15_000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [min]);

  if (!recording) return null;
  return (
    <div className="rounded-2xl bg-slate-900/50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold text-ink-100">Strongest signals now</h2>
        <div className="flex gap-1">
          {[95, 90, 80].map((v) => (
            <button
              key={v}
              onClick={() => setMin(v)}
              className={`num rounded-chip px-2.5 py-0.5 text-xs ${min === v ? 'bg-lime-400/20 text-lime-200' : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'}`}
            >
              {v}+
            </button>
          ))}
        </div>
        <span className="text-[11px] text-ink-400">{TIER_RESULTS[min].detail} in testing</span>
      </div>
      {rows === null ? (
        <div className="hc-skeleton mt-3 h-10 rounded-xl" />
      ) : rows.length ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {rows.map((r) => (
            <button
              key={r.mint}
              onClick={() => (onOpenMint ? onOpenMint(r.mint) : window.open(r.pumpUrl, '_blank', 'noreferrer'))}
              className="flex shrink-0 items-center gap-2 rounded-xl bg-slate-950/50 px-3 py-2 text-left ring-1 ring-white/5 transition-colors hover:ring-lime-400/30"
            >
              <SignalChip signal={r.signal} />
              <span className="max-w-[9rem] truncate text-sm text-ink-100">{r.symbol ? `$${r.symbol}` : r.name ?? r.mint.slice(0, 6)}</span>
              <span className="num text-[11px] text-ink-400">{r.signal.ageMin}m</span>
              {r.telegram && (
                <span className="num rounded bg-sky-500/15 px-1.5 text-[11px] text-sky-300">
                  TG {r.telegram.calls.reduce((n, c) => n + 1 + c.reposts.length, 0)}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-400">{noSignalText(min)}</p>
      )}
    </div>
  );
}

/** Overlay page used by the channel trust and methodology views. */
function Page({ title, onClose, children, inline = false }: { title: string; onClose: () => void; children: ReactNode; inline?: boolean }) {
  useEffect(() => {
    if (inline) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, inline]);
  if (inline)
    return (
      <section aria-labelledby="page-title" className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6">
        <h2 id="page-title" className="text-xl font-semibold text-fg">
          {title}
        </h2>
        {children}
      </section>
    );
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-4xl animate-fade-in rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 border-b border-ink-700 p-5">
          <h2 className="text-lg font-semibold text-ink-100">{title}</h2>
          <button autoFocus onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-ink-400 hover:bg-ink-800 hover:text-ink-100" aria-label="Close">
            Close
          </button>
        </div>
        <div className="space-y-6 p-5">{children}</div>
      </div>
    </div>
  );
}

export function ChannelTrustPage({ onClose, inline = false }: { onClose: () => void; inline?: boolean }) {
  const { info } = usePlan();
  const [cards, setCards] = useState<ChannelTrustCard[] | null>(null);
  const [locked, setLocked] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [group, setGroup] = useState<'all' | 'curated' | 'feed'>('all');
  useEffect(() => {
    fetch('/api/telegram/channels')
      .then((r) => {
        if (r.status === 403) setLocked(true);
        return r.ok ? r.json() : null;
      })
      .then((d: { channels: ChannelTrustCard[] } | null) => d && setCards(d.channels))
      .catch(() => setCards([]));
  }, [info?.plan]);
  const shown = (cards ?? []).filter((c) => group === 'all' || c.group === group);
  return (
    <Page title="Telegram channel trust" onClose={onClose} inline={inline}>
      <p className="text-sm text-ink-300">
        How cleanly each tracked channel's past calls behaved: how often called coins collapsed, how late the calls came, and how often a spike was
        followed by a dump. Only habits that held up across separate time periods count. It does not measure how often a channel picks winners:
        that did not hold up from one period to the next. A low score means risk signals were observed, with the
        evidence listed: it is not an accusation.
      </p>
      {locked ? (
        <p className="rounded-xl bg-slate-950/40 p-4 text-sm text-ink-300">Channel trust scores are part of the Pro plan.</p>
      ) : cards === null ? (
        <div className="hc-skeleton h-40 rounded-xl" />
      ) : (
        <>
          <div className="flex gap-1">
            {(['all', 'curated', 'feed'] as const).map((g) => (
              <button key={g} onClick={() => setGroup(g)} className={`rounded-chip px-3 py-1 text-xs ${group === g ? 'bg-lime-400/20 text-lime-200' : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'}`}>
                {g === 'all' ? 'All' : g === 'curated' ? 'Call channels' : 'Automated feeds'}
              </button>
            ))}
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {shown.map((c) => (
              <li key={c.channel} className="rounded-xl bg-slate-950/40 p-4 ring-1 ring-white/5">
                <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === c.channel ? null : c.channel)}>
                  <span className={`num grid h-11 w-11 shrink-0 place-items-center rounded-xl text-base font-bold ${c.trust >= 65 ? 'bg-lime-400/15 text-lime-300' : c.trust >= 45 ? 'bg-amber-400/15 text-amber-300' : 'bg-rose-500/15 text-rose-300'}`}>
                    {c.trust}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink-100">{c.channel}</span>
                    <span className="block text-[11px] text-ink-400">
                      {c.group === 'curated' ? 'Call channel' : 'Automated feed'} · {c.hitRate.n} rated calls{c.lowConfidence ? ' · few calls, low confidence' : ''}
                    </span>
                  </span>
                  <span className="text-xs text-ink-400">{open === c.channel ? 'Hide' : 'Details'}</span>
                </button>
                {c.signals.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-amber-200/90">
                    {c.signals.map((s) => (
                      <li key={s}>Risk signal: {s}</li>
                    ))}
                  </ul>
                )}
                {open === c.channel && (
                  <div className="mt-3 space-y-2 border-t border-white/5 pt-3">
                    {c.parts.map((p) => (
                      <div key={p.name}>
                        <div className="flex justify-between text-xs">
                          <span className="text-ink-300">{p.name}</span>
                          <span className="num text-ink-400">{Math.round(p.value * 100)} / 100 · weight {p.weight}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-none bg-slate-800">
                          <div className="h-full rounded-none bg-lime-400/70" style={{ width: `${Math.max(2, Math.min(100, p.value * 100))}%` }} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-400">{p.detail}</p>
                      </div>
                    ))}
                    <p className="text-[11px] text-ink-400">
                      Calls that doubled: {c.hitRate.k} of {c.hitRate.n}. {c.hitRate.note}
                    </p>
                    {c.url && (
                      <a href={c.url} target="_blank" rel="noreferrer" className="inline-block text-xs text-sky-300 hover:underline">
                        Open channel
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-ink-400">Scores: {cards[0]?.version ?? 'tg-trust-2'}. Built from each channel's recorded calls and the price of every called coin afterwards.</p>
        </>
      )}
    </Page>
  );
}

export function MethodologyPage({ onClose, inline = false }: { onClose: () => void; inline?: boolean }) {
  const row = (a: string, b: string, c: string) => (
    <tr key={a} className="border-t border-white/5">
      <td className="py-1.5 pr-4 text-ink-100">{a}</td>
      <td className="num py-1.5 pr-4 text-ink-100">{b}</td>
      <td className="py-1.5 text-ink-400">{c}</td>
    </tr>
  );
  return (
    <Page title="How the scores work" onClose={onClose} inline={inline}>
      <Section title="Hype signal (pump.fun)">
        <div className="space-y-2 text-sm text-ink-300">
          <p>
            Every new pump.fun coin is followed for 24 hours: price, bonding curve, buying and selling, every minute for the first hour. The signal
            is a set of plain rules (shown on each coin as "why it scored") learned from 4 days of coins and then tested on 4 later days. Those later
            days had already been looked at while designing the rules, so this is not a fully clean test: treat the numbers as a first estimate.
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-ink-400">
                <th className="pb-1 pr-4 font-medium">Signal</th>
                <th className="pb-1 pr-4 font-medium">Doubled in 24 h</th>
                <th className="pb-1 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody>
              {row('95', '44%', '103 coins, about 34 a day; 95% range 35–53%')}
              {row('90', '34%', '')}
              {row('80', '30%', '')}
              {row('60', '24%', '')}
            </tbody>
          </table>
          <p>
            Results count a buy 60 seconds after the signal, to allow for a real person reacting. Stricter rules scored far higher on the days they
            were learned from but fell back to about 30% on new days, so the score stays at this strength rather than promising more.
          </p>
          <p className="text-ink-400">
            A 7-day live test (18–25 December) is checking these numbers on fresh coins, with wallet data added. This page will be updated with the
            result.
          </p>
        </div>
      </Section>

      <Section title="Who is buying">
        <p className="text-sm text-ink-300">
          Each buy and sell on pump.fun is read from the blockchain as it happens: number of buyers, how concentrated the buying is, first-moment
          snipers, whether the creator has sold, and wallets that buy dozens of coins an hour (bots). These are shown as evidence now and will join
          the score only if the live test shows they help.
        </p>
      </Section>

      <Section title="Telegram channel trust and call risk">
        <div className="space-y-2 text-sm text-ink-300">
          <p>
            19 public Telegram channels are read (read-only: nothing is ever posted, joined or reacted to). Each channel is rated on how its past
            calls behaved. Only habits that held from one time period to the next count; "how often its calls doubled" did not hold, so it is shown
            but not scored.
          </p>
          <table className="w-full text-sm">
            <tbody>
              {row('Higher-trust half of channels', '28% collapsed', 'later calls, unseen period')}
              {row('Lower-trust half of channels', '48% collapsed', '')}
              {row('Call risk under 20', '37% collapsed', '')}
              {row('Call risk 20 or more', '65% collapsed', '')}
            </tbody>
          </table>
          <p>
            Call risk adds up risk signals seen at the moment of a call: a low-trust channel, a red safety check, paid-promotion wording, or the same
            coin pushed by a group of channels that usually post together. Deleted posts are noted when a channel removes a call.
          </p>
        </div>
      </Section>

      <p className="border-t border-ink-700 pt-4 text-[11px] leading-relaxed text-ink-400">
        Automated research, not financial advice. Most new coins go to zero. Past results do not guarantee future ones.
      </p>
    </Page>
  );
}
