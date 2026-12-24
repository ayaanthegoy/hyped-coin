# EXPLORATORY: trading-rule grid, days1-4

Generated 2026-12-24T10:08:08.997Z from signals-days1-4.json. Not part of the pre-registered Study III analysis. "(rough)" marks −10% and −20% stops: once-a-minute prices cannot show when such tight stops would really fire.

## Winner (fixed rule, chosen on design days)

**old-TP100-SL50**: average trade +15.7% at high cost on 98 tier-95 trades (95% range +0.4% to +30.9%). 14 of 28 models had at least 30 trades.

### Tier 95, low cost (1.25% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 98 | 98 | none | none | +55% | +46.3% | +7.8% | -1.9% to +16.9% | -90.1% | 7.65 | -3.70 | take-profit 54, stop 38, 24 h 6 |
| old-TP50-SL20 (rough) | 98 | 98 | none | none | +63% | +46.3% | +11.6% | +1.5% to +20.8% | -90.6% | 11.34 | -2.95 | take-profit 62, stop 30, 24 h 6 |
| old-TP50-SL30 | 98 | 98 | none | none | +66% | +46.3% | +12.9% | +2.7% to +22.3% | -90.6% | 12.63 | -2.95 | take-profit 65, stop 27, 24 h 6 |
| old-TP50-SL40 | 98 | 98 | none | none | +70% | +46.3% | +14.6% | +3.9% to +24.5% | -91.3% | 14.29 | -3.02 | take-profit 69, stop 23, 24 h 6 |
| old-TP50-SL50 | 98 | 98 | none | none | +72% | +46.3% | +16.2% | +5.7% to +26.1% | -91.3% | 15.89 | -3.25 | take-profit 71, stop 21, 24 h 6 |
| old-TP50-SL60 | 98 | 98 | none | none | +72% | +46.3% | +15.3% | +4.4% to +25.4% | -91.9% | 14.97 | -3.63 | take-profit 71, stop 21, 24 h 6 |
| old-TP100-SL10 (rough) | 98 | 98 | none | none | +43% | -12.4% | +12.5% | -2.6% to +27.5% | -93.9% | 12.29 | -4.79 | take-profit 42, stop 50, 24 h 6 |
| old-TP100-SL20 (rough) | 98 | 98 | none | none | +50% | +46.5% | +17.8% | +2.0% to +33.5% | -94.2% | 17.43 | -4.23 | take-profit 49, stop 43, 24 h 6 |
| old-TP100-SL30 | 98 | 98 | none | none | +53% | +95.0% | +20.6% | +4.5% to +36.6% | -94.2% | 20.19 | -4.69 | take-profit 52, stop 40, 24 h 6 |
| old-TP100-SL40 | 98 | 98 | none | none | +57% | +95.0% | +24.3% | +7.9% to +40.5% | -94.2% | 23.79 | -3.62 | take-profit 56, stop 36, 24 h 6 |
| old-TP100-SL50 | 98 | 98 | none | none | +58% | +95.0% | +25.0% | +8.5% to +41.4% | -94.4% | 24.48 | -3.62 | take-profit 57, stop 35, 24 h 6 |
| old-TP100-SL60 | 98 | 98 | none | none | +58% | +95.0% | +24.0% | +7.3% to +40.7% | -94.4% | 23.56 | -3.62 | take-profit 57, stop 35, 24 h 6 |
| new-TP50-SL10 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -28.6% | -14.5% | -44.2% to +24.4% | -47.3% | -0.58 | -1.04 | stop 3, take-profit 1 |
| new-TP50-SL20 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +2.6% | +1.1% | -44.2% to +46.3% | -47.3% | 0.04 | -0.47 | stop 2, take-profit 2 |
| new-TP50-SL30 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +2.6% | +1.1% | -44.2% to +46.3% | -47.3% | 0.04 | -0.47 | stop 2, take-profit 2 |
| new-TP50-SL40 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -0.5% | -11.2% | -68.7% to +46.3% | -90.0% | -0.45 | -0.91 | stop 2, take-profit 2 |
| new-TP50-SL50 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -12.1% | -17.0% | -80.3% to +46.3% | -90.0% | -0.68 | -1.14 | stop 2, take-profit 2 |
| new-TP50-SL60 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -12.1% | -17.0% | -80.3% to +46.3% | -90.0% | -0.68 | -1.14 | stop 2, take-profit 2 |
| new-TP100-SL10 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -28.6% | -2.3% | -44.2% to +61.0% | -47.3% | -0.09 | -1.04 | stop 3, take-profit 1 |
| new-TP100-SL20 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +27.0% | +25.4% | -44.2% to +95.0% | -47.3% | 1.02 | -0.47 | stop 2, take-profit 2 |
| new-TP100-SL30 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +27.0% | +25.4% | -44.2% to +95.0% | -47.3% | 1.02 | -0.47 | stop 2, take-profit 2 |
| new-TP100-SL40 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +23.9% | +13.2% | -68.7% to +95.0% | -90.0% | 0.53 | -0.90 | stop 2, take-profit 2 |
| new-TP100-SL50 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +12.2% | +7.4% | -80.3% to +95.0% | -90.0% | 0.29 | -0.90 | stop 2, take-profit 2 |
| new-TP100-SL60 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +12.2% | +7.4% | -80.3% to +95.0% | -90.0% | 0.29 | -0.90 | stop 2, take-profit 2 |
| A (old entry, sell at 1 h) | 98 | 98 | none | none | +17% | -93.5% | -45.7% | -62.9% to -25.8% | -95.6% | -44.78 | -44.78 | 1 h 98 |
| B (new entry, sell at 1 h) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -91.3% | -57.0% | -92.4% to +12.2% | -92.6% | -2.28 | -2.28 | 1 h 4 |
| C (old entry, scale-out) | 98 | 98 | none | none | +51% | +0.3% | +3.2% | -6.3% to +12.0% | -90.2% | 3.10 | -3.06 | TP1 55, TP2 41, trailing stop 41, hard stop 36, time exit 21 |
| D (new entry, scale-out) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -2.9% | +4.8% | -44.2% to +53.7% | -47.3% | 0.19 | -0.53 | hard stop 2, TP1 2, TP2 2, trailing stop 2 |

