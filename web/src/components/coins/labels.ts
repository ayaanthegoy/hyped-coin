/** Shared labels for the table and pop-up (the old tile is replaced by terminal/CoinCard). */
import type { BoardRow } from '../../../../shared/types';
import type { CoinState } from '../../lib/coinView';

export const STAGE_LABEL: Record<BoardRow['stage'], string> = { new: 'On the curve', stretch: 'Final stretch', graduated: 'Graduated' };

/** Tag styles: tinted fill plus text in the same hue, 2 px radius; the text always carries a word or symbol too. */
export const BADGE: Record<CoinState, string> = {
  signal: 'rounded-chip bg-accent-soft text-accent',
  warn: 'rounded-chip bg-warning-soft text-warning',
  danger: 'rounded-chip bg-danger-soft text-down',
  neutral: 'rounded-chip bg-raised text-subtle',
};
