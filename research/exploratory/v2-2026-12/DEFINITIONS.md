# Version 2 research: definitions (fixed 26 Dec 2026, before any version 2 result was computed)

Exploratory design work for a version 2 of the signal. Everything below is fixed before the first version 2 number is
computed, so no rule, cut-off or measure is chosen after seeing its result.

## 0. Data and what has been seen
- **Design data:** the Study III week, coins created from 18 Dec 06:00 to 25 Dec 06:00 UTC that are complete under the
  Study III rule (24 h checkpoint reached; 24 h not overlapping a documented incident). Days 1-4 (18 Dec 06:00 to
  22 Dec 06:00 UTC) are used to find ideas; days 5-7 (22 Dec 06:00 to 25 Dec 06:00 UTC) to check them.
- **Already seen on days 5-7:** the Study III pre-registered result (doubling rates of the live tiers, C1, C2, base),
  the wallet-rule test, the Telegram tables, exploratory checks A and B, and the live vs recomputed parity diagnosis.
  The days 5-7 check is therefore not a clean held-out test. Every report says so.
- **Locked:** coins created from 27 Dec 2026 00:00 UTC are the clean test for version 2. Their files are pulled and
  checksummed only; no row, wallet or outcome of theirs is read until the user approves the final rules. The scripts
  refuse to read any pumpfun or buyers file dated 27 Dec or later. Coins created between 25 Dec 06:00 UTC and 27 Dec
  00:00 UTC are not used.
- **Helius credits:** 593,647 used before this work. Every fetch needs a count pass and an estimate x1.05 first; the
  shared ledger (`per-trade-2026-12/test/credits.ndjson`) stops at 900,000.

## 1. Corrected first-minute calculation (every version)
pf-hype-1 inputs "k minutes ago" (k = 1, 5) use the last recorded snapshot at or before that moment. If there is none,
because the coin was younger than k minutes or because its first snapshot (about 62 s after launch) came after that
moment, the **launch values** are used: SOL in the curve = the creator's launch buy, market cap = the launch market cap.
This is `scripts/lib/pfhype1Offline.ts` `featureRows`, unchanged. (The live recorder used its first snapshot instead, so
the 1-minute rise read 1x at the first snapshot.) No version uses the live `hype1` field. pf-hype-0 uses the recorded
`hype` field; its 5-minute look-back already falls back to launch values for coins under 5 minutes old.

## 2. Signal, entry, win and trade (snapshot data)
- **Signal:** the first snapshot row, at age 24 h or less, at which the rule holds. One signal per coin.
- **Entry:** 60 s after the signal: the first snapshot in [signal + 60 s, + 1 min] (+ 5 min after age 1 h), else the
  carried-forward market cap at signal + 60 s (`study1Core.entryAfter`, unchanged). Entry value e.
- **Win: 2x before falling 60%, within 1 hour.** Walking the snapshot rows after the entry in time order, up to entry +
  60 min: the first row with market cap >= 2e is a win; the first row with market cap <= 0.4e is a loss; neither is no
  win. Snapshots are written on change about once a minute (every 5 minutes after age 1 h), so a move inside one interval
  that reverses before the next snapshot is not seen.
- **Trade:** sell at exactly 2.0 x e on a win (optimistic, as in Study I); on a loss, sell at the market cap of the
  first row at or below 0.4e (its multiple, usually below 0.4); otherwise sell at the carried-forward market cap at
  entry + 60 min. Net return = multiple x (1 - c)^2 - 1, with c = 1.25% per side (low cost) or 5% (high cost), as in
  `per-trade-2026-12/test/RULES.md`.
- **95% ranges:** Wilson for rates; mean +/- 1.96 x sd / sqrt(n) for average trades.
- **24-hour high before entry:** the highest snapshot market cap within 24 h of creation is at or before the entry time.

## 3. Start of the run (exact rule)
For a coin, P(m) = market cap at age m whole minutes, carried forward from the snapshot rows, with P(0) = the launch
market cap, for m = 0 to 1440.
- A **doubling from minute s at minute d** happens when s < d <= s + 60, P(d) >= 2 x P(s), and P(m) > 0.4 x P(s) for
  every m with s < m < d.
