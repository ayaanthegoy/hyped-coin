/**
 * Upcoming Launches (X): memecoin launch announcements.
 *
 * In this mode Apify searches X with LAUNCH_QUERIES instead of the hype
 * queries. Posts that announce a launch are grouped into one launch per
 * $TICKER (or contract address), the launch time is read from the text
 * (launchTime.ts), and links are sorted into socials / where to buy. Once a
 * contract address is posted, the normal on-chain safety check is added.
 */
import type { Chain, Launch, LaunchPost, RawTweet, SafetyReport } from '../../shared/types.js';
import { analyzeTweet, DuplicateTracker } from '../analysis/sentiment.js';
import type { JsonDb } from '../db/jsonDb.js';
import { extractSignals } from '../ingestion/patterns.js';
import { createLogger } from '../lib/logger.js';
import { FAIR_LAUNCH_PLATFORMS, findRedFlags, scoreXLaunch } from '../security/launchSafety.js';
import type { SecurityProvider } from '../security/providers/SecurityProvider.js';
import { scoreSafety } from '../security/safetyScorer.js';
import { parseLaunchTime } from './launchTime.js';
import { buyLinksFor, PLATFORM_HOME, sortLinks } from './links.js';

const log = createLogger('x-launches');

/** X advanced-search queries for launch announcements. */
export const LAUNCH_QUERIES = [
  '"stealth launch" (token OR coin OR memecoin OR CA)',
  '"fair launch" (today OR tonight OR mins OR minutes OR UTC OR EST)',
  '"launching in" (mins OR minutes OR hour OR hours) (token OR coin OR memecoin OR pump.fun)',
  '"CA drops" OR "CA dropping"',
  '"going live" (pump.fun OR pumpfun OR "bonk.fun" OR letsbonk)',
  '"launch at" (UTC OR EST OR ET) (token OR coin OR memecoin)',
  '"presale live" (sol OR solana OR eth OR base)',
].map((q) => `${q} -filter:retweets`);

/** A post must use launch wording to count. */
const LAUNCH_WORDS =
  /\b(stealth launch|fair ?launch|launching|launch(?:es|ed)?\s+(?:in|at|today|tonight|tomorrow|soon|on)|going live|goes live|ca drops?|ca dropping|deploy(?:ing|s)?\b|presale|t\s?-\s?\d+|live (?:in|at) )/i;
const PRESALE_WORDS = /\b(presale|pre-sale|private sale|whitelist|wl spots?)\b/i;
const IGNORED_TICKERS = new Set(['BTC', 'ETH', 'SOL', 'USDT', 'USDC', 'USD', 'BNB', 'XRP', 'SPX', 'DXY', 'PUMP', 'BONK']);

const SAFETY_RECHECK_MS = 10 * 60_000;
const MAX_POSTS = 30;

interface Meta {
  /** author handle → createdAt (account) for age checks */
  authorCreated: Map<string, string | null>;
  coordinated: boolean;
  presale: boolean;
  platform: string | null;
  mentions: Map<string, number>;
  urls: Set<string>;
}