### Tier 95, high cost (5% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 98 | 98 | none | none | +55% | +35.4% | -0.2% | -9.2% to +8.2% | -90.8% | -0.22 | -5.14 | take-profit 54, stop 38, 24 h 6 |
| old-TP50-SL20 (rough) | 98 | 98 | none | none | +63% | +35.4% | +3.3% | -6.1% to +11.8% | -91.3% | 3.19 | -3.54 | take-profit 62, stop 30, 24 h 6 |
| old-TP50-SL30 | 98 | 98 | none | none | +66% | +35.4% | +4.5% | -5.0% to +13.2% | -91.3% | 4.39 | -3.54 | take-profit 65, stop 27, 24 h 6 |
| old-TP50-SL40 | 98 | 98 | none | none | +70% | +35.4% | +6.0% | -3.8% to +15.2% | -91.9% | 5.92 | -3.67 | take-profit 69, stop 23, 24 h 6 |
| old-TP50-SL50 | 98 | 98 | none | none | +72% | +35.4% | +7.6% | -2.2% to +16.7% | -91.9% | 7.40 | -3.88 | take-profit 71, stop 21, 24 h 6 |
| old-TP50-SL60 | 98 | 98 | none | none | +72% | +35.4% | +6.7% | -3.4% to +16.1% | -92.5% | 6.55 | -4.23 | take-profit 71, stop 21, 24 h 6 |
| old-TP100-SL10 (rough) | 98 | 98 | none | none | +43% | -18.9% | +4.2% | -9.9% to +18.0% | -94.4% | 4.07 | -8.46 | take-profit 42, stop 50, 24 h 6 |
| old-TP100-SL20 (rough) | 98 | 98 | none | none | +50% | +35.6% | +9.0% | -5.6% to +23.5% | -94.7% | 8.83 | -5.10 | take-profit 49, stop 43, 24 h 6 |
| old-TP100-SL30 | 98 | 98 | none | none | +53% | +80.5% | +11.6% | -3.3% to +26.4% | -94.7% | 11.38 | -5.96 | take-profit 52, stop 40, 24 h 6 |
| old-TP100-SL40 | 98 | 98 | none | none | +57% | +80.5% | +15.0% | -0.1% to +30.0% | -94.7% | 14.72 | -4.24 | take-profit 56, stop 36, 24 h 6 |
| old-TP100-SL50 | 98 | 98 | none | none | +58% | +80.5% | +15.7% | +0.4% to +30.9% | -94.8% | 15.36 | -4.24 | take-profit 57, stop 35, 24 h 6 |
| old-TP100-SL60 | 98 | 98 | none | none | +58% | +80.5% | +14.8% | -0.7% to +30.3% | -94.8% | 14.51 | -4.24 | take-profit 57, stop 35, 24 h 6 |
| new-TP50-SL10 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -33.9% | -20.9% | -48.3% to +15.2% | -51.2% | -0.84 | -1.19 | stop 3, take-profit 1 |
| new-TP50-SL20 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -5.0% | -6.5% | -48.3% to +35.4% | -51.2% | -0.26 | -0.61 | stop 2, take-profit 2 |
| new-TP50-SL30 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -5.0% | -6.5% | -48.3% to +35.4% | -51.2% | -0.26 | -0.61 | stop 2, take-profit 2 |
| new-TP50-SL40 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -7.9% | -17.8% | -71.0% to +35.4% | -90.8% | -0.71 | -1.07 | stop 2, take-profit 2 |
| new-TP50-SL50 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -18.7% | -23.2% | -81.8% to +35.4% | -90.8% | -0.93 | -1.28 | stop 2, take-profit 2 |
| new-TP50-SL60 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -18.7% | -23.2% | -81.8% to +35.4% | -90.8% | -0.93 | -1.28 | stop 2, take-profit 2 |
| new-TP100-SL10 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -33.9% | -9.6% | -48.3% to +49.0% | -51.2% | -0.38 | -1.19 | stop 3, take-profit 1 |
| new-TP100-SL20 (rough) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +17.5% | +16.1% | -48.3% to +80.5% | -51.2% | 0.64 | -0.51 | stop 2, take-profit 2 |
| new-TP100-SL30 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +17.5% | +16.1% | -48.3% to +80.5% | -51.2% | 0.64 | -0.51 | stop 2, take-profit 2 |
| new-TP100-SL40 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +14.6% | +4.7% | -71.0% to +80.5% | -90.8% | 0.19 | -0.91 | stop 2, take-profit 2 |
| new-TP100-SL50 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +3.9% | -0.6% | -81.8% to +80.5% | -90.8% | -0.03 | -0.91 | stop 2, take-profit 2 |
| new-TP100-SL60 | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | +3.9% | -0.6% | -81.8% to +80.5% | -90.8% | -0.03 | -0.91 | stop 2, take-profit 2 |
| A (old entry, sell at 1 h) | 98 | 98 | none | none | +16% | -94.0% | -49.7% | -65.7% to -31.4% | -95.9% | -48.74 | -48.74 | 1 h 98 |
| B (new entry, sell at 1 h) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +25% | -91.9% | -60.2% | -93.0% to +3.8% | -93.2% | -2.41 | -2.41 | 1 h 4 |
| C (old entry, scale-out) | 98 | 98 | none | none | +45% | -7.2% | -4.5% | -13.3% to +3.7% | -91.0% | -4.44 | -7.52 | TP1 55, TP2 41, trailing stop 41, hard stop 36, time exit 21 |
| D (new entry, scale-out) | 98 | 4 | gapped past limit 12, not filled 71, outside zone 11 | gapped past limit 1, not filled 45, outside zone 6 | +50% | -10.2% | -3.0% | -48.3% to +42.3% | -51.2% | -0.12 | -0.72 | hard stop 2, TP1 2, TP2 2, trailing stop 2 |

