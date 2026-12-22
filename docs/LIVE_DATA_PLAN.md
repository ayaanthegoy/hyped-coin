# Live data plan (Part B): plan only

**Status:** plan, not built. Nothing here is built until after the Study III analysis (26 Dec 2026) and the user's
approval. Then it goes out in **one deploy**, logged as an incident because it restarts the recorder.
**Written:** 20 Dec 2026, after the Part A chart debugging below.

## What Part A showed (measured 20 Dec, local server, live pump.fun data)

| Measurement | Result |
|---|---|
| Board refresh in the browser | Every 3 s, regular (31 refreshes in 93 s, largest gap 3.0 s); about 730 KB per refresh |
| Market-cap points per tile (3 s polling) | 20 after 1 min, 100 after 5 min, for coins that stay on the board with a usable market cap |
| How often an on-curve price changes | Of 141 on-curve New coins, **18 moved at all** in 30 s. The 10 busiest: 2 changed about every 2 s (median gap 2.0–2.1 s; across all 10, 48 of 65 gaps between changes were under 3 s); the other 8 changed 0–6 times in 2 min |
| Distinct values per minute (1 s sampling, 10 busiest on-curve New coins) | STOMPY 12 / 21, LITTLEHE 11 / 7, ELVES 2 / 6, beer 3 / 0 (then flagged), HOPEIUM 2 / 1, Noco 1 / 2, CNN 1 / 1, WEAR, RIDEZ and lmd left the board |
| 10 highest-buyer New coins (1 s, 2 min) | 1 change each, all at the same instant: SOL/USD moving $59.36 → $59.41, **not a trade** |
| Graduated and other-launchpad coins (DexScreener) | About one change a minute (median gap 59–61 s) |
| Coins dropping off the board | 4 of the 24 newest New coins disappeared within 3–18 s (curve account read came back empty → `status = 'gone'`) |
| Mayhem coins | 57 of 66 "inconsistent" New coins are mayhem coins. Their market cap matched DexScreener for 23 of 24 checked; only the curve % is wrong. The board blanks their market cap anyway (`server/launch/boardEnrich.ts:16`) |
| Local server with one extra client polling the full board every 1 s | CPU about 20% → 20–30% of one core (periodic 60–78% spikes are recorder work, present without it too); RSS 690–800 MB either way (GC noise) |

**Conclusions.** 1-second candles are worth having only for the few coins trading every second or two. Polling
the whole 730 KB board every second per viewer is not acceptable in production, so per-second updates need a
visible-coins-only push from the server (B3 below). The frontend now builds candles from each coin's SOL market
cap, so SOL/USD moves no longer draw candles on coins nobody traded.

### Browser cost per refresh (20 Dec, with every board coin recorded)
- The board response is now about 811 KB. Parsing it takes about 23 ms at full speed (about 90 ms on a 4× slower
  device), the largest single cost of each refresh.
- The page's own work added this round (history for every coin, activity check, tile candles) is about 3.5 ms per
  refresh at full speed.
- Result: no refresh over 50 ms at normal speed over 60 s (and none in a 60-minute run); at 4× slowdown most refreshes
  take 51–115 ms, mostly parsing.
- **Fix (server, with B3):** a slimmer board for the page (only the fields it shows) or changes-only updates, so a
  slow device stays under 50 ms. Measured before and after like the memory budget.

## Build order (after 26 Dec)

### B1. Read-only price-history endpoint: back to each coin's launch (built first)
**Decided 20 Dec:** built first, and history goes back to each coin's launch, so scrolling back in the pop-up works
through the whole life of the coin.
- `GET /api/coin/:mint/history?from=&to=&interval=` returns `{ t, o, h, l, c, mcUsd? }[]` (OHLC in SOL market cap for
  curve coins, USD for graduated), at most 500 candles per call. The pop-up asks for older pages as you scroll left.
- **Source:** what the recorder already writes, read-only. **It must not change what the recorder writes.**
  - The day files `pumpfun-YYYY-MM-DD.ndjson`: snapshots from launch (dense in the first hour, 5-minute after),
    per coin, for its 24 h tracking window.
  - In memory: each coin's recent snapshots (`samples`, about 11 minutes today).
