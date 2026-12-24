# EXPLORATORY: trading-rule grid, days5-8

Generated 2026-12-24T10:08:51.005Z from signals-days5-8.json. Not part of the pre-registered Study III analysis. "(rough)" marks −10% and −20% stops: once-a-minute prices cannot show when such tight stops would really fire.

## Locked winner: old-TP100-SL50 (chosen on days 1–4 and committed before this run)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP100-SL50 | 103 | 103 | none | none | +43% | -65.3% | -5.3% | -21.9% to +11.6% | -96.2% | -5.45 | -18.32 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL50 | 103 | 103 | none | none | +43% | -67.9% | -12.4% | -27.7% to +3.3% | -96.5% | -12.72 | -20.47 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL50 | 243 | 243 | none | none | +33% | -55.1% | -16.2% | -26.2% to -6.4% | -95.3% | -39.38 | -41.70 | stop 136, take-profit 78, 24 h 29 |
| old-TP100-SL50 | 243 | 243 | none | none | +33% | -58.4% | -22.5% | -31.7% to -13.3% | -95.7% | -54.55 | -56.16 | stop 136, take-profit 78, 24 h 29 |

## Paired comparisons (per signal; a signal a model did not trade counts as 0, i.e. cash)

| Comparison | Tier | Cost | Signals | Difference in average per signal | 95% range |
|---|---|---|---|---|---|
| B (new entry, sell at 1 h) vs A (old entry, sell at 1 h) | 95 | low | 103 | +68.9% | +30.0% to +118.6% |
| C (old entry, scale-out) vs A (old entry, sell at 1 h) | 95 | low | 103 | +34.0% | +6.4% to +56.7% |
| D (new entry, scale-out) vs C (old entry, scale-out) | 95 | low | 103 | +15.4% | +4.5% to +26.9% |
| D (new entry, scale-out) vs B (new entry, sell at 1 h) | 95 | low | 103 | -19.5% | -59.7% to +1.0% |
| old-TP100-SL50 vs A (old entry, sell at 1 h) | 95 | low | 103 | +42.8% | +15.6% to +66.1% |
| B (new entry, sell at 1 h) vs A (old entry, sell at 1 h) | 95 | high | 103 | +71.0% | +34.9% to +116.8% |
| C (old entry, scale-out) vs A (old entry, sell at 1 h) | 95 | high | 103 | +31.5% | +5.9% to +52.4% |
| D (new entry, scale-out) vs C (old entry, scale-out) | 95 | high | 103 | +21.5% | +11.4% to +32.0% |
| D (new entry, scale-out) vs B (new entry, sell at 1 h) | 95 | high | 103 | -18.0% | -55.3% to +1.0% |
| old-TP100-SL50 vs A (old entry, sell at 1 h) | 95 | high | 103 | +39.6% | +14.5% to +61.2% |
| B (new entry, sell at 1 h) vs A (old entry, sell at 1 h) | 90+ | low | 243 | +53.2% | +30.5% to +77.9% |
| C (old entry, scale-out) vs A (old entry, sell at 1 h) | 90+ | low | 243 | +28.9% | +11.2% to +43.9% |
| D (new entry, scale-out) vs C (old entry, scale-out) | 90+ | low | 243 | +16.1% | +9.1% to +23.0% |
| D (new entry, scale-out) vs B (new entry, sell at 1 h) | 90+ | low | 243 | -8.2% | -25.3% to +0.4% |
| old-TP100-SL50 vs A (old entry, sell at 1 h) | 90+ | low | 243 | +28.2% | +10.2% to +44.1% |
| B (new entry, sell at 1 h) vs A (old entry, sell at 1 h) | 90+ | high | 243 | +56.6% | +35.6% to +79.4% |
| C (old entry, scale-out) vs A (old entry, sell at 1 h) | 90+ | high | 243 | +26.7% | +10.3% to +40.6% |
| D (new entry, scale-out) vs C (old entry, scale-out) | 90+ | high | 243 | +22.2% | +15.8% to +28.6% |
| D (new entry, scale-out) vs B (new entry, sell at 1 h) | 90+ | high | 243 | -7.6% | -23.4% to +0.4% |
| old-TP100-SL50 vs A (old entry, sell at 1 h) | 90+ | high | 243 | +26.1% | +9.4% to +40.8% |

