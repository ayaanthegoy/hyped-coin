# EXPLORATORY flag filter on the locked winner old-TP100-SL50: days1-4 (tier 95)

Chosen filter (locked on days 1–4): **skip serial creator (10+ coins)**

## Flags available at signal time

Signals 98; signal row found 98; create event found 98.

- Safety grade: red 0, yellow 12, green 5, not checked yet 81
- Serial creator (10+): 9; creator unknown: 0; relaunch spam: 24; impersonation: 13

## Flag rates: worst trades (≤ −75% at high cost) vs winners (hit +100%)

| Flag | Worst | Winners | Other |
|---|---|---|---|
| red grade | 0/27 | 0/57 | 0/14 |
| red + yellow grade | 4/27 | 6/57 | 2/14 |
| serial creator (10+ coins) | 4/27 | 4/57 | 1/14 |
| creator unknown | 0/27 | 0/57 | 0/14 |
| relaunch spam (>2 in 24 h) | 9/27 | 14/57 | 1/14 |
| impersonation name | 3/27 | 7/57 | 3/14 |
| grade not checked yet | 23/27 | 48/57 | 10/14 |

## Results at high cost (5% each way)

| Filter | Trades | Win rate | Median | Average | Average 95% range | Worst 10% | Total (stakes) | Worst drawdown (stakes) | Winners removed | Worst removed |
|---|---|---|---|---|---|---|---|---|---|---|
| unfiltered (locked winner) | 98 | +58.2% | +80.5% | +15.7% | +0.4% to +30.9% | -94.8% | 15.36 | -4.24 | 0/57 | 0/27 |
| skip red grade (dropped: known for 17% of signals) | 98 | +58.2% | +80.5% | +15.7% | +0.4% to +30.9% | -94.8% | 15.36 | -4.24 | 0/57 | 0/27 |
| skip red + yellow grade (dropped: known for 17% of signals) | 86 | +59.3% | +80.5% | +17.4% | +0.7% to +34.1% | -94.9% | 14.94 | -3.67 | 6/57 | 4/27 |
| skip serial creator (10+ coins) **(chosen)** | 89 | +59.6% | +80.5% | +18.4% | +2.3% to +34.6% | -94.8% | 16.40 | -3.56 | 4/57 | 4/27 |
| skip creator unknown | 98 | +58.2% | +80.5% | +15.7% | +0.4% to +30.9% | -94.8% | 15.36 | -4.24 | 0/57 | 0/27 |
| skip relaunch spam (>2 in 24 h) | 74 | +58.1% | +80.5% | +17.8% | -0.0% to +34.7% | -94.3% | 13.19 | -3.27 | 14/57 | 9/27 |
| skip impersonation name | 85 | +58.8% | +80.5% | +16.4% | -0.7% to +33.2% | -94.8% | 13.97 | -3.78 | 7/57 | 3/27 |

## Results at low cost (1.25% each way)

| Filter | Trades | Win rate | Median | Average | Average 95% range | Worst 10% | Total (stakes) | Worst drawdown (stakes) | Winners removed | Worst removed |
|---|---|---|---|---|---|---|---|---|---|---|
| unfiltered (locked winner) | 98 | +58.2% | +95.0% | +25.0% | +8.5% to +41.4% | -94.4% | 24.48 | -3.62 | 0/57 | 0/27 |
| skip red grade (dropped: known for 17% of signals) | 98 | +58.2% | +95.0% | +25.0% | +8.5% to +41.4% | -94.4% | 24.48 | -3.62 | 0/57 | 0/27 |
| skip red + yellow grade (dropped: known for 17% of signals) | 86 | +59.3% | +95.0% | +26.8% | +8.8% to +44.9% | -94.5% | 23.07 | -3.48 | 6/57 | 4/27 |
| skip serial creator (10+ coins) **(chosen)** | 89 | +59.6% | +95.0% | +28.0% | +10.5% to +45.5% | -94.4% | 24.88 | -3.37 | 4/57 | 4/27 |
| skip creator unknown | 98 | +58.2% | +95.0% | +25.0% | +8.5% to +41.4% | -94.4% | 24.48 | -3.62 | 0/57 | 0/27 |
| skip relaunch spam (>2 in 24 h) | 74 | +58.1% | +95.0% | +27.3% | +8.0% to +45.5% | -93.8% | 20.21 | -2.78 | 14/57 | 9/27 |
| skip impersonation name | 85 | +58.8% | +95.0% | +25.8% | +7.3% to +43.9% | -94.4% | 21.94 | -3.52 | 7/57 | 3/27 |
