# Version 2, Part 3: winners vs lookalikes (exploratory)

Study III week, 113498 complete coins. A **winner** is a coin with a run (doubling within 60 minutes from the start of the run without first falling 60%; DEFINITIONS.md section 3). Runners: 6615 (days 1-4: 3531; days 5-7: 3084). 4361 start at minute 0 or 1 (nothing to compare before them) and 149 after minute 120; 2105 start at minutes 2-120 and are matched. With at least one lookalike: 1031 (days 1-4, 2993 lookalikes) and 980 (days 5-7, 2861); 94 had none.

**How to read the score.** For each clue, the share of (winner, lookalike) pairs where the winner's value was higher (ties count half). 0.50 = no difference; above 0.50 = winners higher. The "corrected" range allows for the 40 tests (Bonferroni). A clue **passes** if its corrected range on days 1-4 excludes 0.50; days 5-7 are the check (partly seen before).

| Rank | Clue | Minutes before run | Days 1-4 score | Corrected range | 95% range | Winner median | Lookalike median | Pairs | Passes days 1-4 | Days 5-7 score | Corrected range | Passes days 5-7 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | buying speed (SOL bought in the minute before) | 1 | 0.645 | 0.60–0.69 | 0.62–0.67 | 0.092 | 0.000 | 1849 | **yes** | 0.682 | 0.64–0.72 | **yes** |
| 2 | creator's launch buy (SOL) | 3 | 0.601 | 0.53–0.66 | 0.57–0.64 | 0.059 | 0.059 | 1005 | **yes** | 0.584 | 0.53–0.64 | **yes** |
| 3 | creator's launch buy (SOL) | 5 | 0.601 | 0.53–0.67 | 0.56–0.64 | 0.059 | 0.059 | 657 | **yes** | 0.592 | 0.52–0.66 | **yes** |
| 4 | creator's launch buy (SOL) | 1 | 0.586 | 0.54–0.62 | 0.56–0.61 | 0.059 | 0.059 | 1849 | **yes** | 0.563 | 0.53–0.60 | **yes** |
| 5 | creator's number of coins | 1 | 0.416 | 0.37–0.46 | 0.39–0.45 | 208 | 3034 | 1849 | **yes** | 0.399 | 0.36–0.44 | **yes** |
| 6 | creator's number of coins | 3 | 0.420 | 0.36–0.48 | 0.38–0.46 | 122 | 2628 | 1005 | **yes** | 0.366 | 0.31–0.42 | **yes** |
| 7 | buying speed (SOL bought in the minute before) | 3 | 0.580 | 0.53–0.63 | 0.55–0.61 | 0.000 | 0.000 | 1005 | **yes** | 0.658 | 0.60–0.72 | **yes** |
| 8 | creator's launch buy (SOL) | 10 | 0.578 | 0.49–0.67 | 0.52–0.64 | 0.059 | 0.059 | 364 | no | 0.587 | 0.48–0.70 | no |
| 9 | biggest 3 buyers' share of SOL bought | 3 | 0.576 | 0.51–0.64 | 0.53–0.62 | 0.923 | 0.889 | 945 | **yes** | 0.594 | 0.54–0.65 | **yes** |
| 10 | buying speed (SOL bought in the minute before) | 5 | 0.572 | 0.51–0.63 | 0.54–0.61 | 0.000 | 0.000 | 657 | **yes** | 0.624 | 0.56–0.70 | **yes** |
| 11 | creator's number of coins | 5 | 0.432 | 0.35–0.51 | 0.38–0.48 | 81.00 | 265 | 657 | no | 0.349 | 0.28–0.43 | **yes** |
| 12 | bot wallets among buyers | 3 | 0.433 | 0.37–0.49 | 0.39–0.47 | 4.00 | 5.00 | 1005 | **yes** | 0.380 | 0.32–0.45 | **yes** |
| 13 | biggest 3 buyers' share of SOL bought | 5 | 0.567 | 0.49–0.65 | 0.52–0.62 | 0.885 | 0.867 | 606 | no | 0.577 | 0.50–0.65 | **yes** |
| 14 | creator's number of coins | 10 | 0.437 | 0.33–0.52 | 0.37–0.50 | 73.00 | 141 | 364 | no | 0.326 | 0.21–0.46 | **yes** |
| 15 | biggest 3 buyers' share of SOL bought | 1 | 0.557 | 0.50–0.61 | 0.53–0.59 | 0.931 | 0.916 | 1742 | **yes** | 0.569 | 0.52–0.61 | **yes** |
| 16 | bot wallets among buyers | 1 | 0.444 | 0.40–0.50 | 0.41–0.47 | 4.00 | 5.00 | 1849 | **yes** | 0.402 | 0.36–0.44 | **yes** |
| 17 | average buy size (SOL) | 1 | 0.554 | 0.51–0.60 | 0.53–0.58 | 0.248 | 0.226 | 1720 | **yes** | 0.590 | 0.55–0.64 | **yes** |
| 18 | SOL sold by the creator so far | 1 | 0.454 | 0.41–0.50 | 0.43–0.48 | 0.004 | 0.011 | 1849 | **yes** | 0.466 | 0.42–0.51 | no |
| 19 | buyers so far | 3 | 0.454 | 0.39–0.52 | 0.41–0.50 | 7.00 | 8.00 | 1005 | no | 0.431 | 0.36–0.49 | **yes** |
| 20 | buying speed (SOL bought in the minute before) | 10 | 0.545 | 0.47–0.61 | 0.50–0.59 | 0.000 | 0.000 | 364 | no | 0.620 | 0.55–0.70 | **yes** |
| 21 | biggest 3 buyers' share of SOL bought | 10 | 0.545 | 0.43–0.65 | 0.48–0.61 | 0.865 | 0.854 | 332 | no | 0.585 | 0.44–0.70 | no |
| 22 | SOL sold by the creator so far | 5 | 0.455 | 0.38–0.54 | 0.41–0.50 | 0.010 | 0.012 | 657 | no | 0.468 | 0.38–0.56 | no |
| 23 | bot wallets among buyers | 10 | 0.459 | 0.36–0.56 | 0.39–0.52 | 6.00 | 6.00 | 364 | no | 0.395 | 0.27–0.52 | no |
| 24 | snipers (buys in the first 3 slots) | 10 | 0.538 | 0.45–0.63 | 0.48–0.59 | 1.00 | 1.00 | 364 | no | 0.486 | 0.39–0.59 | no |
| 25 | SOL sold by the creator so far | 3 | 0.463 | 0.40–0.53 | 0.42–0.50 | 0.009 | 0.010 | 1005 | no | 0.466 | 0.41–0.54 | no |
| 26 | bot wallets among buyers | 5 | 0.464 | 0.39–0.55 | 0.41–0.52 | 6.00 | 6.00 | 657 | no | 0.380 | 0.30–0.45 | **yes** |
| 27 | buyers so far | 1 | 0.471 | 0.43–0.52 | 0.44–0.50 | 7.00 | 7.00 | 1849 | no | 0.454 | 0.40–0.50 | no |
| 28 | snipers (buys in the first 3 slots) | 5 | 0.526 | 0.46–0.59 | 0.49–0.56 | 1.00 | 0.000 | 657 | no | 0.483 | 0.43–0.55 | no |
| 29 | average buy size (SOL) | 10 | 0.479 | 0.36–0.60 | 0.41–0.55 | 0.272 | 0.312 | 328 | no | 0.546 | 0.43–0.67 | no |
| 30 | buyers so far | 5 | 0.480 | 0.40–0.56 | 0.43–0.53 | 8.00 | 9.00 | 657 | no | 0.458 | 0.38–0.55 | no |
| 31 | average buy size (SOL) | 3 | 0.519 | 0.45–0.59 | 0.47–0.56 | 0.245 | 0.241 | 935 | no | 0.565 | 0.50–0.63 | no |
| 32 | snipers (buys in the first 3 slots) | 3 | 0.514 | 0.47–0.58 | 0.48–0.55 | 0.000 | 0.000 | 1005 | no | 0.467 | 0.42–0.52 | no |
| 33 | snipers (buys in the first 3 slots) | 1 | 0.489 | 0.45–0.52 | 0.47–0.51 | 0.000 | 0.000 | 1849 | no | 0.476 | 0.44–0.51 | no |
| 34 | Telegram channels that had called it | 10 | 0.490 | 0.48–0.50 | 0.48–0.50 | 0.000 | 0.000 | 364 | no | 0.492 | 0.46–0.52 | no |
| 35 | average buy size (SOL) | 5 | 0.509 | 0.43–0.59 | 0.46–0.56 | 0.262 | 0.265 | 599 | no | 0.555 | 0.46–0.64 | no |
| 36 | SOL sold by the creator so far | 10 | 0.508 | 0.41–0.61 | 0.44–0.57 | 0.034 | 0.014 | 364 | no | 0.459 | 0.33–0.59 | no |
| 37 | Telegram channels that had called it | 3 | 0.496 | 0.49–0.50 | 0.49–0.50 | 0.000 | 0.000 | 1005 | no | 0.497 | 0.49–0.51 | no |
| 38 | Telegram channels that had called it | 5 | 0.496 | 0.49–0.51 | 0.49–0.50 | 0.000 | 0.000 | 657 | no | 0.496 | 0.48–0.51 | no |
| 39 | buyers so far | 10 | 0.497 | 0.40–0.61 | 0.43–0.57 | 10.00 | 10.00 | 364 | no | 0.494 | 0.36–0.62 | no |
| 40 | Telegram channels that had called it | 1 | 0.498 | 0.49–0.50 | 0.50–0.50 | 0.000 | 0.000 | 1849 | no | 0.498 | 0.49–0.50 | no |

