/**
 * One coin on the board: identity and age, market cap and 5-minute change, then the facts traders scan
 * (curve, volume, buyers, top-3 share, creator sold), then signal, Telegram call and links.
 * Every unknown value shows "–" rather than a guess.
 */
import { memo, useState, type KeyboardEvent } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { age, changeTone, money, pct, sol, type Unit } from './format';
import { drawdownWarn, signalView } from '../../lib/display';
import { IconCheck, IconCopy, IconGlobe, IconTelegram, IconXBrand } from './icons';

const GRADE: Record<'green' | 'yellow' | 'red', { label: string; cls: string }> = {
  green: { label: 'Low risk', cls: 'text-emerald-300 bg-emerald-500/10' },
  yellow: { label: 'Caution', cls: 'text-amber-300 bg-amber-500/10' },
  red: { label: 'High risk', cls: 'text-rose-300 bg-rose-500/10' },
};

export function Avatar({ row, size = 36 }: { row: BoardRow; size?: number }) {
  const [broken, setBroken] = useState(false);
  const label = (row.symbol ?? row.name ?? '?').slice(0, 2).toUpperCase();
  return row.image && !broken ? (
    <img src={row.image} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} className="shrink-0 rounded-md bg-ink-800 object-cover" style={{ width: size, height: size }} />
  ) : (
    <div aria-hidden className="grid shrink-0 place-items-center rounded-md bg-ink-700 text-[11px] font-semibold text-ink-300" style={{ width: size, height: size }}>
      {label}
    </div>
  );
}

function Stat({ label, value, warn, bad, title }: { label: string; value: string; warn?: boolean; bad?: boolean; title?: string }) {
  return (
    <span title={title} className="whitespace-nowrap">
      <span className="text-ink-400">{label} </span>
      <span className={`num ${bad ? 'text-rose-300' : warn ? 'text-amber-300' : 'text-ink-100'}`}>{value}</span>
    </span>
  );
}

export function CopyButton({ text, label = 'Copy contract address' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async (e) => {
        e.stopPropagation();
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setDone(true);
        window.setTimeout(() => setDone(false), 1200);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`rounded p-1 transition-colors ${done ? 'text-emerald-400' : 'text-ink-400 hover:bg-ink-700 hover:text-ink-100'}`}
    >
      {done ? <IconCheck /> : <IconCopy />}
    </button>
  );
}

/** "@channel · 12m · $8.2K → +140%" for the first call. */
function TelegramLine({ row, now, unit, solUsd }: { row: BoardRow; now: number; unit: Unit; solUsd: number | null }) {
  const t = row.telegram!;
  const f = t.first;
  const since = f.mcUsd && row.mcUsd ? ((row.mcUsd - f.mcUsd) / f.mcUsd) * 100 : null;
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
      <IconTelegram className="h-3.5 w-3.5 shrink-0 text-sky-300" />
      <span className="truncate text-ink-100" title={`First call by ${f.channel}`}>
        {f.channel}
      </span>
      <span className="num shrink-0 text-ink-400">{age(Date.parse(f.at), now)} ago</span>
      {f.mcUsd !== null && <span className="num shrink-0 text-ink-400">at {money(f.mcUsd, unit, solUsd)}</span>}
      {since !== null && <span className={`num shrink-0 ${changeTone(since)}`}>{pct(since, 0)}</span>}
      {t.channels > 1 && <span className="num shrink-0 rounded bg-ink-700 px-1 text-ink-300">+{t.channels - 1} more</span>}
    </div>
  );
}

