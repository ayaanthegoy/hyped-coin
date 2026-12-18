/**
 * Live Telegram listener (read-only). Every POLL_MS it fetches new posts from the tracked channels
 * (server/telegram/channels.json), finds token calls, scores each call (trust.ts) and keeps 48 h of calls
 * per token for the dashboard. Every DELETE_CHECK_MS it re-reads recent calls to spot posts the channel deleted.
 *
 * Read-only: only messages.getHistory / channels.getMessages through GramJS. It never sends, joins, reacts or
 * marks anything read. Calls are also written to the research store (telegram-*.ndjson) for later study.
 */
import fs from 'node:fs';
import { Api, TelegramClient } from 'telegram';
import bigInt from 'big-integer';
import { createLogger } from '../lib/logger.js';
import type { TelegramActivity, TelegramCall, ChannelTrustCard } from '../../shared/types.js';
import { addressesInPost, isPubkey } from './extract.js';
import { postParts } from './client.js';
import { callRisk, telegramHype, type TrustResult } from './trust.js';

const log = createLogger('telegram:listen');

const POLL_MS = 90_000;
const DELETE_CHECK_MS = 30 * 60_000;
const KEEP_MS = 48 * 3_600_000;
const COPY_WINDOW_MS = 10 * 60_000;
/** Posts older than this when first seen are history, not live calls. */
const MAX_POST_AGE_MS = 30 * 60_000;

export interface ShippedChannel {
  username: string;
  label: string;
  id: string | null;
  accessHash: string | null;
  group: 'curated' | 'feed';
  trust: (TrustResult & { hitRate: { k: number; n: number; note: string } }) | null;
  copyPeers: string[];
}

export function loadChannels(file = new URL('./channels.json', import.meta.url)): ShippedChannel[] {
  try {
    return (JSON.parse(fs.readFileSync(file, 'utf8')) as { channels: ShippedChannel[] }).channels;
  } catch {
    return [];
  }
}

interface StoredCall {
  ch: string;
  postId: number;
  t: number;
  mint: string;
  text: string;
  deleted: boolean;
  risk: ReturnType<typeof callRisk>;
}

export interface ListenerOptions {
  apiId: number;
  apiHash: string;
  session: string;
  /** Show channel @names and post links (false = labels such as "C4"). */
  showNames: boolean;
  /** Map a posted address to a token mint (e.g. a bonding curve to its mint). */
  resolve: (address: string) => string | null;
  /** Token safety grade, if the scanner knows it. */
  safetyOf?: (mint: string) => 'green' | 'yellow' | 'red' | null;
  /** Write a research row. */
  record?: (row: object) => void;
}

export class TelegramListener {
  private client: TelegramClient | null = null;
  private readonly channels: ShippedChannel[];
  private readonly lastId = new Map<string, number>();
  private readonly byMint = new Map<string, StoredCall[]>();
  private pollTimer: NodeJS.Timeout | null = null;
  private delTimer: NodeJS.Timeout | null = null;
  private busy = false;
  readonly stats = { connected: false, polls: 0, posts: 0, calls: 0, deleted: 0, errors: 0, lastError: null as string | null, lastPollAt: null as string | null };

  constructor(private readonly opts: ListenerOptions, channels = loadChannels()) {
    this.channels = channels.filter((c) => c.id && c.accessHash);
  }

  async start(): Promise<void> {
    const { StringSession } = await import('telegram/sessions/index.js');
    const { LogLevel } = await import('telegram/extensions/Logger.js');
    this.client = new TelegramClient(new StringSession(this.opts.session), this.opts.apiId, this.opts.apiHash, {
      connectionRetries: 10,
      deviceModel: 'HypedCoin Listener',
      appVersion: '1.0',
      systemVersion: 'server',
      floodSleepThreshold: 120,
    });
    this.client.setLogLevel(LogLevel.ERROR);
    await this.client.connect();
    this.stats.connected = true;
    log.info(`connected; following ${this.channels.length} channels (read-only)`);
    void this.poll();
    this.pollTimer = setInterval(() => void this.poll(), POLL_MS);
    this.delTimer = setInterval(() => void this.checkDeleted(), DELETE_CHECK_MS);
  }

