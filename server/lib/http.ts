/**
 * Rate-limit-aware HTTP helpers shared by every external integration
 * (X API, DexScreener, GoPlus, RugCheck).
 *
 *  - RateLimiter   spaces out requests to a single host (client-side throttle)
 *  - fetchJson     retries 429 / 5xx / network errors with exponential back-off
 *                  and jitter, honouring `Retry-After` and `x-rate-limit-reset`
 *  - RateLimitedError  thrown when the server asks us to wait longer than we are
 *                  willing to block; callers put that source on cooldown instead
 */
import { createLogger } from './logger.js';

const log = createLogger('http');

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Client-side throttle: guarantees at least `minIntervalMs` between requests. */
export class RateLimiter {
  private nextSlot = 0;

  constructor(private readonly minIntervalMs: number) {}

  /** Resolves when the caller may send its next request. */
  async acquire(): Promise<void> {
    const now = Date.now();
    const slot = Math.max(now, this.nextSlot);
    this.nextSlot = slot + this.minIntervalMs;
    if (slot > now) await sleep(slot - now);
  }

  /** Push every future request back until `timestamp` (server-signalled limit). */
  pauseUntil(timestamp: number): void {
    this.nextSlot = Math.max(this.nextSlot, timestamp);
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly body: string,
  ) {
    super(`HTTP ${status} from ${new URL(url).host}: ${body.slice(0, 200)}`);
  }
}

/** The server told us to wait longer than `maxDelayMs`; retry after `retryAt`. */
export class RateLimitedError extends Error {
  constructor(
    readonly retryAt: number,
    readonly url: string,
  ) {
    super(`Rate limited by ${new URL(url).host} until ${new Date(retryAt).toISOString()}`);
  }
}

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  limiter?: RateLimiter;
  /** Retry attempts after the first request (default 4). */
  retries?: number;
  /** First back-off delay; doubles every attempt (default 1s). */
  baseDelayMs?: number;
  /** Longest we'll block in-process. Longer waits raise RateLimitedError (default 30s). */
  maxDelayMs?: number;
  timeoutMs?: number;
}

/** Work out how long the server wants us to wait, from standard headers. */
function serverRequestedDelay(res: Response): number | null {
  const retryAfter = res.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return seconds * 1000;
    const date = Date.parse(retryAfter);
    if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  }
  // X API: epoch seconds at which the 15-minute window resets.
  const reset = res.headers.get('x-rate-limit-reset');
  if (reset && Number.isFinite(Number(reset))) {
    return Math.max(0, Number(reset) * 1000 - Date.now()) + 1000;
  }
  return null;
}

/** Exponential back-off with ±25% jitter so parallel clients don't sync up. */
function backoffDelay(attempt: number, baseMs: number): number {
  const exp = baseMs * 2 ** attempt;
  return Math.round(exp * (0.75 + Math.random() * 0.5));
}

const isRetryableStatus = (status: number) => status === 429 || status >= 500;

export async function fetchJson<T>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
  const { headers, limiter, retries = 4, baseDelayMs = 1000, maxDelayMs = 30_000, timeoutMs = 15_000 } = opts;

  for (let attempt = 0; ; attempt++) {
    await limiter?.acquire();

    let res: Response;
    try {
      res = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      // Network error or timeout: always worth retrying.
      if (attempt >= retries) throw err;
      const delay = backoffDelay(attempt, baseDelayMs);
      log.warn(`network error (${(err as Error).message}); retry ${attempt + 1}/${retries} in ${delay}ms`);
      await sleep(delay);
      continue;
    }

    if (res.ok) return (await res.json()) as T;

    const body = await res.text().catch(() => '');
    if (!isRetryableStatus(res.status)) throw new HttpError(res.status, url, body);

    const delay = serverRequestedDelay(res) ?? backoffDelay(attempt, baseDelayMs);
    limiter?.pauseUntil(Date.now() + delay);

    // Don't block the scan loop for minutes: let the caller schedule a cooldown.
    if (delay > maxDelayMs) throw new RateLimitedError(Date.now() + delay, url);
    if (attempt >= retries) {
      if (res.status === 429) throw new RateLimitedError(Date.now() + delay, url);
      throw new HttpError(res.status, url, body);
    }

    log.warn(`HTTP ${res.status} from ${new URL(url).host}; retry ${attempt + 1}/${retries} in ${delay}ms`);
    await sleep(delay);
  }
}
