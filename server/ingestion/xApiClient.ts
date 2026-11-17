/**
 * OPTIONAL thin client for the official X API v2, used only to look up a
 * project's X account age/verification for the safety score:
 *   GET /2/users/by/username/:username
 *
 * Tweet ingestion goes through Apify (see sources/apifyXSource.ts); this is
 * enabled only when X_BEARER_TOKEN is set. Calls go through fetchJson, which
 * backs off on 429/5xx.
 */
import { fetchJson, RateLimiter } from '../lib/http.js';

const API = 'https://api.x.com/2';

interface XUser {
  id: string;
  username: string;
  name: string;
  verified?: boolean;
  created_at?: string;
  public_metrics?: { followers_count?: number };
}

export class XApiClient {
  /** User lookup is limited per 15-minute window; 1 req/2s keeps bursts polite. */
  private readonly limiter = new RateLimiter(2_000);

  constructor(private readonly bearerToken: string) {}

  private get headers() {
    return { authorization: `Bearer ${this.bearerToken}` };
  }

  /** Look up a single account (used for project account age / verification). */
  async getUser(username: string): Promise<{ createdAt: string | null; verified: boolean; followers: number } | null> {
    const params = new URLSearchParams({ 'user.fields': 'created_at,verified,public_metrics' });
    const res = await fetchJson<{ data?: XUser }>(`${API}/users/by/username/${encodeURIComponent(username)}?${params}`, {
      headers: this.headers,
      limiter: this.limiter,
      retries: 2,
    });
    if (!res.data) return null;
    return {
      createdAt: res.data.created_at ?? null,
      verified: Boolean(res.data.verified),
      followers: res.data.public_metrics?.followers_count ?? 0,
    };
  }
}