- **D** = the earliest minute d at which a doubling (from any s) happens. A coin with a D is a **runner**.
- **Start of the run S** = among the minutes s from which a doubling happens at D, the one with the lowest P(s); if
  several share it, the latest. S is the last minute before the rise began.

## 4. Lookalikes
For a runner W whose run starts at age a = S minutes (clock time T = W's creation + a):
- **Candidates:** complete coins in the same split (days 1-4 or days 5-7) other than W, at the same age a, that did
  **not win**: a signal at their age a (entry 60 s later) is not a win under section 2.
- **Matched on:** market cap at age a within x/÷ 1.25 of W's; curve % at age a within +/- 5 points of W's; clock time at
  age a within +/- 60 minutes of T's time of day (UTC, wrapping at midnight). Age is matched exactly (same minute).
- **Up to 3 per winner,** nearest first by |ln(mc_L / mc_W)| / ln 1.25 + |curve_L - curve_W| / 5 + |tod_L - tod_W| / 60.
  A coin may be a lookalike for several winners, but only once per winner.

## 5. Part 1: are the filters too late? (snapshot data)
- **A:** the current tier 95: SOL in curve >= 70.4, price up >= 2.33x in 1 min, >= 6.23x in 5 min, creator <= 22 coins.
- **B:** A without the 2.33x in 1 minute condition.
- **C:** A without the 6.23x in 5 minutes condition.
- **D:** A with SOL in curve >= 50 instead of 70.4.
- **E:** A with SOL in curve >= 35.
- **F:** B with SOL in curve >= 35.
- **Old:** pf-hype-0 with the same number of picks as A in the same split: the lowest whole-number threshold T at which
  at least that many coins reach a recorded `hype` >= T; its signal is the first row with `hype` >= T. Each version also
  gets a pf-hype-0 at its own count.
- **Measures** (days 1-4, days 5-7, all 7 days): signals and signals per day; for coins signalled by both the version
  and A, the median difference in signal time and the share that fired earlier; median age at signal; how far the
  price had already risen (median entry ÷ launch market cap, and median entry ÷ market cap 5 minutes before the
  signal); the share whose 24-hour high came at or before entry; win rate; average trade at low and high cost.
- **Best version (for Part 2):** among A-F, the highest average trade at high cost on days 1-4 with at least 30 trades
  (tie: more trades). If that is A, Part 2 runs on A alone.

## 6. Part 2: buyers vs sellers (real trades, checked every second)
- **Coins:** every signal of A and of the best version, all 7 days. If the estimate does not fit the credits, a simple
  random sample (seed 20261226), the same share in each split, as large as fits; this is stated.
- **Data:** every curve and pool trade naming the coin with block time in [S - 360 s, S + 900 s] (S = the version's
  signal time, whole seconds), fetched in full, decoded with the per-trade decoder plus the trader's wallet (curve: the
  trade event's user; pool: the event's user field, else the fee payer). Cap 40,000 transactions per coin; capped coins
  are flagged.
- **Conditions at each whole second t in [S, S + 300]:**
  - NB(t) = SOL bought - SOL sold over trades with block time in (t - 60, t].
    **G:** NB(t) > 0 and NB(t) >= NB(t - 60).
  - DB(t) = distinct buying wallets - distinct selling wallets over (t - 60, t].
    **H:** DB(t) > 0 and DB(t) >= DB(t - 300).
  - **I:** G and H.
  - The filtered signal is the first such t; none in [S, S + 300] means no trade. The unfiltered version uses t = S.
- **Entry and outcome on real trades:** entry = the first buy at or after t + 60 s (RULES.md "old entry", no buy within
  5 min: the first trade). Take-profit at exactly 2x entry when a trade of 0.05 SOL or more executes at or above it;
  the stop triggers on the first trade of 0.05 SOL or more at or below 0.4x entry and fills at the first sell at least
  2 s later. Real trades decide up to S + 900 s; after that the snapshot rows decide as in section 2 (stop at the row's
  market cap; time exit at entry + 60 min). Costs as in section 2.
- **Strong buying up to the big sell:** among base signals whose trade has a one-transaction crash inside the
  real-trade data after entry (the first transaction after entry that cuts the price by at least half the entry price
  and contains a sell, as in RULES.md), the number where G held in the 60 s ending the second before that transaction.

