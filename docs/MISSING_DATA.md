# Missing data (Phase 1, 19 Dec 2026)

Fields the dashboard prompt asks for that no source the code already uses can provide today. The dashboard shows
"—" for these (with a tooltip) and never estimates them. "After 26 Dec" means the field lives in recorder code,
which stays frozen until the Study III analysis.

| Field | Why it's missing | Source that would provide it | Cost | When |
|---|---|---|---|---|
| 5-minute volume and buys/sells on the board | The in-memory trade buffer behind them is switched off until after the Study III analysis: a 65-minute local load test peaked at 57% of the 768 MB limit and was still rising (pre-deploy condition 1) | The same buffer (`BOARD_TRADE_WINDOW=on`), after fixing its trimming (only trimmed past 2,000 trades per coin) | Free; memory to be re-measured | After 26 Dec |
| Net SOL flow, 5 min and 1 h (Phase 1.5) | The trade feed keeps the last 5 minutes of trades with buy/sell and SOL, but only returns volume and counts. Lifetime bought/sold totals exist, but they can't say what is happening now | Add net SOL to `CoinWallets.window()` (`server/research/pumpTrades.ts`), plus a 1 h window | Free (data already received); more memory for a 1 h window, to be measured | After 26 Dec (recorder file) |
| Volume over 1 h / 24 h | Same buffer, 5 minutes only. Graduated coins trade off the curve, where the feed doesn't see them | A longer trade window (curve coins); DexScreener pair data for graduated coins (already used for Telegram-called coins in `server/launch/calledCoins.ts`) | Free; rate limits apply | After 26 Dec |
| Liquidity on the board | The recorder reads DEX liquidity for graduated coins (`liquidityUsd`) but doesn't send it to the board | A read-only field in the board rows | Free | After 26 Dec (recorder file) |
| Holder count and top-holder list | Holders are only read by the on-chain safety check (RugCheck), a few coins per cycle, and not shown per coin | RugCheck report (already called) for checked coins; Solana RPC `getTokenLargestAccounts` for top holders | Free tiers, rate-limited; full holder counts need a paid indexer | Needs a decision |
| Price change over 1 h / 24 h | The recorder keeps only about 11 minutes of snapshot history per coin in memory (5-minute change is shown) | Longer in-memory history, or DexScreener price-change fields | Free; memory to be measured | After 26 Dec |
| Price chart in the detail panel | An embed needs a third-party URL format, not verified against the provider's docs (ground rule 3) | DexScreener or GeckoTerminal embed, once the format is confirmed in their docs | Free | Phase 4 |
| Trading-bot buy links | Deep-link formats not verified against official docs (ground rule 3) | Each bot's official docs | Free | Phase 4 |
| Observed peak for mayhem coins before the board sees them | The recorder seeds a coin's peak with the feed's assumed standard launch price and doesn't correct it for mayhem curves, so the board uses only its own observations for mayhem coins (from when someone first views the board after a restart) | Correct the peak in `fixLaunch` (`server/research/pumpfunCohort.ts`) | Free | After 26 Dec (recorder file; changes a pf-hype-1 input, so it needs its own amendment) |
| Real launch count in the tested safety score | The tested score (pf-safety-1) counts a creator's coins only since the last restart, and treats "none seen" as a pass. The real count is shown separately as an untested warning | The recorder's `creatorCoins` (from the coin's create event) | Free | After 26 Dec; changes a tested score, so it needs a new test |
| Token-sale data refresh | ICO Drops pages are read every 30 min (list) and every 6 h (details). When a read fails, the card now shows its data age and "Check failed — retry" instead of "Scanning…" | Same source | Free | Done (display); source reliability not changed |

## Sonar screen (redesign checkpoint 3a, 20 Dec 2026, since replaced by coin tiles)

The Sonar mockup (`docs/design/sonar-live-tape-reference.html`) uses sample values. The live screen shows only fields
the board already has. Each gap is left out or replaced with a stated fallback, never filled with made-up values.

| Mockup element | Status | Why | What the screen does instead |
|---|---|---|---|
| Trade tape ("BUY SONIA 2.40 SOL") | Not built | No trade-by-trade data reaches the frontend (trade buffer off, see above) | The tape shows events we do have: signals reached, red flags, collapses, Telegram calls |
| "1,204 trades/min" in the header | Not built | No trade rate is sent to the frontend | Header shows coins tracked in 24 h and coins on the board |
| 5-minute change | Partial | `change5m` exists only when a snapshot from 5 min ago exists (about 40% of rows) | Shown when present, hidden when not |
| Buy/sell pressure bar | Partial | Only 5-minute buy and sell counts for about 10% of rows (buffer off); no buy/sell volume | Bar of counts, labelled "Last 5 min: N buys · M sells", only when both counts exist |
| Exact time a coin was red-flagged or collapsed | Not available | The board has no timestamp for either | Feed shows when this page noticed the change, marked with * |
| Exact time a lower tier fired after a higher peak | Not available | The board stores only the peak tier's time (`signalPeakAt`) | Time this page saw the rise, or no "fired … ago" when unknown |
| Signal history page (link from the empty state) | Not built | No history endpoint; only the current signal list | Empty state names the last signal this page saw (peak times from the last 6 h) |
| Channel behaviour labels ("TG12 (spike-then-crash)") | Not shown on purpose | Telegram near-miss classes are research notes only, never surfaced in the product | Feed and tape show the TG label and trust score only |
| "Rugged" on collapsed coins | Not used | "Collapsed" means 80%+ below the highest seen market cap; the cause is unknown | Labels say "−94%" / "collapsed" |
| +20% / +50% odds per tier | Later | Waits for the Study III analysis | Only "doubled within 24 h" per tier, labelled as a first estimate from Study I days 5–8 |

## Coin tiles and pop-up (redesign Part A, 20 Dec 2026)

The reference images (`docs/design/coin-tiles-reference.*`, `coin-popup-reference.*`) were not in the repo when this was built; the layout follows the written brief. Every chart is drawn from market caps this browser received, never from sample data.

| Element | Status | Why | What the screen does instead |
|---|---|---|---|
| Market-cap chart before the page opened | Not available | No history endpoint; the board sends current values only | Every coin on the board records from when the page opens (up to 60 min each, on screen or not); first candle marked "You opened the page here"; collecting state until 2 candles. History back to launch: B1 in `docs/LIVE_DATA_PLAN.md` |
| Candles; 1s / 1m / 5m / 1h ranges | Part B | Needs trade data or stored snapshots | Area line; range buttons only for spans we hold (1m, 5m, 10m, All) |
| Per-second prices / 1s candles | Part B (B3) | Board refreshes every 3 s and is about 730 KB; only a few on-curve coins trade faster than that (2 of the 10 busiest measured 20 Dec). Graduated coins change about once a minute (DexScreener) | Candles of 15 s / 30 s / 1 m in the pop-up, 30 s on tiles; DexScreener coins labelled "updates ~1 min" |
| Live trades table | Not built | No trade-by-trade data reaches the frontend | "Live trades coming soon" in the pop-up |
| Buys / sells in the last minute | Not available | Only 5-minute counts exist, and only for coins the trade feed covers (about 10% of rows) | Tiles and pop-up show 5-minute buys/sells, labelled "5m", only when both counts exist |
| Holder count | Not available | No holder count per coin (see Phase 1 table) | "Buyers" (unique buyers the recorder saw) shown instead, labelled as buyers |
| Top-10 holder share | Not available | Only the top-3 buyers' share of SOL bought | "Top 3 buyers share" |
| Safety check-by-check breakdown (liquidity, mint authority, top holders, traps, socials, creator history) | Not available | The recorder computes the factors, but the API sends only score and grade | Pop-up shows the score and grade, red flags first, untested warnings marked untested, and says the breakdown isn't on the board yet. Needs a server change (after 26 Dec) |
| 1-minute change | Partial | From this page's own history only | Shown only when a point at least 60 s old exists |
| 5-minute volume | Partial | `vol5mUsd` exists only for DexScreener rows | Shown only when present |
| "Dead" coins | Partial | Activity is known only for coins the trade feed covers | Hidden by default only when the feed saw 0 trades and 0 volume in 5 min; unknown activity is never treated as dead |
| Time a red flag or collapse appeared | Not available | No timestamp on the board | Not marked on charts; only tier reached (`signalPeakAt`) and Telegram call times are marked |
| Market cap of mayhem coins flagged inconsistent | Not sent (server) | Checked 20 Dec against DexScreener: the market cap is right (23 of 24 matched), only the curve % is wrong, but `checkMarketCap` blanks both | Tile says "Mayhem coin: market cap not on the board yet" and "curve unknown"; shows the cap and chart automatically once the board sends it (fix B5 in `docs/LIVE_DATA_PLAN.md`) |
| Market cap of other coins flagged inconsistent | Hidden on purpose (Phase 1.2) | Here the market cap itself is unreliable (e.g. $4.7M at 0% curve, no DexScreener price) | "Market cap hidden: price data inconsistent", chart paused |
| Odds for coins with red flags or warnings | Not measured | Study I odds are per tier, not per tier with flags | Pop-up says the odds were not measured on coins like this |
| Coin logos for most new coins | Partial | The board sends `image` only after the recorder fetched metadata (coin holds 0.5+ SOL or 40+ SOL market cap). 20 Dec: 3 of 24 active New coins, 72 of 95 active graduated coins had one; 38 of 40 image URLs loaded | Real image when present, coloured initials otherwise. Fix B6 (earlier metadata fetch, or an image proxy that also stops browsers contacting creator-chosen image hosts) |
| Price history for coins that left the board | Not available | The recorder drops a coin from the board when its curve account read comes back empty (4 of the 24 newest New coins within seconds, 20 Dec) | Tile keeps its last values; chart stops growing |
| Trades in the last 5 minutes for curve coins ("Active only") | Partial | The board's 5-minute buy/sell counts are null for recorder rows (trade buffer off) | Active = buys or sells in 5 min, 5-minute volume above 0, a non-zero 5-minute price change, or a price change this page saw in the last 5 minutes. A coin with a trade that left the price unchanged to 4 decimals of SOL can show as quiet. Exact counts: B3/B4 |
| Last trade time | Not available | The board sends no last-trade timestamp; only 5-minute fields (change5m from recorder snapshots, which can lag; buys5m/sells5m/vol5mUsd for DexScreener rows) | A coin active by the board but flat since page open says "Last traded ~N–5 min ago" (N = minutes this page has watched it) or "Traded in the last 5 min"; after 5 minutes of watching, the page's own record wins. Exact time: B1a/B3 (trade stream) |
| Per-candle volume and trade count (charts) | Not available on `redesign` | The board sends one price per coin every 3 s; no trades or volume per interval | Tile tooltips and the pop-up legend say "N samples" instead; the pop-up has no volume pane. Branch `partb-history` (B1a, `/api/recent`) adds trade count and SOL volume per candle for the 5 minutes before the page opened (curve coins only); after that the page's own 3 s samples have none until B3 |
| Server price history for Telegram-called coins priced by DexScreener | Partial (branch `partb-history`) | Only the last 5 minutes, as the board priced them every 3 s (no trades or volume); no older history. 12 of 492 had no market cap from DexScreener, so nothing to chart | Seeded like other coins, labelled "from the server's board record". Older history: DexScreener candle API (not checked) |