- **Index, not scans.** Scanning a 50–200 MB day file per request is too slow.
  - A per-coin index built as the recorder writes each snapshot: a compact ring of `(t: uint32 seconds since
    launch, mcSol: float32)`, 8 bytes per point. No new file.
  - Launch to 24 h: up to 60 one-minute points plus 276 five-minute points = 336 points ≈ 2.7 KB per coin.
  - On restart, rebuilt once from the last 24 h of day files, in a background pass with a time budget (no request
    waits on it; until done the endpoint answers "history loading" and the page keeps its own candles).
- **Resolution limit, said on the chart:** before the page opened, the finest history is the recorder's snapshot
  rate (1 minute early, 5 minutes later), so older candles are 1m/5m only. Finer candles start where per-second
  data starts (B3). The x-axis label says which.
- **Coins older than 24 h** (mostly graduated): DexScreener's own candle API is the only free source; out of scope
  until checked. Until then history stops at the recorder's 24 h window, with "History before this is not kept".
- **Retention:** 24 h per coin. Coins marked `gone` keep their history until 24 h.
- **Plan gating:** the same as the board.
- **Caching:** `Cache-Control: max-age=15`, so many viewers of one coin cost one build.
- **Frontend:** older candles from B1 are drawn to the left of the page's own candles; the "You opened the page here"
  marker stays at the join. Part A's in-browser recording is unchanged.

### B1a. History on join: the last 7 candles for every coin on arrival (with B1, before B3)
**Goal (decided 20 Dec):** when someone opens the board, every coin already shows at least its last 7 × 30-second
candles from before they arrived. No empty charts on arrival.

**Server: a recent-price ring per board coin (in memory only).**
- For each coin on the board, keep the last 5 minutes of prices: 7 × 30 s = 3.5 minutes, plus a margin.
- **Stored as changes, not samples:** one entry `(t: uint32 ms offset, mcSol: float32)` only when the price changes,
  so a quiet coin costs one entry, the same idea as the page's price runs. A refresh with no change only moves the
  coin's "last seen" time.
- **Source:**
  - curve coins: each trade's price from the trade stream (`PumpTradeFeed`, which already decodes the reserves);
  - graduated coins: each new DexScreener price (about once a minute).
- **No change to what the recorder writes:** the ring is filled where the board already reads these values.
- **Bounded:**
  - per coin: entries older than 5 minutes are dropped, and at most 600 entries (enough for the busiest coin
    measured, about 1 change every 2 s, with room to spare);
  - in total: only coins on the board (about 750), and a coin's ring is freed when it leaves the board.
- **Memory:** typical 750 coins × about 10 changes × 8 B ≈ **60 KB**. Worst case 750 × 600 × 8 B ≈ **3.6 MB**,
  plus about 100 B of object overhead per coin (≈ 75 KB). Added to the budget below.

**How it reaches the page: a separate one-time request, not the board.**
- `GET /api/recent` returns every board coin's ring in a compact columnar form:
  `{ t0, mints: [...], offsets: [...], t: [...], p: [...] }`, with times as seconds since `t0` and prices rounded to
  the recorder's 1e-4 SOL.
- The page loads it once, in parallel with the first board load, and seeds its price runs from it. After that the
  3 s board (and later B3) carries on as now.
- **Why not inside the board:** the board is already about 811 KB, downloaded and parsed every 3 s by every viewer.
  Adding 5 minutes of history to it would add roughly 100–200 KB to every refresh, to send data a viewer needs only
  once. A separate request costs that once per visit.
- **Why not one B1 history call per coin:** 750 requests on arrival. B1 stays the endpoint for one coin's full
  history (pop-up scroll-back); `/api/recent` is the cheap "last few minutes for everyone" batch.
- **Cost:** built at most once every 3 s and shared by all viewers (`Cache-Control: max-age=3`). Expected size about
  30–60 KB gzipped (most coins have one entry), measured before deploy. Plan-gated like the board.
