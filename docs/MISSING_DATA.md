# Missing data (Phase 1, 19 Dec 2026)

Fields the dashboard prompt asks for that no source the code already uses can provide today. The dashboard shows
"—" for these (with a tooltip) and never estimates them. "After 26 Dec" means the field lives in recorder code,
which stays frozen until the Study III analysis.

| Field | Why it's missing | Source that would provide it | Cost | When |
|---|---|---|---|---|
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
