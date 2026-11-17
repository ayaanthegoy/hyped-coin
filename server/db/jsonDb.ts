/**
 * Lightweight JSON-file database.
 *
 * Data lives in memory and is flushed to disk atomically (write temp file,
 * then rename) at the end of every scan cycle, so a crash never leaves a
 * half-written file. Tokens are keyed by `${chain}:${address}`, which is what
 * deduplicates tokens by contract address.
 *
 * The public methods are deliberately small, so this class can be swapped
 * for a Prisma/SQLite implementation without touching the worker.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AlertRule, Chain, Launch, Mention, ScanMode, StripeLink, Token, UserAccount } from '../../shared/types.js';

export interface AlertPrefs {
  rules: Record<AlertRule, boolean>;
  telegramChatId: string | null;
  discordWebhook: string | null;
}
import { createLogger } from '../lib/logger.js';

const log = createLogger('db');

interface DbShape {
  version: 1;
  tokens: Record<string, Token>;
  /** Mentions within the retention window, oldest first. */
  mentions: Mention[];
  /** Launch Radar records (added later; older files load without it). */
  launches?: Record<string, Launch>;
  /** Wallet accounts and login sessions (added later; older files load without them). */
  users?: Record<string, UserAccount>;
  sessions?: Record<string, { userId: string; expiresAt: string }>;
  /** Alert channels/rules per user, and alerts already sent (key → ISO time) so nothing is sent twice. */
  alertPrefs?: Record<string, AlertPrefs>;
  alertLog?: Record<string, string>;
  /** Plans paid for by wallets that haven't logged in yet (address, lower-cased → link); applied on first login. */
  pendingPlans?: Record<string, StripeLink>;
  /** Stripe events already handled (id → ISO time), so a retried webhook is applied once. */
  stripeEvents?: Record<string, string>;
  meta: {
    lastScanAt: string | null;
    scanMode?: ScanMode;
    /** Apify run interval chosen in the dashboard (seconds, 0 = paused); overrides .env. */
    apifyIntervalSec?: number;
  };
}

const emptyDb = (): DbShape => ({
  version: 1,
  tokens: {},
  mentions: [],
  launches: {},
  users: {},
  sessions: {},
  alertPrefs: {},
  alertLog: {},
  meta: { lastScanAt: null, scanMode: 'hype' },
});

/** Canonical token id. EVM addresses are case-insensitive; Solana's are not. */
export function makeTokenId(chain: Chain, address: string): string {
  return `${chain}:${chain === 'solana' ? address : address.toLowerCase()}`;
}

export class JsonDb {
  private data: DbShape;
  /** tweetId|tokenId pairs already stored, for O(1) de-duplication. */
  private seenMentionKeys = new Set<string>();

  constructor(private readonly filePath: string) {
    this.data = this.load();
    for (const m of this.data.mentions) this.seenMentionKeys.add(`${m.tweetId}|${m.tokenId}`);
  }

  private load(): DbShape {
    try {
      if (!fs.existsSync(this.filePath)) return emptyDb();
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as DbShape;
      if (parsed.version !== 1) throw new Error(`unsupported db version ${parsed.version}`);
      parsed.launches ??= {};
      parsed.users ??= {};
      parsed.sessions ??= {};
      parsed.alertPrefs ??= {};
      parsed.alertLog ??= {};
      log.info(`loaded ${Object.keys(parsed.tokens).length} tokens, ${parsed.mentions.length} mentions from ${this.filePath}`);
      return parsed;
    } catch (err) {
      log.warn(`could not read ${this.filePath} (${(err as Error).message}); starting with an empty database`);
      return emptyDb();
    }
  }