- **On the page:** the seeded candles are drawn like any others. The "You opened the page here" marker moves to the
  join, and the earlier candles carry a quieter label: "from the server, before you opened the page".

**Older than 5 minutes:**
- Comes from B1: the recorder's snapshots at their coarser resolution (1-minute in the first hour, 5-minute after).
- Those candles are drawn at 1m/5m, never split into 30 s candles, and labelled "1-minute history" / "5-minute
  history" on the axis.

**Build order:** B1 history endpoint → B1a recent ring and `/api/recent` → B1b board build off the request path and gzip → B2 → B3 per-trade ticks.

### B1b. Board build off the request path, pre-serialised and compressed (decided 21 Dec; after B1/B1a)
**Why:** the board build is the largest event-loop pause on the server. It predates B1/B1a and was measured while
testing them (branch `partb-history`, 21 Dec, local server, live data).

**Before (measured):**

| | Measured |
| --- | --- |
| `board()` build (~800 rows) | up to **283 ms**, every 3 s while anyone views |
| `/api/board` send (836 KB of JSON, serialised per request) | up to **61 ms** per request |
| Worst event-loop pause, 5 clients loading at once | **329 ms** (baseline with one viewer: 115–207 ms) |
| Response size | **836 KB** raw per refresh per viewer; 112 KB if gzipped |

**Change (two parts, same deploy as B1/B1a):**
1. **Build on a timer, serialise once.** A 3 s timer builds the board and turns it into a JSON string once per build,
   both outside any request. `/api/board` then sends that cached string (and its gzip, below); requests do no work.
   - Builds only while someone has viewed in the last ~30 s, so an idle server doesn't build every 3 s.
   - The safety-grade plan rule needs two copies of the string (with and without grades), both made once per build.
   - Split the build into slices like `/api/recent` if a single build is still above ~50 ms after this.
2. **Compress.** Gzip each built string once (not per request), and send it with `Content-Encoding: gzip` when the
   client accepts it. Uses Node's built-in `zlib`, so no new dependency. Expected **836 KB → ~112 KB** per refresh.

**Measured after, before deploy:** the same 5-client test. Targets:
- worst event-loop pause under 100 ms;
- send time near 0 ms;
- `/api/board` under 120 KB on the wire;
- no change to the board's content (byte-for-byte equal after decompression to the old response for the same build).

**Off switch:** `BOARD_PREBUILD=off` falls back to the current per-request build.

### B2. Proper candles: 1s, 1m and 5m
- **1m / 5m candles:** built on the server from B1 history plus live trades, as OHLC with a volume field.
- **1s candles:** only from the live trade stream (B3), and only for coins in the subscription set.
- **No carried-forward candles.** A second with no trade draws nothing. The chart says "No trades in this period"
  rather than repeating the last price.
- **Graduated coins:** priced from DexScreener about once a minute. They stay 1m / 5m only, labelled "updates
  about every minute". No 1s bars from repeated values.
- **The frontend keeps its Part A candle code.** Only its input changes, from "samples this page saw" to
  "history plus live".

### B3. Per-second ticks: coins on screen, the open coin and watched coins
**Decided 20 Dec:** push each new trade price from the live trade stream for the coins on screen, the open coin and
the watched coins.
- **Server-Sent Events** at `GET /api/live?mints=a,b,c`: one connection per browser tab.
- **What the browser asks for:**
  - the coins on screen (one page, at most 24),
  - the open pop-up coin,
  - the watchlist (at most 50).
  - It re-subscribes when the view changes, debounced 1 s.
- **What the server pushes:** each trade's resulting price for a subscribed mint, as it happens
  (`{ t, mcSol, side, sol }`), coalesced to at most 4 messages a second per mint (last price plus high and low of
  the coalesced trades, so candles stay true); a heartbeat every 15 s.
- **Source:** the existing pump.fun trade stream (`PumpTradeFeed`, logsSubscribe), whose virtual reserves already
  give the price after each trade. Nothing new to subscribe to.
