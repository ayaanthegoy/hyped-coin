# Version 2, Part 4: the selected rules on days 5-7 (exploratory; days 5-7 partly seen before)

Every complete coin created on days 5-7 (56845). Rules fixed on days 1-4 and committed before this run (selected.json). Decision rule: a rule goes on to the clean test only if its win rate beats both A and pf-hype-0 (same number of picks) on days 5-7 **and** its average trade at low cost is above zero.

| Rule | Trades | Per day | Win rate | 95% range | Avg trade, low | 95% range (low) | Avg trade, high | A: win rate | pf-hype-0 (same picks): win rate | vs A (p) | vs pf-hype-0 (p) | Beats A | Beats pf-hype-0 | Low cost > 0 | **Passes** |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D+average buy size (SOL) >= q80 | 14 | 4.7 | 28.6% | 11.7 to 54.6 | +5.5% | -33.2 to 44.3 | -2.3% | 21.0% (n 62) | 38.5% (n 26) | 0.54 | 0.53 | yes | no | yes | **no** |
| D+biggest 3 buyers' share of SOL bought >= q40 | 74 | 24.7 | 23.0% | 14.9 to 33.7 | -24.2% | -42.3 to -6.1 | -29.8% | 21.0% (n 62) | 21.1% (n 446) | 0.78 | 0.71 | yes | yes | no | **no** |
| D+biggest 3 buyers' share of SOL bought >= q60 | 47 | 15.7 | 27.7% | 16.9 to 41.8 | -5.1% | -28.0 to 17.8 | -12.2% | 21.0% (n 62) | 25.9% (n 54) | 0.42 | 0.84 | yes | yes | no | **no** |

**No rule passes.** Under the decision rule fixed in advance, the trading signal should stop, and Section 4.6 of the protocol applies.
