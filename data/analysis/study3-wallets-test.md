# Study III secondary: buyer-wallet rules (learned on days 1-4, measured once on days 5-7)

Learned on days 1-4 and committed before this run: 499 smart wallets; feature rule `devSold <= 44.1608` (days 1-4: 33.3% (11 of 33; 19.8%-50.4%)).

| Days 5-7 | Doubled within 24 h | Compared with the other group |
|---|---|---|
| Tier-95 signals passing the feature rule | 43.3% (13 of 30; 27.4%-60.8%) | intervals overlap |
| Tier-95 signals failing it | 0.0% (0 of 4; 0.0%-49.0%) | |
| All tier-95 signals with a wallet summary | 38.2% (13 of 34; 23.9%-55.0%) | |
| Tier-95 signals with a smart wallet's first buy before the signal | 35.7% (5 of 14; 16.3%-61.2%) | intervals overlap |
| Tier-95 signals without | 40.0% (8 of 20; 21.9%-61.3%) | |
| Coins past 10% of the curve at 5 min, smart wallet bought by 5 min (2x from age 5 min) | 23.0% (148 of 643; 19.9%-26.4%) | higher, intervals do not overlap |
| Same coins, no smart wallet by 5 min | 8.1% (303 of 3733; 7.3%-9.0%) | |

Secondary and not decisive (protocol). Brief trade-feed reconnects are logged in gaps.ndjson; buys made during them are missing from the wallet data.
