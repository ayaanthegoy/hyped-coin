# HypedCoin

**A pump.fun memecoin scanner, and a pre-registered study of whether early hype signals can find coins before they
pump.**

- **Thesis:** [`thesis/HypedCoin-thesis.pdf`](thesis/HypedCoin-thesis.pdf) (also `.md`)
- **Findings in plain words:** [`FINDINGS.md`](FINDINGS.md)
- **Research code and results:** [`research/`](research/), [`data/analysis/`](data/analysis/), [`docs/study-protocol.md`](docs/study-protocol.md)
- **Data sample to rerun things:** [`data-sample/`](data-sample/)

**Result in one line:** the scanner finds coins about 20 times more likely than average to double within 24 hours, but
no trading rule built on it made money on new days, so the trading-signal work has ended (see `FINDINGS.md`).

**Branches:** `master` is the deployed version. `terminal-theme`, `redesign`, `dashboard-overhaul`, `live-honesty` and
`partb-history` hold dashboard and UI work in progress.

**History:** rewritten before publishing so that it carries no personal email address and no Telegram channel names or
channel IDs (channels are TG1-TG19). Commit dates are unchanged; [`COMMIT-MAP.md`](COMMIT-MAP.md) maps the original commit
IDs quoted in the thesis to the new ones. The Nasdaq, QuantConnect and Pine Script work that used to live here now
has its own repositories (`nasdaq-ml-signal`, `tradingview-strategies`).

> Not financial advice. Memecoins are extremely risky; most new coins go to zero.

---

## HypedCoin Scanner & Dashboard

Real-time discovery of new Solana, Base and Ethereum tokens from X (Twitter) chatter. The scanner:

1. collects crypto posts through an **Apify X scraper actor**: hashtags, contract-address keyword queries and alpha-caller accounts
2. extracts **contract addresses** and **$tickers**, and deduplicates tokens by contract address
3. scores **hype**: tweet velocity, follower-weighted reach, sentiment, bot/spam ratio, and a "High Hype" noise filter
4. scores **safety** from 0 to 100: LP lock, mint authority, top-holder concentration and project account age, each with plain-English reasoning
5. streams everything to a **live dark-mode dashboard**

With no keys set, the app runs end to end on a built-in **simulator** (fictional tokens and accounts), so you can explore it straight away.

> ⚠️ Automated heuristics, not financial advice. A green score cannot rule out every scam.

---

## Quick start

Requirements: **Node.js 20+**.

```bash
git clone https://github.com/ayaanthegoy/hyped-coin.git
cd hyped-coin
npm install
cp .env.example .env        # optional: works without any keys (simulator mode)
npm run dev                 # backend worker + API (:8787) and dashboard (:5173)
```

Open **http://localhost:5173**.

| Command | What it does |
|---|---|
| `npm run dev` | Backend (scan worker + API) and Vite dashboard with hot reload |
| `npm run backend` | Backend only: scan loop + REST/SSE API on `PORT` (default 8787) |
| `npm run dev:web` | Dashboard only (proxies `/api` to the backend) |
| `npm run scan:once` | Runs one scan cycle, prints a table of the top tokens, then exits. Useful for testing keys |
| `npm run build && npm start` | Production: builds the dashboard to `dist/`; the backend serves it at http://localhost:8787 |
| `npm run typecheck` | TypeScript check for server and web |

> **WSL1 users:** recent Node builds (22+/24) can fail with `Exec format error` on the WSL1 kernel. Use Node 20: `nvm install 20 && nvm use 20`.

---

## Environment keys

All settings live in `.env` (see `.env.example` for the full list).

| Variable | Default | Purpose |
|---|---|---|
| `APIFY_TOKEN` | *(empty)* | Your Apify API token (console.apify.com → Settings → API & Integrations). Setting it switches ingestion from the simulator to live |
| `APIFY_ACTOR_ID` | `apidojo/tweet-scraper` | Scraper actor to run. Any actor that accepts `searchTerms` and returns tweets with an author object works |
| `APIFY_SCAN_INTERVAL` | `300` | Seconds between actor runs (min 60; legacy name `APIFY_POLL_INTERVAL_SECONDS` still works). **Each run costs credits** |
| `APIFY_MAX_ITEMS_PER_RUN` | `200` | Hard cap on tweets per run |
| `APIFY_MAX_CHARGE_USD_PER_RUN` | `0.10` | Spend cap per run (pay-per-result actors) |
| `APIFY_SEARCH_QUERIES` | built-in | `;`-separated keyword queries in X advanced-search syntax |
| `TRACK_HASHTAGS` | `solana,base,memecoins,eth` | Hashtags to scrape |
| `ALPHA_CALLERS` | *(empty)* | Influencer handles to track. Their mentions add weight and they are never classed as bots |
| `INGESTION_MODE` | `auto` | `auto` = Apify if the token is set, else simulator · `mock` · `live` |
| `SECURITY_MODE` | `auto` | `auto` = live on-chain checks when ingestion is live · `mock` · `live` |
| `GOPLUS_API_KEY` | *(empty)* | Optional; GoPlus works without a key at a lower rate |
| `X_BEARER_TOKEN` | *(empty)* | Optional; **only** used to look up a project account's age for the safety score, never for ingestion |
| `SCAN_INTERVAL_SECONDS` | `15` | How often hype metrics are recomputed (cheap; separate from Apify runs) |
| `HIGH_HYPE_MIN_VELOCITY` / `_MIN_UNIQUE_AUTHORS` / `_MAX_BOT_RATIO` | `1.5` / `5` / `0.4` | Thresholds for the High Hype filter |

