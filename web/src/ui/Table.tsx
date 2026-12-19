/** Real <table> markup for tabular data: a caption (can be visually hidden), column headers with scope. */
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface Column<R> { key: string; header: ReactNode; cell: (row: R) => ReactNode; numeric?: boolean }

export function Table<R>({ caption, hideCaption, columns, rows, rowKey, empty }: { caption: string; hideCaption?: boolean; columns: Column<R>[]; rows: R[]; rowKey: (r: R) => string; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded border border-line">
      <table className="w-full border-collapse text-sm">
        <caption className={cn('px-3 py-2 text-left text-sm font-medium text-fg', hideCaption && 'sr-only')}>{caption}</caption>
        <thead className="bg-surface-2">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('px-3 py-2 text-xs font-medium text-muted', c.numeric ? 'text-right' : 'text-left')}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={columns.length} className="px-3 py-6 text-center text-muted">{empty ?? 'Nothing to show.'}</td></tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)} className="border-t border-line">
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-3 py-2 text-fg', c.numeric && 'num text-right')}>{c.cell(r)}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