- **Graduated coins:** no on-chain feed in this plan; they stay on the ~1-minute DexScreener price, labelled.
- **The browser:** these ticks go into the same in-browser history as the 3 s board values, so 1s candles in the
  pop-up become possible for subscribed coins.
- **Limits:**
  - per connection: 80 mints;
  - per user: 3 connections;
  - in total: 300 connections and 2,000 distinct subscribed mints.
  - Past a limit, the server answers `429` with a reason, and the page falls back to 3 s polling.
- **The board's 3 s poll stays** for the list itself (new coins, signals, flags) and for every coin not subscribed.

### B4. Live trades in the pop-up
- The SSE stream also carries trades for **the open coin only** (one mint per connection):
  - fields: time, side, SOL, short wallet (`AbC…xYz`), tags;
  - tags: `bot` (BotTracker), `first-minute sniper` (bought in the creation slot or the next 2), `creator`.
- **Server buffer:** a per-coin ring of the last 5 minutes of trades, kept **only while at least one viewer has
  that coin open**, capped at 500 trades.
  - Freed 60 s after the last viewer leaves.
  - **The old all-coins trade buffer (`BOARD_TRADE_WINDOW`) stays off.**
- **On connect:** a backfill of up to the last 100 trades, if the ring exists.

### B5. The board sends the market cap of mayhem coins
**Decided 20 Dec:** yes, in the single post-26 Dec deploy. Not changed before then.
- A one-line change in `checkMarketCap`:
  - for `mayhem` coins flagged inconsistent, blank only `curvePct` and keep `mcUsd`;
  - other flagged coins keep both blanked.
- **The frontend is already built for it:** a market cap shows normally with "curve unknown" once `mcUsd` arrives
  (`mcView` in `web/src/lib/coinView.ts`).
- **Evidence:** the DexScreener comparison above (23 of 24 matched). Re-check on 10 coins before deploy.
- This is display only: no score, signal or tested rule reads it.

### B6. Coin metadata (logos) for active coins
**Decided 20 Dec:** yes, in the same single deploy, served through our own server (option B) with size and type
limits.
- The board sends `image` only after the recorder fetched the coin's metadata. That happens once a coin holds
  0.5+ SOL or has a 40+ SOL market cap.
  - On 20 Dec: 3 of 24 active New coins had a logo; 72 of 95 active graduated coins had one.
- **Option A:** fetch metadata as soon as the recorder sees a buy, with the existing metadata queue and rate limit.
- **Option B:** an image proxy endpoint (`/api/img/:mint`) that fetches, resizes and caches.
  - It also stops browsers from contacting arbitrary third-party image hosts chosen by coin creators.
- **Chosen: both.** Fetch metadata early (option A) so more coins have an image, and serve every image only through
  `/api/img/:mint` (option B).
- **Limits on images:** fetch over https only, 5 s timeout, at most 2 MB downloaded (stream aborted past it), only
  `image/png`, `image/jpeg`, `image/gif`, `image/webp` by both header and magic bytes (no SVG: it can carry
  scripts), decoded size at most 4,096 × 4,096, re-encoded to 64×64 and 128×128 WebP (strips anything embedded).
  Private and loopback addresses are refused after DNS resolution (no fetching internal hosts). Failures are cached
  as "no image" for 1 h.
- **Memory:** 64×64 WebP at about 3 KB × 2,000 cached = 6 MB, LRU. Resizing needs an image library: a new server
  dependency, to be approved before building.

### B6b. Fill in missing logos from each coin's own metadata (planned 22 Dec, round 4; not built)
**Why:** on 22 Dec (local board, measured), 704 of 1,139 board rows had no image.
- **209 recorder coins.** The recorder hadn't fetched their metadata: the 0.5 SOL / 40 SOL gate in B6, or no image
  in the metadata it read.
- **495 DexScreener rows.** DexScreener's token API sent no image for them.

**Plan:**
1. **Find the metadata.**
   - Recorder coins: use the metadata URI the recorder already holds (`c.uri`, from PumpPortal's create event).
   - DexScreener rows: read the coin's Metaplex metadata account (the mint's metadata PDA) with one
     `getAccountInfo` on the existing free RPC client, and take its `uri`.
   - Both are pump.fun coins, so both carry the standard token metadata JSON with an `image` field.
