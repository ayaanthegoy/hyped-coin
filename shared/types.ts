/**
 * Shared data models used by both the backend worker/API and the dashboard.
 *
 * Keep this file dependency-free: it is imported by Node (server) and by the
 * browser bundle (web) alike.
 */

/** Blockchains the scanner understands. */
export type Chain = 'solana' | 'base' | 'ethereum';

export const CHAINS: readonly Chain[] = ['solana', 'base', 'ethereum'] as const;

// ─────────────────────────────────────────────────────────────
// Social / ingestion models
// ─────────────────────────────────────────────────────────────

/** Minimal profile of an X account, as far as the scanner cares. */
export interface XAuthor {
  id: string;
  handle: string;
  name: string;
  followers: number;
  verified: boolean;
  /** ISO timestamp of account creation (null when the source doesn't expose it). */
  createdAt: string | null;
}

/** A tweet as returned by any ingestion source, before analysis. */
export interface RawTweet {
  id: string;
  text: string;
  createdAt: string;
  author: XAuthor;
  /** Expanded links in the tweet (t.co resolved), when the source provides them. */
  urls?: string[];
  /** Engagement counts, when the source provides them. */
  metrics?: TweetMetrics;
}

export interface TweetMetrics {
  likes: number;
  reposts: number;
  replies: number;
  views: number | null;
}

export type SentimentLabel = 'bullish' | 'neutral' | 'bearish';

/**
 * One tweet mentioning one token, after sentiment and bot analysis.
 * A single tweet naming two contract addresses produces two mentions.
 */
export interface Mention {
  tweetId: string;
  tokenId: string;
  createdAt: string;
  text: string;
  authorHandle: string;
  authorFollowers: number;
  authorVerified: boolean;
  /** Sentiment in [-1, 1]; negative = bearish/FUD, positive = bullish. */
  sentiment: number;
  sentimentLabel: SentimentLabel;
  /** Heuristic probability in [0, 1] that the author/tweet is a bot or spam. */
  botScore: number;
  isBotLike: boolean;
  /** Author is on the configured alpha-caller / influencer list. */
  isAlphaCaller: boolean;
  /** Likes + reposts + replies on the post (0 when unknown). */
  engagement?: number;
  views?: number | null;
  /** Plain-words reasons the post looked bot-like (kept so scores can be explained). */
  botSignals?: string[];
}

// ─────────────────────────────────────────────────────────────
// Hype models
// ─────────────────────────────────────────────────────────────

export type Trend = 'rising' | 'falling' | 'flat';

/** Aggregated social metrics, recomputed every scan cycle. */
export interface HypeComponents {
  /** Formula version, e.g. "x-hype-1". */
  version: string;
  velocity: number;
  reach: number;
  sentiment: number;
  alpha: number;
  /** Multiplier applied for bot share (1 = no penalty). */
  botMultiplier: number;
}

export interface HypeMetrics {
  /** Tweets per minute over the short window (default 5 min). */
  velocity: number;
  /** Tweets per minute over the window before that, for trend detection. */
  prevVelocity: number;
  /** Percent change of velocity vs. the previous window. */
  velocityChangePct: number;
  trend: Trend;
  /** Distinct accounts mentioning the token in the reach window (30 min). */
  uniqueAuthors: number;
  /** Sum of follower counts of distinct, non-bot authors in the reach window. */
  weightedReach: number;
  /** Follower-weighted mean sentiment of non-bot mentions, in [-1, 1]. */
  sentiment: number;
  /** Share of mentions flagged as bot-like, in [0, 1]. */
  botRatio: number;
  alphaCallerMentions: number;
  /** Mentions currently held in the retention window. */
  totalMentions: number;
  /** Composite 0–100 hype score. */
  hypeScore: number;
  /** Normalised inputs (0–1) behind the score, kept so it can be explained and audited. */
  components?: HypeComponents;
  /** Passes every "High Hype" threshold (the noise filter). */
  isHighHype: boolean;
}

