# Plan: separate the website from the always-on recorder (host-neutral)

**Status:** plan only, no code. Nothing changes until after the Study III analysis (26 Dec 2026).

**Why:**
- A website deploy should never restart the research recorder.
- Railway is temporary: the trial ends around 8 January. The website may later move to Vercel or a similar host,
  and those can't run always-on processes.

## Today

One Node process (`server/index.ts main()`) on Railway runs everything:
- the API and static site;
- the scan worker (X, launch tabs);
- alerts, auth and Stripe;
- the research recorder (PumpPortal feed, Solana trade feed, snapshots, pf-hype-1, pf-safety-1);
- the Telegram listener.

Any deploy restarts all of it (`DASHBOARD_MAP.md` section 5).

## Target: two parts

### A. Frontend and API (could deploy to Vercel or any static/serverless host)

- **Hosts:** the React site (static build) and the request/response API routes: plan, auth, watchlist, feed and board
  reads, Stripe webhook.
- **Must not hold long-lived state.** On serverless hosts each request may run on a fresh instance. So:
  - **Board, signals, Telegram and launch data:** read from the always-on service over HTTPS (below), with a short
    cache (2 s).
  - **User accounts, watchlists, alert settings and plans** (today a JSON file, `data/*.json`): move to a hosted
    database. A serverless instance can't keep a local file. Any managed Postgres or key-value store works;
    choose when the host is chosen.
  - **Live updates:** today the site streams Server-Sent Events from one process. Serverless functions have time
    limits, so either poll every few seconds (the board already polls every 3 s) or have the browser connect to
    the always-on service directly for streams.
- **Jobs that run on a timer** (the X scan worker, token-sales refresh, watchlist alerts) are not request/response.
  They move to part B, or to the host's scheduled jobs if it has them.

### B. Always-on service (any host: paid Railway, Render, Fly.io, or a VPS)

- **Runs:**
  - research recorder;
  - Solana trade feed;
  - Telegram listener (it writes research rows, so it lives here);
  - scan worker and alerts;
  - research export route.
- **Exposes** read-only HTTPS routes for part A, guarded by a shared secret header:
  - `/internal/board`
  - `/internal/signal/:mint`
  - `/internal/top-signals`
  - `/internal/telegram/:mint`
  - `/internal/channels`
  - `/internal/feed`
- **One codebase, a role switch:** `ROLE=all | recorder | web`. `all` stays the default for local development and
  tests. The frontend sees the same functions as today's `ApiExtras`, each backed by an HTTP client.
- **Write direction:** the recorder never depends on the frontend, and part A never writes to the research store.
- **When B is unreachable:** A shows "—" with "data service unreachable", never stale numbers as current.

**What the always-on service needs**

| Need | Figure | Notes |
|---|---|---|
| Memory | 768 MB heap limit today; measure each role under busy-hour load before choosing a plan (1 GB RAM minimum to start) | The pre-deploy memory test of the merged board gives the first number |
| Disk | Study III writes about 125 MB a day; the laptop copy of the research folder is 581 MB (31 files) | A persistent volume of at least 5 GB, with an alert at 80 % |
| Always-on process | Restarts on crash. Two websocket feeds (PumpPortal, Solana) reconnect on their own | Not "scale to zero": a sleeping instance loses data |
| Outbound network | PumpPortal and Solana websockets, Solana RPC, GeckoTerminal, RugCheck, t.me pages, Apify | No inbound ports except HTTPS |
| Secrets | Environment variables only (research export token, internal secret, API keys, channel list if moved out of code) | Never in git |
| Backups | Daily pull of finished day files to the laptop (`npm run research:pull`), plus a second copy offsite (cloud bucket or drive) | A file is deleted on the server only after a full download, as today (`RESEARCH_SERVED_KEEP_DAYS`) |
| Health watch | `scripts/server-watch.ts` (stale heartbeat, storage, unreachable), pointed at the new host | |

## Moving the research data safely

1. **Before the move:** run `npm run research:pull` until the local copy is complete. Then write a manifest of every
   research file (name, size in bytes, SHA-256) for both copies: on the server via the export route's file list
   plus a checksum route, and locally with `sha256sum`.
2. **Stop the old recorder cleanly** (graceful shutdown flushes buffers), then pull once more, so the last day file
   is final.
3. **Copy** the full research folder to the new service's volume: upload from the laptop copy, or copy directly
   between servers if both hosts allow it.
4. **Check that nothing is lost.**
   - The file count must match.
   - Every file's size and SHA-256 must match the manifest; any mismatch is copied again.
   - Spot-check by loading the last day file with `scripts/lib/study1Core.ts loadPumpfun`: same row count as the
     old copy.
5. **Start the new recorder.**
   - Confirm `recording to`, `trade feed connected` and a fresh heartbeat.
   - Log the gap (old stop to new start) in `docs/study-protocol.md` as a planned outage.
6. **Keep the old service read-only and paused** (not deleted) for 7 days, in case anything was missed.

## Before 8 January (so the recorder doesn't stop when the trial ends)

- [ ] **By 26 Dec:** finish the Study III analysis from a complete local pull, with checksums recorded.
- [ ] **By about 1 Jan:**
  - decide where the always-on service runs. The simplest option is to upgrade Railway to a paid plan, which keeps
    the volume and needs no data move;
  - check that plan's price, memory and volume size against the table above.
- [ ] **If moving host:** do the data move above at least 3 days before 8 Jan, so there's time to fix problems
  while the old service still runs.
- [ ] Point `server-watch.ts` and the research pull at the new address.
- [ ] Confirm what Railway does to the volume when the trial ends (deleted or kept). **Not verified yet:** check
  Railway's own docs or account page before relying on it.
- [ ] The frontend can stay on Railway until the Vercel move. The split itself is not urgent; keeping the recorder
  alive is.

## Steps for the split (after 26 Dec, separate from the host decision)

1. **Refactor behind `ROLE`** with no change in behaviour. Run the tests plus a parity test: the board from `ROLE=all`
   must equal the board from `web` reading a local `recorder`.
2. **Move user data** from the JSON file to the chosen database, with a migration script and a count check.
3. **Run both roles locally** side by side for about an hour; numbers must match the single-process build.
4. **Cut over.** Deploy part B (it keeps the volume) and point part A at it. This is the last change that restarts the
   recorder for a website reason. Log it in `docs/study-protocol.md`.
5. **Afterwards:** frontend deploys don't touch the recorder, and the study protocol records that.

## Not verified yet

- Vercel's function time limits, its scheduled-job limits, and whether Server-Sent Events work there. Check the
  current docs when choosing.
- Prices and volume limits for paid Railway, Render, Fly.io or a VPS.
- What happens to Railway volume data at the end of the trial.

## Risks

- **Safety code in both parts.** The dashboard safety grade and the recorder's tested grade use the same function
  (`scorePumpfun`). Both import it read-only, and it stays frozen.
- **An extra network hop on every board refresh.** The 2-second cache keeps the load the same as today.
- **Moving the user database** is the riskiest part for paying users. Do it with a count check and a rollback copy.
