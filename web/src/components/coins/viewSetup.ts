/** View settings beside the per-stage filters: stage, signal tier, dead coins, tiles or table. Saved and in the link. */
import type { ColumnKey } from '../../lib/boardFilters';
import { TIER_OPTIONS, type TierFilter } from '../../lib/coinView';

export interface ViewSetup {
  stage: ColumnKey;
  tier: TierFilter;
  /** Show collapsed, red-flag and dead coins (hidden by default). */
  showTraps: boolean;
  layout: 'tiles' | 'table';
}
const STAGE_KEYS: ColumnKey[] = ['new', 'stretch', 'graduated'];
export const defaultView = (): ViewSetup => ({ stage: 'new', tier: 0, showTraps: false, layout: 'tiles' });

export const encodeView = (v: ViewSetup) => btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function decodeView(text: string | null | undefined): ViewSetup {
  const d = defaultView();
  if (!text) return d;
  try {
    const v = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/'))) as Partial<ViewSetup> & { showDead?: boolean };
    return {
      stage: STAGE_KEYS.includes(v.stage as ColumnKey) ? (v.stage as ColumnKey) : d.stage,
      tier: (TIER_OPTIONS as readonly number[]).includes(v.tier ?? -1) ? (v.tier as TierFilter) : d.tier,
      showTraps: Boolean(v.showTraps ?? v.showDead),
      layout: v.layout === 'table' ? 'table' : 'tiles',
    };
  } catch {
    return d;
  }
}