/** A point on the hype sparkline. */
export interface HypeSample {
  t: string;
  hypeScore: number;
  velocity: number;
}

/** An account driving the conversation around a token. */
export interface TopCaller {
  handle: string;
  followers: number;
  verified: boolean;
  isAlphaCaller: boolean;
  mentions: number;
}

// ─────────────────────────────────────────────────────────────
// Security models
// ─────────────────────────────────────────────────────────────

export type LpStatus = 'burned' | 'locked' | 'unlocked' | 'unknown';
export type MintAuthorityStatus = 'renounced' | 'active' | 'unknown';

/** Raw on-chain and off-chain facts collected by a security provider. */
export interface SafetyFacts {
  lp: { status: LpStatus; lockedPct: number | null };
  mintAuthority: MintAuthorityStatus;
  /** Solana only: an active freeze authority can freeze holder wallets. */
  freezeAuthority?: MintAuthorityStatus;
  /** Percentage (0–100) of supply held by the 10 largest non-LP wallets. */
  top10HolderPct: number | null;
  projectAccount: {
    handle: string | null;
    ageDays: number | null;
    verified: boolean;
    followers: number | null;
  };
  /** Contract tricks that stop or punish selling (absent when not checked). */
  traps?: ContractTraps;
  /** Public pages where each fact can be checked (RugCheck, GoPlus, X). */
  evidence?: { onChain?: SourceLink; projectAccount?: SourceLink };
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface ContractTraps {
  /** Buying works but selling is blocked. */
  honeypot: boolean | null;
  /** Holders can't sell their whole balance. */
  cannotSellAll: boolean | null;
  /** Percent, e.g. 12 = 12%. */
  buyTax: number | null;
  sellTax: number | null;
  /** Owner-controlled switches that are still usable (owner not renounced), in plain words. */
  ownerPowers: string[];
  /** Other serious issues reported by the scanner (plain words). */
  dangers: string[];
}

export type FactorStatus = 'pass' | 'warn' | 'fail' | 'unknown';

/** One scored line of the security breakdown. */
export interface SafetyFactor {
  key: 'liquidity' | 'mintAuthority' | 'holders' | 'socialAccount' | 'traps';
  label: string;
  status: FactorStatus;
  points: number;
  maxPoints: number;
  /** Human-readable explanation, e.g. "WARNING: Mint authority is not renounced…" */
  reasoning: string;
  /** Where the underlying fact can be checked. */
  source?: SourceLink;
}

/** Badge color: green = 80+, yellow = 50–79, red < 50. */
export type SafetyGrade = 'green' | 'yellow' | 'red';

export interface SafetyReport {
  score: number;
  grade: SafetyGrade;
  /** One-line verdict shown at the top of the breakdown. */
  headline: string;
  factors: SafetyFactor[];
  facts: SafetyFacts;
  /** How many factors could not be verified (lowers confidence). */
  unknownCount: number;
  source: 'live' | 'mock';
  checkedAt: string;
}

// ─────────────────────────────────────────────────────────────
// Token model (the core record, deduplicated by contract address)
// ─────────────────────────────────────────────────────────────

export interface Token {
  /** Stable id: `${chain}:${address}` (EVM addresses lower-cased). */
  id: string;
  chain: Chain;
  address: string;
  name: string | null;
  symbol: string | null;
  /** Project X handle, if discovered via metadata or mock data. */
  projectHandle: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  firstSeenAt: string;
  lastMentionAt: string;
  metadataCheckedAt: string | null;
  hype: HypeMetrics;
  hypeHistory: HypeSample[];
  topCallers: TopCaller[];
  safety: SafetyReport | null;
  /** Calls of this token by the tracked Telegram channels (Solana tokens). */
  telegram?: TelegramActivity | null;
  /** DexScreener market data (refreshed every few minutes for active tokens). */
  market?: MarketData | null;
  /** Social stats over the retention window (60 min). */
  social?: SocialData | null;
}

export interface MarketData {
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  /** Percent price change per window. */
  priceChange: { m5: number | null; h1: number | null; h6: number | null; h24: number | null };
  buys24h: number | null;
  sells24h: number | null;
  /** When the main trading pair was created. */
  pairCreatedAt: string | null;
  pairUrl: string | null;
  updatedAt: string;
}

export interface SocialData {
  /** Posts mentioning the token (60 min). */
  mentions: number;
  /** Likes + reposts + replies on those posts. */
  engagements: number;
  views: number;
  /** Distinct accounts posting (60 min). */
  creators: number;
  /** Share of non-bot posts that read bullish, 0–100. */
  bullishPct: number;
  bullishPosts: number;
  bearishPosts: number;
  /** This token's share of all tracked mentions, 0–100. */
  socialDominancePct: number;
  topNetwork: 'X';
}

// ─────────────────────────────────────────────────────────────
// API payloads
// ─────────────────────────────────────────────────────────────

export interface SourceStatus {
  name: string;
  mode: 'live' | 'mock';
  lastRunAt: string | null;
  lastError: string | null;
  /** Set while backing off from a rate limit. */
  cooldownUntil: string | null;
  tweetsLastRun: number;
}

export interface ScannerStats {
  trackedTokens: number;
  highHypeTokens: number;
  mentionsInWindow: number;
  tweetsPerMinute: number;
  lastScanAt: string | null;
  scanIntervalSec: number;
  sources: SourceStatus[];
  securityMode: 'live' | 'mock';
}

/** GET/POST /api/settings/interval */
export interface ScanIntervalSettings {
  /** Seconds between X scans right now: the fastest choice among everyone watching an X tab; 0 = paused. */
  intervalSeconds: number;
  /** This user's own choice (null = not signed in / never chosen → `defaultSeconds`). */
  mine: number | null;
  /** Server default for visitors without a choice. */
  defaultSeconds: number;
  /** When this user may press "Scan now" again (ISO), if on cooldown. */
  scanCooldownUntil: string | null;
  /** False in simulator mode, where no live X scans are made. */
  live: boolean;
  /** True while an X scan is in progress. */
  scanning: boolean;
  /** When the most recent X scan started (ISO), null if none yet. */
  lastScrapeAt: string | null;
}

export interface ScanNowResponse {
  status: 'started' | 'already-running' | 'done';
  live: boolean;
  /** What was scanned: a live X scan, the simulator, or a launch feed. */
  source: 'x' | 'simulator' | 'pumpfun' | 'icodrops';
}

export interface FeedSnapshot {
  generatedAt: string;
  stats: ScannerStats;
  tokens: Token[];
  /** What the server is scanning right now. */
  mode: ScanMode;
  /** Launches for the active launch mode (empty in hype mode). */
  launches: Launch[];
  /** Per-source problems in launch modes (e.g. a site that could not be read). */
  launchSourceError: string | null;
  /** Set when the viewer's plan doesn't include this mode: tokens and launches are then empty. */
  locked?: { requiredPlan: Plan } | null;
  /** True when the viewer's plan hides Safety Scores (they are stripped from tokens and launches). */
  safetyLocked?: boolean;
}

export interface TokenDetail {
  token: Token;
  recentMentions: Mention[];
  /** Highest-engagement, non-bot posts. */
  topPosts: Mention[];
}

// ─────────────────────────────────────────────────────────────
// Launch Radar: coins that are about to launch / just launched
// ─────────────────────────────────────────────────────────────

/**
 * What the server scans. Only one mode runs at a time:
 *   hype         coins already trading that are trending on X (live X scan)
 *   x-launches   memecoin launch announcements on X (live X scan)
 *   pumpfun      new pump.fun coins and coins close to graduating (free pump.fun feed)
 *   token-sales  presales / ICOs / IDOs / IEOs from ICO Drops (free)
 */
export type ScanMode = 'hype' | 'x-launches' | 'pumpfun' | 'token-sales';
export const SCAN_MODES: readonly ScanMode[] = ['hype', 'x-launches', 'pumpfun', 'token-sales'] as const;

export type LaunchKind = 'x-launch' | 'pumpfun' | 'token-sale';

export const MODE_KIND: Record<Exclude<ScanMode, 'hype'>, LaunchKind> = {
  'x-launches': 'x-launch',
  pumpfun: 'pumpfun',
  'token-sales': 'token-sale',
};
export const KIND_MODE: Record<LaunchKind, Exclude<ScanMode, 'hype'>> = {
  'x-launch': 'x-launches',
  pumpfun: 'pumpfun',
  'token-sale': 'token-sales',
};

/**
 *   upcoming    announced, not live yet
 *   live        trading (or the contract address has been posted)
 *   graduating  pump.fun bonding curve nearly complete: about to list on PumpSwap
 *   graduated   bonding curve complete, trading on PumpSwap/Raydium
 *   sale-open   token sale round is open now
 */
export type LaunchStatus = 'upcoming' | 'live' | 'graduating' | 'graduated' | 'sale-open';

export interface LaunchLink {
  label: string;
  url: string;
}

/** One scored line of a launch's safety / due-diligence breakdown. */
export interface LaunchFactor {
  key: string;
  label: string;
  status: FactorStatus;
  points: number;
  maxPoints: number;
  reasoning: string;
  /** Where the underlying fact can be checked. */
  source?: SourceLink;
}

export interface LaunchSafety {
  score: number;
  grade: SafetyGrade;
  headline: string;
  /** "Safety score" for coins, "Due-diligence score" for token sales. */
  title: string;
  factors: LaunchFactor[];
  unknownCount: number;
  /** True when on-chain checks (RugCheck / GoPlus) are included. */
  onChain: boolean;
  checkedAt: string;
}

export interface LaunchOwner {
  /** Plain-words summary, e.g. "Announced by @foo" or "Creator wallet 7xK…9a". */
  summary: string;
  handle: string | null;
  wallet: string | null;
  walletUrl: string | null;
  followers: number | null;
  verified: boolean;
  accountAgeDays: number | null;
  /** pump.fun: coins this wallet created that the scanner has seen this session. */
  coinsCreated: number | null;
}

export interface LaunchPost {
  id: string;
  url: string;
  text: string;
  authorHandle: string;
  authorFollowers: number;
  authorVerified: boolean;
  createdAt: string;
  isBotLike: boolean;
}

export interface TokenSaleInfo {
  /** ICO / IDO / IEO / Presale / Private Sale / TGE … as listed. */
  round: string;
  price: string | null;
  goal: string | null;
  raised: string | null;
  valuation: string | null;
  /** Unlock / vesting terms. */
  vesting: string | null;
  categories: string[];
  /** Listing's own date text, e.g. "10h left" or "from Nov 14, 2025". */
  dateText: string | null;
}

export interface Launch {
  /** `${kind}:${key}` */
  id: string;
  kind: LaunchKind;
  name: string | null;
  ticker: string | null;
  /** Chain name; may be outside the hype scanner's three chains (e.g. BNB Chain). */
  chain: string | null;
  imageUrl: string | null;
  description: string | null;
  status: LaunchStatus;
  /** When it launches / launched / the sale starts (ISO), null if not announced. */
  launchAt: string | null;
  /** When the sale ends (token sales). */
  endsAt: string | null;
  /** How the time was found, e.g. "in 10 mins" or "18:00 UTC". */
  launchTimeText: string | null;
  /** exact = a clock time or countdown was given; approx = "tonight", "tomorrow"… */
  launchTimeConfidence: 'exact' | 'approx' | null;
  /** pump.fun, PumpSwap, Raydium, Uniswap, a launchpad / exchange… */
  platform: string | null;
  whereToBuy: LaunchLink[];
  links: LaunchLink[];
  owner: LaunchOwner;
  /** Investors / backers (token sales). */
  backers: string[];
  /** Contract address, once known. */
  ca: string | null;
  /** pump.fun bonding curve progress, 0–100. */
  bondingCurvePct: number | null;
  marketCapUsd: number | null;
  sale: TokenSaleInfo | null;
  /** Social activity around the launch (X launches). */
  hype: { posts: number; uniqueAccounts: number; botRatio: number; reach: number } | null;
  topCallers: TopCaller[];
  posts: LaunchPost[];
  safety: LaunchSafety | null;
  /** Where the scanner found it. */
  sources: LaunchLink[];
  firstSeenAt: string;
  updatedAt: string;
  /** pump.fun hype signal from the research recorder (pump.fun launches only; absent when not tracked). */
  signal?: PumpSignal | null;
  /** Calls of this token by the tracked Telegram channels. */
  telegram?: TelegramActivity | null;
}

// ─────────────────────────────────────────────────────────────
// Research-backed signals (Phase 6)
// ─────────────────────────────────────────────────────────────

/** Who is buying a pump.fun coin, from on-chain trade events. */
export interface WalletInfo {
  buyers: number;
  sellers: number;
  boughtSol: number;
  soldSol: number;
  /** Share of SOL bought that came from the 3 biggest buyers (0-1). */
  top3Share: number;
  /** Buys in the first moments of trading by wallets other than the creator. */
  snipers: number;
  sniperSol: number;
  /** SOL the creator wallet has sold. */
  creatorSoldSol: number;
  /** Buyers that bought 20+ different coins in the last hour. */
  botBuyers: number;
  /** True when the recorder restarted after the coin launched, so early trades are missing. */
  partial: boolean;
}

export interface PumpSignal {
  /** pf-hype-1 tier: 95, 90, 80, 60, or 0. */
  score: number;
  version: string;
  /** The conditions of the tier shown (the one reached, or the next one up), each met or not. */
  why: { tier: number; conditions: { text: string; met: boolean }[] };
  /** Highest tier this coin has reached so far, and when. */
  peak: { score: number; at: string } | null;
  /** The older pf-hype-0 score, for comparison. */
  oldScore: number;
  wallets: WalletInfo | null;
  marketCapSol: number;
  bondingPct: number;
  ageMin: number;
  at: string;
}

/** One coin on the Pump.fun board (GET /api/board). Unknown values are null, never guessed. */
export interface BoardRow {
  mint: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  /** When the coin was created (ms). For coins found only via DexScreener: when its first pool was created. */
  createdAt: number | null;
  createdIsPool: boolean;
  stage: 'new' | 'stretch' | 'graduated';
  curvePct: number | null;
  mcUsd: number | null;
  /** Market-cap change over the last 5 minutes, in percent. */
  change5m: number | null;
  vol5mUsd: number | null;
  buys5m: number | null;
  sells5m: number | null;
  buyers: number | null;
  top3Share: number | null;
  sniperSol: number | null;
  creatorSoldSol: number | null;
  botShare: number | null;
  creatorCoins: number | null;
  mayhem: boolean;
  socials: { x: string | null; telegram: string | null; web: string | null };
  /** False when the coin's links were never looked up (inactive coins): "no socials" is then unknown, not known. */
  socialsKnown: boolean;
  signal: number | null;
  signalPeak: number | null;
  /** Safety grade only once checked on chain. */
  safety: { score: number; grade: 'green' | 'yellow' | 'red' } | null;
  telegram: BoardTelegram | null;
  /** Data source for this row. */
  source: 'recorder' | 'dexscreener';
  /** 'inconsistent': market cap and curve progress can't both be right, so neither is shown (Phase 1.2). */
  mcIssue?: 'inconsistent' | null;
  /** When the current signal was last evaluated, and when its highest tier was reached (Phase 1.3). */
  signalAt?: string | null;
  signalPeakAt?: string | null;
  /** Highest market cap the dashboard has seen (USD) and how far below it the coin is now (0-100). */
  peakMcUsd?: number | null;
  drawdownPct?: number | null;
  /** Down 80%+ from its observed peak: shown as "Collapsed" whatever the scores say (display only). */
  collapsed?: boolean;
  /** Untested warnings (Phase 1.4): beside the tested safety score, never part of it. */
  warnings?: UntestedWarning[];
  /** Creator wallet (for relaunch checks and the detail panel). */
  creator?: string | null;
}

export interface UntestedWarning {
  key: 'serial-creator' | 'relaunch' | 'impersonation' | 'sellers' | 'bots' | 'creator-unknown';
  text: string;
  /** Neutral = missing information, not a warning sign (e.g. creator history unknown). */
  neutral?: boolean;
}

export interface BoardTelegram {
  channels: number;
  posts: number;
  /** Highest trust among the calling channels. */
  bestTrust: number | null;
  first: { channel: string; url: string | null; at: string; mcUsd: number | null };
  calls: { channel: string; url: string | null; at: string; mcUsd: number | null; trust: number | null; risk: number }[];
}

export interface BoardResponse {
  rows: BoardRow[];
  solUsd: number | null;
  /** When solUsd was fetched (ISO). Not sent yet: added in the post-26 Dec deploy (LIVE_DATA_PLAN B7). */
  solUsdAt?: string | null;
  generatedAt: string;
  /** Live on-chain trade feed (volume, buyers, wallets): true connected, false reconnecting, null not running. */
  tradeFeed: boolean | null;
  /** Coins the recorder follows right now (last 24 h), and how many of the newest the board includes (Phase 1.9). */
  tracked?: number;
  newestCap?: number;
}

/** One coin in the "strongest signals now" list. */
export interface SignalRow {
  mint: string;
  name: string | null;
  symbol: string | null;
  signal: PumpSignal;
  telegram: TelegramActivity | null;
  pumpUrl: string;
}

export interface TelegramCall {
  /** Channel shown to the user (a label, or the @name once names are enabled). */
  channel: string;
  /** Channel Trust Score (0-100, higher = cleaner record); null if not rated. */
  trust: number | null;
  /** Call Risk (0-100) and the risk signals observed at the call. */
  risk: number;
  signals: string[];
  info: string[];
  at: string;
  /** Link to the post (only when channel names are shown). */
  url: string | null;
  /** The channel later deleted the post. */
  deleted: boolean;
  /** Later posts of the same token by this channel (oldest first). */
  reposts: { at: string; url: string | null }[];
  /** Market cap (USD) when the call was seen, if known. */
  mcUsd: number | null;
}

export interface TelegramActivity {
  /** Telegram hype (0-100): distinct channels calling, weighted by trust. */
  hype: number;
  calls: TelegramCall[];
}

/** A channel's trust card (GET /api/telegram/channels). */
export interface ChannelTrustCard {
  channel: string;
  url: string | null;
  group: 'curated' | 'feed';
  trust: number;
  lowConfidence: boolean;
  parts: { name: string; weight: number; value: number; detail: string }[];
  signals: string[];
  hitRate: { k: number; n: number; note: string };
  version: string;
}

/** GET/POST /api/settings/mode */
export interface ScanModeSettings {
  mode: ScanMode;
  /** True when this mode runs live X scans (which cost scan credits). */
  usesXScan: boolean;
  /** False when live X scanning isn't configured: X modes use the simulator. */
  xLive: boolean;
}

// ─────────────────────────────────────────────────────────────
// Accounts (wallet login)
// ─────────────────────────────────────────────────────────────

/** evm = Ethereum-style wallets (MetaMask, Coinbase, Rabby…); solana = Phantom, Solflare, Backpack… */
export type WalletChain = 'evm' | 'solana';

export interface UserAccount {
  /** `${chain}:${address}` */
  id: string;
  chain: WalletChain;
  address: string;
  /** Wallet used at sign-up, e.g. "MetaMask". */
  walletName: string | null;
  createdAt: string;
  lastLoginAt: string;
  /** Starred launch / token ids. */
  watchlist?: string[];
  /** Subscription plan; missing = the server's default plan (normally Free). */
  plan?: Plan;
  /** Stripe subscription behind the plan (set by the webhook). */
  stripe?: StripeLink;
  /** This user's own X auto-scan choice in seconds (0 = off). Missing = the server default. */
  scanIntervalSec?: number;
}

export interface StripeLink {
  customerId: string | null;
  subscriptionId: string | null;
  /** Stripe subscription status, e.g. active, past_due, canceled. */
  status: string;
  /** The plan that was paid for (restored if a lapsed subscription becomes active again). */
  plan: Plan;
  updatedAt: string;
}

// ── Plans ──────────────────────────────────────────────────

export type Plan = 'free' | 'pro' | 'elite';
export const PLANS: readonly Plan[] = ['free', 'pro', 'elite'] as const;
export const PLAN_LABEL: Record<Plan, string> = { free: 'Free', pro: 'Pro', elite: 'Elite' };
/** Scan modes each plan can open. */
export const PLAN_MODES: Record<Plan, readonly ScanMode[]> = {
  free: ['pumpfun'],
  pro: SCAN_MODES,
  elite: SCAN_MODES,
};
/** Telegram / Discord alerts are Elite-only. */
export const PLAN_ALERTS: Record<Plan, boolean> = { free: false, pro: false, elite: true };
/** Safety Scores are hidden (locked) on Free. */
export const PLAN_SAFETY: Record<Plan, boolean> = { free: false, pro: true, elite: true };
/** Cheapest plan that unlocks a mode. */
export const modePlan = (mode: ScanMode): Plan => PLANS.find((p) => PLAN_MODES[p].includes(mode)) ?? 'pro';

/** GET /api/plan: what the current visitor (signed in or not) can use. */
export interface PlanInfo {
  plan: Plan;
  signedIn: boolean;
  modes: ScanMode[];
  alerts: boolean;
  /** False on Free: safety scores are removed from the feed and shown as locked. */
  safety: boolean;
  /** Checkout page that "Upgrade" buttons open (?plan=pro|elite is appended). */
  upgradeUrl: string;
}

/** POST /api/auth/nonce response: the exact text the wallet signs. */
export interface AuthChallenge {
  message: string;
  expiresAt: string;
}

/** POST /api/auth/verify and GET /api/auth/me */
export interface AuthSession {
  user: UserAccount;
  /** True right after the first sign-in (account just created). */
  isNew?: boolean;
}

/** GET /api/gas: network fee snapshot (null fields = that network could not be read). */
export interface GasInfo {
  /** Gas price in gwei. */
  ethGwei: number | null;
  baseGwei: number | null;
  /** Approximate cost of a token swap (~150k gas), in ETH. */
  ethSwapEth: number | null;
  baseSwapEth: number | null;
  /** Share of recent Solana blocks where a priority fee was needed to get in (0–1). */
  solBusyShare: number | null;
  /** Typical priority fee for a ~200k compute-unit swap when busy, in SOL. */
  solPrioritySol: number | null;
  updatedAt: string;
}

// ─────────────────────────────────────────────────────────────
// Alerts (for coins on the user's watchlist)
// ─────────────────────────────────────────────────────────────

/**
 *   caPosted     an announced launch posts its contract address
 *   launchSoon   a launch / sale starts within 15 minutes
 *   saleEnding   an open sale closes within 15 minutes
 *   graduating   a pump.fun coin passes 90% of its bonding curve, or graduates
 *   turnedRisky  the safety score drops into "High risk"
 */
export type AlertRule = 'caPosted' | 'launchSoon' | 'saleEnding' | 'graduating' | 'turnedRisky';
export const ALERT_RULES: readonly AlertRule[] = ['caPosted', 'launchSoon', 'saleEnding', 'graduating', 'turnedRisky'] as const;

/** GET/PUT /api/alerts */
export interface AlertSettings {
  /** False when the server has no Telegram bot configured. */
  telegramAvailable: boolean;
  telegramConnected: boolean;
  discordConnected: boolean;
  /** Masked webhook, e.g. "…/webhooks/1234…" */
  discordHint: string | null;
  rules: Record<AlertRule, boolean>;
}

export interface LaunchDetail {
  launch: Launch;
}
