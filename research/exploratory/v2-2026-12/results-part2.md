# Version 2, Part 2: buyers vs sellers, checked every second on real trades (exploratory)

**Sample.** 165 of the 304 coins signalled by A or D (84 of A's 150), a random sample: coins were fetched in a seeded random order until the credit ceiling (Part 2 fetch 198,530 credits plus 3,640 for the count; ledger total 795,827 of 900,000). **8 of them had no decodable trade** because the recorder's curve address for them was not their bonding curve (8 of these also show impossible snapshot values: recorder artefacts); they are left out. Evaluated: 157 coins (76 of A's), days 1-4: 92, days 5-7: 65. 0 coin(s) left out of Part 2 because the 40,000-transaction cap ended their data before the conditions or entry could be checked.

G: over the last 60 s, SOL bought minus SOL sold is positive and not lower than in the 60 s before. H: over the last 60 s, distinct buyers minus distinct sellers is positive and not lower than 5 minutes earlier. I: both. Checked every second from the signal to 5 minutes after; buy 60 s after the first second it holds (first buy). Win = 2x before falling 60% within 1 hour, on real trades to 15 minutes after the signal and snapshots after that. Costs 1.25% / 5% per side.

## days 1-4

| Version | Filter | Coins | Fired | Median wait after signal | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | Same coins without the filter: win rate | avg high |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | none | 43 | 43 | 0 s | 25.6% | 14.9 to 40.2 | -16.3% | -22.6% | -43.2 to -2.0 |  |  |
| A | G | 43 | 43 | 0 s | 25.6% | 14.9 to 40.2 | -16.3% | -22.5% | -43.1 to -1.9 | 25.6% | -22.6% |
| A | H | 43 | 43 | 0 s | 25.6% | 14.9 to 40.2 | -16.4% | -22.6% | -43.2 to -2.0 | 25.6% | -22.6% |
| A | I | 43 | 43 | 0 s | 25.6% | 14.9 to 40.2 | -16.3% | -22.5% | -43.1 to -1.9 | 25.6% | -22.6% |
| D | none | 92 | 92 | 0 s | 31.5% | 22.9 to 41.6 | -7.0% | -14.0% | -28.6 to 0.6 |  |  |
| D | G | 92 | 92 | 0 s | 30.4% | 22.0 to 40.5 | -7.9% | -14.7% | -29.2 to -0.3 | 31.5% | -14.0% |
| D | H | 92 | 92 | 0 s | 31.5% | 22.9 to 41.6 | -7.0% | -14.0% | -28.6 to 0.6 | 31.5% | -14.0% |
| D | I | 92 | 90 | 0 s | 31.1% | 22.5 to 41.3 | -6.9% | -13.8% | -28.5 to 0.8 | 32.2% | -12.3% |

## days 5-7

| Version | Filter | Coins | Fired | Median wait after signal | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | Same coins without the filter: win rate | avg high |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | none | 33 | 33 | 0 s | 18.2% | 8.6 to 34.4 | -25.4% | -30.9% | -54.6 to -7.3 |  |  |
| A | G | 33 | 33 | 0 s | 15.2% | 6.7 to 30.9 | -31.2% | -36.3% | -59.2 to -13.4 | 18.2% | -30.9% |
| A | H | 33 | 33 | 0 s | 15.2% | 6.7 to 30.9 | -31.2% | -36.3% | -59.2 to -13.4 | 18.2% | -30.9% |
| A | I | 33 | 33 | 0 s | 15.2% | 6.7 to 30.9 | -31.2% | -36.3% | -59.2 to -13.4 | 18.2% | -30.9% |
| D | none | 65 | 65 | 0 s | 23.1% | 14.5 to 34.6 | -21.6% | -27.4% | -44.6 to -10.3 |  |  |
| D | G | 65 | 64 | 0 s | 21.9% | 13.5 to 33.4 | -23.6% | -29.3% | -46.5 to -12.1 | 23.4% | -26.5% |
| D | H | 65 | 65 | 0 s | 21.5% | 13.3 to 33.0 | -24.5% | -30.1% | -47.1 to -13.1 | 23.1% | -27.4% |
| D | I | 65 | 64 | 0 s | 21.9% | 13.5 to 33.4 | -23.6% | -29.3% | -46.5 to -12.0 | 23.4% | -26.5% |

## all 7 days

| Version | Filter | Coins | Fired | Median wait after signal | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | Same coins without the filter: win rate | avg high |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | none | 76 | 76 | 0 s | 22.4% | 14.5 to 32.9 | -20.3% | -26.2% | -41.7 to -10.7 |  |  |
| A | G | 76 | 76 | 0 s | 21.1% | 13.4 to 31.5 | -22.8% | -28.5% | -43.8 to -13.2 | 22.4% | -26.2% |
| A | H | 76 | 76 | 0 s | 21.1% | 13.4 to 31.5 | -22.8% | -28.5% | -43.9 to -13.2 | 22.4% | -26.2% |
| A | I | 76 | 76 | 0 s | 21.1% | 13.4 to 31.5 | -22.8% | -28.5% | -43.8 to -13.2 | 22.4% | -26.2% |
| D | none | 157 | 157 | 0 s | 28.0% | 21.6 to 35.5 | -13.1% | -19.5% | -30.7 to -8.4 |  |  |
| D | G | 157 | 156 | 0 s | 26.9% | 20.6 to 34.4 | -14.3% | -20.7% | -31.8 to -9.7 | 28.2% | -19.1% |
| D | H | 157 | 157 | 0 s | 27.4% | 21.0 to 34.8 | -14.3% | -20.7% | -31.8 to -9.5 | 28.0% | -19.5% |
| D | I | 157 | 154 | 0 s | 27.3% | 20.9 to 34.8 | -13.8% | -20.2% | -31.4 to -9.0 | 28.6% | -18.2% |

## Crashes with strong buying right up to the big sell

A one-transaction crash (one transaction with a sell that cuts the price by at least half the entry price, RULES.md section 7) happened after the entry, inside the real-trade data, in 38 of 157 D trades and 16 of 76 A trades. **In 18 of the 38 D crashes (47.4%), net buying (G) held in the minute right before the big sell**; buyers outnumbering sellers (H) held in 21 (55.3%); both in 9. A: G 8 of 16 (50.0%), H 7, both 3.

Check: snapshot market cap ÷ last trade price x 1e9 at the signal: median 1.000 (10th-90th percentile 0.954-1.023, 157 coins).
