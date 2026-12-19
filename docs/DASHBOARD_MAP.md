# HypedCoin Scanner: dashboard map (Phase A, 19 Dec 2026)

Read from the code that is live (branch `live-honesty`, deployed as 7a50549e, plus 3d6ea39 TG labels, not deployed).
This branch, `dashboard-overhaul`, starts from 3d6ea39. Nothing in this document was changed by Phase A.

> **Second codebase to know about.** `main` (commit 89aa6f1, NOT deployed) already replaces the Pump.fun tab with a
> three-column board (`web/src/components/board/*`, `web/src/lib/boardFilters.ts`, `/api/board`, `/api/coin/:mint`):
> per-column min/max filters, saved presets, URL hash state, pause with a new-coin count, a detail drawer, and the
> live market-cap / bonding fixes for mayhem coins (`liveMcSol`, `liveProgress`). Much of Phase 2 and some of
> Phase 1 item 2 exist there. Recommendation in the Phase A report: build the overhaul on top of that work rather than
> rebuild it, after merging the live wording fixes into it.

## 1. Stack

| Part | What | Where |
|---|---|---|
| Server | Node 20, Express 4, TypeScript run by `tsx` (no build step for the server) | `server/index.ts`, `server/api.ts` |
| Frontend | React 18 + Vite 5 + Tailwind 3; no router, no state library (React state + localStorage + small contexts) | `web/src` |
| Shared types | One file used by both sides | `shared/types.ts` |
| Tests | `node:test` via tsx, 72 tests | `tests/*.test.ts` |
| Storage | JSON file DB (`server/db/jsonDb.ts`), research store = append-only NDJSON day files | `data/`, `data/research` |
| Host | Railway, one Docker container, one Node process | `Dockerfile`, `railway.json` |

**How the frontend gets data**

- **SSE** `GET /api/stream?mode=<mode>` sends a `snapshot` event (`FeedSnapshot`: `{ mode, stats, tokens, launches, locked, launchSourceError }`) after every worker update. Hook: `web/src/hooks/useLiveFeed.ts`.
- **Polling fallback** `GET /api/feed?mode=<mode>` (same shape) with back-off 5 s → 60 s when SSE drops.
- **On demand:** `GET /api/signals?min=&limit=` (strongest signals), `GET /api/telegram/channels` (trust cards),
  `GET /api/launches/:id`, `GET /api/tokens/:id`, `GET /api/plan`, `GET/POST /api/settings/interval`,
  `POST /api/scan`, auth (`/api/auth/*`), watchlist, alerts, gas, Stripe webhook.
- Launch objects are enriched per request in `api.ts:109` with `signal` (recorder `signalFor`) and `telegram`
  (listener `activityFor`).

## 2. File and component map

| UI element | File |
|---|---|
| Header, stat tiles, gas chips, "SOL quiet", source/safety/live chips, upgrade, login | `web/src/components/Header.tsx` (`launchTiles()` builds the tiles), `GasChip.tsx`, `WalletButton.tsx` |
| Tabs | `web/src/components/ModeTabs.tsx`; tab chosen in `App.tsx` (`hc-mode` in localStorage, first allowed mode otherwise) |
| "Telegram channel trust" / "How the scores work" links | `App.tsx` (small grey buttons) → `ChannelTrustPage`, `MethodologyPage` in `Signals.tsx` |
| "Strongest signals now" strip | `TopSignals` in `web/src/components/Signals.tsx` (fetches `/api/signals`) |
| Time-range slider | `web/src/components/TimeRangeSlider.tsx` (stops `AGE_STOPS`, `LAUNCH_STOPS`, `SALE_STOPS`); per-tab config `SLIDER` in `LaunchView.tsx`; Hype Feed in `App.tsx` |
| Filter chips, chain/safety dropdowns, count, search | Launch tabs: `LaunchView.tsx` (`VIEWS`, `Segmented`, `PillSelect`, `SearchPill` from `Controls.tsx`). Hype Feed: `FilterBar.tsx` |
| Auto-scan pill, countdown, "Scan now" | `web/src/components/ScanControls.tsx` (`FEED_CADENCE` = the non-interactive "Auto-scan: every 20 s" pill) |
| Coin card | Launch tabs: `LaunchCard.tsx`; Hype Feed: `TokenCard.tsx` |
| Coin details | Launch tabs: `LaunchModal.tsx` (+ `SignalPanel` etc. from `Signals.tsx`); Hype Feed: `SecurityModal.tsx` |
| Safety badge | `Badges.tsx` (`SafetyBadge`, `GRADE_STYLE`); labels also in `lib/format.ts` (`GRADE_META`) |
| Alerts | `AlertsModal.tsx` (watchlist alerts via Telegram bot / Discord, server `server/alerts`) |

## 3. Where each Pump.fun card field comes from

