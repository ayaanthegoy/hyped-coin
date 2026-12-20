/** Table view: the same coins and order as the tiles, as a real table. The coin name opens the pop-up. */
import type { BoardRow } from '../../../../shared/types';
import { badgeText, changeOver, coinState, displayName, reasonLine, tileNameDetail, type Point } from '../../lib/coinView';
import { cn } from '../../ui/cn';
import { age, money, pct as rawPct, type Unit } from '../board/format';
import { CoinLogo } from './CoinLogo';

/** Percent change; a change that rounds to zero reads 0.0%, never −0.0%. */
const pct = (v: number | null, d = 1) => rawPct(v !== null && Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d);
import { BADGE, STAGE_LABEL } from './Tile';

const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-subtle';
const td = 'whitespace-nowrap px-3 py-2';

export function CoinTable({
  rows,
  history,
  now,
  unit,
  solUsd,
  safetyLocked,
  caption,
  onOpen,
}: {
  rows: BoardRow[];
  history: Map<string, Point[]>;
  now: number;
  unit: Unit;
  solUsd: number | null;
  safetyLocked: boolean;
  caption: string;
  onOpen: (mint: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-2">
          <tr>
            <th scope="col" className={th}>Coin</th>
            <th scope="col" className={th}>Signal / flags</th>
            <th scope="col" className={cn(th, 'text-right')}>Market cap</th>
            <th scope="col" className={cn(th, 'text-right')}>1m</th>
            <th scope="col" className={cn(th, 'text-right')}>Curve</th>
            <th scope="col" className={cn(th, 'text-right')}>Buys/sells 5m</th>
            <th scope="col" className={cn(th, 'text-right')}>Buyers</th>
            <th scope="col" className={cn(th, 'text-right')}>TG calls</th>
            <th scope="col" className={cn(th, 'text-right')}>Age</th>
            <th scope="col" className={th}>Reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const state = coinState(r, now);
            const ch = changeOver(history.get(r.mint), 60_000);
            const reason = reasonLine(r, safetyLocked);
            return (
              <tr key={r.mint} className="h-12 border-t border-line hover:bg-surface-2">
                <th scope="row" className={cn(td, 'text-left font-normal')}>
                  <span className="flex items-center gap-2">
                    <CoinLogo mint={r.mint} image={r.image} label={displayName(r)} size={28} />
                    <button type="button" onClick={() => onOpen(r.mint)} className="min-h-6 max-w-[12rem] truncate text-left font-semibold text-fg underline-offset-2 hover:underline">
                      {displayName(r)}
                      <span className="sr-only">{tileNameDetail(r, now)}</span>
                    </button>
                  </span>
                </th>
                <td className={td}>
                  <span className={cn('num rounded px-1.5 py-0.5 font-mono text-xs', BADGE[state])}>{badgeText(r, now)}</span>
                </td>
                <td className={cn(td, 'num text-right font-mono')}>{r.mcIssue ? 'Inconsistent' : money(r.mcUsd, unit, solUsd)}</td>
                <td className={cn(td, 'num text-right font-mono', ch === null ? 'text-subtle' : ch > 0 ? 'text-accent-fg' : ch < 0 ? 'text-danger' : '')}>{ch === null ? '' : pct(ch)}</td>
                <td className={cn(td, 'num text-right font-mono')}>{r.stage === 'graduated' ? 'Graduated' : r.curvePct === null ? '' : `${Math.round(r.curvePct)}%`}</td>
                <td className={cn(td, 'num text-right font-mono')}>{r.buys5m !== null && r.sells5m !== null ? `${r.buys5m}/${r.sells5m}` : ''}</td>
                <td className={cn(td, 'num text-right font-mono')}>{r.buyers ?? ''}</td>
                <td className={cn(td, 'num text-right font-mono')}>{r.telegram?.calls.length ?? 0}</td>
                <td className={cn(td, 'num text-right font-mono text-muted')}>
                  {age(r.createdAt, now)} · {STAGE_LABEL[r.stage]}
                </td>
                <td className={cn(td, 'max-w-[22rem] truncate text-xs', reason.tone === 'danger' ? 'text-danger' : reason.tone === 'warn' ? 'text-warning' : 'text-subtle')}>{reason.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