## Smart wallets (the fixed list of 499, SHA-256 25b2cb4513285c31…, learned on days 1-4)

**Days 5-7 (the test days of the original result)** (4360 coins past 10% of the curve at 5 min; median early buyers: 213 with a smart wallet, 15 without)

| Outcome | Smart wallet by 5 min | No smart wallet | Same number of early buyers: smart | Same number: none (re-weighted) | Risk ratio (Mantel-Haenszel) | 95% range | Strata used |
|---|---|---|---|---|---|---|---|
| 2x from the 5-minute value within 24 h (Study III test) | 23.0% (148 of 643) | 8.1% (301 of 3717) | 20.3% | 13.1% | 1.48 | 1.12–1.97 | 177 |
| Version 2 win, buying at 5 min + 60 s | 13.4% (86 of 643) | 4.7% (176 of 3717) | 12.2% | 9.1% | 1.37 | 0.94–2.01 | 177 |

**Days 1-4 (in-sample: the list was learned here)** (4654 coins past 10% of the curve at 5 min; median early buyers: 222 with a smart wallet, 18 without)

| Outcome | Smart wallet by 5 min | No smart wallet | Same number of early buyers: smart | Same number: none (re-weighted) | Risk ratio (Mantel-Haenszel) | 95% range | Strata used |
|---|---|---|---|---|---|---|---|
| 2x from the 5-minute value within 24 h (Study III test) | 35.1% (272 of 775) | 7.0% (273 of 3879) | 36.7% | 4.3% | 7.22 | 5.36–9.72 | 227 |
| Version 2 win, buying at 5 min + 60 s | 23.2% (180 of 775) | 4.0% (154 of 3879) | 23.0% | 3.3% | 6.20 | 4.27–8.99 | 227 |

