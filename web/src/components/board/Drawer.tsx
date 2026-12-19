/**
 * Coin detail panel on the right of the board. The list stays visible; Esc or the close button returns to it.
 * Shows key numbers, every Telegram call (channel, when, market cap then, change since, risk), the hype signal
 * with its reasons and who is buying, and links out.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BoardRow, PumpSignal, TelegramActivity } from '../../../../shared/types';
import { SignalPanel } from '../Signals';
import { age, changeTone, money, pct, sol, type Unit } from './format';
import { IconExternal, IconGlobe, IconTelegram, IconX, IconXBrand } from './icons';
import { Avatar, CopyButton } from './Row';
import { drawdownWarn, safetyChip } from '../../lib/display';

function Cell({ label, value, tone, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div title={hint} className="min-w-0">
      <dt className="text-[11px] text-ink-400">{label}</dt>
      <dd className={`num truncate text-[13px] font-medium ${tone ?? 'text-ink-100'}`}>{value}</dd>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-ink-700 px-5 py-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{title}</h3>
        {aside && <span className="text-[11px] text-ink-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

const linkCls = 'inline-flex items-center gap-1.5 rounded-md border border-ink-600 px-2.5 py-1.5 text-[12px] text-ink-100 hover:border-ink-400';

export function Drawer({ row, now, unit, solUsd, onClose }: { row: BoardRow; now: number; unit: Unit; solUsd: number | null; onClose: () => void }) {
  const [detail, setDetail] = useState<{ signal: PumpSignal | null; telegram: TelegramActivity | null } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch(`/api/coin/${row.mint}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => !stop && d && setDetail(d))
        .catch(() => undefined);
    setDetail(null);
    void load();
    const t = window.setInterval(load, 10_000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [row.mint]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const calls = detail?.telegram?.calls ?? [];
  const m = (v: number | null) => money(v, unit, solUsd);

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={`${row.symbol ?? row.name ?? 'Coin'} details`}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-ink-700 bg-ink-900 shadow-2xl"
    >
      <div className="flex items-start gap-3 px-5 py-4">
        <Avatar row={row} size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-semibold text-ink-100">
            {row.symbol ?? row.name ?? 'Unnamed'} <span className="text-[13px] font-normal text-ink-400">{row.symbol && row.name ? row.name : ''}</span>
          </h2>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-400">
            <span className="truncate font-mono">{row.mint}</span>
            <CopyButton text={row.mint} />
          </div>
        </div>
        <button ref={closeRef} onClick={onClose} aria-label="Close details" className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100">
          <IconX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {row.collapsed && (
          <p role="status" className="mx-5 mb-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
            Collapsed: {Math.round(row.drawdownPct ?? 0)}% below the highest market cap the dashboard has seen ({m(row.peakMcUsd ?? null)}). Scores below
            describe the checks, not a coin worth buying.
          </p>
        )}
        <div className="flex flex-wrap gap-2 px-5 pb-4">
          <a className={linkCls} href={`https://pump.fun/coin/${row.mint}`} target="_blank" rel="noreferrer">
            pump.fun <IconExternal className="h-3 w-3" />
          </a>
          <a className={linkCls} href={`https://dexscreener.com/solana/${row.mint}`} target="_blank" rel="noreferrer">
            Chart <IconExternal className="h-3 w-3" />
          </a>
          <a className={linkCls} href={`https://solscan.io/token/${row.mint}`} target="_blank" rel="noreferrer">
            Solscan <IconExternal className="h-3 w-3" />
          </a>
          {row.socials.x && (
            <a className={linkCls} href={row.socials.x} target="_blank" rel="noreferrer" aria-label="X (Twitter)">
              <IconXBrand className="h-3.5 w-3.5" />
            </a>
          )}
          {row.socials.telegram && (
            <a className={linkCls} href={row.socials.telegram} target="_blank" rel="noreferrer" aria-label="Telegram group">
              <IconTelegram className="h-3.5 w-3.5" />
            </a>
          )}
          {row.socials.web && (
            <a className={linkCls} href={row.socials.web} target="_blank" rel="noreferrer" aria-label="Website">
              <IconGlobe className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <Section title="Market" aside={row.source === 'dexscreener' ? 'from DexScreener' : 'live from the blockchain'}>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
            <Cell label="Market cap" value={row.mcIssue ? '— price data inconsistent' : m(row.mcUsd)} tone={row.mcIssue ? 'text-ink-400' : undefined} hint={row.mcIssue ? "The market cap and bonding curve can't both be right, so neither is shown" : undefined} />
            <Cell label="5m change" value={pct(row.change5m)} tone={changeTone(row.change5m)} />
            <Cell label="5m volume" value={m(row.vol5mUsd)} hint={row.vol5mUsd === null ? 'Not available yet' : undefined} />
            <Cell label="Buys / sells 5m" value={row.buys5m === null ? '–' : `${row.buys5m} / ${row.sells5m ?? 0}`} hint={row.buys5m === null ? 'Not available yet' : undefined} />
            <Cell label="Bonding curve" value={row.stage === 'graduated' ? 'Graduated' : row.curvePct === null ? '–' : `${row.curvePct.toFixed(1)}%`} />
            <Cell
              label="From peak"
              value={row.drawdownPct == null ? '–' : row.drawdownPct < 1 ? 'At its peak' : `−${Math.round(row.drawdownPct)}%`}
              tone={drawdownWarn(row.drawdownPct) ? 'text-rose-300' : undefined}
              hint={row.peakMcUsd != null ? `Highest market cap the dashboard has seen: ${m(row.peakMcUsd)}` : 'Peak not known for this coin'}
            />
            <Cell label={row.createdIsPool ? 'Listed' : 'Created'} value={`${age(row.createdAt, now)} ago`} hint={row.createdIsPool ? 'When its first trading pool was created' : undefined} />
          </dl>
        </Section>

        <Section title="Wallets" aside={row.buyers === null ? 'not available for this coin' : 'from on-chain trades'}>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
            <Cell label="Buyers" value={row.buyers === null ? '–' : String(row.buyers)} />
            <Cell label="Top 3 share" value={row.top3Share === null ? '–' : `${Math.round(row.top3Share * 100)}%`} tone={(row.top3Share ?? 0) >= 0.5 ? 'text-amber-300' : undefined} />
            <Cell label="Sniper buys" value={sol(row.sniperSol)} />
            <Cell label="Creator sold" value={row.creatorSoldSol === null ? '–' : row.creatorSoldSol > 0 ? sol(row.creatorSoldSol) : 'No'} tone={(row.creatorSoldSol ?? 0) > 0 ? 'text-amber-300' : undefined} />
            <Cell label="Bot buyers" value={row.botShare === null ? '–' : `${Math.round(row.botShare * 100)}%`} hint="Wallets that bought 20+ coins in the last hour" />
            <Cell label="Creator's coins" value={row.creatorCoins === null ? '–' : String(row.creatorCoins)} hint="Coins this wallet has launched" />
          </dl>
        </Section>

        <Section title="Telegram calls" aside={calls.length ? `${calls.length} channel${calls.length > 1 ? 's' : ''}` : undefined}>
          {calls.length === 0 ? (
            <p className="text-[13px] text-ink-400">No tracked channel has called this coin in the last 48 hours.</p>
          ) : (
            <ul className="space-y-3">
              {calls.map((c) => {
                const since = c.mcUsd && row.mcUsd ? ((row.mcUsd - c.mcUsd) / c.mcUsd) * 100 : null;
                return (
                  <li key={c.channel + c.at} className="rounded-md border border-ink-700 p-3">
                    <div className="flex items-center gap-2 text-[13px]">
                      {c.url ? (
                        <a href={c.url} target="_blank" rel="noreferrer" className="font-medium text-ink-100 hover:underline">
                          {c.channel}
                        </a>
                      ) : (
                        <span className="font-medium text-ink-100">{c.channel}</span>
                      )}
                      <span className="num ml-auto text-[12px] text-ink-400">{new Date(c.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {age(Date.parse(c.at), now)} ago</span>
                    </div>
                    <dl className="mt-2 grid grid-cols-4 gap-2">
                      <Cell label="MC at call" value={m(c.mcUsd)} />
                      <Cell label="Since call" value={pct(since, 0)} tone={changeTone(since)} />
                      <Cell label="Trust" value={c.trust === null ? '–' : String(c.trust)} hint="Channel Trust Score (0–100)" />
                      <Cell label="Call risk" value={String(c.risk)} tone={c.risk >= 40 ? 'text-rose-300' : c.risk >= 20 ? 'text-amber-300' : undefined} />
                    </dl>
                    {(c.signals.length > 0 || c.reposts.length > 0) && (
                      <ul className="mt-2 space-y-0.5 text-[12px]">
                        {c.signals.map((s) => (
                          <li key={s} className="text-amber-200/90">
                            Risk signal: {s}
                          </li>
                        ))}
                        {c.reposts.length > 0 && (
                          <li className="text-ink-400">
                            Posted {c.reposts.length + 1} times
                            {c.reposts.map((r, i) =>
                              r.url ? (
                                <a key={r.at} href={r.url} target="_blank" rel="noreferrer" className="num ml-1.5 hover:text-ink-100 hover:underline">
                                  #{i + 2} {age(Date.parse(r.at), now)} ago
                                </a>
                              ) : null,
                            )}
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {detail?.signal && (
          <section className="border-t border-ink-700 px-5 py-4">
            <SignalPanel signal={detail.signal} now={now} />
          </section>
        )}

        {(row.warnings?.length ?? 0) > 0 && (
          <Section
            title="Untested warnings"
            aside={
              <span title="These checks are new and have not been tested against outcomes yet. They are not part of the tested safety score.">ⓘ not part of the tested score</span>
            }
          >
            <ul className="space-y-1.5 text-[13px]">
              {row.warnings!.map((w) => (
                <li key={w.key} className={w.neutral ? 'text-ink-400' : 'text-amber-200'}>
                  {w.neutral ? '? ' : '⚠ '}
                  {w.text}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {row.safety && (
          <Section title="Safety">
            <p className="text-[13px] text-ink-100">
              <span className="num font-semibold">{safetyChip(row.safety, row.collapsed)}</span> (score of 100 from on-chain checks: holders, mint and freeze
              authority, liquidity). Only a red result is a tested warning.
            </p>
            <p className="mt-2 text-[12px] text-ink-400">
              The score's creator check only counts coins seen since the scanner last restarted
              {row.creatorCoins !== null ? `; this wallet's full launch count is ${row.creatorCoins}` : ''}.
            </p>
          </Section>
        )}

        <p className="border-t border-ink-700 px-5 py-4 text-[11px] leading-relaxed text-ink-400">
          Research data, not financial advice. Most new coins go to zero; a signal or a call is not a promise.
        </p>
      </div>
    </aside>
  );
}