## All 28 models (background only: choosing a different winner from this table would be overfitting)

### Tier 95, low cost (1.25% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 103 | 103 | none | none | +47% | -7.3% | -3.5% | -13.9% to +6.9% | -93.5% | -3.61 | -9.30 | take-profit 48, stop 51, 24 h 4 |
| old-TP50-SL20 (rough) | 103 | 103 | none | none | +56% | +46.3% | -0.3% | -11.6% to +10.6% | -94.0% | -0.33 | -7.62 | take-profit 58, stop 41, 24 h 4 |
| old-TP50-SL30 | 103 | 103 | none | none | +57% | +46.3% | -2.7% | -14.6% to +8.9% | -94.5% | -2.75 | -9.24 | take-profit 59, stop 39, 24 h 5 |
| old-TP50-SL40 | 103 | 103 | none | none | +59% | +46.3% | -2.2% | -14.4% to +9.7% | -94.8% | -2.30 | -10.06 | take-profit 61, stop 36, 24 h 6 |
| old-TP50-SL50 | 103 | 103 | none | none | +59% | +46.3% | -3.6% | -16.2% to +8.5% | -94.8% | -3.74 | -11.16 | take-profit 61, stop 36, 24 h 6 |
| old-TP50-SL60 | 103 | 103 | none | none | +59% | +46.3% | -3.7% | -16.3% to +8.5% | -94.8% | -3.81 | -11.23 | take-profit 61, stop 36, 24 h 6 |
| old-TP100-SL10 (rough) | 103 | 103 | none | none | +35% | -14.8% | -2.2% | -16.9% to +12.9% | -95.7% | -2.23 | -13.00 | take-profit 36, stop 63, 24 h 4 |
| old-TP100-SL20 (rough) | 103 | 103 | none | none | +40% | -27.4% | -2.2% | -17.9% to +13.9% | -96.0% | -2.27 | -14.71 | take-profit 41, stop 58, 24 h 4 |
| old-TP100-SL30 | 103 | 103 | none | none | +41% | -34.4% | -4.1% | -20.1% to +12.4% | -96.2% | -4.25 | -16.58 | take-profit 42, stop 56, 24 h 5 |
| old-TP100-SL40 | 103 | 103 | none | none | +43% | -45.3% | -3.2% | -19.7% to +13.6% | -96.2% | -3.26 | -17.21 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL50 | 103 | 103 | none | none | +43% | -65.3% | -5.3% | -21.9% to +11.6% | -96.2% | -5.45 | -18.32 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL60 | 103 | 103 | none | none | +43% | -65.3% | -5.4% | -22.0% to +11.6% | -96.2% | -5.52 | -18.38 | take-profit 44, stop 53, 24 h 6 |
| new-TP50-SL10 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -41.9% | -31.8% | -80.5% to +16.9% | -89.8% | -1.27 | -1.27 | take-profit 1, stop 3 |
| new-TP50-SL20 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL30 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL40 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL50 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -68.1% | -44.9% | -83.5% to +16.9% | -89.8% | -1.80 | -1.80 | take-profit 1, stop 3 |
| new-TP50-SL60 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -68.1% | -44.9% | -83.5% to +16.9% | -89.8% | -1.80 | -1.80 | take-profit 1, stop 3 |
| new-TP100-SL10 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -41.9% | -19.6% | -80.5% to +53.5% | -89.8% | -0.79 | -0.90 | take-profit 1, stop 3 |
| new-TP100-SL20 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL30 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL40 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL50 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -68.1% | -32.7% | -83.5% to +53.5% | -89.8% | -1.31 | -1.36 | take-profit 1, stop 3 |
| new-TP100-SL60 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -68.1% | -32.7% | -83.5% to +53.5% | -89.8% | -1.31 | -1.36 | take-profit 1, stop 3 |
| A (old entry, sell at 1 h) | 103 | 103 | none | none | +14% | -92.3% | -48.1% | -69.7% to -19.4% | -96.2% | -49.57 | -49.57 | 1 h 103 |
| B (new entry, sell at 1 h) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -84.3% | +536.0% | -88.9% to +1779.7% | -89.9% | 21.44 | -1.69 | 1 h 4 |
| C (old entry, scale-out) | 103 | 103 | none | none | +36% | -13.8% | -14.1% | -24.4% to -3.4% | -94.0% | -14.51 | -17.07 | TP1 50, TP2 31, trailing stop 31, hard stop 53, time exit 19 |
| D (new entry, scale-out) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -60.9% | +35.0% | -80.5% to +245.8% | -89.8% | 1.40 | -1.22 | TP1 1, TP2 1, trailing stop 1, hard stop 3 |

