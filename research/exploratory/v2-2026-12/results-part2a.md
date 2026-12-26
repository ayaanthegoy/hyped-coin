# Version 2, Part 2a: the best case for an earlier signal — BEST CASE, NOT A REAL RESULT

**Best case, not a real result.** Only coins the minute data already caught are included, and coins that passed the rule for a few seconds and then failed are missed, so this flatters the earlier signal. It cannot be picked as a final rule in Part 4.

**Sample.** 165 of the 304 coins signalled by A or D (84 of A's 150), a random sample: coins were fetched in a seeded random order until the credit ceiling (Part 2 fetch 198,530 credits plus 3,640 for the count; ledger total 795,827 of 900,000). **8 of them had no decodable trade** because the recorder's curve address for them was not their bonding curve (8 of these also show impossible snapshot values: recorder artefacts); they are left out. Evaluated: 157 coins (76 of A's), days 1-4: 92, days 5-7: 65.

Each rule (A, D) checked every second from launch on real trades (SOL in curve and market cap from the curve maths, checked against the recorder: median difference 0.00 SOL, ratio 1.000). Buy 5 s after the first second it holds (a bot) or 60 s after (a person); the minute signal with the same two speeds on the same coins is shown beside it. Win = 2x before falling 60% within 1 hour. Costs 1.25% / 5% per side.

## days 1-4

| Version | Coins | Seconds earlier than the minute signal (median; share earlier) | Signal | Buy after | Trades | Rise from launch at entry (median) | Win rate | 95% range | Avg trade, low cost | 95% range (low) | Avg trade, high cost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 43 | 44 s; 93% | first second (best case) | 5 s | 43 | 12.2x | 30.2% | 18.6 to 45.1 | -16.3% | -40.0 to 7.5 | -22.5% |
| A | 43 |  | first second (best case) | 60 s | 43 | 11.5x | 27.9% | 16.7 to 42.7 | -11.9% | -34.4 to 10.6 | -18.5% |
| A | 43 |  | minute signal | 5 s | 43 | 12.0x | 25.6% | 14.9 to 40.2 | -18.9% | -41.3 to 3.5 | -25.0% |
| A | 43 |  | minute signal | 60 s | 43 | 11.2x | 25.6% | 14.9 to 40.2 | -16.3% | -38.6 to 5.9 | -22.6% |
| D | 92 | 45 s; 93% | first second (best case) | 5 s | 92 | 10.1x | 38.0% | 28.8 to 48.3 | -6.2% | -23.3 to 11.0 | -13.2% |
| D | 92 |  | first second (best case) | 60 s | 92 | 9.5x | 32.6% | 23.9 to 42.7 | -8.8% | -24.9 to 7.4 | -15.6% |
| D | 92 |  | minute signal | 5 s | 92 | 9.7x | 34.8% | 25.8 to 44.9 | -7.9% | -24.4 to 8.6 | -14.8% |
| D | 92 |  | minute signal | 60 s | 92 | 8.9x | 31.5% | 22.9 to 41.6 | -7.0% | -22.8 to 8.7 | -14.0% |

## days 5-7

| Version | Coins | Seconds earlier than the minute signal (median; share earlier) | Signal | Buy after | Trades | Rise from launch at entry (median) | Win rate | 95% range | Avg trade, low cost | 95% range (low) | Avg trade, high cost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 33 | 28 s; 88% | first second (best case) | 5 s | 33 | 12.0x | 30.3% | 17.4 to 47.3 | -13.6% | -41.4 to 14.2 | -20.1% |
| A | 33 |  | first second (best case) | 60 s | 33 | 11.5x | 24.2% | 12.8 to 41.0 | -17.3% | -44.5 to 9.8 | -23.5% |
| A | 33 |  | minute signal | 5 s | 33 | 11.8x | 27.3% | 15.1 to 44.2 | -19.1% | -46.5 to 8.3 | -25.1% |
| A | 33 |  | minute signal | 60 s | 33 | 11.4x | 18.2% | 8.6 to 34.4 | -25.4% | -50.9 to 0.1 | -30.9% |
| D | 65 | 37 s; 92% | first second (best case) | 5 s | 65 | 8.2x | 40.0% | 29.0 to 52.1 | -1.9% | -22.5 to 18.7 | -9.2% |
| D | 65 |  | first second (best case) | 60 s | 65 | 9.4x | 29.2% | 19.6 to 41.2 | -14.8% | -34.6 to 5.1 | -21.1% |
| D | 65 |  | minute signal | 5 s | 65 | 8.8x | 35.4% | 24.9 to 47.5 | -8.9% | -29.1 to 11.3 | -15.6% |
| D | 65 |  | minute signal | 60 s | 65 | 10.2x | 23.1% | 14.5 to 34.6 | -21.6% | -40.2 to -3.0 | -27.4% |

## all 7 days

| Version | Coins | Seconds earlier than the minute signal (median; share earlier) | Signal | Buy after | Trades | Rise from launch at entry (median) | Win rate | 95% range | Avg trade, low cost | 95% range (low) | Avg trade, high cost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 76 | 34 s; 91% | first second (best case) | 5 s | 76 | 12.1x | 30.3% | 21.1 to 41.3 | -15.1% | -33.1 to 2.8 | -21.5% |
| A | 76 |  | first second (best case) | 60 s | 76 | 11.5x | 26.3% | 17.7 to 37.2 | -14.3% | -31.5 to 3.0 | -20.6% |
| A | 76 |  | minute signal | 5 s | 76 | 11.9x | 26.3% | 17.7 to 37.2 | -19.0% | -36.3 to -1.7 | -25.0% |
| A | 76 |  | minute signal | 60 s | 76 | 11.3x | 22.4% | 14.5 to 32.9 | -20.3% | -37.0 to -3.6 | -26.2% |
| D | 157 | 43 s; 93% | first second (best case) | 5 s | 157 | 9.2x | 38.9% | 31.6 to 46.7 | -4.4% | -17.5 to 8.7 | -11.5% |
| D | 157 |  | first second (best case) | 60 s | 157 | 9.5x | 31.2% | 24.5 to 38.8 | -11.3% | -23.8 to 1.2 | -17.9% |
| D | 157 |  | minute signal | 5 s | 157 | 9.2x | 35.0% | 28.0 to 42.8 | -8.3% | -21.1 to 4.5 | -15.1% |
| D | 157 |  | minute signal | 60 s | 157 | 9.3x | 28.0% | 21.6 to 35.5 | -13.1% | -25.1 to -1.0 | -19.5% |

Flags (D, all 7 days): 8 coin(s) where the rule never held on the trades (minute signal used); 14 coin(s) whose fetched window did not start at launch (checked from 60 s before the minute signal).

**Even this best case loses money at low cost at both speeds, for A and for D. Firing earlier with these rules does not rescue the signal.**
