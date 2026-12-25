# EXPLORATORY: per-trade test of the 28 exit models (Study I, tier 95)

Run 25 Dec 2026 on every real trade from Helius (free plan). Rules fixed and committed before any run: [RULES.md](RULES.md).
No Study III coin was fetched and nothing on the server was changed.

## Verdict

**Neither a person nor a bot could be shown to make money.** The winner, locked on days 1–4 and then tested on
days 5–8, lost money there: an average trade of −4.9% at high cost, 2 s (95% range −20.7% to +10.8%).

- **A person** (30 s reaction, high cost of 5% each way) loses: −6.2% per trade on days 5–8.
- **A bot** (2 s, low cost of 1.25% each way) roughly breaks even: +2.8% per trade on days 5–8, with a range of −14.3%
  to +19.7%. That is not a profit anyone could rely on, and days 5–8 were already seen, so it is not a clean test.
- **Speed hardly matters.** Most crashes happen in a single transaction, so a stop fills at the bottom at either speed.
  The locked winner's −60% stop actually filled at about −85% on average.
- **What decides the result is whether a coin doubles before it crashes.** On days 1–4, 65% of trades reached
  +100% first; on days 5–8, only 47% did. Nearly every coin (189 of 201) later fell to a quarter of its entry price.
- **Per-trade prices do not rescue the strategy.** They are a few points better than minute data for most old-entry
  models, because short spikes reach the take-profit between snapshots, but no old-entry model is positive on days 5–8.

## Locked winner: old-TP100-SL60

Buy at the first real buy 60 s or more after the tier-95 signal. Sell everything when a trade of at least 0.05 SOL
prints at +100%, or at the first real sell after a trade of at least 0.05 SOL prints at −60% or lower; otherwise sell
at 24 h. Chosen by the fixed rule (days 1–4, tier 95, high cost, 2 s, at least 30 trades, highest average trade;
14 of 28 models qualified) and committed (dd41990) before any days 5–8 coin was fetched.

| Days | Speed | Cost | Coins | Trades | Win rate | Median | Average | 95% range | Exits |
|---|---|---|---|---|---|---|---|---|---|
| 1–4 (chosen on) | 2 s | high | all | 98 | 65% | +80.5% | **+25.6%** | +10.3% to +40.5% | take-profit 64, stop 30, 24 h 4 |
| 1–4 | 30 s | high | all | 98 | 65% | +80.5% | +25.3% | +9.8% to +40.3% | take-profit 64, stop 30, 24 h 4 |
| 1–4 | 2 s | low | all | 98 | 65% | +95.0% | +35.8% | +19.2% to +51.8% | take-profit 64, stop 30, 24 h 4 |
| 5–8 (previously seen, not a clean test) | 2 s | high | all | 103 | 47% | −13.1% | **−4.9%** | −20.7% to +10.8% | take-profit 48, stop 50, 24 h 5 |
| 5–8 (previously seen, not a clean test) | 30 s | high | all | 103 | 47% | −13.1% | −6.2% | −22.4% to +9.8% | take-profit 48, stop 48, 24 h 7 |
| 5–8 (previously seen, not a clean test) | 2 s | low | all | 103 | 47% | −6.2% | +2.8% | −14.3% to +19.7% | take-profit 48, stop 50, 24 h 5 |

For comparison, the minute-data winner (old-TP100-SL50) averaged +15.7% on days 1–4 and −12.4% on days 5–8. With
per-trade prices the same model averages +25.4% and −3.6%. Full tables, including every speed, cost, filter and
busy-coin combination: [results-days1-4.md](results-days1-4.md), [results-days5-8.md](results-days5-8.md).

## All 28 models: minute data vs per-trade data

Average trade at high cost (5% each way), tiny-trade filter on, all coins. Trade counts are shown where they differ
from the minute data. Every old-entry model traded every signal (98 and 103).

