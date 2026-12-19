/**
 * Live Telegram listener (read-only, no login). Every POLL_MS it reads the tracked channels' public web preview
 * (t.me/s/<channel>, see webPreview.ts), finds token calls, scores each call (trust.ts) and keeps 48 h of calls
 * per token for the dashboard. Every DELETE_CHECK_MS it re-checks recent calls to spot posts the channel deleted.
 *
 * It uses no Telegram account: only public pages anyone can open in a browser. Calls are also written to the
 * research store (telegram-*.ndjson) for later study.
 */
import fs from 'node:fs';
import { createLogger } from '../lib/logger.js';
import type { BoardTelegram, TelegramActivity, TelegramCall, ChannelTrustCard } from '../../shared/types.js';
import { addressesInPost, isPubkey } from './extract.js';
import { callRisk, telegramHype, type TrustResult } from './trust.js';
import { type PreviewPost, WebPreviewReader } from './webPreview.js';

const log = createLogger('telegram:listen');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const POLL_MS = 60_000;
/** Pause between page reads, to stay polite to t.me. */
const GAP_MS = 1_200;
/** Extra pages read back when a busy channel posted more than one page since the last poll. */
const MAX_BACK_PAGES = 3;
/** Deleted-post checks cover calls up to this old. */
const DELETE_CHECK_AGE_MS = 12 * 3_600_000;
const DELETE_CHECK_MS = 30 * 60_000;
const KEEP_MS = 48 * 3_600_000;
const COPY_WINDOW_MS = 10 * 60_000;
/** Posts older than this when first seen are history, not live calls. */
const MAX_POST_AGE_MS = 30 * 60_000;

export interface ShippedChannel {
  username: string;
  label: string;
  group: 'curated' | 'feed';
  trust: (TrustResult & { hitRate: { k: number; n: number; note: string } }) | null;
  copyPeers: string[];
}

/**
 * Public label for a channel when names are hidden: TG1-TG11 for call channels (C1-C11), TG12-TG19 for automated
 * feeds (F1-F8). Fixed order, so a channel keeps its label across restarts. The key to names is private.
 */
export function tgLabel(label: string): string {
  const m = /^([CF])(\d+)$/.exec(label);
  if (!m) return 'TG?';
  return `TG${m[1] === 'C' ? Number(m[2]) : 11 + Number(m[2])}`;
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
  /** Later posts of the same token by the same channel (the first post is the call; these are shown, not scored). */
  reposts: { postId: number; t: number }[];
  /** Market cap (USD) when the call was seen. */
  mcUsd: number | null;
}

export interface ListenerOptions {
  /** Show channel @names and post links (false = labels such as "TG4"). */
  showNames: boolean;
  /** Map a posted address to a token mint (e.g. a bonding curve to its mint). */
  resolve: (address: string) => string | null;
  /** Current market cap in USD, if known (stored with each call). */
  mcOf?: (mint: string) => number | null;
  /** Token safety grade, if the scanner knows it. */
  safetyOf?: (mint: string) => 'green' | 'yellow' | 'red' | null;
  /** Write a research row. */
  record?: (row: object) => void;
}

export class TelegramListener {
  private readonly reader = new WebPreviewReader();
  private running = false;
  private readonly channels: ShippedChannel[];
  private readonly lastId = new Map<string, number>();
  private readonly byMint = new Map<string, StoredCall[]>();
  private pollTimer: NodeJS.Timeout | null = null;
  private delTimer: NodeJS.Timeout | null = null;
  private busy = false;
  readonly stats = { connected: false, polls: 0, posts: 0, calls: 0, deleted: 0, errors: 0, lastError: null as string | null, lastPollAt: null as string | null };

  constructor(private readonly opts: ListenerOptions, channels = loadChannels()) {
    this.channels = channels;
  }