### Tier 90+, low cost (1.25% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 233 | 233 | none | none | +40% | -13.3% | -7.2% | -13.7% to -1.0% | -91.2% | -16.89 | -18.59 | take-profit 94, stop 122, 24 h 17 |
| old-TP50-SL20 (rough) | 233 | 233 | none | none | +46% | -3.8% | -6.4% | -13.2% to +0.4% | -91.5% | -14.88 | -16.41 | take-profit 108, stop 108, 24 h 17 |
| old-TP50-SL30 | 233 | 233 | none | none | +49% | -2.7% | -5.7% | -12.7% to +1.2% | -91.8% | -13.24 | -15.38 | take-profit 115, stop 101, 24 h 17 |
| old-TP50-SL40 | 233 | 233 | none | none | +52% | +46.3% | -5.9% | -13.2% to +1.3% | -92.3% | -13.64 | -16.22 | take-profit 121, stop 95, 24 h 17 |
| old-TP50-SL50 | 233 | 233 | none | none | +54% | +46.3% | -5.2% | -13.0% to +2.2% | -92.7% | -12.19 | -15.90 | take-profit 126, stop 90, 24 h 17 |
| old-TP50-SL60 | 233 | 233 | none | none | +55% | +46.3% | -5.8% | -13.7% to +1.9% | -93.2% | -13.54 | -16.34 | take-profit 128, stop 88, 24 h 17 |
| old-TP100-SL10 (rough) | 233 | 233 | none | none | +32% | -19.6% | -2.4% | -11.4% to +6.8% | -93.4% | -5.69 | -13.14 | take-profit 74, stop 142, 24 h 17 |
| old-TP100-SL20 (rough) | 233 | 233 | none | none | +36% | -28.1% | -1.1% | -10.7% to +8.8% | -93.8% | -2.61 | -10.98 | take-profit 85, stop 131, 24 h 17 |
| old-TP100-SL30 | 233 | 233 | none | none | +39% | -34.6% | +0.2% | -9.8% to +10.5% | -94.0% | 0.44 | -11.24 | take-profit 91, stop 125, 24 h 17 |
| old-TP100-SL40 | 233 | 233 | none | none | +41% | -42.2% | +0.7% | -9.7% to +11.3% | -94.3% | 1.53 | -12.83 | take-profit 96, stop 120, 24 h 17 |
| old-TP100-SL50 | 233 | 233 | none | none | +43% | -12.1% | +0.8% | -10.0% to +11.8% | -94.6% | 1.87 | -12.15 | take-profit 100, stop 116, 24 h 17 |
| old-TP100-SL60 | 233 | 233 | none | none | +44% | -7.5% | +0.5% | -10.5% to +11.7% | -94.9% | 1.24 | -13.18 | take-profit 102, stop 114, 24 h 17 |
| new-TP50-SL10 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +43% | -16.1% | +0.8% | -28.6% to +32.9% | -47.3% | 0.06 | -0.87 | stop 4, take-profit 3 |
| new-TP50-SL20 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +46.3% | +9.7% | -24.2% to +35.5% | -47.3% | 0.68 | -0.70 | stop 3, take-profit 4 |
| new-TP50-SL30 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +46.3% | +1.4% | -38.7% to +33.8% | -87.0% | 0.10 | -1.28 | stop 3, take-profit 4 |
| new-TP50-SL40 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +46.3% | -5.6% | -51.4% to +32.9% | -90.0% | -0.39 | -1.77 | stop 3, take-profit 4 |
| new-TP50-SL50 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +46.3% | -8.9% | -61.3% to +29.6% | -90.0% | -0.62 | -1.77 | stop 3, take-profit 4 |
| new-TP50-SL60 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +46.3% | -8.9% | -61.3% to +29.6% | -90.0% | -0.62 | -1.77 | stop 3, take-profit 4 |
| new-TP100-SL10 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +43% | -16.1% | +21.7% | -22.5% to +74.7% | -47.3% | 1.52 | -0.70 | stop 4, take-profit 3 |
| new-TP100-SL20 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +95.0% | +37.6% | -17.3% to +77.3% | -47.3% | 2.63 | -0.70 | stop 3, take-profit 4 |
| new-TP100-SL30 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +95.0% | +29.3% | -29.9% to +75.6% | -87.0% | 2.05 | -1.28 | stop 3, take-profit 4 |
| new-TP100-SL40 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +95.0% | +22.3% | -44.4% to +74.7% | -90.0% | 1.56 | -1.77 | stop 3, take-profit 4 |
| new-TP100-SL50 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +95.0% | +18.9% | -54.4% to +71.4% | -90.0% | 1.33 | -1.77 | stop 3, take-profit 4 |
| new-TP100-SL60 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +95.0% | +18.9% | -54.4% to +71.4% | -90.0% | 1.33 | -1.77 | stop 3, take-profit 4 |
| A (old entry, sell at 1 h) | 233 | 233 | none | none | +12% | -90.5% | -43.4% | -58.4% to -26.0% | -95.8% | -101.14 | -101.14 | 1 h 233 |
| B (new entry, sell at 1 h) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +14% | -90.4% | -71.2% | -91.6% to -31.6% | -92.6% | -4.98 | -4.98 | 1 h 7 |
| C (old entry, scale-out) | 233 | 233 | none | none | +38% | -11.9% | -9.1% | -15.8% to -2.5% | -90.5% | -21.23 | -22.84 | TP1 110, TP2 75, trailing stop 75, hard stop 122, time exit 36 |
| D (new entry, scale-out) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.2% | +8.9% | -23.2% to +40.7% | -47.3% | 0.62 | -0.70 | hard stop 3, TP1 4, TP2 4, trailing stop 4 |

