/**
 * Display rules shared by cards, rows and detail panels (pure functions, unit-tested in tests/phase1Display.test.ts).
 * These decide what text and state the user sees; they never change a tested score.
 */
import type { LaunchStatus } from '../../../shared/types';

/** Subtitle under a pump.fun coin's timing, from the same status field as its badge. */
export function pumpfunSubtitle(status: LaunchStatus): string {
  if (status === 'graduated') return 'Trading on PumpSwap';
  if (status === 'graduating') return 'About to list on PumpSwap';
  return 'Trading on the bonding curve';
}