## 6a. Part 2a: the best case for an earlier signal (added 26 Dec 2026 at the user's request, before any Part 2 or 2a result was computed)
**Label: "best case, not a real result".** It only includes coins the minute data already caught, and it misses coins
that passed the rule for a few seconds and then failed. It cannot be picked as a final rule in Part 4.
- **Coins:** the A and D coins in the Part 2 fetch (the same random sample; no extra credits).
- **State at each whole second t,** from the last trade with block time at or before t:
  - curve trade: the post-trade virtual SOL v, solved from the trade's SOL amount, executed price and side on the
    constant-product curve with k = 30 SOL x 1,073,000,000 tokens; SOL in curve = v - 30, market cap = v^2 / k x 1e9.
    Checked against the recorder before this was committed: on 446 snapshots of 60 fetched coins, SOL in curve differed
    by a median 0.00 SOL (10th-90th percentile -0.01 to +0.02) and market cap by a ratio of 1.000;
  - pool trade (graduated): market cap = price x 1e9; the curve counts as full;
  - before the coin's creation: the launch values (SOL in curve = the creator's launch buy, market cap = launch market
    cap), as in the corrected first-minute calculation.
- **First second:** the earliest whole second from creation to S + 60 s at which the rule (A or D, with the creator
  limit) holds, with mr1 = market cap now ÷ 60 s earlier and mr5 = now ÷ 300 s earlier. If the fetched window does not
  start at launch (signal more than 360 s after creation), checking starts at S - 60 s, the first second with a full
  5-minute look-back (flagged). If the rule never holds on the trades in that range, the minute signal S is used
  (flagged "not confirmed on trades").
- **Entry:** the first buy at or after the first second + 5 s (a bot) or + 60 s (a person); if none within 5 minutes,
  the first trade. Outcome, costs and fills as in section 6. The minute signal S with the same two entry speeds on the
  same coins is shown beside it.
- **Measures** (A and D; days 1-4, days 5-7, all 7 days): seconds earlier than the minute signal (median, share
  earlier), rise from launch at entry (entry price x 1e9 ÷ launch market cap), win rate, average trade at low and high
  cost. If the best case loses money at low cost at both speeds, the report says so plainly.

## 6b. Credit ceiling for Part 2 (26 Dec 2026, before any Part 2 result)
The Part 2 fetch stops when the ledger total would pass **800,000**, leaving at least 100,000 credits for a clean test
if a rule passes (a clean test of a snapshot rule needs none; the reserve covers real trades for about 80-100 locked
coins). The fetch was stopped at 108 coins (731,307) and resumed with this ceiling; the coins remain a seeded random
order, so the coins fetched are a random sample.

## 6c. Data-quality finding and sensitivity check (added 26 Dec 2026 after the primary Part 4 check)
**Found while running Part 2:** for some coins the recorder's "curve" address is not the coin's bonding curve (one
address held Create transactions of several coins), so their snapshots read another account and show impossible values
(SOL in curve up to 10.7 billion, market cap up to 3.1e10 SOL; a curve graduates at about 85 SOL). 256 coins in the
18-26 Dec files have such a row; 13 of the 150 tier-95 signals (11 on days 1-4, 2 on days 5-7) and 1 of the 76 live
Study III tier-95 signals are among them. Their trades cannot be fetched (8 coins of the Part 2 sample).
- **The primary results stay as committed** (Parts 1, 3, 4 with these coins included; Part 2 and 2a leave out coins
  with no decodable trade).
- **Sensitivity check, labelled post hoc:** Parts 1, 3 and 4 re-run with V2_EXCLUDE_BAD=1, which drops every coin
  with a row where SOL in curve > 200 or market cap > 1e6 SOL. Part 4 re-selects on days 1-4 under the same rule and
  commits selected-clean.json before its days 5-7 check. Outputs carry the suffix -clean. Its versions are counted
  in the total tried. If the decision differs from the primary result, the report says so and gives both.

## 7. Part 3: winners vs lookalikes
- **Winners:** runners whose run starts at age 2 to 120 minutes (runners outside that range are counted, not matched).
  Lookalikes as in section 4.