2. **Read the image through the B6 proxy only** (`/api/img/:mint`), with the B6 limits: https only, 5 s,
   2 MB, png/jpeg/gif/webp by header and magic bytes, no SVG, private addresses refused, re-encoded to WebP.
   - The board's `image` field then points at `/api/img/:mint`, never at the creator's host.
3. **Scope and rate.**
   - Only coins on the board, newest first; at most 2 metadata reads a second (shares the existing metadata
     queue and RPC limiter).
   - "No image" results are cached for 1 h; found images use the B6 LRU (about 6 MB for 2,000 images).
4. **Never invented.** A coin whose metadata has no image, or whose image fails the limits, keeps the plain square.
   The card already does this (`CoinLogo`); nothing to change in the frontend.
5. **Checks before shipping.**
   - Measure the fill rate on 100 coins without logos (expect most pump.fun coins to have one).
   - RPC calls per minute stay under the free tier.
   - The proxy refuses an SVG, a private IP and a 3 MB file in tests.

**Not part of Study III:** display only. It ships with B6 in the post-26 Dec deploy, after approval of the image
library (a new dependency).

### B7. The board sends the SOL price's age
**Decided 21 Dec:** yes, in the single post-26 Dec deploy. Not changed before then.
- **Why:** the board's `solUsd` comes from DexScreener (SOL/USDC, highest-liquidity pair), refreshed every 5 min by
  `refreshSol` in the recorder. A failed refresh keeps the last price and nothing says how old it is, so every SOL
  conversion could quietly be out of date. Checked 21 Dec: $58.78 against CoinGecko $58.59 and DexScreener $58.70.
- **Change (one line, plus a getter):** `/api/board` adds `solUsdAt` (ISO time the price was fetched), from the
  `{ usd, at }` the recorder already keeps. Read-only: no score, signal, row or recording changes.
- **Frontend (already built on `terminal-theme`):** when `solUsdAt` is present, the top bar shows "stale" instead of
  the price once it is older than 5 min. Until then it falls back to "unchanged for 11 min" (two missed refreshes).
- **Check after deploy:** `solUsdAt` is under 5 min old on 10 board polls in a row.

## Memory budget

**The limit:** the server has about 1 GB; today's peak is 55–65%, so about 350–450 MB is free. **Target: these
features add at most 120 MB at peak**, so the peak stays under about 77%.

**Estimates for about 50 active coins and 100 viewers:**

| Item | Estimate | Cap |
|---|---|---|
| B1 history index | 2.7 KB × all coins tracked in 24 h (about 11,500) ≈ **31 MB** | Drop coins at 24 h |
| B1a recent-price rings | 750 board coins × about 10 changes × 8 B ≈ **0.1 MB** typical; ≈ 3.7 MB worst case | 5 min and 600 entries per coin; board coins only |
| B1a `/api/recent` cached response | one shared copy, about 0.3 MB before gzip | Rebuilt at most every 3 s |
| B2 1m / 5m candle cache | 50 coins × 2 intervals × 300 candles × 48 B ≈ **1.5 MB** | Built on demand, LRU 500 coins |
| B3 SSE connections | 100 × (about 20 KB socket + 2 KB subscription state) ≈ **2.2 MB**; at the 300-connection cap ≈ 6.6 MB | 300 connections |
| B3 per-mint live state | 2,000 mints × 200 B ≈ **0.4 MB** | 2,000 mints |
| B4 trade rings | 50 open coins × 500 trades × 120 B ≈ **3 MB** | 500 trades, freed 60 s after the last viewer |
| B6 image cache | about **6 MB** | 2,000 images, LRU |
| **Total** | **about 45 MB typical; about 60 MB at every cap** | |

**How to measure before deploying:**
1. **Baseline.** Run the server locally with live data and production settings (recorder on, `--max-old-space-size`
   matching production) for 60 minutes. Log `process.memoryUsage()` every 30 s: rss, heapUsed and external.