### Apify on the free plan

The free plan includes about $5 of monthly credits. One actor run fetches **all** search terms at once, so the cost is roughly *(runs per day) × (items per run) × (actor price per item)*. With the defaults (one run every 5 minutes, at most 200 items), check your chosen actor's pricing page and adjust `APIFY_SCAN_INTERVAL` / `APIFY_MAX_ITEMS_PER_RUN` to fit. Some X scraper actors limit or block free-plan accounts. If Apify refuses a run (HTTP 402/403), the dashboard shows the error and the source pauses for 30 minutes. To test your key cheaply, set `APIFY_MAX_ITEMS_PER_RUN=20` and run `npm run scan:once`.

If you switch to a different actor, check its input schema. The input is built in `buildActorInput()` in `server/ingestion/sources/apifyXSource.ts`, and output parsing in `normalizeApifyItem()` already accepts the common field-name variants.

---

## Architecture

```
            ┌─────────────── server/ (Node + TypeScript) ────────────────┐
 Apify actor│  ingestion/                 analysis/          security/    │
 or simulator─► sources/* ─► patterns ─► sentiment ─► hypeEngine          │
            │   (XSource)    (CA regex)  (bot/spam)   (velocity, score)   │
            │        │                                   │                │
            │        ▼                                   ▼                │
            │  ingestionService ─► worker (scan cycle) ─► safetyScorer    │
            │                         │   ▲                 ▲             │
            │   enrichment/metadata ──┘   │      providers (GoPlus,       │
            │   (DexScreener: name/chain) │       RugCheck, X, mock)      │
            │                         db/jsonDb (data/db.json)            │
            │                             │                               │
            │                    api.ts: REST + SSE /api/stream           │
            └─────────────────────────────┼───────────────────────────────┘
                                          ▼
                             web/ (React + Vite + Tailwind)
```

```
shared/types.ts              Data models shared by server and dashboard
server/
  config.ts                  Env parsing and defaults
  index.ts                   Wiring and entry point (--once for a single cycle)
  worker.ts                  Scan-cycle pipeline (ingest → discover → hype → evict → safety → persist)
  api.ts                     Express REST + Server-Sent Events
  db/jsonDb.ts               Atomic JSON-file DB, tokens keyed by chain:address
  lib/http.ts                RateLimiter, fetchJson with exponential back-off, RateLimitedError
  ingestion/
    patterns.ts              Solana / EVM address regex, cashtags, hashtags, chain inference
    ingestionService.ts      Tweets → per-token mentions; source cooldowns
    sources/apifyXSource.ts  Apify actor (apify-client), non-blocking runs
    sources/mockXSource.ts   Simulator adapter
    xApiClient.ts            Optional X user lookup (project account age)
  analysis/
    sentiment.ts             Crypto lexicon sentiment, bot heuristics, coordinated-shill detector
    hypeEngine.ts            Velocity, reach, sentiment, Hype Score, High Hype filter
  enrichment/metadata.ts     DexScreener name/ticker/chain/liquidity/project handle
  security/
    safetyScorer.ts          Facts → 0–100 score + reasoning fragments
    providers/               live (GoPlus EVM, RugCheck Solana, X) and mock providers
  mock/universe.ts           Simulated tokens, accounts and tweets
web/src/                     Dashboard (App, components/, hooks/useLiveFeed.ts)
```

### Hype Score (0–100)

`45% velocity + 30% reach + 15% sentiment + 10% alpha-caller attention`, multiplied by `(1 − 0.6 × botRatio)`.

- **Velocity**: tweets per minute over the last 5 minutes, log-scaled. Trend compares it with the previous 5 minutes.
- **Reach**: the sum of follower counts of *distinct, non-bot* accounts over 30 minutes.
- **Bots/spam**: flagged by account age < 14 days, < 50 followers, auto-generated handles, cashtag stuffing, airdrop/giveaway/t.me phrasing, all-caps and emoji spam, and identical text posted by 3+ accounts.
- **High Hype** requires velocity ≥ 1.5/min, ≥ 5 unique accounts **and** bot ratio ≤ 40%. That way a bot-pumped token with huge velocity is still filtered out.

