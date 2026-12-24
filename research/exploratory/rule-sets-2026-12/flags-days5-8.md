# EXPLORATORY flag filter on the locked winner old-TP100-SL50: days5-8 (tier 95)

Chosen filter (locked on days 1–4): **skip serial creator (10+ coins)**

## Flags available at signal time

Signals 103; signal row found 101; create event found 103.

- Safety grade: red 0, yellow 8, green 4, not checked yet 91
- Serial creator (10+): 5; creator unknown: 0; relaunch spam: 23; impersonation: 42

## Flag rates: worst trades (≤ −75% at high cost) vs winners (hit +100%)

| Flag | Worst | Winners | Other |
|---|---|---|---|
| red grade | 0/44 | 0/44 | 0/15 |
| red + yellow grade | 6/44 | 1/44 | 1/15 |
| serial creator (10+ coins) | 3/44 | 1/44 | 1/15 |
| creator unknown | 0/44 | 0/44 | 0/15 |
| relaunch spam (>2 in 24 h) | 9/44 | 13/44 | 1/15 |
| impersonation name | 24/44 | 17/44 | 1/15 |
| grade not checked yet | 38/44 | 40/44 | 13/15 |

## Results at high cost (5% each way)

| Filter | Trades | Win rate | Median | Average | Average 95% range | Worst 10% | Total (stakes) | Worst drawdown (stakes) | Winners removed | Worst removed |
|---|---|---|---|---|---|---|---|---|---|---|
| unfiltered (locked winner) | 103 | +42.7% | -67.9% | -12.4% | -27.7% to +3.3% | -96.5% | -12.72 | -20.47 | 0/44 | 0/44 |
| skip red grade (dropped: known for 12% of signals) | 103 | +42.7% | -67.9% | -12.4% | -27.7% to +3.3% | -96.5% | -12.72 | -20.47 | 0/44 | 0/44 |
| skip red + yellow grade (dropped: known for 12% of signals) | 95 | +45.3% | -29.5% | -7.7% | -24.1% to +8.8% | -96.6% | -7.35 | -18.32 | 1/44 | 6/44 |
| skip serial creator (10+ coins) **(chosen)** | 98 | +43.9% | -62.9% | -10.8% | -26.9% to +5.8% | -96.6% | -10.57 | -18.49 | 1/44 | 3/44 |
| skip creator unknown | 103 | +42.7% | -67.9% | -12.4% | -27.7% to +3.3% | -96.5% | -12.72 | -20.47 | 0/44 | 0/44 |
| skip relaunch spam (>2 in 24 h) | 80 | +38.8% | -70.9% | -18.3% | -35.9% to -0.7% | -96.8% | -14.68 | -21.01 | 13/44 | 9/44 |
| skip impersonation name | 61 | +44.3% | -14.2% | -6.2% | -25.9% to +14.4% | -96.4% | -3.76 | -14.01 | 17/44 | 24/44 |

## Results at low cost (1.25% each way)

| Filter | Trades | Win rate | Median | Average | Average 95% range | Worst 10% | Total (stakes) | Worst drawdown (stakes) | Winners removed | Worst removed |
|---|---|---|---|---|---|---|---|---|---|---|
| unfiltered (locked winner) | 103 | +42.7% | -65.3% | -5.3% | -21.9% to +11.6% | -96.2% | -5.45 | -18.32 | 0/44 | 0/44 |
| skip red grade (dropped: known for 12% of signals) | 103 | +42.7% | -65.3% | -5.3% | -21.9% to +11.6% | -96.2% | -5.45 | -18.32 | 0/44 | 0/44 |
| skip red + yellow grade (dropped: known for 12% of signals) | 95 | +45.3% | -23.8% | -0.3% | -18.0% to +17.6% | -96.4% | -0.29 | -16.69 | 1/44 | 6/44 |
| skip serial creator (10+ coins) **(chosen)** | 98 | +43.9% | -59.9% | -3.6% | -21.1% to +14.3% | -96.4% | -3.53 | -16.38 | 1/44 | 3/44 |
| skip creator unknown | 103 | +42.7% | -65.3% | -5.3% | -21.9% to +11.6% | -96.2% | -5.45 | -18.32 | 0/44 | 0/44 |
| skip relaunch spam (>2 in 24 h) | 80 | +38.8% | -68.6% | -11.8% | -30.7% to +7.3% | -96.5% | -9.42 | -19.00 | 13/44 | 9/44 |
| skip impersonation name | 61 | +44.3% | -7.3% | +1.4% | -19.9% to +23.6% | -96.1% | 0.84 | -12.74 | 17/44 | 24/44 |