### Tier 95, high cost (5% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 103 | 103 | none | none | +47% | -14.2% | -10.7% | -20.3% to -1.0% | -94.0% | -11.02 | -14.19 | take-profit 48, stop 51, 24 h 4 |
| old-TP50-SL20 (rough) | 103 | 103 | none | none | +56% | +35.4% | -7.7% | -18.2% to +2.4% | -94.4% | -7.98 | -12.05 | take-profit 58, stop 41, 24 h 4 |
| old-TP50-SL30 | 103 | 103 | none | none | +57% | +35.4% | -9.9% | -21.0% to +0.8% | -94.9% | -10.21 | -14.02 | take-profit 59, stop 39, 24 h 5 |
| old-TP50-SL40 | 103 | 103 | none | none | +59% | +35.4% | -9.5% | -20.8% to +1.5% | -95.2% | -9.81 | -14.84 | take-profit 61, stop 36, 24 h 6 |
| old-TP50-SL50 | 103 | 103 | none | none | +59% | +35.4% | -10.8% | -22.4% to +0.4% | -95.2% | -11.14 | -15.86 | take-profit 61, stop 36, 24 h 6 |
| old-TP50-SL60 | 103 | 103 | none | none | +59% | +35.4% | -10.9% | -22.5% to +0.4% | -95.2% | -11.20 | -15.92 | take-profit 61, stop 36, 24 h 6 |
| old-TP100-SL10 (rough) | 103 | 103 | none | none | +35% | -21.1% | -9.5% | -23.1% to +4.5% | -96.0% | -9.74 | -15.56 | take-profit 36, stop 63, 24 h 4 |
| old-TP100-SL20 (rough) | 103 | 103 | none | none | +40% | -32.8% | -9.5% | -24.0% to +5.4% | -96.3% | -9.78 | -17.14 | take-profit 41, stop 58, 24 h 4 |
| old-TP100-SL30 | 103 | 103 | none | none | +41% | -39.3% | -11.3% | -26.1% to +4.0% | -96.4% | -11.61 | -18.87 | take-profit 42, stop 56, 24 h 5 |
| old-TP100-SL40 | 103 | 103 | none | none | +43% | -49.4% | -10.4% | -25.7% to +5.1% | -96.5% | -10.69 | -19.45 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL50 | 103 | 103 | none | none | +43% | -67.9% | -12.4% | -27.7% to +3.3% | -96.5% | -12.72 | -20.47 | take-profit 44, stop 53, 24 h 6 |
| old-TP100-SL60 | 103 | 103 | none | none | +43% | -67.9% | -12.4% | -27.8% to +3.3% | -96.5% | -12.79 | -20.54 | take-profit 44, stop 53, 24 h 6 |
| new-TP50-SL10 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -46.2% | -36.9% | -82.0% to +8.2% | -90.5% | -1.48 | -1.48 | take-profit 1, stop 3 |
| new-TP50-SL20 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL30 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL40 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL50 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -70.4% | -49.0% | -84.8% to +8.2% | -90.5% | -1.96 | -1.96 | take-profit 1, stop 3 |
| new-TP50-SL60 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -70.4% | -49.0% | -84.8% to +8.2% | -90.5% | -1.96 | -1.96 | take-profit 1, stop 3 |
| new-TP100-SL10 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -46.2% | -25.6% | -82.0% to +42.0% | -90.5% | -1.02 | -1.02 | take-profit 1, stop 3 |
| new-TP100-SL20 (rough) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL30 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL40 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL50 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -70.4% | -37.7% | -84.8% to +42.0% | -90.5% | -1.51 | -1.51 | take-profit 1, stop 3 |
| new-TP100-SL60 | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -70.4% | -37.7% | -84.8% to +42.0% | -90.5% | -1.51 | -1.51 | take-profit 1, stop 3 |
| A (old entry, sell at 1 h) | 103 | 103 | none | none | +13% | -92.9% | -52.0% | -71.9% to -25.4% | -96.5% | -53.55 | -53.55 | 1 h 103 |
| B (new entry, sell at 1 h) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -85.5% | +488.6% | -89.7% to +1639.7% | -90.6% | 19.54 | -1.71 | 1 h 4 |
| C (old entry, scale-out) | 103 | 103 | none | none | +32% | -20.2% | -20.5% | -30.0% to -10.6% | -94.4% | -21.10 | -21.68 | TP1 50, TP2 31, trailing stop 31, hard stop 53, time exit 19 |
| D (new entry, scale-out) | 103 | 4 | gapped past limit 16, not filled 69, outside zone 14 | gapped past limit 3, not filled 40, outside zone 5 | +25% | -63.8% | +25.0% | -82.0% to +220.1% | -90.5% | 1.00 | -1.28 | TP1 1, TP2 1, trailing stop 1, hard stop 3 |

