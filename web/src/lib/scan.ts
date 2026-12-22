/**
 * Scan modes for the board (round 2, section 1). Live polls every 3 s, Slow every 15 s, Manual never: only "Scan now"
 * fetches. Freeze stops automatic polling in any mode (a quick pause; Scan now still works). Pure, unit-tested.
 */
export type ScanMode = 'live' | 'slow' | 'manual';

export const SCAN_MODES: { key: ScanMode; label: string; hint: string }[] = [
  { key: 'live', label: 'Live', hint: 'Updates every 3 seconds' },
  { key: 'slow', label: 'Slow', hint: 'Updates every 15 seconds: less data and battery' },
  { key: 'manual', label: 'Manual', hint: 'No automatic updates: press Scan now (or R)' },
];

/** How often the board is fetched automatically; null = never (no timer runs). */
export function pollMs(mode: ScanMode, frozen: boolean): number | null {
  if (frozen || mode === 'manual') return null;
  return mode === 'slow' ? 15_000 : 3_000;
}

/**
 * The longest pause between two refreshes that still counts as one unbroken price run: 2.5× the poll interval
 * (at least 10 s). Longer pauses (tab hidden, frozen, manual scans) end the run, so the gap stays empty.
 */
export function gapMs(mode: ScanMode): number {
  return Math.max(10_000, (mode === 'slow' ? 15_000 : 3_000) * 2.5);
}

/** Scan now can't be pressed again for 2 s after a scan starts. Returns the ms left (0 = ready). */
export const SCAN_COOLDOWN_MS = 2_000;
export function cooldownLeft(lastScanAt: number | null, now: number): number {
  if (lastScanAt === null) return 0;
  return Math.max(0, SCAN_COOLDOWN_MS - (now - lastScanAt));
}

/** Paused = no automatic updates are coming: Manual mode, or frozen. */
export const isPaused = (mode: ScanMode, frozen: boolean) => frozen || mode === 'manual';

export const parseMode = (s: string | null): ScanMode => (s === 'slow' || s === 'manual' ? s : 'live');
