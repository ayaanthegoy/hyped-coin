/**
 * Shared scheduling for live X providers (Apify, TwitterAPIs, later others).
 *
 * A provider only implements `scan(terms)`: one paid search round that returns
 * tweets. This base class decides when a scan is due (interval, 0 = paused),
 * runs it in the background so a slow scan never stalls the scan loop, buffers
 * the tweets for the next cycle, and supports the dashboard's "Scan now".
 *
 * The API and the worker only talk to this class, so swapping the X provider
 * is a setting (X_PROVIDER), not a rebuild.
 */
import type { RawTweet } from '../../../shared/types.js';
import { createLogger } from '../../lib/logger.js';
import type { XSource } from './XSource.js';

const log = createLogger('x-scan');

export abstract class ScheduledXSource implements XSource {
  /** Shown on the dashboard, so it names what it does, not the vendor. */
  readonly name = 'X scan';
  readonly mode = 'live' as const;
  /** Vendor name, for the server log and status only (never the dashboard). */
  abstract readonly provider: string;

  protected searchTerms: string[];
  private lastRunAt = 0;
  /** Starts at pollIntervalMs; 0 = paused. */
  private intervalMs: number;
  /** Tweets from finished scans, waiting to be handed to the next scan cycle. */
  private buffer: RawTweet[] = [];
  private inFlight: Promise<void> | null = null;
  private pendingError: Error | null = null;

  constructor(
    private readonly baseTerms: string[],
    pollIntervalMs: number,
  ) {
    this.searchTerms = baseTerms;
    this.intervalMs = pollIntervalMs;
  }

  /** One search round. Throw RateLimitedError to make the worker pause the source. */
  protected abstract scan(terms: string[]): Promise<RawTweet[]>;

  /** Switch what the next scans search for (hype queries vs. launch-announcement queries). */
  setSearchTerms(terms: string[]): void {
    this.searchTerms = terms;
    log.info(`search terms switched: ${terms.length} terms`);
  }

  /** The hype-mode search terms built from the config. */
  defaultSearchTerms(): string[] {
    return this.baseTerms;
  }

  getIntervalMs(): number {
    return this.intervalMs;
  }

  /** Takes effect on the next scan cycle. 0 pauses new scans; an in-flight scan still delivers its tweets. */
  setIntervalMs(ms: number): void {
    this.intervalMs = ms;
    log.info(ms ? `X scans every ${ms / 1000}s` : 'X scans paused');
  }

  /**
   * Non-blocking: starts a scan when one is due, and returns tweets from scans
   * that have already finished.
   */
  async fetchLatest(): Promise<RawTweet[]> {
    if (this.pendingError) {
      const err = this.pendingError;
      this.pendingError = null;
      throw err;
    }
    if (this.intervalMs > 0 && !this.inFlight && Date.now() - this.lastRunAt >= this.intervalMs) this.startRun();
    const out = this.buffer;
    this.buffer = [];
    return out;
  }

  private startRun(): void {
    this.lastRunAt = Date.now();
    this.inFlight = this.scan(this.searchTerms)
      .then((tweets) => void this.buffer.push(...tweets))
      .catch((err: Error) => void (this.pendingError = err))
      .finally(() => (this.inFlight = null));
  }

  /** Manual "Scan now": scan immediately. The automatic schedule restarts from this scan. Works while paused. */
  scanNow(): 'started' | 'already-running' {
    if (this.inFlight) return 'already-running';
    this.startRun();
    return 'started';
  }

  isScanning(): boolean {
    return this.inFlight !== null;
  }

  lastRunStartedAt(): string | null {
    return this.lastRunAt ? new Date(this.lastRunAt).toISOString() : null;
  }

  /** Resolves once the in-flight scan (if any) has finished and its tweets are buffered. Never rejects. */
  async waitForRun(): Promise<void> {
    await this.inFlight;
  }
}
