# columns.md: the days 1-4 rule-search file (exploratory, added after version 2)

`data.csv.gz` holds pump.fun coins created on **Study III days 1-4 only** (18 Dec 2026 06:00 to 22 Dec 2026 06:00
UTC). It contains nothing from days 5-7 and nothing from the locked coins. A rule found here is tested **once** on
days 5-7 (see "The test"). Definitions were fixed before the file was made (PLAN.md, commit 9386a7f). Built by
`build.ts`; the file's SHA-256 is in `manifest.json` (986801ef...).

## How to use the rows (important)
- Each coin has up to 8 rows, one per age: 1, 2, 3, 5, 10, 15, 30 and 60 minutes.
- **A rule trades a coin once: at the first age, in that order, where the rule holds.** Later rows of the same coin
  must then be ignored. Counting every matching row as a separate trade would count the same coin several times.
- The result columns on each row say what that one trade would have given if the rule first held at that row.
- Rows that were skipped (below) cannot fire.

## Which coins are in, and which are not
| Step | Coins |
|---|---|
| Created on days 1-4 | 71,301 |
| Left out: affected by restarts (the Study III incident rule removes every coin created 18 Dec 06:00-23:29 UTC) | 14,459 |
| Left out: no 24 h checkpoint | 0 |
| Left out: impossible values from a wrong curve address | 105 |
| Left out: mayhem coins (recorded market cap is not a usable price) | 32,562 |
| Standard coins considered | 24,175 |
| **Coins with at least one row in the file** | **4,316** |
| Coins with no row (never active at any of the 8 ages) | 19,859, of which 37 would have been a win at some age |

## Rows
- **Row moment:** the coin as last recorded at exactly age + 20 seconds. For example, the "1 minute" row uses the
  recorder's state at 1 min 20 s. The first snapshot comes 61-74 s after creation for 90% of coins, and a fixed offset
  uses nothing recorded later. Snapshots are taken about once a minute in the first hour, and a new one is written only
  when something changed, so the last recorded state holds until the next one.
- **Skipped rows:** (a) no snapshot recorded yet at that moment; (b) **almost no activity**: the highest SOL in the
  curve recorded so far is less than 1 SOL above the creator's own launch buy (nobody else has put in more than 1 SOL).

| Rows | Count |
|---|---|
| Moments considered (24,175 coins × 8 ages) | 193,400 |
| Skipped: no snapshot yet | 538 |
| Skipped: almost no activity | 160,090 |
| **Rows in the file** | **32,772**; `win_1h` = 1 on 1,562 (4.8%) |
| Skipped rows that would have been a win | 376 (0.23% of the skipped rows with a result, against 4.8% of the rows in the file) |

Rows per age: 1 min 3,679; 2 min 3,936; 3 min 4,033; 5 min 4,107; 10 min 4,193; 15 min 4,229; 30 min 4,279;
60 min 4,316. Day 1 has fewer rows (2,545) because of the restart rule.

## Columns
Blank = unknown or not available at that moment. A blank is never a hidden 0. Numbers are rounded to 4 significant
figures. "Recorded" means taken from the recorder's own snapshots.

| Column | Meaning | Notes |
|---|---|---|
| `id` | Made-up coin ID (random, 8 hex characters) | The list matching IDs to coin addresses is kept locally, not in this file. |
| `day` | Study day 1-4, each from 06:00 UTC | |
| `hour_utc` | UTC hour of the row moment | |
| `age_min` | 1, 2, 3, 5, 10, 15, 30 or 60 | The row moment is this age plus 20 s. |
| `mc_sol` | Market cap in SOL, recorded | |
| `sol_in_curve` | SOL in the bonding curve, recorded | After graduation the last curve value stays. |
| `chg_1m`, `chg_3m`, `chg_5m` | Market cap now ÷ market cap 1, 3 and 5 min earlier | Multiples: 2.33 means up 133%. Before the first snapshot, and before creation, the corrected launch value is used (the corrected first-minute calculation of every version 2 rule). |
| `chg_since_launch` | Market cap now ÷ the corrected launch value | |
| `drop_from_high` | 1 − market cap now ÷ highest recorded market cap so far (launch value included) | 0 = at its high; 0.6 = 60% below it. |
| `buyers_now` | Different wallets that had bought | From the recorder's trade summary. Blank if the summary was missing or partial. |
| `buyers_1m_ago`, `buyers_3m_ago` | The same, 1 and 3 min before the row moment | 0 when the coin did not exist yet; blank when nothing was recorded yet at that moment (so `buyers_1m_ago` is blank on every 1-minute row). |
| `sol_bought` | SOL bought so far, all buyers | Includes the creator's launch buy. |
| `avg_buy_sol` | `sol_bought` ÷ `buyers_now` | SOL per buyer, not per buy: the number of separate buys is not recorded. |
| `top3_share` | Share of SOL bought that came from the 3 biggest buyers | |
| `creator_buy_sol` | The creator's launch buy in SOL | |
| `creator_coins` | The creator's coin count as recorded at creation, **this coin included** | Earlier coins = value − 1. It is the recorder's own running count, so coins from before it started recording are missed. Rule A uses `creator_coins <= 22`. |
| `bots` | Buyers the recorder classed as bots: wallets that bought 20 or more different coins in the past hour | |
| `snipers` | Buys by anyone other than the creator in the first 3 slots of trading | |
| `smart_buyers` | Wallets on the smart-wallet list as it stood at that moment that had bought this coin | Without hindsight: see below. Blank while the list is empty, and blank until the coin's curve passed 10% (buyer records are only written from then). |
| `smart_list_size` | How many wallets were on that list at that moment | Rows with a small list carry little information. |
| `tg_channels` | How many of the 19 approved Telegram channels (TG1-TG19) had posted the coin by then | The channels were pulled after the window, so deleted posts are missing. |
| `relaunch_prior_24h` | Earlier coins by the same creator with the same name or ticker (letters and digits, case ignored) in the previous 24 h | Counted from the recorder's create events; coins it did not record (for example during the 18 Dec 00:48-05:12 restart) are missed. The dashboard's warning uses more than 2. |
| `brand_word` | 1 if the name or ticker contains a word from the product's impersonation list, else 0 | The list: official, team, and 37 company or product names (Anthropic, OpenAI, Google, Tesla, Binance, Coinbase, pump.fun and others), fixed 19 Dec in `server/launch/untestedWarnings.json`. |
| `pfhype0` | pf-hype-0 score as recorded at the row moment | 0-100. |
| `pfhype1` | pf-hype-1 score (0, 60, 80, 90 or 95) of the last snapshot, with the corrected first-minute calculation | 95 = rule A. |
| `buy_delay_sec` | Seconds from the row moment to the buy price used | Result side: see below. |
| `win_1h` | 1 if the price reached 2x the buy price before falling to 0.4x, within 1 h of the buy | **Result.** |
| `max_x_1h`, `min_x_1h` | Highest and lowest recorded market cap within 1 h after the buy, ÷ buy price | **Result.** Includes the buy moment (so max ≥ 1 and min ≤ 1). |
| `trade_x` | Exit ÷ buy price for the trade: 2 at the take-profit; the snapshot price at the first snapshot at or below 0.4x; otherwise the price at 1 h | **Result.** |
| `net_low`, `net_high` | Trade result after costs: `trade_x` × (1 − c)² − 1, with c = 1.25% (low) or 5% (high) per side | **Result.** −0.3 = lost 30%. |

