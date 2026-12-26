# EXPLORATORY check A: per-trade result of the locked winner on Study III tier-95 signals (run once)

Generated 2026-12-26T06:45:38.766Z. 76 tier-95 coins; 4 flagged busy (a fetch cap was hit). Rules: RULES.md.

## Locked winner: old-TP100-SL60 (chosen on days 1-4, committed before this run)

| Speed | Filter | Coins | Cost | Trades | Win rate | Median | Average | 95% range | Worst 10% | Equal-stake total | Worst drawdown | Exits | Approx. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 s | on | all | high | 75 | +33% | -77.3% | -29.5% | -47.5% to -11.8% | -97.2% | -22.16 | -22.96 | stop 48, take-profit 24, 24 h 3 | 0 |
| 2 s | on | all | low | 75 | +35% | -75.4% | -23.9% | -43.2% to -4.7% | -97.0% | -17.91 | -18.86 | stop 48, take-profit 24, 24 h 3 | 0 |
| 2 s | on | no busy | high | 71 | +32% | -80.6% | -31.6% | -50.4% to -12.8% | -97.2% | -22.42 | -23.22 | stop 46, take-profit 22, 24 h 3 | 0 |
| 2 s | on | no busy | low | 71 | +34% | -79.1% | -26.1% | -46.4% to -5.8% | -97.0% | -18.51 | -19.46 | stop 46, take-profit 22, 24 h 3 | 0 |
| 2 s | off | all | high | 75 | +35% | -74.0% | -26.5% | -44.6% to -8.7% | -97.2% | -19.85 | -20.65 | stop 47, take-profit 25, 24 h 3 | 0 |
| 2 s | off | all | low | 75 | +36% | -71.9% | -20.5% | -40.1% to -1.4% | -97.0% | -15.41 | -16.36 | stop 47, take-profit 25, 24 h 3 | 0 |
| 2 s | off | no busy | high | 71 | +34% | -75.1% | -28.3% | -47.0% to -9.8% | -97.2% | -20.10 | -20.91 | stop 45, take-profit 23, 24 h 3 | 0 |
| 2 s | off | no busy | low | 71 | +35% | -73.1% | -22.5% | -42.7% to -2.6% | -97.0% | -16.01 | -16.96 | stop 45, take-profit 23, 24 h 3 | 0 |
| 30 s | on | all | high | 75 | +36% | -79.7% | -26.9% | -45.2% to -8.6% | -97.3% | -20.21 | -21.02 | stop 48, take-profit 24, 24 h 3 | 0 |
| 30 s | on | all | low | 75 | +36% | -78.1% | -21.1% | -40.8% to -1.3% | -97.1% | -15.80 | -16.75 | stop 48, take-profit 24, 24 h 3 | 0 |
| 30 s | on | no busy | high | 71 | +35% | -83.9% | -29.0% | -47.8% to -10.0% | -97.3% | -20.57 | -21.37 | stop 46, take-profit 22, 24 h 3 | 0 |
| 30 s | on | no busy | low | 71 | +35% | -82.6% | -23.2% | -43.6% to -2.8% | -97.1% | -16.51 | -17.46 | stop 46, take-profit 22, 24 h 3 | 0 |
| 30 s | off | all | high | 75 | +37% | -75.1% | -24.5% | -43.2% to -6.2% | -97.3% | -18.39 | -19.19 | stop 47, take-profit 25, 24 h 3 | 0 |
| 30 s | off | all | low | 75 | +37% | -73.1% | -18.4% | -38.6% to +1.3% | -97.1% | -13.83 | -14.78 | stop 47, take-profit 25, 24 h 3 | 0 |
| 30 s | off | no busy | high | 71 | +37% | -81.0% | -26.4% | -45.3% to -7.5% | -97.3% | -18.74 | -19.55 | stop 45, take-profit 23, 24 h 3 | 0 |
| 30 s | off | no busy | low | 71 | +37% | -79.5% | -20.5% | -40.9% to -0.0% | -97.1% | -14.53 | -15.48 | stop 45, take-profit 23, 24 h 3 | 0 |

## Crash speed (coins falling to 25% of the old entry price or lower)

```
{
 "bigLosers": 70,
 "timeFrom20to75": {
  "n": 70,
  "medianSeconds": 0,
  "p25": 0,
  "p75": 398,
  "under60s": 44,
  "under10s": 41
 },
 "fell50ppInOneTransaction": 46,
 "fell50ppInOneBlock": 58,
 "sl50Stop2s": {
  "n": 101,
  "avgFill": 0.24727643320982826,
  "medianFill": 0.1234970779504925
 },
 "sl50Stop30s": {
  "n": 100,
  "avgFill": 0.3106649458999642,
  "medianFill": 0.08385027567201248
 }
}
```

