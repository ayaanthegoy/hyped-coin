/**
 * Central configuration, read once from environment variables (.env).
 * Every setting has a sensible default so the app runs with zero setup.
 */
import 'dotenv/config';
import { type Plan, PLANS } from '../shared/types.js';

const planFromEnv = (v: string): Plan => (PLANS.includes(v as Plan) ? (v as Plan) : 'free');

const str = (key: string, fallback = ''): string => process.env[key]?.trim() || fallback;

const num = (key: string, fallback: number): number => {
  const parsed = Number(process.env[key]);
  return Number.isFinite(parsed) && process.env[key]?.trim() !== '' ? parsed : fallback;
};

const list = (key: string, fallback: string[]): string[] => {
  const raw = process.env[key];
  if (!raw || !raw.trim()) return fallback;
  return raw
    .split(',')
    .map((s) => s.trim().replace(/^[#@]/, ''))
    .filter(Boolean);
};

const apifyToken = str('APIFY_TOKEN');
const twitterApisKey = str('TWITTERAPIS_API_KEY');
const xBearerToken = str('X_BEARER_TOKEN');

/** Which paid service searches X: apify (default) or twitterapis. Switching is just this setting. */
export type XProvider = 'apify' | 'twitterapis';
const xProviderSetting = str('X_PROVIDER', 'apify').toLowerCase();
if (xProviderSetting !== 'apify' && xProviderSetting !== 'twitterapis') {
  throw new Error(`X_PROVIDER must be "apify" or "twitterapis" (got "${xProviderSetting}").`);
}
const xProvider: XProvider = xProviderSetting;
const xProviderKey = xProvider === 'twitterapis' ? twitterApisKey : apifyToken;

const ingestionModeSetting = str('INGESTION_MODE', 'auto');
const ingestionMode: 'live' | 'mock' =
  ingestionModeSetting === 'live' || (ingestionModeSetting === 'auto' && xProviderKey) ? 'live' : 'mock';

if (ingestionMode === 'live' && !xProviderKey) {
  throw new Error(
    `INGESTION_MODE=live requires ${xProvider === 'twitterapis' ? 'TWITTERAPIS_API_KEY' : 'APIFY_TOKEN'} to be set (X_PROVIDER=${xProvider}; see .env.example).`,
  );
}

const securityModeSetting = str('SECURITY_MODE', 'auto');
const securityMode: 'live' | 'mock' =
  securityModeSetting === 'live' || (securityModeSetting === 'auto' && ingestionMode === 'live') ? 'live' : 'mock';

/** Floor for the Apify run interval, to protect credits. */
export const MIN_APIFY_INTERVAL_SECONDS = 60;

export const config = {
  port: num('PORT', 8787),
  dataFile: str('DATA_FILE', 'data/db.json'),
  scanIntervalMs: Math.max(5, num('SCAN_INTERVAL_SECONDS', 15)) * 1000,

  ingestionMode,
  xProvider,
  twitterApis: {
    apiKey: twitterApisKey,
    /** Seconds between searches. Floored at 60s; one search a minute ≈ $1.15/day. */
    pollIntervalMs: Math.max(MIN_APIFY_INTERVAL_SECONDS, num('TWITTERAPIS_SCAN_INTERVAL', 60)) * 1000,
    /** Most pages per scan (each page is one paid call, ~20 tweets). */
    maxPages: Math.max(1, Math.round(num('TWITTERAPIS_MAX_PAGES', 3))),
    /** Extra pages stop once today's spend (UTC) reaches this. */
    dailyBudgetUsd: Math.max(0, num('TWITTERAPIS_DAILY_BUDGET_USD', 1.5)),
    /** Absolute daily stop: X scanning pauses until 00:00 UTC. */
    hardCapUsd: Math.max(0, num('TWITTERAPIS_DAILY_HARD_CAP_USD', 2)),
    costPerCallUsd: num('TWITTERAPIS_COST_PER_CALL_USD', 0.0008),
    usageFile: str('TWITTERAPIS_USAGE_FILE', 'data/twitterapis-usage.json'),
  },
  apify: {
    token: apifyToken,
    actorId: str('APIFY_ACTOR_ID', 'apidojo/tweet-scraper'),
    /**
     * Seconds between actor runs (each run costs credits). APIFY_SCAN_INTERVAL
     * wins; APIFY_POLL_INTERVAL_SECONDS is the legacy name. Floored at 60s.
     */
    pollIntervalMs: Math.max(MIN_APIFY_INTERVAL_SECONDS, num('APIFY_SCAN_INTERVAL', num('APIFY_POLL_INTERVAL_SECONDS', 300))) * 1000,
    maxItemsPerRun: num('APIFY_MAX_ITEMS_PER_RUN', 200),
    maxChargeUsdPerRun: num('APIFY_MAX_CHARGE_USD_PER_RUN', 0.1),
    /** X scans stop when the month's remaining Apify credit falls below this (USD). 0 = no guard. */
    reserveUsd: Math.max(0, num('APIFY_RESERVE_USD', 0.5)),
    /** Keyword queries (advanced-search syntax), separated by ";" since queries contain commas. */
    extraQueries: (process.env.APIFY_SEARCH_QUERIES ?? '').split(';').map((q) => q.trim()).filter(Boolean),
  },
  /** Optional: only used to look up project account age for the safety score. */
  xBearerToken,
  hashtags: list('TRACK_HASHTAGS', ['solana', 'base', 'memecoins', 'eth']),
  alphaCallers: list('ALPHA_CALLERS', []).map((h) => h.toLowerCase()),

  securityMode,
  goplusApiKey: str('GOPLUS_API_KEY'),

  hype: {
    /** Short window used for tweet velocity (minutes). */
    velocityWindowMin: 5,
    /** Window used for unique-author reach and sentiment (minutes). */
    reachWindowMin: 30,
    /** Mentions older than this are pruned from the database (minutes). */
    mentionRetentionMin: 60,
    /** Sparkline length (one sample per scan cycle). */
    historyLength: 40,
    highHypeMinVelocity: num('HIGH_HYPE_MIN_VELOCITY', 1.5),
    highHypeMinUniqueAuthors: num('HIGH_HYPE_MIN_UNIQUE_AUTHORS', 5),
    highHypeMaxBotRatio: num('HIGH_HYPE_MAX_BOT_RATIO', 0.4),
  },

  launch: {
    /** pump.fun coins at or above this bonding-curve % are "graduating" (about to list on PumpSwap). */
    pumpfunGraduatingPct: Math.min(99, Math.max(10, num('PUMPFUN_GRADUATING_PCT', 70))),
    /** Optional replacement for the built-in X launch-announcement queries, separated by ";". */
    xQueries: (process.env.LAUNCH_SEARCH_QUERIES ?? '').split(';').map((q) => q.trim()).filter(Boolean),
  },

  alerts: {
    /** Telegram bot token from @BotFather; alerts via Telegram are off without it. */
    telegramBotToken: str('TELEGRAM_BOT_TOKEN'),
    /** Public address of the dashboard, used for links inside alert messages. */
    publicUrl: str('PUBLIC_URL', 'http://localhost:5173'),
  },

  plans: {
    /** Plan for visitors who aren't signed in and accounts without one. Keep "free" in production. */
    defaultPlan: planFromEnv(str('DEFAULT_PLAN', 'free')),
    /** Secret for POST /api/admin/plan (used by `npm run set-plan`). Empty = admin endpoint disabled. */
    adminToken: str('ADMIN_TOKEN'),
    /** Checkout page that "Upgrade" buttons open (?plan=pro|elite is added). */
    upgradeUrl: str('UPGRADE_URL', 'http://localhost:8766/checkout.html'),
    /** Signing secret of the Stripe webhook endpoint (whsec_…). Empty = automatic unlocking off. */
    stripeWebhookSecret: str('STRIPE_WEBHOOK_SECRET'),
    /** Optional "plink_…=pro, plink_…=elite" when the Payment Links have no plan metadata. */
    stripePlanLinks: str('STRIPE_PLAN_LINKS'),
    /** Seconds between one user's "Scan now" presses (each starts a paid X scan). */
    scanNowCooldownSec: Math.max(0, num('SCAN_NOW_COOLDOWN_SECONDS', 120)),
  },

  telegramListener: {
    /** Read-only live listener for the tracked Telegram channels: on | off. */
    enabled: str('TELEGRAM_LISTENER', 'off') === 'on',
    apiId: num('TELEGRAM_API_ID', 0),
    apiHash: str('TELEGRAM_API_HASH'),
    /** A session made for the server (npm run telegram:login -- --server), so the laptop's session is never shared. */
    session: str('TELEGRAM_SESSION_SERVER') || str('TELEGRAM_SESSION'),
    /** Show channel @names and post links on the dashboard (false = labels such as "Channel C4"). */
    showNames: str('TELEGRAM_SHOW_NAMES', 'false') === 'true',
  },

  research: {
    /** Record evidence for the backtest (docs/study-protocol.md). */
    enabled: str('RESEARCH_ENABLED', 'true') !== 'false',
    dir: str('RESEARCH_DIR', 'data/research'),
    /** Solana JSON-RPC used to read pump.fun bonding curves (the free public endpoint works). */
    solanaRpcUrl: str('SOLANA_RPC_URL', 'https://api.mainnet-beta.solana.com'),
    /** Share of new pump.fun coins to follow (1 = all). */
    pumpfunSampleRate: Math.min(1, Math.max(0, num('RESEARCH_PUMPFUN_SAMPLE', 1))),
    pumpfunMaxTracked: num('RESEARCH_PUMPFUN_MAX_TRACKED', 20_000),
    /** Solana websocket for pump.fun trade events (buyer wallets). "off" disables wallet recording. */
    tradesWsUrl: str('RESEARCH_TRADES_WS', 'wss://api.mainnet-beta.solana.com'),
    /** Delete recorded day files older than this many days, but only once they were downloaded in full. 0 = never. */
    servedKeepDays: Math.max(0, num('RESEARCH_SERVED_KEEP_DAYS', 0)),
    /**
     * Seconds between X scans while recording (each scan costs Apify credit). Applies when the
     * dashboard setting is paused or slower. 0 = don't scan X for the study.
     */
    xIntervalSec: Math.max(0, num('RESEARCH_X_INTERVAL_SEC', 3600)),
  },

  tokens: {
    /** Drop tokens nobody has mentioned for this long (minutes). */
    idleTtlMin: 180,
    /** Hard cap on tracked tokens; lowest-hype tokens are evicted first. */
    maxTracked: 400,
  },

  security: {
    /** Re-run safety checks this often per token (ms). */
    recheckMs: 10 * 60 * 1000,
    /** Max security lookups per scan cycle, to respect third-party rate limits. */
    maxChecksPerCycle: 8,
    /** Max metadata (name/ticker) lookups per scan cycle. */
    maxMetadataLookupsPerCycle: 10,
  },
} as const;

export type AppConfig = typeof config;
