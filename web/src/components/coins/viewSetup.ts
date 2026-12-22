/**
 * View settings beside the per-column filters: the stage tab (narrow screens), cards or table, and the watchlist
 * view. Saved and in the link. Signal, traps and activity are per-column filters since round 2.
 */
import type { ColumnKey } from '../../lib/boardFilters';

export interface ViewSetup {
  stage: ColumnKey;
  layout: 'tiles' | 'table';
  /** Only watched coins, in their own columns. */
  watchOnly: boolean;
}
const STAGE_KEYS: ColumnKey[] = ['new', 'stretch', 'graduated'];
export const defaultView = (): ViewSetup => ({ stage: 'new', layout: 'tiles', watchOnly: false });

export const encodeView = (v: ViewSetup) => btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function decodeView(text: string | null | undefined): ViewSetup {
  const d = defaultView();
  if (!text) return d;
  try {
    const v = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/'))) as Partial<ViewSetup>;
    return {
      stage: STAGE_KEYS.includes(v.stage as ColumnKey) ? (v.stage as ColumnKey) : d.stage,
      layout: v.layout === 'table' ? 'table' : 'tiles',
      watchOnly: v.watchOnly === true,
    };
  } catch {
    return d;
  }
}