### Tier 90+, low cost (1.25% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 243 | 243 | none | none | +35% | -14.7% | -11.5% | -17.8% to -5.3% | -92.4% | -27.85 | -29.76 | stop 142, take-profit 82, 24 h 19 |
| old-TP50-SL20 (rough) | 243 | 243 | none | none | +41% | -22.6% | -11.9% | -18.7% to -5.3% | -92.7% | -28.87 | -31.22 | stop 125, take-profit 97, 24 h 21 |
| old-TP50-SL30 | 243 | 243 | none | none | +42% | -22.4% | -14.0% | -21.2% to -7.1% | -93.0% | -34.02 | -36.25 | stop 116, take-profit 100, 24 h 27 |
| old-TP50-SL40 | 243 | 243 | none | none | +45% | -4.7% | -14.9% | -22.5% to -7.8% | -93.6% | -36.28 | -38.18 | stop 108, take-profit 107, 24 h 28 |
| old-TP50-SL50 | 243 | 243 | none | none | +46% | -3.7% | -15.3% | -23.0% to -7.8% | -93.6% | -37.26 | -39.64 | stop 105, take-profit 110, 24 h 28 |
| old-TP50-SL60 | 243 | 243 | none | none | +47% | -3.5% | -16.0% | -23.8% to -8.5% | -93.6% | -38.79 | -41.06 | stop 104, take-profit 111, 24 h 28 |
| old-TP100-SL10 (rough) | 243 | 243 | none | none | +26% | -17.3% | -9.4% | -17.7% to -1.0% | -93.8% | -22.76 | -25.47 | stop 163, take-profit 61, 24 h 19 |
| old-TP100-SL20 (rough) | 243 | 243 | none | none | +30% | -28.2% | -10.9% | -20.0% to -1.9% | -94.3% | -26.51 | -31.60 | stop 151, take-profit 70, 24 h 22 |
| old-TP100-SL30 | 243 | 243 | none | none | +31% | -35.3% | -13.3% | -22.6% to -4.0% | -94.5% | -32.34 | -36.79 | stop 143, take-profit 72, 24 h 28 |
| old-TP100-SL40 | 243 | 243 | none | none | +33% | -47.0% | -14.8% | -24.6% to -5.2% | -95.3% | -36.04 | -39.93 | stop 137, take-profit 77, 24 h 29 |
| old-TP100-SL50 | 243 | 243 | none | none | +33% | -55.1% | -16.2% | -26.2% to -6.4% | -95.3% | -39.38 | -41.70 | stop 136, take-profit 78, 24 h 29 |
| old-TP100-SL60 | 243 | 243 | none | none | +33% | -66.7% | -17.8% | -27.9% to -7.8% | -95.3% | -43.35 | -45.25 | stop 136, take-profit 78, 24 h 29 |
| new-TP50-SL10 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -41.9% | -31.8% | -80.5% to +16.9% | -89.8% | -1.27 | -1.27 | take-profit 1, stop 3 |
| new-TP50-SL20 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL30 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL40 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -41.3% | -80.5% to +16.9% | -89.8% | -1.65 | -1.65 | take-profit 1, stop 3 |
| new-TP50-SL50 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -68.1% | -44.9% | -83.5% to +16.9% | -89.8% | -1.80 | -1.80 | take-profit 1, stop 3 |
| new-TP50-SL60 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -68.1% | -44.9% | -83.5% to +16.9% | -89.8% | -1.80 | -1.80 | take-profit 1, stop 3 |
| new-TP100-SL10 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -41.9% | -19.6% | -80.5% to +53.5% | -89.8% | -0.79 | -0.90 | take-profit 1, stop 3 |
| new-TP100-SL20 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL30 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL40 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | -29.1% | -80.5% to +53.5% | -89.8% | -1.16 | -1.22 | take-profit 1, stop 3 |
| new-TP100-SL50 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -68.1% | -32.7% | -83.5% to +53.5% | -89.8% | -1.31 | -1.36 | take-profit 1, stop 3 |
| new-TP100-SL60 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -68.1% | -32.7% | -83.5% to +53.5% | -89.8% | -1.31 | -1.36 | take-profit 1, stop 3 |
| A (old entry, sell at 1 h) | 243 | 243 | none | none | +12% | -91.1% | -44.4% | -59.7% to -26.8% | -96.2% | -107.87 | -110.53 | 1 h 243 |
| B (new entry, sell at 1 h) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -84.3% | +536.0% | -88.9% to +1779.7% | -89.9% | 21.44 | -1.69 | 1 h 4 |
| C (old entry, scale-out) | 243 | 243 | none | none | +31% | -27.1% | -15.5% | -22.3% to -8.6% | -92.5% | -37.65 | -39.80 | hard stop 136, TP1 95, TP2 61, trailing stop 61, time exit 45, 24 h 1 |
| D (new entry, scale-out) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -60.9% | +35.0% | -80.5% to +245.8% | -89.8% | 1.40 | -1.22 | TP1 1, TP2 1, trailing stop 1, hard stop 3 |

