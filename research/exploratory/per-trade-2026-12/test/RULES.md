# Per-trade re-test of the 28-model rule grid: rules (fixed before any run)

**EXPLORATORY.** Study I coins only (tier 95; days 1–4 = 9–12 Dec, days 5–8 = 13–16 Dec). No Study III coin is fetched
or analysed. No server change. On-chain data from Helius (free plan), read-only.

These rules were committed before the pilot or any run. The only changes from `research/exploratory/rule-sets-2026-12/`
are the price data and the fill rules below. Models, costs, tiers, signals and the winner rule are unchanged.

## 1. Coins and signals
- **Signals:** the 201 tier-95 signals in `rule-sets-2026-12/signals-days1-4.json` (98) and `signals-days5-8.json` (103).
  For each: signal time S, signal market cap p0 (recorded curve row, exact on-chain) and real SOL in the curve (zone check).
- **Tier 90+:** not run. The per-trade plan covered the 201 tier-95 coins, and the winner rule uses tier 95 only.

## 2. Trades and prices
- **Addresses:** the bonding-curve account until graduation, then the PumpSwap pool created by the coin's migrate
  transaction. Same method as `HELIUS.md`; it found the pool for 103 of 103 coins in the doubled check.
- **Trades:** pump.fun TradeEvent (curve) and PumpSwap BuyEvent/SellEvent (pool) for this coin, in successful
  transactions only.
  - On-chain order: slot, then position in the block, then event order inside the transaction.
  - Non-trades (failed transactions, bot transactions that don't swap, other coins) are dropped.
  - Liquidity events (migrate, create pool, deposit, withdraw) are listed separately.
- **Price = the price each trade actually executed at, before fees.**
  - Curve: SOL amount ÷ token amount from the TradeEvent.
  - Pool buy: SOL that went into the pool's pricing (event field `user_quote_amount_in`: quote in, net of the LP,
    protocol and creator fees) ÷ tokens out.
  - Pool sell: gross SOL out before fees (`quote_amount_out`) ÷ tokens in.
  - Market cap = price × 1e9 (pump.fun supply).
  - The vault ratio is not used (`HELIUS.md`: PumpSwap does not trade at it).
- **Fees are counted once.** Prices are before fees, and the model costs are the only charge, as before: 1.25% (low)
  or 5% (high) per side, net = Σ fraction × exit multiple × (1 − c)² − 1.
  For reference, the real fees are about 1.25% on the curve and 1.2% on the pool, so "low" is about the fees alone.
- **Order size and price impact:** assumed small (0.5 SOL or less).
  - Our own impact is not modelled beyond the cost charge.
  - Market orders fill at the executed price of a real trade.
  - Limit orders fill at their level.
  - The busier the coin, the more realistic this is. On thin pools a real 0.5 SOL order would move the price more.
- **Tiny trades:** stops, trailing stops and take-profits are triggered only by trades of **0.05 SOL or more**
  (pre-fee SOL amount). This is the main variant.
  - The same run without the filter is reported as a variant.
  - Entries and timed sells are not filtered.

## 3. Data fetched per coin
- **A. Every trade from S to S + 15 min,** curve and pool, in time order, capped at **30,000 transactions**.
  - A coin that hits the cap is flagged **busy** and kept. Its coverage then ends at the last fetched transaction.
- **B. Checkpoints every 15 min** from S + 15 min to S + 24 h 15 min: the price of the last trade at or before each
  checkpoint (newest first, up to 100 transactions per call). They stop once nothing is left to track: no position
  open or pending and both crash levels reached. After that point they would change nothing.
- **C. Near-level windows** after A's coverage.
  - Known price points are the recorded snapshots (1 a minute in the first hour, 1 every 5 minutes after) plus the
    checkpoints.
  - The stretch between two consecutive known points (values v1, v2) is **flagged** when any active level lies in
    [0.9 × min(v1, v2), 1.1 × max(v1, v2)]. **"Near" means within 10%**, because step 1 found snapshots within 10% of
    real trades on 44 of 48 checks. "Crosses" means the level lies between v1 and v2.
  - For a flagged stretch, every trade from 60 s before it to 60 s after it is fetched, capped at **10,000
    transactions per stretch and 50,000 per coin**. A coin hitting either cap is flagged **busy**.
  - **Active levels** come from every position still open (28 models × 2 speeds × 2 filter variants):
    - its stop;
    - its take-profit(s);
    - the scale-out hard stop;
    - the trailing level (0.75 × the highest qualifying price seen);
    - plus the crash-tracking levels 0.8 and 0.25 × the old entry price (2 s), until each is reached.
- **D. Point fetches.** For timed exits (20 min, 1 h, 24 h after entry) and for any fill not inside fetched trades:
  trades from that time forward, up to 100 transactions, plus up to 2 more pages if no qualifying trade is found.
- **Unobserved stretches:** no exit is assumed there.
  - If a known point shows a level already passed, but no fetched trade passed it (only possible after a cap), the
    exit fills at that known point's price, marked **approximate**.
  - Exits that can only be filled this way are counted and reported.

