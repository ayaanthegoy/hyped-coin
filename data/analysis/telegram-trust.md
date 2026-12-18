# Telegram trust engine (tg-trust-2): Study II calls, exploratory

Graded calls: 8368 from 19 channels. Channels are anonymised (C = curated, F = high-volume feed).

## 1. Channel Trust Scores (all calls)

| Channel | Trust | Graded calls | Doubled | Collapsed (90%+ loss) | Late calls | Spike-and-dump | Views per post / subscribers | Risk signals observed |
|---|---|---|---|---|---|---|---|---|
| C8 | 82 | 56 | 25.0% | 0.0% | 0.0% | 0.0% | 29.1% | none |
| C6 | 78 | 120 | 30.0% | 12.5% | 5.4% | 0.0% | 3.8% | none |
| C7 | 76 | 58 | 27.6% | 20.7% | 15.0% | 0.0% | 12.0% | none |
| C9 | 75 | 160 | 20.0% | 19.4% | 9.8% | 0.0% | 2.1% | none |
| C10 | 74 | 107 | 18.7% | 31.8% | 24.3% | 0.9% | 11.6% | none |
| C11 | 72 (low confidence) | 22 | 27.3% | 9.1% | 4.5% | 0.0% | 9.2% | none |
| F5 | 66 | 280 | 26.8% | 37.5% | 22.6% | 1.1% | 0.4% | Very low views per post (0.4% of subscribers): possible inactive or bought audience |
| F2 | 64 | 288 | 34.7% | 23.3% | 37.7% | 4.2% | 0.2% | Very low views per post (0.2% of subscribers): possible inactive or bought audience |
| F6 | 63 | 279 | 26.5% | 35.1% | 35.2% | 2.2% | 0.2% | Very low views per post (0.2% of subscribers): possible inactive or bought audience |
| F7 | 63 | 298 | 25.5% | 5.7% | 0.0% | 10.7% | 0.8% | Spike-and-dump pattern after 11% of calls; Very low views per post (0.8% of subscribers): possible inactive or bought audience |
| F4 | 61 | 293 | 29.0% | 7.2% | 66.7% | 14.7% | 3.2% | Spike-and-dump pattern after 15% of calls |
| C5 | 60 | 583 | 31.4% | 30.5% | 50.3% | 5.0% | 1.7% | Late calls: 50% of calls came after the price had already doubled in the past hour |
| C4 | 51 | 3588 | 33.5% | 46.7% | 54.3% | 6.6% | 0.6% | Late calls: 54% of calls came after the price had already doubled in the past hour; Very low views per post (0.6% of subscribers): possible inactive or bought audience |
| F3 | 45 | 291 | 32.0% | 58.1% | 58.2% | 10.7% | 0.7% | Late calls: 58% of calls came after the price had already doubled in the past hour; Spike-and-dump pattern after 11% of calls; 58% of called tokens lost 90%+ within 24 h; Very low views per post (0.7% of subscribers): possible inactive or bought audience |
| C1 | 44 | 47 | 40.4% | 91.5% | n/a | 14.9% | 2.7% | Spike-and-dump pattern after 15% of calls; 91% of called tokens lost 90%+ within 24 h |
| F8 | 43 | 34 | 26.5% | 76.5% | 50.0% | 20.6% | 0.2% | Spike-and-dump pattern after 21% of calls; 76% of called tokens lost 90%+ within 24 h; Very low views per post (0.2% of subscribers): possible inactive or bought audience |
| F1 | 41 | 136 | 36.8% | 86.8% | n/a | 10.3% | 0.6% | Spike-and-dump pattern after 10% of calls; 87% of called tokens lost 90%+ within 24 h; Very low views per post (0.6% of subscribers): possible inactive or bought audience |
| C2 | 37 | 732 | 37.8% | 61.6% | 75.0% | 18.0% | 2.2% | Late calls: 75% of calls came after the price had already doubled in the past hour; Spike-and-dump pattern after 18% of calls; 62% of called tokens lost 90%+ within 24 h |
| C3 | 35 | 996 | 36.7% | 66.9% | 90.2% | 8.3% | 0.7% | Late calls: 90% of calls came after the price had already doubled in the past hour; 67% of called tokens lost 90%+ within 24 h; Very low views per post (0.7% of subscribers): possible inactive or bought audience |

All-channel averages used for adjustment: doubled 32.6%, collapsed 44.6%, late 46.3%, spike-and-dump 7.6% (each channel's rate is pulled toward these by the weight of 50 calls).

## 2. Check without hindsight

Trust and copy networks learned on calls before 2026-10-17; call risk scored on later calls.

| Call Risk at the call | Calls | Doubled | Collapsed |
|---|---|---|---|
| 0-19 (few or none) | 3286 | 30.1% | 36.6% |
| 20-39 | 896 | 34.5% | 65.4% |
| 40+ (several signals) | 2 | 0.0% | 50.0% |
| all second-half calls | 4184 | 31.0% | 42.8% |

| Signal present | Calls | Doubled | Collapsed |
|---|---|---|---|
| Calling channel's record shows risk signals | 3192 | 32.4% | 48.5% |
| No risk signal | 989 | 26.7% | 24.4% |
| Price already up in the hour before the call | 724 | 28.2% | 34.4% |
| Post reads as paid promotion (ad / promo / sponsored) | 8 | 12.5% | 37.5% |

Channels ranked by first-half trust (20+ later calls each). Later calls of the top half: collapsed 28.4%, spike-and-dump 1.9%, doubled 26.3% (n = 634). Bottom half: collapsed 48.4%, spike-and-dump 7.4%, doubled 32.4% (n = 3176).

Telegram hype examples: one average channel = 28; three average channels = 63; three trusted (80) channels = 80.