  async start(): Promise<void> {
    this.running = true;
    this.stats.connected = true;
    log.info(`reading ${this.channels.length} public channels from t.me (no login, read-only)`);
    void this.poll();
    this.pollTimer = setInterval(() => void this.poll(), POLL_MS);
    this.delTimer = setInterval(() => void this.checkDeleted(), DELETE_CHECK_MS);
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.delTimer) clearInterval(this.delTimer);
    this.stats.connected = false;
  }

  /**
   * A channel's first successful read only remembers its newest post id (no backfill), so old posts are never
   * treated as live calls, even when that first read fails and is retried later. A busy channel that posted more
   * than a page since the last read is paged back (up to MAX_BACK_PAGES).
   */
  private async poll(): Promise<void> {
    if (this.busy || !this.running) return;
    this.busy = true;
    try {
      for (const c of this.channels) {
        if (!this.running) break;
        try {
          const last = this.lastId.get(c.username);
          let posts = await this.reader.page(c.username);
          if (last === undefined) {
            this.lastId.set(c.username, posts.length ? posts[posts.length - 1].id : 0);
            await sleep(GAP_MS);
            continue;
          }
          for (let i = 0; i < MAX_BACK_PAGES && posts.length && posts[0].id > last + 1; i++) {
            await sleep(GAP_MS);
            const older = await this.reader.page(c.username, posts[0].id);
            if (!older.length) break;
            posts = [...older.filter((p) => p.id < posts[0].id), ...posts];
          }
          for (const m of posts) {
            if (m.id <= last) continue;
            this.lastId.set(c.username, Math.max(this.lastId.get(c.username) ?? 0, m.id));
            if (!(Date.now() - m.date <= MAX_POST_AGE_MS)) continue;
            this.stats.posts++;
            this.onPost(c, m);
          }
        } catch (err) {
          this.stats.errors++;
          this.stats.lastError = `${tgLabel(c.label)}: ${(err as Error).message}`;
        }
        await sleep(GAP_MS);
      }
      this.stats.polls++;
      this.stats.lastPollAt = new Date().toISOString();
      this.prune();
    } finally {
      this.busy = false;
    }
  }

  private onPost(c: ShippedChannel, m: PreviewPost): void {
    const parts = m.parts;
    const t = m.date;
    const seen = new Set<string>();
    for (const a of addressesInPost(parts)) {
      if (!isPubkey(a.address)) continue;
      const mint = this.opts.resolve(a.address) ?? a.address;
      if (seen.has(mint)) continue;
      seen.add(mint);
      const list = this.byMint.get(mint) ?? [];
      // A channel's first post of a token is the call; later posts of it are kept as reposts.
      const prior = list.find((x) => x.ch === c.username);
      if (prior) {
        if (m.id !== prior.postId && !prior.reposts.some((r) => r.postId === m.id)) {
          prior.reposts.push({ postId: m.id, t });
          this.opts.record?.({ ev: 'repost', t: new Date(t).toISOString(), ch: c.username, postId: m.id, mint, firstPostId: prior.postId, views: m.views });
        }
        continue;
      }
      const copied = list.some((x) => c.copyPeers.includes(x.ch) && t - x.t <= COPY_WINDOW_MS && x.t <= t);
      const risk = callRisk({ preRun1h: null, text: parts.text, safetyGrade: this.opts.safetyOf?.(mint) ?? null, copiedFromNetwork: copied, channelTrust: c.trust?.score ?? null });
      const mcUsd = this.opts.mcOf?.(mint) ?? null;
      list.push({ ch: c.username, postId: m.id, t, mint, text: parts.text.slice(0, 300), deleted: false, risk, reposts: [], mcUsd });
      this.byMint.set(mint, list);
      this.stats.calls++;
      // Research row format is frozen during Study III (until 26 Dec 2026): mcUsd stays in memory only, not in the row.
      this.opts.record?.({ ev: 'call', t: new Date(t).toISOString(), ch: c.username, postId: m.id, address: a.address, mint, risk: risk.score, sig: risk.signals, info: risk.info, views: m.views, text: parts.text.slice(0, 500) });
    }
  }

  /** Re-check recent calls; a post that is gone was deleted by the channel (a risk signal, shown with evidence). */
  private async checkDeleted(): Promise<void> {
    if (!this.running) return;
    const cutoff = Date.now() - DELETE_CHECK_AGE_MS;
    for (const list of [...this.byMint.values()]) {
      for (const x of list) {
        if (x.deleted || x.t < cutoff || !this.running) continue;
        try {
          if ((await this.reader.gone(x.ch, x.postId)) === true) {
            x.deleted = true;
            this.stats.deleted++;
            this.opts.record?.({ ev: 'deleted', t: new Date().toISOString(), ch: x.ch, postId: x.postId, mint: x.mint, postedAt: new Date(x.t).toISOString() });
          }
        } catch (err) {
          this.stats.errors++;
          this.stats.lastError = `delete check: ${(err as Error).message}`;
        }
        await sleep(GAP_MS);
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
    return { name: c ? tgLabel(c.label) : 'TG?', url: () => null };
  }

  /**
   * Rebuild the last 48 h of calls from the research log (telegram-*.ndjson rows written by this listener), so a
   * restart does not empty the dashboard. Rows are replayed oldest first; older rows without stored risk reasons are
   * re-scored from their text. Returns the number of calls restored.
   */
  restore(rows: { ev?: string; t?: string; ch?: string; postId?: number; mint?: string; text?: string; risk?: number; sig?: string[]; info?: string[]; mcUsd?: number | null }[]): number {
    const cutoff = Date.now() - KEEP_MS;
    let n = 0;
    const sorted = rows.filter((r) => r.t && r.ch && r.mint).sort((a, b) => Date.parse(a.t!) - Date.parse(b.t!));
    for (const r of sorted) {
      const t = Date.parse(r.t!);
      if (r.ev === 'repost') {
        const x = this.byMint.get(r.mint!)?.find((c) => c.ch === r.ch);
        if (x && typeof r.postId === 'number' && !x.reposts.some((p) => p.postId === r.postId)) x.reposts.push({ postId: r.postId, t });
        continue;
      }
      if (r.ev === 'deleted') {
        const x = this.byMint.get(r.mint!)?.find((c) => c.ch === r.ch && c.postId === r.postId);
        if (x) x.deleted = true;
        continue;
      }
      if (r.ev !== 'call' || t < cutoff || typeof r.postId !== 'number') continue;
      const c = this.channels.find((x) => x.username === r.ch);
      if (!c) continue;
      const list = this.byMint.get(r.mint!) ?? [];
      if (list.some((x) => x.ch === r.ch)) continue;
      const risk =
        r.sig && typeof r.risk === 'number'
          ? { score: r.risk, signals: r.sig, info: r.info ?? [] }
          : callRisk({ preRun1h: null, text: r.text ?? '', safetyGrade: null, copiedFromNetwork: false, channelTrust: c.trust?.score ?? null });
      list.push({ ch: r.ch!, postId: r.postId, t, mint: r.mint!, text: (r.text ?? '').slice(0, 300), deleted: false, risk: risk as StoredCall['risk'], reposts: [], mcUsd: r.mcUsd ?? null });
      this.byMint.set(r.mint!, list);
      n++;
    }
    return n;
  }

  /** Mints called by a tracked channel in the last 48 h. */
  calledMints(): string[] {
    return [...this.byMint.keys()];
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
        reposts: x.reposts.map((r) => ({ at: new Date(r.t).toISOString(), url: d.url(r.postId) })),
        mcUsd: x.mcUsd,
      };
    });
    return { hype: telegramHype(list.map((x) => ({ channel: x.ch, trust: this.channels.find((c) => c.username === x.ch)?.trust?.score ?? null }))), calls };
  }

  /** Compact Telegram summary for a board row (null if no tracked channel called it). */
  boardFor(mint: string): BoardTelegram | null {
    const list = this.byMint.get(mint);
    if (!list?.length) return null;
    const sorted = [...list].sort((a, b) => a.t - b.t);
    const calls = sorted.map((x) => {
      const d = this.display(x.ch);
      return {
        channel: d.name,
        url: d.url(x.postId),
        at: new Date(x.t).toISOString(),
        mcUsd: x.mcUsd,
        trust: this.channels.find((c) => c.username === x.ch)?.trust?.score ?? null,
        risk: x.risk.score,
      };
    });
    const trusts = calls.map((c) => c.trust).filter((t): t is number => t !== null);
    return {
      channels: calls.length,
      posts: sorted.reduce((n, x) => n + 1 + x.reposts.length, 0),
      bestTrust: trusts.length ? Math.max(...trusts) : null,
      first: calls[0],
      calls,
    };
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
      channel: showNames ? `@${c.username}` : tgLabel(c.label),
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