| Model | Days 1–4 minute | Days 1–4 2 s | Days 1–4 30 s | Days 5–8 minute | Days 5–8 2 s | Days 5–8 30 s |
|---|---|---|---|---|---|---|
| old-TP50-SL10 | −0.2% | +4.5% | +5.6% | −10.7% | −9.9% | −9.2% |
| old-TP50-SL20 | +3.3% | +4.8% | +6.9% | −7.7% | −6.3% | −8.1% |
| old-TP50-SL30 | +4.5% | +6.8% | +7.9% | −9.9% | −8.3% | −9.1% |
| old-TP50-SL40 | +6.0% | +8.4% | +8.5% | −9.5% | −7.4% | −8.8% |
| old-TP50-SL50 | +7.6% | +11.7% | +11.4% | −10.8% | −7.4% | −7.6% |
| old-TP50-SL60 | +6.7% | +11.5% | +11.5% | −10.9% | −5.2% | −7.0% |
| old-TP100-SL10 | +4.2% | +11.1% | +11.9% | −9.5% | −7.4% | −5.6% |
| old-TP100-SL20 | +9.0% | +10.3% | +11.9% | −9.5% | −3.0% | −4.4% |
| old-TP100-SL30 | +11.6% | +14.1% | +15.7% | −11.3% | −6.0% | −6.3% |
| old-TP100-SL40 | +15.0% | +20.0% | +20.5% | −10.4% | −6.1% | −6.2% |
| old-TP100-SL50 | +15.7% | +25.4% | +25.0% | −12.4% | −3.6% | −4.8% |
| old-TP100-SL60 **locked** | +14.8% | +25.6% | +25.3% | −12.4% | −4.9% | −6.2% |
| new-TP50-SL10 | −20.9% (4) | −41.4% (17) | −43.6% (13) | −36.9% (4) | −19.4% (17) | −20.6% (10) |
| new-TP50-SL20 | −6.5% (4) | −45.3% (17) | −41.4% (13) | −45.7% (4) | −22.9% (17) | −21.0% (10) |
| new-TP50-SL30 | −6.5% (4) | −39.7% (17) | −47.1% (13) | −45.7% (4) | −23.8% (17) | −26.7% (10) |
| new-TP50-SL40 | −17.8% (4) | −45.0% (17) | −51.9% (13) | −45.7% (4) | −23.8% (17) | −27.2% (10) |
| new-TP50-SL50 | −23.2% (4) | −48.5% (17) | −55.1% (13) | −49.0% (4) | −24.0% (17) | −21.5% (10) |
| new-TP50-SL60 | −23.2% (4) | −43.3% (17) | −49.4% (13) | −49.0% (4) | −26.3% (17) | −23.3% (10) |
| new-TP100-SL10 | −9.6% (4) | −45.6% (17) | −57.3% (13) | −25.6% (4) | −8.8% (17) | −7.0% (10) |
| new-TP100-SL20 | +16.1% (4) | −46.9% (17) | −51.7% (13) | −34.4% (4) | −13.5% (17) | −7.4% (10) |
| new-TP100-SL30 | +16.1% (4) | −43.5% (17) | −57.1% (13) | −34.4% (4) | −12.2% (17) | −8.7% (10) |
| new-TP100-SL40 | +4.7% (4) | −49.2% (17) | −61.9% (13) | −34.4% (4) | −12.7% (17) | −9.1% (10) |
| new-TP100-SL50 | −0.6% (4) | −51.3% (17) | −64.5% (13) | −37.7% (4) | −19.3% (17) | −14.9% (10) |
| new-TP100-SL60 | −0.6% (4) | −36.8% (17) | −48.1% (13) | −37.7% (4) | −21.9% (17) | −16.7% (10) |
| A (old entry, sell at 1 h) | −49.7% | −52.3% | −51.6% | −52.0% | −57.0% | −56.8% |
| B (new entry, sell at 1 h) | −60.2% (4) | −73.5% (17) | −67.8% (13) | +488.6% (4) | +48.0% (17) | −90.8% (10) |
| C (old entry, scale-out) | −4.5% | −2.9% | −2.2% | −20.5% | −18.3% | −19.3% |
| D (new entry, scale-out) | −3.0% (4) | −43.2% (17) | −54.8% (13) | +25.0% (4) | −22.0% (17) | −14.7% (10) |

- New-entry models (new-*, B, D) trigger far more often with per-trade data (17 trades instead of 4), because dips
  into the entry zone between snapshots now show up. They lose on both halves.
- B on days 5–8 at 2 s (+48.0%) rests on one coin that rose about 21× within the hour. At 30 s that entry was missed
  and B averages −90.8%.
- Medians, low cost, and the no-filter and no-busy columns: the results files linked above.

## Busy coins (a fetch cap was hit): with and without

17 coins were flagged busy (9 on days 1–4, 8 on days 5–8) and kept. Removing them makes the winner worse, not better:
+25.6% → +20.1% on days 1–4 (89 coins) and −4.9% → −7.1% on days 5–8 (95 coins). Across all 28 models the median
change is −3.1 points on days 1–4 and −2.8 points on days 5–8. Under these rules the busy coins did better than
average, so leaving them out flatters nothing. No fill relied on an approximate price: no trade fell back to "no price" or "last known price", and
the two capped stretches (days 5–8) did not set any fill.