| Field | Computed in | Notes |
|---|---|---|
| Status (live / graduating / graduated) | `server/launch/pumpfun.ts` `upsert()`: `graduated(c)` or `progress >= PUMPFUN_GRADUATING_PCT` | |
| Subtitle "Trading on the bonding curve" | `LaunchCard.tsx:52` | **Bug source (Phase 1.1):** only checks `status === 'graduating'`; every other status, including `graduated`, gets "Trading on the bonding curve". |
| Market cap | `feedCoins()` in `server/research/pumpfunCohort.ts`: `usd_market_cap = (c.last?.mc ?? c.base.mc) × SOL/USD` | Uses the last snapshot's mc, not trade-level price. Mayhem coins and stale snapshots can be wrong (Phase 1.2; `main` has `liveMcSol` for this). |
| Bonding % | `feedCoins()` `progressPct = c.progress` (recorder) → `rawProgress()` in `pumpfun.ts` | |
| Signal badge | `api.ts:109` → `recorder.pumpfun.signalFor(mint)` = the `live` map, written in `updateLive()` at each **snapshot** (`pumpfunCohort.ts:654`) | Value persists after snapshots slow down or stop, so a lapsed tier still shows (Phase 1.3). `peak` and `at` are in the object but the card ignores `at`. |
| Safety score / grade | `scorePumpfun()` in `server/security/launchSafety.ts` | **The same function produces the tested `pf-safety-1` grade in the recorder** (`pumpfunCohort.ts:770`). It must not be edited; new flags go in a separate module. |
| "Its coins" | `PumpfunTracker.creators` (mints seen **this session**, `pumpfun.ts`) | Resets on every restart; the recorder's `creatorCoins` (from the create event) is the better source. |
| Creator history check (16/20 "Pass" when unseen) | `scorePumpfun()` creator factor with `coinsByCreator = coinsCreated ?? 1` | "Not seen" becomes 1 coin → Pass (Phase 1.4). Fix belongs in a display-layer flag, not in the tested function. |
| Telegram count "TG n" | `listener.activityFor(mint)` (calls + reposts in 48 h) | |
| Wallet facts (buyers, sellers, bots, snipers, creator sold) | `walletInfo()` in `pumpfunCohort.ts`, carried in `signal.wallets` | |

## 4. List cap, sort and refresh

- **Refresh:** `PumpfunTracker.poll()` runs every 20 s (`POLL_MS`) from the worker; pump.fun's list API is gone (404), so it falls back to `recorder.feedCoins()`: newest 50 + the 100 furthest along the curve + pinned (Telegram-called) coins. Each worker update pushes a new SSE snapshot, and the React grid re-renders the whole list.
- **Cap:** `MAX_TRACKED = 300` in `pumpfun.ts`, enforced only in `evict()`. `poll()` can insert 50 + 100 + pinned coins before `evict()` runs, so a snapshot taken in between shows more (the observed **482**), then drops back to 300. Pinned coins are also appended past the cap in `worker.ts:431`.
- **Sort:** none on the client for launch tabs. The order is the DB's insertion/update order; the time slider only dims coins outside the window and moves them to the end.
- **Time slider state** lives in `LaunchView` (`useState`), which is remounted with `key={mode}` on every tab switch, so it resets.

## 5. What a deploy restarts

Everything runs in **one Node process** (`server/index.ts main()`): the API, the worker, the pump.fun tab tracker,
the **research recorder** (`recorder.start()`, Study III rows, live pf-hype-1), the Solana trade feed and the
Telegram listener. **Any deploy, including a frontend-only change, restarts the recorder** and is a Study III incident.
Files that write research rows (do not change): `server/research/*` (recorder, store, pumpfunCohort, pumpTrades,
pfHypeV0/V1, xCohort), `server/security/launchSafety.ts` (tested grade), `server/telegram/trust.ts` (tg-trust-2
weights), the listener's `record` path in `server/index.ts`.

## 6. Data actually available per Pump.fun coin today

| Field | Source | Available for |
|---|---|---|
| mint, name, symbol, image, description, socials | recorder create event + metadata fetch | all followed coins |
| creator wallet, creator's launch count at creation (`creatorCoins`) | create event | all |
| created time, mayhem flag | create event | all |
| market cap (SOL / USD), bonding %, status curve/amm | recorder snapshots (60 s first hour, then 5 min) + SOL price | all, 24 h |
| peak market cap seen | recorder `c.peak` (not sent to the frontend today) | all |
| tx/min (first hour) | recorder | all |
| pf-hype-1 tier, conditions met, peak tier and time, pf-hype-0 score | recorder `live` map | all |
| buyers, sellers, SOL bought/sold, top-3 share, snipers, creator sold, bot buyers | Solana trade events | coins seen since the trade feed started |
| safety factors and grade | `scorePumpfun` (+ RugCheck facts for a few coins per cycle) | all; on-chain holders only for checked coins |
| DEX liquidity USD | recorder `liquidityUsd` for graduated coins | graduated coins |
| Telegram calls, trust, call risk, deleted posts, reposts | listener | coins called by the 19 channels |
| **Not available:** volume, price change %, holder count, full holder list, recent trades list, per-coin price history on the frontend | — | goes to `MISSING_DATA.md` in Phase 1 |

## 7. Bugs already traced to a cause during the mapping (fixed in Phase 1)

1. Graduated subtitle: `LaunchCard.tsx:52` (section 3).
2. 300 → 482 → 300: insert before evict (section 4).
3. Lapsed signal shown as current: `live` map never expires; card ignores `signal.at`.
4. Creator history "Pass" when unseen: `coinsCreated ?? 1`.
5. Slider resets on tab switch: `key={mode}` remount.