## 4. Entries (two speeds: delay d = 2 s "bot" and 30 s "human"; block times are whole seconds)
- **Old entry:** the first buy (any size) at or after S + 60 s. If there is no buy within 5 min, the first trade of
  either side. As specified, it is the same at both speeds.
- **New entry:**
  - Real SOL in the curve at the signal must be in the 70.4–78 zone, otherwise "outside zone".
  - A limit buy at 0.8 × p0 is live from S + d until S + 4 min.
  - The first trade (any side, any size) executing at or below 0.8 × p0 in that time decides the result:
    - if it executed below 0.65 × p0, the result is "gapped past limit" (no trade);
    - otherwise the order fills at 0.8 × p0, at that trade's time.
  - No such trade means "not filled".

## 5. Exits (each position separately; trades processed in on-chain order)
- Exit orders are live from the entry fill time + d.
- **Stop** (grid stop, scale-out hard stop at 0.75 × entry):
  - Trigger: the first qualifying trade (0.05 SOL or more) executing at or below the level.
  - Fill: the executed price of the **first sell** whose block time is at least trigger time + d. If there is no sell
    within 10 min, the first trade of either side. If there is no trade before tracking ends, the last trade price.
- **Take-profit (limit):** fills at exactly its level when a qualifying trade (either side) executes at or above it.
- **Order inside one trade:** stop (trailing if TP2 has filled), then time exit, then take-profits, then the
  highest-price update. This is the same order as the minute rules.
- **Scale-out models C and D:**
  - 50% at 1.35;
  - 35% at 2.0;
  - the remaining 15% with a trailing stop 25% below the highest qualifying trade price since entry, active once TP2
    has filled;
  - a hard stop at 0.75 × entry on whatever is held before TP2;
  - a time exit at entry + 20 min if TP1 has not filled.
  - Market exits fill like a stop: the first sell at least d after the trigger.
- **Timed sells** (A and B at 1 h; the 24 h exit; the scale-out time exit): the first sell whose block time is at
  least trigger + d. If there is no trade within 1 h after the 24 h point, the last trade price before it (marked).
- **Graduation needs no special case.** Trades on the curve and in the pool are one price series.

## 6. Results and winner
- **Per model, speed (2 s, 30 s), cost (low, high) and filter variant:**
  - trades, skip reasons, win rate, median, average, worst 10%;
  - bootstrap 95% range (10,000 resamples, fixed seed);
  - equal-stake total and worst drawdown;
  - exit counts, and approximate exits.
- **All coins and without busy coins:** both reported.
- **Minute data vs per-trade data,** side by side for all 28 models: tier 95, both costs (minute results from
  `rule-sets-2026-12/results-days*.json`).
- **Winner (fixed now):** days 1–4, tier 95, high cost, 2 s, tiny-trade filter on, all coins, at least 30 trades,
  highest average trade; a tie goes to the smaller worst drawdown.
  - Written to `winner.json` (the script refuses if it exists) and committed before days 5–8 are fetched.
  - The days 5–8 run refuses unless `winner.json` is committed and unchanged.
- **Days 5–8** are labelled **"previously seen, not a clean test"**, because those days were already used in earlier
  exploratory work. The clean check is one run on the Study III week, after the pre-registered analysis (after
  19:00 NZ, 26 Dec).

## 7. Crash speed (trades that lost 75% or more)
- **Big loser:** a coin whose price falls to 0.25 × the old entry price (2 s) or below within 24 h of entry, on
  qualifying trades.
- **Time from −20% to −75%:** the first qualifying trade at or below 0.8 × entry, to the first at or below 0.25 ×
  entry. Measured only when both moments fall inside fetched trades; otherwise counted as "not fully observed".
- **Single transaction:** the price of the last trade before a transaction, minus the price of the first trade after
  it, is at least 0.5 × entry.
- **Single block:** the last trade in an earlier block, minus the first trade in a later block, across one block, is
  at least 0.5 × entry.
- **Average fill of a −50% stop** at 2 s and at 30 s: the mean fill multiple of stop exits in the SL50 models.

## 8. Credits
- **Counter:**
  - starts at **146,677** (Helius dashboard, 25 Dec), leaving 753,323 under the 900,000 cap;
  - append-only (one line per call) with a lock file, so two runs can't overwrite it;
  - every call checks the cap first.
- **Cost rule (Helius docs):**
  - `getTransactionsForAddress`: 10 credits per 100 full transactions returned (minimum 10);
  - signatures only: 10 credits per call.
- **Order:**
  1. The pilot: 10 coins from days 1–4, drawn by a fixed seed (mulberry32, seed 20261225) from the 98 sorted by
     mint. It reports credits only, not model results.
  2. Estimate for all 201 coins:
     - transaction counts for A (signatures only, cheap) for every coin;
     - near-level windows predicted from snapshots, calibrated by the pilot's actual-to-predicted ratio;
     - times **1.05 (5% safety margin)**.
  3. If the estimate fits under what is left: days 1–4, then the winner, a commit, then days 5–8, without stopping.
     If it doesn't fit: stop before starting, and show the options.