### Tier 90+, high cost (5% each way)

| Model | Signals | Trades | Skipped (reason: n) | Missed winners | Win rate | Median | Average | Avg 95% range | Worst 10% avg | Equal-stake total (stakes) | Worst drawdown (stakes) | Exits fired (trades) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-TP50-SL10 (rough) | 233 | 233 | none | none | +40% | -19.8% | -14.2% | -20.1% to -8.4% | -91.8% | -32.99 | -34.05 | take-profit 94, stop 122, 24 h 17 |
| old-TP50-SL20 (rough) | 233 | 233 | none | none | +46% | -11.0% | -13.4% | -19.7% to -7.1% | -92.1% | -31.13 | -32.19 | take-profit 108, stop 108, 24 h 17 |
| old-TP50-SL30 | 233 | 233 | none | none | +49% | -10.0% | -12.7% | -19.2% to -6.4% | -92.4% | -29.62 | -30.68 | take-profit 115, stop 101, 24 h 17 |
| old-TP50-SL40 | 233 | 233 | none | none | +52% | +35.4% | -12.9% | -19.7% to -6.2% | -92.9% | -29.98 | -31.04 | take-profit 121, stop 95, 24 h 17 |
| old-TP50-SL50 | 233 | 233 | none | none | +54% | +35.4% | -12.3% | -19.5% to -5.4% | -93.3% | -28.65 | -29.71 | take-profit 126, stop 90, 24 h 17 |
| old-TP50-SL60 | 233 | 233 | none | none | +55% | +35.4% | -12.8% | -20.2% to -5.7% | -93.7% | -29.89 | -30.95 | take-profit 128, stop 88, 24 h 17 |
| old-TP100-SL10 (rough) | 233 | 233 | none | none | +32% | -25.6% | -9.7% | -18.0% to -1.1% | -93.9% | -22.63 | -26.91 | take-profit 74, stop 142, 24 h 17 |
| old-TP100-SL20 (rough) | 233 | 233 | none | none | +36% | -33.5% | -8.5% | -17.4% to +0.7% | -94.3% | -19.77 | -23.90 | take-profit 85, stop 131, 24 h 17 |
| old-TP100-SL30 | 233 | 233 | none | none | +39% | -39.5% | -7.3% | -16.5% to +2.3% | -94.5% | -16.95 | -22.09 | take-profit 91, stop 125, 24 h 17 |
| old-TP100-SL40 | 233 | 233 | none | none | +41% | -46.5% | -6.8% | -16.4% to +3.0% | -94.7% | -15.94 | -20.71 | take-profit 96, stop 120, 24 h 17 |
| old-TP100-SL50 | 233 | 233 | none | none | +43% | -18.6% | -6.7% | -16.7% to +3.5% | -95.0% | -15.63 | -20.18 | take-profit 100, stop 116, 24 h 17 |
| old-TP100-SL60 | 233 | 233 | none | none | +44% | -14.4% | -7.0% | -17.2% to +3.4% | -95.2% | -16.21 | -21.90 | take-profit 102, stop 114, 24 h 17 |
| new-TP50-SL10 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +43% | -22.3% | -6.7% | -33.9% to +23.0% | -51.2% | -0.47 | -1.18 | stop 4, take-profit 3 |
| new-TP50-SL20 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.4% | +1.5% | -29.9% to +25.4% | -51.2% | 0.11 | -0.80 | stop 3, take-profit 4 |
| new-TP50-SL30 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.4% | -6.2% | -43.3% to +23.8% | -87.9% | -0.43 | -1.33 | stop 3, take-profit 4 |
| new-TP50-SL40 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.4% | -12.6% | -55.0% to +23.0% | -90.8% | -0.88 | -1.79 | stop 3, take-profit 4 |
| new-TP50-SL50 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.4% | -15.7% | -64.2% to +19.9% | -90.8% | -1.10 | -1.81 | stop 3, take-profit 4 |
| new-TP50-SL60 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +35.4% | -15.7% | -64.2% to +19.9% | -90.8% | -1.10 | -1.81 | stop 3, take-profit 4 |
| new-TP100-SL10 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +43% | -22.3% | +12.6% | -28.3% to +61.7% | -51.2% | 0.88 | -0.80 | stop 4, take-profit 3 |
| new-TP100-SL20 (rough) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +80.5% | +27.3% | -23.4% to +64.1% | -51.2% | 1.91 | -0.80 | stop 3, take-profit 4 |
| new-TP100-SL30 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +80.5% | +19.6% | -35.2% to +62.5% | -87.9% | 1.37 | -1.33 | stop 3, take-profit 4 |
| new-TP100-SL40 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +80.5% | +13.2% | -48.5% to +61.7% | -90.8% | 0.92 | -1.79 | stop 3, take-profit 4 |
| new-TP100-SL50 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +80.5% | +10.1% | -57.8% to +58.6% | -90.8% | 0.71 | -1.79 | stop 3, take-profit 4 |
| new-TP100-SL60 | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +80.5% | +10.1% | -57.8% to +58.6% | -90.8% | 0.71 | -1.79 | stop 3, take-profit 4 |
| A (old entry, sell at 1 h) | 233 | 233 | none | none | +12% | -91.2% | -47.6% | -61.5% to -31.5% | -96.1% | -110.96 | -110.96 | 1 h 233 |
| B (new entry, sell at 1 h) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +14% | -91.1% | -73.4% | -92.2% to -36.7% | -93.2% | -5.13 | -5.13 | 1 h 7 |
| C (old entry, scale-out) | 233 | 233 | none | none | +33% | -18.5% | -15.9% | -22.1% to -9.8% | -91.2% | -37.01 | -38.14 | TP1 110, TP2 75, trailing stop 75, hard stop 122, time exit 36 |
| D (new entry, scale-out) | 233 | 7 | outside zone 132, gapped past limit 16, not filled 78 | outside zone 58, gapped past limit 1, not filled 47 | +57% | +25.1% | +0.8% | -28.9% to +30.2% | -51.2% | 0.06 | -0.80 | hard stop 3, TP1 4, TP2 4, trailing stop 4 |