  /** Atomically persist the database to disk. */
  save(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.filePath);
  }

  // ── Tokens ────────────────────────────────────────────────

  getToken(id: string): Token | undefined {
    return this.data.tokens[id];
  }

  listTokens(): Token[] {
    return Object.values(this.data.tokens);
  }

  upsertToken(token: Token): void {
    this.data.tokens[token.id] = token;
  }

  deleteToken(id: string): void {
    delete this.data.tokens[id];
  }

  /** Find a tracked token by ticker; only returns a match when it is unambiguous. */
  findBySymbol(symbol: string): Token | undefined {
    const upper = symbol.toUpperCase();
    const matches = this.listTokens().filter((t) => t.symbol?.toUpperCase() === upper);
    return matches.length === 1 ? matches[0] : undefined;
  }

  // ── Mentions ──────────────────────────────────────────────

  /** Insert mentions, skipping any tweet/token pair we already stored. Returns inserted count. */
  addMentions(mentions: Mention[]): number {
    let inserted = 0;
    for (const m of mentions) {
      const key = `${m.tweetId}|${m.tokenId}`;
      if (this.seenMentionKeys.has(key)) continue;
      this.seenMentionKeys.add(key);
      this.data.mentions.push(m);
      inserted++;
    }
    if (inserted) this.data.mentions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return inserted;
  }

  mentionsSince(sinceMs: number): Mention[] {
    return this.data.mentions.filter((m) => Date.parse(m.createdAt) >= sinceMs);
  }

  mentionsForToken(tokenId: string, limit = 25): Mention[] {
    const out: Mention[] = [];
    for (let i = this.data.mentions.length - 1; i >= 0 && out.length < limit; i--) {
      if (this.data.mentions[i].tokenId === tokenId) out.push(this.data.mentions[i]);
    }
    return out;
  }

  /** Drop mentions older than the cutoff (and mentions of deleted tokens). */
  pruneMentions(cutoffMs: number): number {
    const before = this.data.mentions.length;
    this.data.mentions = this.data.mentions.filter(
      (m) => Date.parse(m.createdAt) >= cutoffMs && this.data.tokens[m.tokenId] !== undefined,
    );
    this.seenMentionKeys = new Set(this.data.mentions.map((m) => `${m.tweetId}|${m.tokenId}`));
    return before - this.data.mentions.length;
  }

  // ── Launches ──────────────────────────────────────────────

  getLaunch(id: string): Launch | undefined {
    return this.data.launches![id];
  }

  listLaunches(): Launch[] {
    return Object.values(this.data.launches!);
  }

  upsertLaunch(launch: Launch): void {
    this.data.launches![launch.id] = launch;
  }

  deleteLaunch(id: string): void {
    delete this.data.launches![id];
  }

  // ── Accounts & sessions ───────────────────────────────────

  // ── Billing (Stripe webhook) ─────────────────────────────

  getPendingPlan(address: string): StripeLink | undefined {
    return this.data.pendingPlans?.[address.toLowerCase()];
  }

  setPendingPlan(address: string, link: StripeLink | null): void {
    this.data.pendingPlans ??= {};
    if (link) this.data.pendingPlans[address.toLowerCase()] = link;
    else delete this.data.pendingPlans[address.toLowerCase()];
  }

  listPendingPlans(): [string, StripeLink][] {
    return Object.entries(this.data.pendingPlans ?? {});
  }

  /** False if this Stripe event was already handled. Keeps the last 30 days. */
  markStripeEvent(id: string): boolean {
    this.data.stripeEvents ??= {};
    if (this.data.stripeEvents[id]) return false;
    const cutoff = Date.now() - 30 * 86_400_000;
    for (const [k, at] of Object.entries(this.data.stripeEvents)) if (Date.parse(at) < cutoff) delete this.data.stripeEvents[k];
    this.data.stripeEvents[id] = new Date().toISOString();
    return true;
  }

  getUser(id: string): UserAccount | undefined {
    return this.data.users![id];
  }

  upsertUser(user: UserAccount): void {
    this.data.users![user.id] = user;
  }

  /** Sessions are keyed by a SHA-256 hash of the cookie token, so the file never holds usable tokens. */
  getSession(tokenHash: string): { userId: string; expiresAt: string } | undefined {
    return this.data.sessions![tokenHash];
  }

  putSession(tokenHash: string, session: { userId: string; expiresAt: string }): void {
    this.data.sessions![tokenHash] = session;
  }

  deleteSession(tokenHash: string): void {
    delete this.data.sessions![tokenHash];
  }

  pruneSessions(now = Date.now()): void {
    for (const [k, s] of Object.entries(this.data.sessions!)) if (Date.parse(s.expiresAt) < now) delete this.data.sessions![k];
  }

  // ── Alerts ────────────────────────────────────────────────

  listUsers(): UserAccount[] {
    return Object.values(this.data.users!);
  }

  getAlertPrefs(userId: string): AlertPrefs | undefined {
    return this.data.alertPrefs![userId];
  }

  setAlertPrefs(userId: string, prefs: AlertPrefs): void {
    this.data.alertPrefs![userId] = prefs;
  }

  /** Records `key` as sent; returns false if it was already sent. */
  markAlertSent(key: string): boolean {
    if (this.data.alertLog![key]) return false;
    this.data.alertLog![key] = new Date().toISOString();
    return true;
  }

  pruneAlertLog(maxAgeMs = 14 * 86_400_000): void {
    const cutoff = Date.now() - maxAgeMs;
    for (const [k, at] of Object.entries(this.data.alertLog!)) if (Date.parse(at) < cutoff) delete this.data.alertLog![k];
  }

  // ── Meta ──────────────────────────────────────────────────

  get scanMode(): ScanMode {
    return this.data.meta.scanMode ?? 'hype';
  }

  set scanMode(mode: ScanMode) {
    this.data.meta.scanMode = mode;
  }

  get apifyIntervalSec(): number | undefined {
    return this.data.meta.apifyIntervalSec;
  }

  set apifyIntervalSec(seconds: number | undefined) {
    this.data.meta.apifyIntervalSec = seconds;
  }

  get lastScanAt(): string | null {
    return this.data.meta.lastScanAt;
  }

  set lastScanAt(value: string | null) {
    this.data.meta.lastScanAt = value;
  }
}
