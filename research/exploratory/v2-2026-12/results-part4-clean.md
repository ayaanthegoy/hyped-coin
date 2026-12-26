# Version 2, Part 4: the selected rules on days 5-7 (exploratory; days 5-7 partly seen before)

Every complete coin created on days 5-7 (56764). Rules fixed on days 1-4 and committed before this run (selected-clean.json). Decision rule: a rule goes on to the clean test only if its win rate beats both A and pf-hype-0 (same number of picks) on days 5-7 **and** its average trade at low cost is above zero.

| Rule | Trades | Per day | Win rate | 95% range | Avg trade, low | 95% range (low) | Avg trade, high | A: win rate | pf-hype-0 (same picks): win rate | vs A (p) | vs pf-hype-0 (p) | Beats A | Beats pf-hype-0 | Low cost > 0 | **Passes** |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D+bot wallets among buyers <= q20 | 10 | 3.3 | 20.0% | 5.7 to 51.0 | -31.4% | -77.8 to 15.0 | -36.5% | 21.7% (n 60) | 38.5% (n 26) | 0.91 | 0.29 | no | no | no | **no** |
| D+biggest 3 buyers' share of SOL bought >= q40 | 72 | 24.0 | 23.6% | 15.3 to 34.6 | -24.8% | -43.4 to -6.2 | -30.4% | 21.7% (n 60) | 21.0% (n 442) | 0.79 | 0.62 | yes | yes | no | **no** |
| D+bot wallets among buyers <= q40 | 31 | 10.3 | 25.8% | 13.7 to 43.2 | -5.8% | -34.1 to 22.5 | -12.8% | 21.7% (n 60) | 29.4% (n 34) | 0.66 | 0.75 | yes | no | no | **no** |

**No rule passes.** Under the decision rule fixed in advance, the trading signal should stop, and Section 4.6 of the protocol applies.