### Safety Score (0–100)

| Factor | Max | Full points | Zero points |
|---|---|---|---|
| Liquidity pool | 30 | ≥ 90% of LP burned or locked | LP unlocked |
| Mint authority | 25 | renounced (and freeze authority renounced on Solana) | mint active |
| Top-10 holders | 25 | ≤ 20% of supply | > 35% of supply |
| Project X account | 20 | ≥ 30 days old (+3 if verified) | none linked |

Anything that can't be verified gets partial points and is shown as **Unverified**, never as safe. Badges: **green ≥ 80**, **yellow 50–79**, **red < 50**. Every factor produces a reasoning fragment such as *"WARNING: Mint authority is not renounced. The developer can mint unlimited new supply and dump it on holders."*

### Rate limits and back-off

- `lib/http.ts` → `fetchJson` retries 429, 5xx and network errors with exponential back-off plus jitter, and honours `Retry-After` / `x-rate-limit-reset`. A per-host `RateLimiter` spaces out requests. Waits longer than 30 seconds raise `RateLimitedError` instead of blocking.
- `apify-client` retries its own API calls (up to 5 times, exponential). Actor runs happen in the background, so a slow scrape never stalls the dashboard. Errors put the source on cooldown: 5 minutes for 429, 30 minutes for credit/permission errors, 1 minute for other errors. The cooldown shows in the UI.
- Per-cycle budgets cap metadata lookups (10) and safety checks (8), hottest tokens first. Safety is re-checked every 10 minutes.

### API

| Endpoint | Description |
|---|---|
| `GET /api/feed?chain=&highHype=1&minSafety=80` | Stats and tokens, sorted by velocity |
| `GET /api/tokens/:id` | Token plus its 25 most recent mentions (`id` = `chain:address`) |
| `GET /api/stream` | Server-Sent Events. Sends a `snapshot` event every scan cycle |
| `GET /api/health` | Source and mode status |

---

## Plans (Free / Pro / Elite)

| | Free | Pro | Elite |
|---|---|---|---|
| Pump.fun radar | ✓ | ✓ | ✓ |
| Hype Feed, Upcoming Launches, Token Sales | locked | ✓ | ✓ |
| Safety Scores | locked (stripped by the server) | ✓ | ✓ |
| "Everything we know" token panel | — | ✓ | ✓ |
| Telegram / Discord alerts | — | — | ✓ |

- Visitors who aren't logged in, and new accounts, get `DEFAULT_PLAN` (keep it `free`).
- **Upgrade someone after they pay:** `npm run set-plan -- <wallet address> <free|pro|elite>`. The wallet must have logged in once. With the backend running, this uses `ADMIN_TOKEN` from `.env`. With it stopped, it edits the data file directly.
- The website's checkout sends the buyer's wallet to Stripe as `client_reference_id`, so each payment shows which wallet to upgrade.
- **Automatic unlocking (Stripe webhook):** set `STRIPE_WEBHOOK_SECRET` and add `plan = pro` or `plan = elite` metadata to each Payment Link. Then:
  - a paid checkout unlocks the wallet in `client_reference_id`
  - a canceled or unpaid subscription drops it back to Free; while Stripe is retrying a failed payment (`past_due`), the plan is kept
  - wallets that pay before ever logging in get the plan on their first login
  - for local testing, run `stripe listen --forward-to localhost:8787/api/stripe/webhook` (Stripe CLI)
- Upgrade buttons open `UPGRADE_URL` (the website's `checkout.html`) with `?plan=pro|elite`.

**Personal scan settings:** "My auto-scan" is saved per account. X is scanned as often as the fastest choice among the people watching an X tab right now. Visitors without a choice use the server default: the last interval picked before this change, otherwise `APIFY_SCAN_INTERVAL`. Each user can press "Scan now" once per `SCAN_NOW_COOLDOWN_SECONDS`.

**Per-user tabs:** each dashboard picks its own tab, and the worker scans every tab that someone has open, plus anything Elite users need for their alerts. When both Hype and Launches are open, one Apify run searches both query sets, so each run costs more. With nobody watching an X tab, X isn't scanned at all.

---

## Known limitations

- Sentiment is lexicon-based: fast and explainable, but not sarcasm-aware. `analyzeTweet()` is the place to swap in an ML or LLM classifier.
- Live security data relies on third-party APIs (GoPlus, RugCheck, DexScreener), and very new tokens may not be indexed yet. Those factors then show as Unverified.
- Without `X_BEARER_TOKEN`, the project account age can't be checked in live mode, so that factor is capped at partial points.
- The JSON-file DB suits a single process. For multiple workers, re-implement `JsonDb`'s small method set on SQLite/Prisma.