## Five real pairs (days 1-4, first five winners by run start with the run at least 10 minutes in, each with its nearest lookalike)

**Winner H8vCQh… vs lookalike cRTVAS…**: run starts at age 28 min (2026-12-19T01:55 UTC; lookalike at the same age 2026-12-21T01:59 UTC).

| Minutes from run start | -10 | -5 | -3 | -1 | 0 | 5 | 15 | 30 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Winner: price vs run start | 31.35x | 1.01x | 1.00x | 1.00x | 1.00x | 0.66x | 0.66x | 0.66x | 0.66x |
| Winner: buyers so far | 7 | 11 | 11 | 11 | 11 | 15 | 15 | 15 | 15 |
| Winner: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Winner: top-3 share | 86% | 86% | 86% | 86% | 86% | 87% | 87% | 87% | 87% |
| Winner: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lookalike: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x |
| Lookalike: buyers so far | 21 | 21 | 21 | 21 | 21 | 21 | 21 | 21 | 21 |
| Lookalike: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Lookalike: top-3 share | 52% | 52% | 52% | 52% | 52% | 52% | 52% | 52% | 52% |
| Lookalike: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Winner FTmYpj… vs lookalike 7ZiMP3…**: run starts at age 13 min (2026-12-19T05:07 UTC; lookalike at the same age 2026-12-21T04:08 UTC).