function guessChain(text: string, ca: string | null): string | null {
  if (ca) return ca.startsWith('0x') ? (/#base\b|\bon base\b|base ?chain/i.test(text) ? 'base' : 'ethereum') : 'solana';
  if (/pump\.?fun|bonk\.?fun|\bsolana\b|\$sol\b|\bon sol\b|raydium|jupiter/i.test(text)) return 'solana';
  if (/#base\b|\bon base\b|base ?chain|clanker|zora/i.test(text)) return 'base';
  if (/four\.meme|\bbsc\b|\bbnb chain\b|pancakeswap/i.test(text)) return 'bnb';
  if (/\bethereum\b|\bon eth\b|uniswap|\berc-?20\b/i.test(text)) return 'ethereum';
  return null;
}

export class XLaunchTracker {
  private readonly duplicates = new DuplicateTracker();
  private readonly meta = new Map<string, Meta>();
  private readonly onChain = new Map<string, { report: SafetyReport | null; at: number }>();

  constructor(
    private readonly db: JsonDb,
    private readonly security: SecurityProvider | null,
  ) {}

  /** Group launch posts into launches. Returns how many new launches were found. */
  ingest(tweets: RawTweet[], now = Date.now()): number {
    const touched = new Set<string>();
    let created = 0;

    for (const tweet of tweets) {
      if (now - Date.parse(tweet.createdAt) > 24 * 3_600_000) continue;
      const text = tweet.text;
      if (!LAUNCH_WORDS.test(text)) continue;

      const signals = extractSignals(text);
      const urls = [...(tweet.urls ?? []), ...(text.match(/https?:\/\/\S+/g) ?? [])];
      const sorted = sortLinks(urls);
      const ca = signals.addresses[0]?.address ?? sorted.ca;
      const ticker = signals.cashtags.find((t) => !IGNORED_TICKERS.has(t)) ?? null;
      if (!ticker && !ca) continue; // can't tell which coin it is

      // Same coin = same contract address, else same ticker.
      const byCa = ca ? this.db.listLaunches().find((l) => l.kind === 'x-launch' && l.ca === ca) : undefined;
      const id = byCa?.id ?? `x-launch:${ticker ? `$${ticker}` : ca}`;
      let launch = this.db.getLaunch(id);
      if (!launch) {
        launch = this.blank(id, ticker, now);
        created++;
      }
      const meta = this.meta.get(id) ?? { authorCreated: new Map(), coordinated: false, presale: false, platform: null, mentions: new Map(), urls: new Set() };
      this.meta.set(id, meta);

      if (launch.posts.some((p) => p.id === tweet.id)) continue;
      const analysis = analyzeTweet(tweet, now);
      const copied = this.duplicates.record(text, tweet.author.id, Date.parse(tweet.createdAt));
      const post: LaunchPost = {
        id: tweet.id,
        url: `https://x.com/${tweet.author.handle}/status/${tweet.id}`,
        text,
        authorHandle: tweet.author.handle,
        authorFollowers: tweet.author.followers,
        authorVerified: tweet.author.verified,
        createdAt: tweet.createdAt,
        isBotLike: copied || analysis.isBotLike,
      };
      launch.posts = [post, ...launch.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_POSTS);
      meta.authorCreated.set(tweet.author.handle, tweet.author.createdAt);
      meta.coordinated ||= copied;
      meta.presale ||= PRESALE_WORDS.test(text);
      meta.platform ??= FAIR_LAUNCH_PLATFORMS.find(([re]) => re.test(`${text} ${urls.join(' ')}`))?.[1] ?? null;
      for (const m of text.matchAll(/@([A-Za-z0-9_]{1,15})/g)) if (m[1].toLowerCase() !== tweet.author.handle.toLowerCase()) meta.mentions.set(m[1], (meta.mentions.get(m[1]) ?? 0) + 1);
      for (const u of urls) meta.urls.add(u);

      if (ca && !launch.ca) launch.ca = ca;
      launch.chain ??= guessChain(text, launch.ca);
      if (!launch.ticker && ticker) launch.ticker = ticker;

      // Launch time: an exact time beats an approximate one; newer posts update it.
      const t = parseLaunchTime(text, Date.parse(tweet.createdAt));
      if (t && (t.confidence === 'exact' || launch.launchTimeConfidence !== 'exact')) {
        launch.launchAt = new Date(t.at).toISOString();
        launch.launchTimeText = t.text;
        launch.launchTimeConfidence = t.confidence;
      }
      launch.updatedAt = new Date(now).toISOString();
      this.db.upsertLaunch(launch);
      touched.add(id);
    }

    for (const id of touched) this.refresh(this.db.getLaunch(id)!, now);
    this.duplicates.prune(now);
    if (created) log.info(`${created} new launch announcement${created > 1 ? 's' : ''}`);
    return created;
  }

  private blank(id: string, ticker: string | null, now: number): Launch {
    const iso = new Date(now).toISOString();
    return {
      id,
      kind: 'x-launch',
      name: ticker,
      ticker,
      chain: null,
      imageUrl: null,
      description: null,
      status: 'upcoming',
      launchAt: null,
      endsAt: null,
      launchTimeText: null,
      launchTimeConfidence: null,
      platform: null,
      whereToBuy: [],
      links: [],
      owner: { summary: 'Unknown', handle: null, wallet: null, walletUrl: null, followers: null, verified: false, accountAgeDays: null, coinsCreated: null },
      backers: [],
      ca: null,
      bondingCurvePct: null,
      marketCapUsd: null,
      sale: null,
      hype: null,
      topCallers: [],
      posts: [],
      safety: null,
      sources: [],
      firstSeenAt: iso,
      updatedAt: iso,
    };
  }

  /** Recompute everything derived from the posts. */
  private refresh(l: Launch, now: number): void {
    const meta = this.meta.get(l.id);
    if (!meta) return;
    const sorted = sortLinks(meta.urls);
    if (sorted.ca && !l.ca) l.ca = sorted.ca;

    // Project account: an x.com profile link, or an @handle several posts tag.
    const tagged = [...meta.mentions.entries()].sort((a, b) => b[1] - a[1]).find(([, n]) => n >= 2)?.[0] ?? null;
    const projectHandle = sorted.xHandle ?? tagged;

    // Announcer: the project account if it posted itself, else the earliest poster.
    const oldest = [...l.posts].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const announcerPost = oldest.find((p) => projectHandle && p.authorHandle.toLowerCase() === projectHandle.toLowerCase()) ?? oldest[0];
    const created = announcerPost ? meta.authorCreated.get(announcerPost.authorHandle) ?? null : null;
    const ageDays = created ? Math.floor((now - Date.parse(created)) / 86_400_000) : null;
    l.owner = announcerPost
      ? {
          summary: `Announced by @${announcerPost.authorHandle}${projectHandle && projectHandle.toLowerCase() !== announcerPost.authorHandle.toLowerCase() ? ` · project account @${projectHandle}` : ''}`,
          handle: projectHandle ?? announcerPost.authorHandle,
          wallet: null,
          walletUrl: null,
          followers: announcerPost.authorFollowers,
          verified: announcerPost.authorVerified,
          accountAgeDays: ageDays,
          coinsCreated: null,
        }
      : l.owner;

    l.platform = meta.platform ?? (sorted.whereToBuy[0]?.label ?? null);
    l.links = [...sorted.links, ...(projectHandle && !sorted.xHandle ? [{ label: `X @${projectHandle}`, url: `https://x.com/${projectHandle}` }] : [])];
    l.whereToBuy = l.ca
      ? [...sorted.whereToBuy.filter((b) => !/dexscreener|jupiter|uniswap|pump\.fun/i.test(b.label)), ...buyLinksFor(l.chain, l.ca, l.platform)]
      : sorted.whereToBuy.length
        ? sorted.whereToBuy
        : l.platform && PLATFORM_HOME[l.platform]
          ? [{ label: `${l.platform} (contract address not posted yet)`, url: PLATFORM_HOME[l.platform] }]
          : [];
    l.sources = l.posts.slice(0, 3).map((p) => ({ label: `@${p.authorHandle} on X`, url: p.url }));

    const authors = new Map(l.posts.map((p) => [p.authorHandle, p]));
    const bots = l.posts.filter((p) => p.isBotLike).length;
    l.hype = {
      posts: l.posts.length,
      uniqueAccounts: authors.size,
      botRatio: l.posts.length ? Math.round((bots / l.posts.length) * 100) / 100 : 0,
      reach: [...authors.values()].filter((p) => !p.isBotLike).reduce((s, p) => s + p.authorFollowers, 0),
    };
    l.topCallers = [...authors.values()]
      .filter((p) => !p.isBotLike)
      .sort((a, b) => b.authorFollowers - a.authorFollowers)
      .slice(0, 5)
      .map((p) => ({ handle: p.authorHandle, followers: p.authorFollowers, verified: p.authorVerified, isAlphaCaller: false, mentions: l.posts.filter((q) => q.authorHandle === p.authorHandle).length }));

    const launchAt = l.launchAt ? Date.parse(l.launchAt) : null;
    l.status = launchAt !== null && launchAt > now ? 'upcoming' : l.ca || (launchAt !== null && launchAt <= now) ? 'live' : 'upcoming';

    l.safety = scoreXLaunch(
      {
        announcer: announcerPost ? { handle: announcerPost.authorHandle, followers: announcerPost.authorFollowers, verified: announcerPost.authorVerified, ageDays } : null,
        posts: l.posts.length,
        uniqueAccounts: authors.size,
        botRatio: l.hype.botRatio,
        coordinated: meta.coordinated,
        redFlags: findRedFlags(l.posts.map((p) => p.text)),
        hasWebsite: l.links.some((x) => x.label === 'Website'),
        hasTelegram: l.links.some((x) => x.label === 'Telegram' || x.label === 'Discord'),
        hasProjectX: Boolean(projectHandle),
        platform: meta.platform,
        isPresale: meta.presale,
      },
      l.ca ? this.onChain.get(l.ca)?.report ?? null : null,
    );
  }

  /** Re-run the status and on-chain checks (time passes even without new posts). */
  async refreshAll(maxChecks = 4): Promise<number> {
    const now = Date.now();
    const mine = this.db.listLaunches().filter((l) => l.kind === 'x-launch');
    let checks = 0;
    if (this.security) {
      for (const l of mine) {
        if (checks >= maxChecks || !l.ca || !['solana', 'base', 'ethereum'].includes(l.chain ?? '')) continue;
        if (now - (this.onChain.get(l.ca)?.at ?? 0) < SAFETY_RECHECK_MS) continue;
        checks++;
        try {
          const facts = await this.security.getFacts({ id: l.id, chain: l.chain as Chain, address: l.ca, projectHandle: l.owner.handle });
          this.onChain.set(l.ca, { report: scoreSafety(facts, this.security.mode), at: now });
        } catch (err) {
          this.onChain.set(l.ca, { report: this.onChain.get(l.ca)?.report ?? null, at: now - SAFETY_RECHECK_MS / 2 });
          log.warn(`on-chain check for ${l.ticker ?? l.ca}: ${(err as Error).message}`);
        }
      }
    }
    for (const l of mine) this.refresh(l, now);
    return checks;
  }

  /** Drop launches with no new posts for 24 h, or that launched more than 12 h ago. */
  evict(): number {
    const now = Date.now();
    let n = 0;
    for (const l of this.db.listLaunches()) {
      if (l.kind !== 'x-launch') continue;
      const quiet = now - Date.parse(l.updatedAt) > 24 * 3_600_000;
      const past = l.launchAt && now - Date.parse(l.launchAt) > 12 * 3_600_000;
      if (quiet || past) {
        this.db.deleteLaunch(l.id);
        this.meta.delete(l.id);
        n++;
      }
    }
    return n;
  }
}