2. **With load.** Turn the features on and repeat with a load script:
   - 100 SSE clients, each subscribed to 24 visible mints plus 1 open coin, re-subscribing every 30 s;
   - 20 history requests per second.
3. **Pass.** Peak heapUsed is at most baseline + 120 MB; nothing still rising at the end of the 60 minutes; the
   board refresh p95 doesn't get slower.
4. **After deploy.** `scripts/server-watch.ts` keeps its memory alert; add the SSE connection count and subscribed
   mints to `/api/research/status`.

## Accuracy

- **Price sources:**
  - on-curve coins: the last trade's virtual reserves (already used, right for mayhem coins too);
  - graduated coins: the DEX snapshot (DexScreener) about once a minute;
  - USD values: the current SOL/USD price.
  - Candles use the SOL market cap, so a SOL/USD move is not a candle.
- **Stale detection:**
  - every value carries its time;
  - the page shows "data as of HH:MM:SS" when the newest value is over 10 s old (on-curve) or over 3 min old (DexScreener);
  - a tile's Live dot turns grey.
- **If the stream drops:**
  - the browser reconnects with backoff (1 s, 2 s, 5 s, then every 10 s) and keeps 3 s polling meanwhile;
  - on reconnect the server backfills the last 60 s of per-second values for the subscribed mints;
  - the header shows "Live stream reconnecting · prices every 3 s".
  - If the server's own trade feed is down (`tradeFeed: false`), the existing warning stays and 1s candles pause.

## Off switch and rollout

- **Config switch:** the setting `LIVE_STREAM` (on / off) lives in a new small runtime flags file on the data volume
  (`flags.json`), re-read every 60 s.
  - Turning it off makes `/api/live` answer `503 { fallback: 'poll' }`; the page falls back to 3 s polling.
  - No redeploy, no restart.
  - History (B1) has its own switch, `PRICE_HISTORY`.
- **Rollout:**
  1. Build and test locally after 26 Dec, with the memory test above.
  2. Ask the user for the deploy OK.
  3. **One deploy** after Study III, logged in the study report as an incident: it restarts the recorder.
  4. After the deploy: check memory, connections, and that the recorder resumed (heartbeat, row counts) within
     15 minutes. Turn `LIVE_STREAM` off at the first sign of memory growth.

## B1 and B1a as built (branch `partb-history`, 21 Dec; not deployed, ships in the post-26 Dec deploy)
- **Code:** `server/history/priceHistory.ts` (in memory only), two read-only hooks in `pumpfunCohort.ts`
  (`priceListener.snapshot` in `record()`, `priceListener.trade` in `onTrade()`; neither changes a written row),
  `GET /api/recent` and `GET /api/coin/:mint/history` in `server/api.ts`, gated like the board. Tests:
  `tests/priceHistory.test.ts`, `tests/chartData.test.ts`.
- **Changed from the plan above:**
  - Sent as price runs `[t0, t1, p, n, trades?, volSol?]` (times relative to `base`), not OHLC: the page builds
    candles from runs already, so one format covers both. `n` = refreshes the page would have seen (3 s).
  - Graduated recorder coins: the recorder's own snapshots, held until the next one (what the board shows), never
    past a recorder gap. Not DexScreener.
  - Curve coins: the window starts at the latest of 5 min ago, the coin's creation, the trade feed (re)connecting,
    and (when the 600-change cap dropped older changes) the earliest change kept. No trade means no price change.
  - B1 is 24 h of snapshot runs per coin, sent whole (at most a few hundred bytes per coin), so no paging yet.
  - After a restart, history before it comes from the day files, which hold only changes over 0.5% and
    checkpoints: those come back as single points. Read newest file first, in short slices, with a 120 s budget.
  - Telegram-called coins priced from DexScreener get no server history (not recorded; see MISSING_DATA).