  async stop(): Promise<void> {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.delTimer) clearInterval(this.delTimer);
    await this.client?.disconnect().catch(() => undefined);
    this.stats.connected = false;
  }

  private peer(c: ShippedChannel) {
    return new Api.InputPeerChannel({ channelId: bigInt(c.id!), accessHash: bigInt(c.accessHash!) });
  }

  /**
   * A channel's first successful read only remembers its newest post id (no backfill), so old posts are never
   * treated as live calls, even when that first read fails and is retried later.
   */
  private async poll(): Promise<void> {
    if (this.busy || !this.client) return;
    this.busy = true;
    try {
      for (const c of this.channels) {
        try {
          const first = !this.lastId.has(c.username);
          const minId = this.lastId.get(c.username) ?? 0;
          const msgs = await this.client.getMessages(this.peer(c), first ? { limit: 1 } : { limit: 100, minId });
          if (first && !msgs.length) this.lastId.set(c.username, 0);
          for (const m of [...msgs].reverse()) {
            if (!(m instanceof Api.Message)) continue;
            this.lastId.set(c.username, Math.max(this.lastId.get(c.username) ?? 0, m.id));
            if (first || Date.now() - m.date * 1000 > MAX_POST_AGE_MS) continue;
            this.stats.posts++;
            this.onPost(c, m);
          }
        } catch (err) {
          this.stats.errors++;
          this.stats.lastError = `@${c.username}: ${(err as Error).message}`;
        }
      }
      this.stats.polls++;
      this.stats.lastPollAt = new Date().toISOString();
      this.prune();
    } finally {
      this.busy = false;
    }
  }

  private onPost(c: ShippedChannel, m: Api.Message): void {
    const parts = postParts(m);
    const t = m.date * 1000;
    const seen = new Set<string>();
    for (const a of addressesInPost(parts)) {
      if (!isPubkey(a.address)) continue;
      const mint = this.opts.resolve(a.address) ?? a.address;
      if (seen.has(mint)) continue;
      seen.add(mint);
      const list = this.byMint.get(mint) ?? [];
      if (list.some((x) => x.ch === c.username)) continue; // a channel's first post of a token is the call
      const copied = list.some((x) => c.copyPeers.includes(x.ch) && t - x.t <= COPY_WINDOW_MS && x.t <= t);
      const risk = callRisk({ preRun1h: null, text: parts.text, safetyGrade: this.opts.safetyOf?.(mint) ?? null, copiedFromNetwork: copied, channelTrust: c.trust?.score ?? null });
      list.push({ ch: c.username, postId: m.id, t, mint, text: parts.text.slice(0, 300), deleted: false, risk });
      this.byMint.set(mint, list);
      this.stats.calls++;
      this.opts.record?.({ ev: 'call', t: new Date(t).toISOString(), ch: c.username, postId: m.id, address: a.address, mint, risk: risk.score, views: m.views ?? null, text: parts.text.slice(0, 500) });
    }
  }

  /** Re-read recent calls; a post that is gone was deleted by the channel (a risk signal, shown with evidence). */
  private async checkDeleted(): Promise<void> {
    if (!this.client) return;
    const byCh = new Map<string, StoredCall[]>();
    for (const list of this.byMint.values()) for (const x of list) if (!x.deleted) (byCh.get(x.ch) ?? byCh.set(x.ch, []).get(x.ch)!).push(x);
    for (const [ch, calls] of byCh) {
      const c = this.channels.find((x) => x.username === ch);
      if (!c) continue;
      try {
        for (let i = 0; i < calls.length; i += 100) {
          const batch = calls.slice(i, i + 100);
          const got = await this.client.getMessages(this.peer(c), { ids: batch.map((x) => x.postId) });
          batch.forEach((x, j) => {
            const m = got[j];
            if (!m || m instanceof Api.MessageEmpty) {
              x.deleted = true;
              this.stats.deleted++;
              this.opts.record?.({ ev: 'deleted', t: new Date().toISOString(), ch, postId: x.postId, mint: x.mint, postedAt: new Date(x.t).toISOString() });
            }
          });
        }
      } catch (err) {
        this.stats.errors++;
        this.stats.lastError = `delete check @${ch}: ${(err as Error).message}`;
      }
    }
  }

  private prune(): void {
    const cutoff = Date.now() - KEEP_MS;
    for (const [mint, list] of this.byMint) {
      const keep = list.filter((x) => x.t >= cutoff);
      if (keep.length) this.byMint.set(mint, keep);
      else this.byMint.delete(mint);
    }
  }

  private display(ch: string): { name: string; url: (postId: number) => string | null } {
    const c = this.channels.find((x) => x.username === ch);
    if (this.opts.showNames) return { name: `@${ch}`, url: (id) => `https://t.me/${ch}/${id}` };
    return { name: `Channel ${c?.label ?? '?'}`, url: () => null };
  }

  /** Telegram activity for a token (null when no tracked channel called it in the last 48 h). */
  activityFor(mint: string): TelegramActivity | null {
    const list = this.byMint.get(mint);
    if (!list?.length) return null;
    const calls: TelegramCall[] = list.map((x) => {
      const d = this.display(x.ch);
      const trust = this.channels.find((c) => c.username === x.ch)?.trust?.score ?? null;
      return {
        channel: d.name,
        trust,
        risk: x.risk.score,
        signals: [...x.risk.signals, ...(x.deleted ? ['The channel deleted this post later'] : [])],
        info: x.risk.info,
        at: new Date(x.t).toISOString(),
        url: d.url(x.postId),
        deleted: x.deleted,
      };
    });
    return { hype: telegramHype(list.map((x) => ({ channel: x.ch, trust: this.channels.find((c) => c.username === x.ch)?.trust?.score ?? null }))), calls };
  }

  /** Trust cards for every rated channel. */
  cards(): ChannelTrustCard[] {
    return channelCards(this.channels, this.opts.showNames);
  }
}

/** Trust cards from the shipped file (also used when the listener is off). */
export function channelCards(channels: ShippedChannel[], showNames: boolean): ChannelTrustCard[] {
  return channels
    .filter((c) => c.trust)
    .map((c) => ({
      channel: showNames ? `@${c.username}` : `Channel ${c.label}`,
      url: showNames ? `https://t.me/${c.username}` : null,
      group: c.group,
      trust: c.trust!.score,
      lowConfidence: c.trust!.lowConfidence,
      parts: c.trust!.parts,
      signals: c.trust!.signals,
      hitRate: c.trust!.hitRate,
      version: c.trust!.version,
    }))
    .sort((a, b) => b.trust - a.trust);
}
