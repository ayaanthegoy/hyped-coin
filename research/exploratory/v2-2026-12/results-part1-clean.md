# Version 2, Part 1: are the filters too late? (exploratory)

Study III week, complete coins: 113498 (days 1-4: 56734; days 5-7: 56764). Corrected first-minute calculation for every pf-hype-1 version. Win = 2x before falling 60%, within 1 hour, buying 60 s after the signal (snapshot data). Trade: sell at 2x, at the first snapshot at or below -60%, or at 1 h; cost 1.25% (low) or 5% (high) per side. Days 5-7 have been partly seen before (Study III results), so they are not a clean check.

**24-hour high before entry.** Of the 137 tier-95 signals (corrected calculation), **31 (22.6%)** had already reached their 24-hour high at or before the entry point. For the 75 signals of the live score it was 15 (20.0%).

## days 1-4

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 77 | 19.3 | reference | 2.0 min | 11.5x | 11.47x | 22% (17) | 22.1% | 14.3 to 32.5 | -30.2% | -35.4% | -51.0 to -19.8 | 22.7% (n 207) | -27.7% |
| B: A without 2.33x in 1 min | 130 | 32.5 | +0 s, 1% earlier (n 77) | 2.3 min | 10.2x | 9.88x | 25% (32) | 20.0% | 14.0 to 27.7 | -38.9% | -43.5% | -55.3 to -31.7 | 22.7% (n 207) | -27.7% |
| C: A without 6.23x in 5 min | 152 | 38.0 | +0 s, 10% earlier (n 77) | 1.1 min | 6.9x | 6.53x | 26% (40) | 21.7% | 15.9 to 28.9 | -29.9% | -35.1% | -46.3 to -23.9 | 22.7% (n 207) | -27.7% |
| D: A with 50 SOL in curve | 172 | 43.0 | +0 s, 0% earlier (n 77) | 1.1 min | 9.3x | 9.32x | 27% (47) | 28.5% | 22.3 to 35.6 | -17.1% | -23.3% | -34.1 to -12.4 | 22.7% (n 207) | -27.7% |
| E: A with 35 SOL in curve | 196 | 49.0 | +0 s, 0% earlier (n 77) | 1.1 min | 9.0x | 9.00x | 28% (54) | 28.6% | 22.7 to 35.3 | -17.9% | -24.0% | -34.2 to -13.8 | 22.7% (n 207) | -27.7% |
| F: B with 35 SOL in curve | 326 | 81.5 | +0 s, 1% earlier (n 77) | 2.1 min | 7.7x | 7.65x | 27% (89) | 24.5% | 20.2 to 29.5 | -28.1% | -33.5% | -41.2 to -25.8 | 20.0% (n 375) | -29.4% |
| Old: pf-hype-0, same picks as A | 207 | 51.8 | +103 s, 8% earlier (n 12) | 3.1 min | 4.0x | 4.00x | 33% (68) | 22.7% | 17.5 to 28.9 | -21.9% | -27.7% | -36.4 to -19.0 |  |  |

