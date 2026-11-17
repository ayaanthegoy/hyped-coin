/**
 * Contract every tweet source implements. The ingestion service doesn't care
 * whether tweets come from the official API, a scraper, or the simulator.
 */
import type { RawTweet } from '../../../shared/types.js';

export interface XSource {
  readonly name: string;
  readonly mode: 'live' | 'mock';
  /** Return tweets published since the previous call (duplicates are tolerated). */
  fetchLatest(): Promise<RawTweet[]>;
}
