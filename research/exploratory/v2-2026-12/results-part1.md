# Version 2, Part 1: are the filters too late? (exploratory)

Study III week, complete coins: 113683 (days 1-4: 56838; days 5-7: 56845). Corrected first-minute calculation for every pf-hype-1 version. Win = 2x before falling 60%, within 1 hour, buying 60 s after the signal (snapshot data). Trade: sell at 2x, at the first snapshot at or below -60%, or at 1 h; cost 1.25% (low) or 5% (high) per side. Days 5-7 have been partly seen before (Study III results), so they are not a clean check.

**24-hour high before entry.** Of the 150 tier-95 signals (corrected calculation), **40 (26.7%)** had already reached their 24-hour high at or before the entry point. For the 76 signals of the live score it was 15 (19.7%).

## days 1-4

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 88 | 22.0 | reference | 1.1 min | 11.9x | 11.77x | 27% (24) | 19.3% | 12.4 to 28.8 | -30.6% | -35.8% | -49.7 to -21.8 | 22.7% (n 207) | -27.7% |
| B: A without 2.33x in 1 min | 144 | 36.0 | +0 s, 1% earlier (n 88) | 2.2 min | 10.7x | 10.73x | 27% (39) | 18.1% | 12.6 to 25.1 | -39.4% | -43.9% | -54.7 to -33.1 | 22.7% (n 207) | -27.7% |
| C: A without 6.23x in 5 min | 167 | 41.8 | +0 s, 9% earlier (n 88) | 1.1 min | 7.2x | 6.73x | 29% (48) | 20.4% | 15.0 to 27.1 | -29.7% | -34.9% | -45.4 to -24.5 | 22.7% (n 207) | -27.7% |
| D: A with 50 SOL in curve | 183 | 45.8 | +0 s, 0% earlier (n 88) | 1.1 min | 9.7x | 9.57x | 30% (54) | 26.8% | 20.9 to 33.6 | -18.1% | -24.2% | -34.5 to -13.9 | 22.7% (n 207) | -27.7% |
| E: A with 35 SOL in curve | 207 | 51.8 | +0 s, 0% earlier (n 88) | 1.1 min | 9.4x | 9.37x | 29% (61) | 27.1% | 21.5 to 33.5 | -18.7% | -24.7% | -34.5 to -15.0 | 22.7% (n 207) | -27.7% |
| F: B with 35 SOL in curve | 340 | 85.0 | +0 s, 1% earlier (n 88) | 2.1 min | 7.8x | 7.78x | 28% (96) | 23.5% | 19.3 to 28.3 | -28.8% | -34.1% | -41.5 to -26.6 | 19.8% (n 379) | -29.9% |
| Old: pf-hype-0, same picks as A | 207 | 51.8 | +103 s, 8% earlier (n 12) | 3.1 min | 4.0x | 4.00x | 33% (68) | 22.7% | 17.5 to 28.9 | -21.9% | -27.7% | -36.4 to -19.0 |  |  |

## days 5-7

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 62 | 20.7 | reference | 2.0 min | 11.5x | 11.74x | 26% (16) | 21.0% | 12.7 to 32.6 | -27.1% | -32.6% | -50.3 to -14.9 | 25.4% (n 63) | -17.2% |
| B: A without 2.33x in 1 min | 123 | 41.0 | +0 s, 0% earlier (n 62) | 3.0 min | 9.5x | 9.74x | 20% (25) | 22.8% | 16.2 to 30.9 | -33.1% | -38.1% | -50.9 to -25.3 | 21.1% (n 446) | -29.7% |
| C: A without 6.23x in 5 min | 144 | 48.0 | +0 s, 11% earlier (n 62) | 1.1 min | 7.2x | 6.41x | 30% (43) | 21.5% | 15.6 to 28.9 | -26.8% | -32.2% | -43.6 to -20.9 | 21.1% (n 446) | -29.7% |
| D: A with 50 SOL in curve | 121 | 40.3 | +0 s, 0% earlier (n 62) | 1.1 min | 10.2x | 10.45x | 29% (35) | 22.3% | 15.8 to 30.5 | -29.1% | -34.4% | -47.1 to -21.7 | 21.1% (n 446) | -29.7% |
| E: A with 35 SOL in curve | 137 | 45.7 | +0 s, 0% earlier (n 62) | 1.1 min | 9.0x | 9.51x | 29% (40) | 21.9% | 15.8 to 29.5 | -30.1% | -35.3% | -47.1 to -23.5 | 21.1% (n 446) | -29.7% |
| F: B with 35 SOL in curve | 254 | 84.7 | +0 s, 2% earlier (n 62) | 2.5 min | 7.9x | 7.95x | 22% (56) | 19.7% | 15.3 to 25.0 | -38.0% | -42.6% | -51.0 to -34.2 | 21.1% (n 446) | -29.7% |
| Old: pf-hype-0, same picks as A | 63 | 21.0 | +60 s, 0% earlier (n 4) | 3.1 min | 3.4x | 3.19x | 38% (24) | 25.4% | 16.3 to 37.3 | -10.5% | -17.2% | -33.1 to -1.3 |  |  |

## all 7 days

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 150 | 21.4 | reference | 1.5 min | 11.8x | 11.77x | 27% (40) | 20.0% | 14.4 to 27.1 | -29.2% | -34.4% | -45.4 to -23.5 | 23.3% (n 270) | -25.3% |
| B: A without 2.33x in 1 min | 267 | 38.1 | +0 s, 1% earlier (n 150) | 2.4 min | 9.9x | 10.07x | 24% (64) | 20.2% | 15.8 to 25.4 | -36.5% | -41.2% | -49.5 to -33.0 | 21.6% (n 653) | -29.1% |
| C: A without 6.23x in 5 min | 311 | 44.4 | +0 s, 10% earlier (n 150) | 1.1 min | 7.2x | 6.66x | 29% (91) | 20.9% | 16.8 to 25.8 | -28.3% | -33.7% | -41.3 to -26.0 | 21.6% (n 653) | -29.1% |
| D: A with 50 SOL in curve | 304 | 43.4 | +0 s, 0% earlier (n 150) | 1.1 min | 9.8x | 9.88x | 29% (89) | 25.0% | 20.5 to 30.2 | -22.5% | -28.2% | -36.2 to -20.3 | 21.6% (n 653) | -29.1% |
| E: A with 35 SOL in curve | 344 | 49.1 | +0 s, 0% earlier (n 150) | 1.1 min | 9.3x | 9.43x | 29% (101) | 25.0% | 20.7 to 29.8 | -23.2% | -28.9% | -36.5 to -21.4 | 21.6% (n 653) | -29.1% |
| F: B with 35 SOL in curve | 594 | 84.9 | +0 s, 1% earlier (n 150) | 2.1 min | 7.9x | 7.89x | 26% (152) | 21.9% | 18.7 to 25.4 | -32.7% | -37.7% | -43.3 to -32.1 | 20.5% (n 825) | -29.8% |
| Old: pf-hype-0, same picks as A | 270 | 38.6 | +103 s, 6% earlier (n 16) | 3.1 min | 3.9x | 3.76x | 34% (92) | 23.3% | 18.7 to 28.7 | -19.3% | -25.3% | -32.9 to -17.6 |  |  |

**Best version for Part 2** (highest average trade at high cost on days 1-4, at least 30 trades): **D**.