- **Clues at S - k minutes, k = 1, 3, 5, 10** (only where S - k is at least 2 minutes of age), from the recorder's
  per-snapshot trade-feed summary, carried forward; snapshots flagged as partial trade data are left out:
  1. buying speed: SOL bought in the minute before;
  2. number of buyers so far;
  3. average buy size: SOL bought so far ÷ buyers so far;
  4. biggest buyers' share: the top 3 wallets' share of SOL bought;
  5. creator's number of coins;
  6. creator's launch buy (SOL);
  7. SOL sold by the creator so far;
  8. bot wallets among buyers so far;
  9. snipers (buys in the creation slot or the next two);
  10. Telegram: distinct approved channels (TG1-TG19) that had called the coin by then.
- **Effect:** matched AUC = the share of (winner, its lookalike) pairs where the winner's value is higher, ties counting
  half; 0.5 means no difference. 95% range by bootstrap over winners (2,000 resamples, seed 20261226), corrected for
  the 40 tests (each range at 1 - 0.05/40, Bonferroni). A clue **passes** on days 1-4 if its corrected range excludes
  0.5; every clue is then checked on days 5-7 the same way. Ranked by distance from 0.5 on days 1-4; all 40 shown.
- **Smart wallets:** coins past 10% of the curve at age 5 min, days 5-7 (the 499-wallet list, SHA-256 25b2cb45..., was
  learned on days 1-4; checksum verified before use). Early buyers = distinct wallets whose first buy came by age 5 min
  (buyers files). Smart = a listed wallet among them. Outcome: 2x from the age-5-minute value within 24 h (as in the
  Study III test), and the version 2 win with the signal at age 5 min. Compared within strata of the exact early-buyer
  count: Mantel-Haenszel risk ratio with 95% range, plus the count-matched rates. Days 1-4 shown as in-sample.
- **Five pairs:** the first five winners by run-start time on days 1-4 with S at least 10 minutes and a lookalike,
  each with its nearest lookalike, at S -10, -5, -3, -1, 0, +5, +15, +30, +60 min: market cap ÷ market cap at S,
  buyers, SOL bought per minute, top-3 share, Telegram channels.

## 8. Part 4: choose and check
- **Candidates** (all evaluated on days 1-4, snapshot data):
  - A-F (6);
  - each of A-F with the recorder-based form of G, H and I (18), computed at snapshot times from the trade-feed summary:
    NBr = change in (SOL bought - SOL sold) over the last 60 s, Gr: NBr > 0 and NBr >= the same over the 60 s before;
    Hr: (new buyers - new sellers) over the last 60 s > 0 and >= the same 5 minutes earlier; Ir: both. Signal = the first
    snapshot at or after the base signal, within 300 s, where it holds. (The summary counts new wallets, not every
    active wallet, so Hr approximates H; Part 2 reports the real-trade form.)
  - for each clue that passes in Part 3: A and the best Part 1 version, each plus the clue at the signal moment, cut at
    the 20/40/60/80% points of that clue among the base's days 1-4 signals, in the direction winners differed (8 per
    passing clue).
- **Selection:** the 3 candidates (at most) with the highest average trade at high cost on days 1-4 among those with at
  least 30 trades; tie: more trades. Written to `selected.json` and committed before they are run on days 5-7.
- **Check:** each selected rule over every complete coin on days 5-7, next to A and pf-hype-0 at the rule's count.
- **Versions tried:** every rule evaluated on days 1-4 is counted and the total reported.

## 9. Decision rule (fixed by the user)
A rule goes on to the clean test only if, on days 5-7, it **beats both A and pf-hype-0** and its **average trade is
above zero at low cost**. "Beats" is fixed here as a higher win rate (section 2) than A and than pf-hype-0 at the same
number of picks. This is a screening gate before the clean test, so it uses the point estimates; the report gives the
95% ranges and a two-proportion test for each comparison, and says whether the strict reading (non-overlapping ranges)
would also pass. If no rule passes, the report says plainly that the trading signal should stop, and Section 4.6 of
the protocol applies: if pf-hype-0, or its tuned successor, shows no significant lift on the held-out days, HypedCoin
does not market hype prediction and focuses on safety and legitimacy, including Telegram scam detection.

## 10. Size of the clean test
For each rule that passes (or, if none, for A against pf-hype-0 as a reference): the number of days of locked coins
needed for 80% power at the 5% level (two-sided two-proportion test against pf-hype-0 at equal counts), if the true
difference equals the days 5-7 estimate, given the rule's signals per day on days 5-7; and the days needed for its
average trade's 95% range to exclude zero at the days 5-7 mean and spread.
