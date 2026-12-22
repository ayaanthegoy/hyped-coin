# Terminal theme, round 4 (22 Dec): last frontend changes before Study III

Local only on `terminal-theme`. Not deployed. Presentation only: no score, signal, grade, untested warning, TG label,
plan gate or risk wording changed. The recorder, research rows, pf-hype-1, tg-trust-2 and the safety grade are untouched.

## 1. "New" is now "On the curve"
- Column, stage label, top bar, skeleton, alerts scope ("any coin on the curve"). Hint: "Coins on the bonding curve
  under 70%, any age".
- **No default age chip.** Age stays an optional filter in the panel. Defaults per column now match the header:
  On the curve and Final stretch have no age or mcap range; Graduated keeps mcap ≥ $5K.
- **Why the chip didn't show for you in round 3:** an old `#board=` link (or saved setup) won over the defaults.
  The setup now carries a version (`v: 5`, storage key `hc-board-setup-v5`); older links and saves fall back to the
  current defaults instead of hiding columns' real defaults.
- **Correction:** the final-stretch line is **70%** (`PUMPFUN_GRADUATING_PCT`, default 70). Round 3 said 75%.

## 2. Card charts
- **One candle shape on every card: 4 px candle + 1 px gap.** About 56 candles at 980 px, 61 at 1440.
  Wide enough for a visible body. Filled from the right, newest last.
- **Auto size per coin** (`chooseInterval`): the smallest of 15s, 30s, 1m, 5m, 15m and 1h where ≥ 90% of the slots
  have a real price and ≥ 50% show a move. Otherwise the size with the most moving candles. The label shows the size
  ("5m candles"). It is re-checked every 60–75 s, and when older history arrives.
- **Data:** the 5 min from `/api/recent` plus the B1 history endpoint (`/api/coin/:mint/history`). Cards fetch history
  only on screen, with at most 4 at once and a 2 min cache.
- **Candles open at the previous close.** Prices only change on trades, so a coin sampled once a slot (recorder
  snapshots) shows its moves as bodies instead of a row of dashes. Grey dashes stay only for slots with no data at all.
- **Genuinely flat coins** show "No price change in the last 25 min" (the real span) instead of dashes.
- **The pop-up** opens at the same auto size; the user can still pick any size.
- **How far back history goes** (measured 22 Dec, local board; capped at 24 h):