## Tiny trades under 0.05 SOL: how much the filter changes results

Very little. Turning the filter off raises the average trade by 0.4 points on days 1–4 and 0.9 points on days 5–8
(2 s, high cost, mean across models; largest change 2.5 points). It changed the result of 6 models on days 1–4 and
14 on days 5–8. For the winner: +25.6% with the filter vs +27.4% without on days 1–4, and −4.9% vs −3.2% on days 5–8.
The filter makes results slightly worse, mostly because small trades that touch +100% count when it is off (one
extra take-profit for the winner in each half).

## Crash speed

| | Days 1–4 | Days 5–8 |
|---|---|---|
| Coins | 98 | 103 |
| Fell to 25% of the entry price or lower within 24 h | 93 | 96 |
| Median time from entry to that point | 21.6 min | 15.3 min |
| Median time from −20% to −75% | 0 s (same second) | 0 s (same second) |
| … under 10 s | 62 of 93 | 71 of 96 |
| … 75th percentile | 154 s | 18 s |
| One transaction cut the price by at least half the entry price | 69 of 93 | 73 of 96 |
| One block did | 79 of 93 | 82 of 96 |
| Winner's −60% stop, average fill (2 s / 30 s) | 0.15× / 0.14× entry | 0.16× / 0.13× entry |

In three of the four crashes checked by hand, one sell of 48 to 153 SOL into the pool took the price from near the
entry to below a quarter of it. Smaller bot sells follow in the same block. A stop cannot fire between the
two, at any speed. The coins held up for a while first: about a quarter crashed within 8–11 minutes of the entry.

## Extra check: could the +100% take-profit really be filled?

Added after the days 1–4 results were seen; not pre-registered, and it changes no locked rule. The price usually dips
back under +100% within 2–3 s, so a resting limit order is the assumption to test. Re-pricing every take-profit as a
market sell at the first real sell 2 s or 30 s after the trigger ([tp-check.py](tp-check.py)):

| | Days 1–4, 2 s | Days 1–4, 30 s | Days 5–8, 2 s | Days 5–8, 30 s |
|---|---|---|---|---|
| Take-profits | 64 | 64 | 48 | 48 |
| Median market-sell price vs the +100% level | 1.00 | 1.00 | 1.00 | 1.01 |
| Average trade, locked rule | +25.6% | +25.3% | −4.9% | −6.2% |
| Average trade, take-profit as a delayed market sell | +24.7% | +21.6% | −4.1% | −5.7% |

The price swings around +100% rather than spiking once, so a market sell shortly afterwards gets about the same price.
The take-profit assumption does not drive the result.

## Data and method

- 201 tier-95 signals: 98 on days 1–4 and 103 on days 5–8. 160 coins graduated to the pool within the window and
  41 stayed on the curve. Every coin the recorder saw graduate had its pool found.
- Prices are the executed price of each real trade, before fees, on the curve and in the pool. Fees are counted once,
  in the cost per side. Entries use real buys and exits use real sells where one exists.
- Order size is assumed to be 0.5 SOL or less, and our own price impact is not modelled.
- The old entry assumes a buy within 60 s of the signal. That is achievable for a person watching alerts, but tight.
- Days 5–8 were already used in the minute-data work that designed these 28 models, so they are labelled "previously
  seen, not a clean test".
- Pilot (10 coins from days 1–4): the pool lookup missed one coin (5NTbee) with over 1,000 curve trades just after
  graduation. The fix (wider search, plus a safety net that refetches when a transaction shows a migration) was
  committed (5cf345b) before any results were read.

## Helius credits

| Step | Credits |
|---|---|
| Start (Helius dashboard, 25 Dec) | 146,677 |
| Count pass for the estimate | 21,100 |
| 10-coin pilot (incl. one redo) | 22,250 |
| Days 1–4 (remaining 88 coins) | 119,730 |
| Days 5–8 (103 coins) | 103,290 |
| **Total used** | **413,047** |
| **Left under the 900,000 cap** | **486,953** |

The estimate for the full run was 337,000 including the 5% margin; it used 223,020. The ledger is append-only
([credits.ndjson](credits.ndjson), one line per call, no key). The Helius dashboard may differ slightly from this
count, as it did before.