function RowView({
  row,
  now,
  unit,
  solUsd,
  selected,
  onOpen,
}: {
  row: BoardRow;
  now: number;
  unit: Unit;
  solUsd: number | null;
  selected: boolean;
  onOpen: (mint: string) => void;
}) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(row.mint);
    } else if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
    }
  };
  const devSold = row.creatorSoldSol !== null && row.creatorSoldSol >= 0.05;
  const sig = signalView(row, now);
  const warns = (row.warnings ?? []).filter((w) => !w.neutral);
  const created = row.createdIsPool ? 'listed' : '';
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${row.name ?? row.symbol ?? 'Coin'}, market cap ${money(row.mcUsd, 'usd', solUsd)}`}
      aria-current={selected || undefined}
      onClick={() => onOpen(row.mint)}
      onKeyDown={onKey}
      className={`group cursor-pointer border-b border-ink-700/70 px-3 py-2.5 outline-none transition-colors hover:bg-ink-800 focus-visible:bg-ink-800 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 ${selected ? 'bg-ink-800' : ''}`}
    >
      <div className="flex items-start gap-2.5">
        <Avatar row={row} />
        <div className="min-w-0 flex-1 space-y-1">
          {/* line 1: identity · market cap */}
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[13px] font-semibold text-ink-100">{row.symbol ? row.symbol : row.name ?? 'Unnamed'}</span>
            <span className="truncate text-[11px] text-ink-400">{row.symbol && row.name ? row.name : ''}</span>
            <span
              className={`num ml-auto shrink-0 text-[13px] font-semibold ${row.mcIssue ? 'text-ink-400' : 'text-ink-100'}`}
              title={row.mcIssue ? 'Price data inconsistent: the market cap and bonding curve can\'t both be right, so neither is shown' : undefined}
            >
              {money(row.mcUsd, unit, solUsd)}
            </span>
          </div>
          {/* line 2: age · links · copy · change */}
          <div className="flex items-center gap-2 text-[11px]">
            <span className="num text-ink-300" title={row.createdIsPool ? 'Time since its first trading pool was created' : 'Time since the coin was created'}>
              {age(row.createdAt, now)} {created}
            </span>
            <span className="flex items-center gap-1 text-ink-400" onClick={(e) => e.stopPropagation()}>
              {row.socials.x && (
                <a href={row.socials.x} target="_blank" rel="noreferrer" aria-label="X (Twitter)" className="rounded p-0.5 hover:text-ink-100">
                  <IconXBrand className="h-3.5 w-3.5" />
                </a>
              )}
              {row.socials.telegram && (
                <a href={row.socials.telegram} target="_blank" rel="noreferrer" aria-label="Telegram" className="rounded p-0.5 hover:text-ink-100">
                  <IconTelegram className="h-3.5 w-3.5" />
                </a>
              )}
              {row.socials.web && (
                <a href={row.socials.web} target="_blank" rel="noreferrer" aria-label="Website" className="rounded p-0.5 hover:text-ink-100">
                  <IconGlobe className="h-3.5 w-3.5" />
                </a>
              )}
            </span>
            <CopyButton text={row.mint} />
            {row.mayhem && <span className="rounded bg-ink-700 px-1 text-ink-300" title="pump.fun mayhem-mode coin (different curve)">Mayhem</span>}
            <span className={`num ml-auto ${changeTone(row.change5m)}`} title="Market-cap change over 5 minutes">
              {pct(row.change5m)} <span className="text-ink-400">5m</span>
            </span>
          </div>
          {/* line 3: the facts */}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
            {row.stage !== 'graduated' && row.curvePct !== null && <Stat label="Curve" value={`${row.curvePct.toFixed(0)}%`} />}
            {row.vol5mUsd !== null && <Stat label="Vol" value={money(row.vol5mUsd, unit, solUsd)} title="Traded in the last 5 minutes" />}
            {row.buys5m !== null && <Stat label="B/S" value={`${row.buys5m}/${row.sells5m ?? 0}`} title="Buys / sells in the last 5 minutes" />}
            {row.buyers !== null && <Stat label="Buyers" value={String(row.buyers)} />}
            {row.top3Share !== null && <Stat label="Top 3" value={`${Math.round(row.top3Share * 100)}%`} warn={row.top3Share >= 0.5} title="Share of buying done by the 3 biggest buyers" />}
            {devSold && <Stat label="Dev sold" value={sol(row.creatorSoldSol)} warn />}
            {row.drawdownPct != null && row.drawdownPct >= 1 && (
              <Stat label="From peak" value={`−${Math.round(row.drawdownPct)}%`} bad={drawdownWarn(row.drawdownPct)} title="Below the highest market cap the dashboard has seen" />
            )}
          </div>
          {/* line 4: signal · safety · telegram */}
          {(sig || row.collapsed || warns.length > 0 || row.safety || row.telegram) && (
            <div className="flex items-center gap-2 pt-0.5">
              {sig && (
                <span
                  className={`num shrink-0 rounded px-1.5 py-px text-[11px] ${sig.tone === 'active' ? 'bg-blue-500/15 font-semibold text-blue-200' : 'bg-ink-700/60 text-ink-400'}`}
                  title={sig.title}
                >
                  {sig.text}
                </span>
              )}
              {warns.length > 0 && (
                <span
                  className="num shrink-0 rounded border border-amber-500/40 px-1.5 py-px text-[11px] text-amber-200"
                  title={`Untested warnings (not part of the tested safety score):\n${warns.map((w) => `• ${w.text}`).join('\n')}`}
                >
                  ⚠ {warns.length} untested
                </span>
              )}
              {row.collapsed && (
                <span className="num shrink-0 rounded bg-rose-500/15 px-1.5 py-px text-[11px] font-semibold text-rose-300" title={`${Math.round(row.drawdownPct ?? 0)}% below the highest market cap the dashboard has seen`}>
                  Collapsed
                </span>
              )}
              {row.safety && (
                <span className={`num shrink-0 rounded px-1.5 py-px text-[11px] ${GRADE[row.safety.grade].cls}`} title={`Safety score ${row.safety.score}`}>
                  {GRADE[row.safety.grade].label} {row.safety.score}
                </span>
              )}
              {row.telegram && (
                <div className="min-w-0 flex-1">
                  <TelegramLine row={row} now={now} unit={unit} solUsd={solUsd} />
                </div>
              )}
            </div>
          )}
          {row.stage !== 'graduated' && row.curvePct !== null && (
            <div className="h-0.5 overflow-hidden rounded-full bg-ink-700" aria-hidden>
              <div className="h-full bg-blue-500/70" style={{ width: `${Math.min(100, row.curvePct)}%` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const Row = memo(RowView);