| Minutes from run start | -10 | -5 | -3 | -1 | 0 | 5 | 15 | 30 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Winner: price vs run start | 2.63x | 1.00x | 1.00x | 1.00x | 1.00x | 7.48x | 7.48x | 7.48x | 7.48x |
| Winner: buyers so far | 9 | 9 | 9 | 9 | 9 | 10 | 10 | 10 | 10 |
| Winner: SOL bought in the minute | 0.6 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Winner: top-3 share | 98% | 98% | 98% | 98% | 98% | 96% | 96% | 96% | 96% |
| Winner: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lookalike: price vs run start | 1.15x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x |
| Lookalike: buyers so far | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 8 |
| Lookalike: SOL bought in the minute | 0.1 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Lookalike: top-3 share | 94% | 94% | 94% | 94% | 94% | 94% | 94% | 94% | 94% |
| Lookalike: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Winner 8Rm5Dh… vs lookalike 8ErTep…**: run starts at age 52 min (2026-12-19T05:20 UTC; lookalike at the same age 2026-12-20T05:21 UTC).

| Minutes from run start | -10 | -5 | -3 | -1 | 0 | 5 | 15 | 30 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Winner: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.12x | 1.12x | 1.10x | 2.39x |
| Winner: buyers so far | 27 | 27 | 27 | 27 | 27 | 30 | 30 | 30 | 43 |
| Winner: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Winner: top-3 share | 52% | 52% | 52% | 52% | 52% | 58% | 58% | 58% | 45% |
| Winner: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lookalike: price vs run start | 1.01x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 0.88x | 0.88x |
| Lookalike: buyers so far | 497 | 497 | 497 | 497 | 497 | 497 | 497 | 497 | 497 |
| Lookalike: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Lookalike: top-3 share | 10% | 10% | 10% | 10% | 10% | 10% | 10% | 10% | 10% |
| Lookalike: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Winner 5MxGEh… vs lookalike BvoQgZ…**: run starts at age 110 min (2026-12-19T06:31 UTC; lookalike at the same age 2026-12-19T06:33 UTC).

| Minutes from run start | -10 | -5 | -3 | -1 | 0 | 5 | 15 | 30 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Winner: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 4.74x | 4.74x | 4.74x | 4.74x |
| Winner: buyers so far | 18 | 18 | 18 | 18 | 18 | 18 | 18 | 18 | 18 |
| Winner: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Winner: top-3 share | 61% | 61% | 61% | 61% | 61% | 62% | 62% | 62% | 62% |
| Winner: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lookalike: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x |
| Lookalike: buyers so far | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 |
| Lookalike: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Lookalike: top-3 share | 99% | 99% | 99% | 99% | 99% | 99% | 99% | 99% | 99% |
| Lookalike: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Winner 2kxrMv… vs lookalike JEJAMc…**: run starts at age 100 min (2026-12-19T07:42 UTC; lookalike at the same age 2026-12-20T07:42 UTC).

| Minutes from run start | -10 | -5 | -3 | -1 | 0 | 5 | 15 | 30 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Winner: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 2.29x | 1.11x | 1.00x | 1.00x |
| Winner: buyers so far | 2 | 2 | 2 | 2 | 2 | 5 | 24 | 24 | 24 |
| Winner: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Winner: top-3 share | 100% | 100% | 100% | 100% | 100% | 100% | 87% | 87% | 87% |
| Winner: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lookalike: price vs run start | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x | 1.00x |
| Lookalike: buyers so far | 14 | 14 | 14 | 14 | 14 | 14 | 14 | 14 | 14 |
| Lookalike: SOL bought in the minute | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Lookalike: top-3 share | 87% | 87% | 87% | 87% | 87% | 87% | 87% | 87% | 87% |
| Lookalike: Telegram channels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