| Coins | Median | 10% have less than | 90% have less than |
|---|---|---|---|
| Recorder, on the curve / final stretch | 0.2 h | 0.0 h | 17.1 h (covers ~93% of each coin's age) |
| Recorder, graduated | 10.9 h | 3.2 h | 20.6 h (covers the whole age) |
| DexScreener rows | 30 of 40 sampled have no history (404); the rest up to 24 h | | |

  Resolution: recorder snapshots every 1 min in a coin's first hour, every 5 min after. Below that only the last 5 min
  from `/api/recent`.
- **TENEO ($31.8K, Buyers 1, safety 86, flat line) is real data, not a feed gap.** It is `Cma7C4E6…pump`, one of many
  same-name "Teneo Protocol" copies. One wallet bought out the curve (Buyers 1, top 3 = 100%), so it graduated. After
  graduation it is priced from DexScreener quotes only at each 5-min snapshot. The 15s cards showed that one value
  repeated, which looked like a flat line. With 5m candles the card shows the real path, and it then fell 97% (now
  about $1.1K, marked TRAP). CSM (`8woSh…`) is the same pattern.
- **Spam wave:** 68 coins named "SOLucky" were created within seconds. That's real data, not a bug.

## 3. Coin pop-up: everything the old pop-up showed is back
Layout: chart and trades on the left. The rail on the right, in this order: Signal → Safety score breakdown → Who is
buying → Who owns it → Telegram calls → Key facts → Where to buy. Each section is a `<details>`, open by default.
The rail scrolls on its own. Below 900 px everything stacks.

Source of the old pop-up: `LaunchModal.tsx` on master (SignalPanel, TelegramPanel, FactorList/ScoreRing, LaunchTiming,
`safetyHeadline`, `flowNote`, `pumpfunSubtitle`). New: `web/src/components/coins/PopupRail.tsx`, with the same data
(`/api/launches/pumpfun:<mint>`, polled every 30 s) and the same functions for wording.

| Section | Field / note | Status | Notes |
|---|---|---|---|
| Why it scored | Score, tier, "Reached N … ago" | kept | |
| | Each rule ✓/✕ with current values | kept | Real per-check results from the signal |
| | "checked against current values … ago", stale note | kept | |
| | Odds line | changed | The approved wording: "In testing, X% of coins at this signal doubled within 24 h. Most did not." |
| | Closing caution ("more than half did not double") | kept | |
| Safety breakdown | Score /100, grade chip, headline | restored | `safetyHeadline`, same text |
| | Source line (RugCheck / GoPlus vs posts only), checked time, N unverified | restored | |
| | Each check: Pass / Caution / Fail / Unverified, points out of max, bar, explanation | restored | Explanation text unchanged. Source links weren't shown in the old pop-up either |
| | Locked text for plans without safety | kept | Same text |
| | Untested warnings + notes | kept | Unchanged wording |
| Who is buying | Buyers, Bought SOL, Sold SOL, Snipers, Creator sold, Bot buyers | restored | |
| | "Top 5 buyers %" | **changed** | No top-5 field exists. The data has top 3 only, and the old code labelled it "Top 3 buyers" |
| | Buyers' holdings | **missing, no data** | Not in any feed. Not shown, not faked |
| | Notes (`flowNote`) and evidence line | restored | |
| Who owns it | Creator wallet, coins by this wallet ("seen this session"), Solscan link | restored | |
| | X account, followers, account age, verified, investors | restored | Shown when present |
| | Creator's holdings | **missing, no data** | No field. Not faked |
| Telegram calls | Channel (TG1–TG19), trust, call risk, time, deleted, "posted N times", "Also posted" | restored | Labels stay anonymised |
| | Risk signals, info | restored | |
| Posts | Post list | restored | Only when there are posts |
| Key facts | Platform, status (`pumpfunSubtitle`), launch time, time source, bonding curve %, market cap | restored | LaunchTiming became the Status row + header line |
| | Posts, accounts posting, bot-like posts | restored | |
| | Market cap | changed source | Board's live value (fresher); note says so |
| Where to buy | pump.fun (bonding curve), Jupiter, DexScreener | restored | From `whereToBuy` |
| | Website & socials, "Found on" + Solscan | restored | |
| Header | Description line | restored | |
| | Top 10 holders | **changed source** | From the safety detail's holders check ("Top 10 wallets hold N%"); warning colour above 20% |
| | Buyers, top 3 | changed source | From the detail's wallet data when present, else the board |
| Footer | Disclaimer | kept | Same text |

**Coins without a detail record** (DexScreener rows, and 172 of 453 recorder coins not in the launch list) use the
board's own values in each section, with a note saying the full detail isn't available. Nothing is filled in.

## 4. Logos
Plan only: `docs/LIVE_DATA_PLAN.md` B6b. Not built.

## 5. Compact at 980 px: names first
If showing the address would cut the name below 6 characters, the card hides the address. Copy stays in the card's
action menu. Checked at 980 (compact): 43 cards showed the address, 35 hid it, and none showed it while cutting the
name below 6. At 1440 all 75 show it.

## Also fixed
- **Watchlist:** the old pop-up saved stars as `pumpfun:<mint>`, the cards as the bare mint. Now both count as the
  same coin everywhere, and unwatching removes both forms.
- **Cards in USD mode** never converted their older history (the SOL price wasn't passed). Fixed with a separate `rate`.
- **Board weight:** candles are now drawn as one path per colour instead of 2 elements per candle. The DOM went from
  about 6,800 to 3,700 elements.

## Checks
- `npm test`: **213/213 pass**. `tsc` clean; build OK.
- **axe:** 0 violations at 1440, 980 and 390 (board, paused bar, filters, alerts + builder, settings, card menu,
  pop-up with 7 sections, pop-up with one section collapsed) and in compact.
- **Performance** (40 s at 1440, live data): p50 16.7 ms, p99 16.8 ms, 4 long tasks (about 230 ms total). Round 3 on the
  same data: p99 33.3 ms, 6 long tasks (about 330 ms).
- Screenshots: `C:\Users\ayaan\hypedcoin-redesign-screenshots\terminal-theme\round4\`.
