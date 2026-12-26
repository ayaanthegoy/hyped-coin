# Final rule, days 5-7: FAIL

Coins: 19193 (standard, complete, no impossible values, created 22 Dec 06:00 to 25 Dec 06:00 UTC).

| Group | Trades | Win rate (95% range) | Average, low cost (95% range) | Average, high cost (95% range) |
|---|---|---|---|---|
| Locked rule | 39 | 28.2% (16.5 to 43.8) | -10.5% (-33.8 to 12.9) | -17.1% (-38.8 to 4.5) |
|   day 5 | 16 | 31.3% (14.2 to 55.6) | -4.2% (-41.5 to 33.0) | -11.4% (-45.8 to 23.1) |
|   day 6 | 15 | 26.7% (10.9 to 52.0) | -8.7% (-45.3 to 27.8) | -15.5% (-49.3 to 18.3) |
|   day 7 | 8 | 25.0% (7.1 to 59.1) | -26.1% (-83.9 to 31.6) | -31.6% (-85.1 to 21.8) |
| A (tier 95) | 60 | 21.7% (13.1 to 33.6) | -28.0% (-47.7 to -8.2) | -33.3% (-51.6 to -15.1) |
| pf-hype-0 at exactly 39 (threshold 93; 1 of 16 tied coins taken) | 39 | 28.2% (16.5 to 43.8) | -7.9% (-29.7 to 14.0) | -14.7% (-35.0 to 5.5) |
| pf-hype-0 with every tied coin (threshold 93; not deciding) | 54 | 25.9% (16.1 to 38.9) | -10.6% (-28.9 to 7.6) | -17.3% (-34.2 to -0.4) |

Checks: atLeast30Trades yes; winRateAboveA yes; winRateAbovePfHype0SameCount NO; avgNetLowAboveZero NO.

Information only: 1 of 39 trades bought at or below half of the highest market cap in the 60 s before the buy (1 at or below 0.4x); 24 bought below the price at the rule's row.


## Notes
- **Verdict: FAIL.** Two of the four conditions were not met.
  - The win rate equals pf-hype-0's at the same count (28.2% each) and is not higher.
  - The average at low cost is below zero (−10.5%).
  - Under PLAN.md the trading-signal work ends. The locked coins were not opened.
- **How the rule was found.** Per the user, about 60,000 simple rules and 5 models were tried on days 1-4 before this
  rule was chosen. On days 1-4 it gave 77 trades, 35.1% wins, +9.48% at low cost and +1.32% at high cost.
- **Days 5-7 are not a clean check.** A's and pf-hype-0's results there had been seen in version 2.
- **pf-hype-0 at exactly 39.** All 39 coins are from day 5: the highest pf-hype-0 peaks were recorded that day.
  Threshold 93; 23 coins above it and 1 of the 16 tied coins, taken by which reached 93 first.
- **Checks.** The rule's 39 trades, recomputed from the raw snapshots, match the file (0 mismatches). The days 5-7
  file's SHA-256 matches `manifest-days5-7.json`.
- **p-values, one-sided, reported but not deciding.** Win rate vs A 0.23; win rate vs pf-hype-0 0.50; average at low
  cost above zero 0.81.
- **Information only (not part of the pass mark).** 1 of the 39 trades bought at or below half of the highest market
  cap in the 60 s before the buy; it also falls in the 0.4x count, and it was not a win. 24 of the 39 bought below the
  price at the rule's row.