## days 5-7

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 60 | 20.0 | reference | 2.0 min | 11.5x | 11.54x | 23% (14) | 21.7% | 13.1 to 33.6 | -28.0% | -33.3% | -51.6 to -15.1 | 25.0% (n 60) | -16.4% |
| B: A without 2.33x in 1 min | 121 | 40.3 | +0 s, 0% earlier (n 60) | 3.0 min | 9.4x | 9.60x | 19% (23) | 23.1% | 16.5 to 31.4 | -33.6% | -38.6% | -51.6 to -25.6 | 21.0% (n 442) | -29.7% |
| C: A without 6.23x in 5 min | 142 | 47.3 | +0 s, 12% earlier (n 60) | 1.1 min | 7.1x | 6.31x | 29% (41) | 21.8% | 15.8 to 29.3 | -27.1% | -32.5% | -44.0 to -21.0 | 21.0% (n 442) | -29.7% |
| D: A with 50 SOL in curve | 119 | 39.7 | +0 s, 0% earlier (n 60) | 1.1 min | 9.6x | 10.45x | 28% (33) | 22.7% | 16.1 to 31.0 | -29.6% | -34.8% | -47.7 to -22.0 | 21.0% (n 442) | -29.7% |
| E: A with 35 SOL in curve | 135 | 45.0 | +0 s, 0% earlier (n 60) | 1.1 min | 9.0x | 9.41x | 28% (38) | 22.2% | 16.0 to 29.9 | -30.5% | -35.7% | -47.7 to -23.7 | 21.0% (n 442) | -29.7% |
| F: B with 35 SOL in curve | 252 | 84.0 | +0 s, 2% earlier (n 60) | 2.5 min | 7.9x | 7.93x | 21% (54) | 19.8% | 15.4 to 25.2 | -38.3% | -42.9% | -51.3 to -34.4 | 21.0% (n 442) | -29.7% |
| Old: pf-hype-0, same picks as A | 60 | 20.0 | +60 s, 0% earlier (n 4) | 3.1 min | 3.2x | 3.07x | 38% (23) | 25.0% | 15.8 to 37.2 | -9.7% | -16.4% | -32.5 to -0.4 |  |  |

## all 7 days

| Version | Signals | Per day | Fires vs A (both signalled: median, share earlier) | Median age at signal | Rise launch to entry | Rise in 5 min before | 24 h high before entry | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost | 95% range (high) | pf-hype-0 at same count: win rate | Avg trade, high |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: current tier 95 | 137 | 19.6 | reference | 2.0 min | 11.5x | 11.53x | 23% (31) | 21.9% | 15.8 to 29.5 | -29.2% | -34.5% | -46.3 to -22.7 | 23.2% (n 267) | -25.2% |
| B: A without 2.33x in 1 min | 251 | 35.9 | +0 s, 1% earlier (n 137) | 2.6 min | 9.7x | 9.74x | 22% (55) | 21.5% | 16.9 to 27.0 | -36.4% | -41.1% | -49.8 to -32.4 | 21.6% (n 649) | -29.1% |
| C: A without 6.23x in 5 min | 294 | 42.0 | +0 s, 11% earlier (n 137) | 1.1 min | 7.0x | 6.42x | 28% (81) | 21.8% | 17.4 to 26.8 | -28.5% | -33.9% | -41.9 to -25.9 | 21.6% (n 649) | -29.1% |
| D: A with 50 SOL in curve | 291 | 41.6 | +0 s, 0% earlier (n 137) | 1.1 min | 9.5x | 9.57x | 27% (80) | 26.1% | 21.4 to 31.5 | -22.2% | -28.0% | -36.3 to -19.7 | 21.6% (n 649) | -29.1% |
| E: A with 35 SOL in curve | 331 | 47.3 | +0 s, 0% earlier (n 137) | 1.1 min | 9.0x | 9.14x | 28% (92) | 26.0% | 21.6 to 31.0 | -23.0% | -28.8% | -36.5 to -21.0 | 21.6% (n 649) | -29.1% |
| F: B with 35 SOL in curve | 578 | 82.6 | +0 s, 1% earlier (n 137) | 2.2 min | 7.8x | 7.84x | 25% (143) | 22.5% | 19.3 to 26.1 | -32.6% | -37.6% | -43.3 to -31.9 | 20.6% (n 817) | -29.6% |
| Old: pf-hype-0, same picks as A | 267 | 38.1 | +103 s, 6% earlier (n 16) | 3.1 min | 3.9x | 3.74x | 34% (91) | 23.2% | 18.6 to 28.6 | -19.2% | -25.2% | -32.9 to -17.5 |  |  |

**Best version for Part 2** (highest average trade at high cost on days 1-4, at least 30 trades): **D**.
