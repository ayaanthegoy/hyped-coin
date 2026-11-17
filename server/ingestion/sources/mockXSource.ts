/**
 * Mock X source: replays the simulated universe as if it were a live feed.
 * Each call returns the tweets "published" since the previous call.
 */
import type { RawTweet } from '../../../shared/types.js';
import type { MockUniverse } from '../../mock/universe.js';
import type { XSource } from './XSource.js';

export class MockXSource implements XSource {
  readonly name = 'x-simulator';
  readonly mode = 'mock' as const;
  private lastPollAt: number;

  constructor(private readonly universe: MockUniverse) {
    // On first poll, backfill the last 15 minutes so hype metrics have history.
    this.lastPollAt = Date.now() - 15 * 60_000;
  }

  async fetchLatest(): Promise<RawTweet[]> {
    const now = Date.now();
    const tweets = this.universe.generateTweets(this.lastPollAt, now);
    this.lastPollAt = now;
    return tweets;
  }
}