### Tier 90+, high cost (5% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 243 | 243 | none | none | +34% | -21.0% | -18.1% | -23.9% to -12.4% | -93.0% | -43.88 | -44.58 | stop 142, take-profit 82, 24 h 19 |
| old-TP50-SL20 (rough) | 243 | 243 | none | none | +40% | -28.4% | -18.4% | -24.8% to -12.4% | -93.2% | -44.82 | -45.53 | stop 125, take-profit 97, 24 h 21 |
| old-TP50-SL30 | 243 | 243 | none | none | +41% | -28.2% | -20.4% | -27.1% to -14.1% | -93.5% | -49.59 | -50.29 | stop 116, take-profit 100, 24 h 27 |
| old-TP50-SL40 | 243 | 243 | none | none | +44% | -11.8% | -21.3% | -28.3% to -14.6% | -94.1% | -51.69 | -52.47 | stop 108, take-profit 107, 24 h 28 |
| old-TP50-SL50 | 243 | 243 | none | none | +45% | -10.9% | -21.6% | -28.8% to -14.7% | -94.1% | -52.59 | -53.83 | stop 105, take-profit 110, 24 h 28 |
| old-TP50-SL60 | 243 | 243 | none | none | +46% | -10.7% | -22.2% | -29.4% to -15.3% | -94.1% | -54.01 | -55.14 | stop 104, take-profit 111, 24 h 28 |
| old-TP100-SL10 (rough) | 243 | 243 | none | none | +25% | -23.5% | -16.1% | -23.8% to -8.3% | -94.3% | -39.17 | -40.78 | stop 163, take-profit 61, 24 h 19 |
| old-TP100-SL20 (rough) | 243 | 243 | none | none | +29% | -33.6% | -17.5% | -26.0% to -9.2% | -94.7% | -42.64 | -44.54 | stop 151, take-profit 70, 24 h 22 |
| old-TP100-SL30 | 243 | 243 | none | none | +30% | -40.1% | -19.8% | -28.3% to -11.1% | -94.9% | -48.03 | -49.64 | stop 143, take-profit 72, 24 h 28 |
| old-TP100-SL40 | 243 | 243 | none | none | +32% | -51.0% | -21.2% | -30.2% to -12.2% | -95.6% | -51.46 | -53.15 | stop 137, take-profit 77, 24 h 29 |
| old-TP100-SL50 | 243 | 243 | none | none | +33% | -58.4% | -22.5% | -31.7% to -13.3% | -95.7% | -54.55 | -56.16 | stop 136, take-profit 78, 24 h 29 |
| old-TP100-SL60 | 243 | 243 | none | none | +33% | -69.2% | -24.0% | -33.3% to -14.7% | -95.7% | -58.23 | -59.84 | stop 136, take-profit 78, 24 h 29 |
| new-TP50-SL10 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -46.2% | -36.9% | -82.0% to +8.2% | -90.5% | -1.48 | -1.48 | take-profit 1, stop 3 |
| new-TP50-SL20 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL30 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL40 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -45.7% | -82.0% to +8.2% | -90.5% | -1.83 | -1.83 | take-profit 1, stop 3 |
| new-TP50-SL50 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -70.4% | -49.0% | -84.8% to +8.2% | -90.5% | -1.96 | -1.96 | take-profit 1, stop 3 |
| new-TP50-SL60 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -70.4% | -49.0% | -84.8% to +8.2% | -90.5% | -1.96 | -1.96 | take-profit 1, stop 3 |
| new-TP100-SL10 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -46.2% | -25.6% | -82.0% to +42.0% | -90.5% | -1.02 | -1.02 | take-profit 1, stop 3 |
| new-TP100-SL20 (rough) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL30 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL40 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | -34.4% | -82.0% to +42.0% | -90.5% | -1.38 | -1.38 | take-profit 1, stop 3 |
| new-TP100-SL50 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -70.4% | -37.7% | -84.8% to +42.0% | -90.5% | -1.51 | -1.51 | take-profit 1, stop 3 |
| new-TP100-SL60 | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -70.4% | -37.7% | -84.8% to +42.0% | -90.5% | -1.51 | -1.51 | take-profit 1, stop 3 |
| A (old entry, sell at 1 h) | 243 | 243 | none | none | +11% | -91.8% | -48.5% | -62.7% to -32.3% | -96.5% | -117.94 | -119.21 | 1 h 243 |
| B (new entry, sell at 1 h) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -85.5% | +488.6% | -89.7% to +1639.7% | -90.6% | 19.54 | -1.71 | 1 h 4 |
| C (old entry, scale-out) | 243 | 243 | none | none | +28% | -32.5% | -21.8% | -28.0% to -15.4% | -93.0% | -52.95 | -54.79 | hard stop 136, TP1 95, TP2 61, trailing stop 61, time exit 45, 24 h 1 |
| D (new entry, scale-out) | 243 | 4 | not filled 76, outside zone 143, gapped past limit 20 | outside zone 46, gapped past limit 3, not filled 43 | +25% | -63.8% | +25.0% | -82.0% to +220.1% | -90.5% | 1.00 | -1.28 | TP1 1, TP2 1, trailing stop 1, hard stop 3 |