## How the results were calculated
- **Buy price**, buying 60 s after the row moment: the first snapshot within one snapshot interval after row + 60 s
  (60 s in the first hour), otherwise the last recorded price at row + 60 s. This is the convention of every earlier
  result. `buy_delay_sec` shows the actual delay: 60-120 s in the first hour, and up to 6 min for the 60-minute row,
  where snapshots are 5 min apart.
- **Win, take-profit and stop** are judged on snapshots only. A 2x spike between two snapshots is missed, and a stop
  fills at the snapshot's price, which is often well below 0.4x.
- All prices are recorded market caps in SOL, so moves in the SOL/USD rate do not count.

## Smart-wallet list without hindsight
The fixed 499-wallet list from Study III was learned from these same days' outcomes, so it is not used. At each row
moment the list is rebuilt from coins whose outcome was already known then.
- **Membership:** a wallet (not the coin's creator) whose first buy came by age 5 min in at least 3 coins that doubled
  from their age-5-minute value within 24 h, and in at least half of all coins it bought that early.
- **Coins counted:** standard coins with a 24 h checkpoint and no impossible values, each counted once its 24 h outcome
  was known (creation + 5 min + 24 h).

The list starts empty. The first outcomes became known on 19 Dec at about 05:20 UTC (the recorder restarted on 18 Dec at
05:12, plus 24 h 5 min). So most day 1 rows have a blank `smart_buyers` (2,575 rows with an empty list). The list then
grows to 442 wallets (median 284 across rows).

## Known gaps
- **Mayhem coins are left out** (their recorded market cap is not a usable price), so a rule found here applies to
  standard pump.fun coins only.
- The impossible-value cut-off (SOL in curve over 200, or market cap over 1e6 SOL) catches the clear artefacts. Some
  milder ones may remain: there is no exact limit, but a normal full curve holds about 85 SOL. In the file, 15 coins (58 rows) show more than 90 SOL in the curve; they are left in, so treat them with care.
- The biggest single buyer's share is **not available**: the recorder stores the top-3 share only, and the buyer files
  hold each wallet's first buy only.
- Telegram history was pulled after the window, so deleted posts are missing. X data is not included: it was scanned
  hourly and is too thin.
- The days 5-7 test file will be built by the same script with the same rules.

## The test (fixed in PLAN.md before this file was made)
- **The rule.** Send one rule written on these clue columns (not `id`, not the result columns). It is applied to days
  5-7 coins built the same way: one trade per coin, at its first matching row.
- **Pass needs all four:**
  - at least 30 trades;
  - a higher win rate than rule A (tier 95);
  - a higher win rate than pf-hype-0 at exactly the same number of trades, both on the same coins;
  - an average `net_low` above zero.
- **If it passes,** it gets one test on the locked coins (from 27 Dec). **If it fails,** the trading-signal work ends.
- **For reference only, not a target:** on days 1-4, rule A gives 62 trades (first row per coin with `pfhype1` = 95), 22.6% wins, average `net_low` −25.3%,
  `net_high` −30.9%. Buying every coin at its first row: 4,316 trades, 8.6% wins, average `net_low` −15.3%. In the test,
  rule A fires at its own first snapshot, as in version 2, not on this grid..