- **Frontend:** `/api/recent` once on load (404 = old server, charts build from now as before), seeded runs marked
  `src` and drawn like others; tiles show a dashed line where the page took over, captioned "← from the server";
  tooltips and the pop-up legend say "from the server's trade feed / snapshots, before you opened the page". The
  pop-up adds the coin's snapshot history and a 5m interval.
- **Measured locally, 21 Dec, live data (local recorder, 15–31k coins in its 24 h window):**

| Item | Measured |
| --- | --- |
| Rebuild on start (2 day files, 82 MB) | 3.8 s, 74k–165k points; longest event-loop block 13 ms |
| Snapshot history in memory | 31.5k coins, 183k runs; heap +11 MB for 74k points (standalone), ~12.7 MB estimated at 183k |
| Recent rings | 248 coins, 4.8k changes (~0.3 MB) |
| `/api/recent` | 146 KB raw, 57.5 KB gzip, 473 coins (all recorder coins on the board), built in ~240 ms at most every 3 s |
| 30 s candles per coin on arrival | median 11; 447 of 473 coins at 7 or more |
| `/api/coin/:mint/history` | ≤ 0.8 KB, ≤ 11 ms |
| Server RSS after 10 min | 340 MB (768 MB limit; same order as before) |

- **Not yet:** 1s candles (need the per-trade stream to the page, B3); history for DexScreener rows; gzip on the
  server (none today; would cut the board from 836 KB to 112 KB per refresh: a separate decision).

### Pre-ship fixes (21 Dec, branch `partb-history`)
- **Recorder safety:** both hooks run through `PumpfunCohort.priceHook()`: any error is caught, counted
  (`priceHookErrors`) and logged (first 5, then every 1,000), never thrown into the recorder. Each hook call is O(1)
  (map lookup, append or extend; the trade ring trims in chunks of 100). Test: a recorder instance with throwing hooks
  still writes both snapshot rows, counts the trade and schedules the next snapshot.
- **Off switch, no restart:** `POST /api/admin/history {"on": false}` (Bearer `ADMIN_TOKEN`) detaches both hooks and
  frees all history memory; the endpoints answer 404 and the page builds charts from when it opened, as before.
  `{"on": true}` re-attaches and rebuilds in the background. `HISTORY=off` sets the state at start. A rebuild still
  running when history is switched off discards its results.
- **Event loop:** `/api/recent` is built only when asked, in slices of at most ~8 ms (yielding between them), one
  shared build at a time, cached 3 s. The server logs its own event-loop delay (`monitorEventLoopDelay`) with each
  history report.
- **Coverage:** coins only the board prices (Telegram-called coins from DexScreener) now get the board's own value
  recorded every 3 s (the same row and market cap check as the board build; from the board build when it runs,
  otherwise a 3 s sampler over those rows only), 5 minutes, at most 120 runs per coin. Sent as source `board` (USD).

**Measured (local, live data, 21 Dec):**

| Item | Result |
| --- | --- |
| `/api/recent` build | 155 ms in total, longest slice 8 ms |
| 5 clients loading the page at once, then polling the board every 3 s for 60 s | event-loop max 106–329 ms per 15 s window, p99 30–61 ms; the longest pauses match the existing board build (up to 283 ms), not history |
| Same, no extra clients (baseline) | event-loop max 115–207 ms, p99 18–39 ms (board build up to 131 ms) |
| First `/api/recent` per client | 245–272 ms (all 200) |
| Coverage: recorder coins | 501 of 502 (missing one 2 s old); 478 with 7+ candles of 30 s |
| Coverage: DexScreener coins | 480 of 492 (the 12 missing have no market cap from DexScreener); 479 with 7+ candles |
| Memory | ~13.5 MB history in total, of which board-priced coins ~0.05 MB (480 coins, ~840 runs); RSS 358 MB |

**Found, not changed here:** the existing board build (`board()` in `server/index.ts`, ~800 rows, then an 836 KB JSON
send) is the largest event-loop pause, 80–283 ms, every 3 s while anyone views. It predates this branch. Options for
the same post-26 Dec deploy: build it on a timer off the request path with the JSON string pre-serialised once per
build (send cost then near zero), and gzip (836 KB → 112 KB).
