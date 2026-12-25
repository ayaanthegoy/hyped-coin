# EXPLORATORY crash-wallet analysis: days 1–4 (Part 1, and the warning chosen on these days)

Generated 2026-12-25T02:19:30.303Z. Rules: RULES.md.

## Part 1: who made the crash sell (days 1–4)

68 of 98 coins had a single transaction that cut the price by at least half the entry price; 68 have an identified seller.

| | Coins |
|---|---|
| Seller got its tokens mainly by: creator | 3 |
| Seller got its tokens mainly by: first-minute buy | 9 |
| Seller got its tokens mainly by: later buy | 50 |
| Seller got its tokens mainly by: sent from another wallet | 6 |
| Seller got its tokens mainly by: unknown | 0 |
| Seller held tokens at the signal | 43 |
| … was a top-5 holder at the signal | 43 |
| … was the largest holder at the signal | 33 |
| Seller held at the signal at least the amount it sold | 38 |
| Seller bought tokens after the signal | 32 |
| Crash sale in the pool (after graduation) | 59 |
| Seller balance approximate | 0 |

- Median share of supply sold in the crash transaction: 4.1%; median share the seller held at the signal: 26.9%.
- Median time from the entry to the crash sale: 21.6 min.
- Same wallet as crash seller in more than one coin: DHLAr4… (8 coins), AqD21n… (7 coins), DBAFaj… (3 coins), 4o1UGu… (2 coins), 9V48d8… (2 coins), 3s6Fgi… (2 coins).
- Seller (not the creator) got tokens in a transaction signed by the creator: 25 coins.
- Repeat sellers' share of supply at the signal: DHLAr4… 48.6%, 48.2%, 49.2%, 50.2%, 48.9%, 52.1%, 50.3%, 26.9%; AqD21n… 60.1%, 59.9%, 51.3%, 47.5%, 50.7%, 46.6%, 41.6%; DBAFaj… 0.0%, 67.4%, 62.1%; 4o1UGu… 73.4%, 69.3%; 9V48d8… 23.2%, 22.8%; 3s6Fgi… 75.6%, 72.9%.
- Sender of the seller's tokens was the coin's creator: 6; was another coin's crash seller: 0; seller created another tier-95 coin: 0.

## Part 2: was there a warning at the signal? (days 1–4, selection)

- 98 coins; outcomes: 30 early crash, 64 reached +100% first, 4 neither.
- Supply check (curve + pool + holders vs supply at the signal): median gap 0.0%, largest 0.6%; 2 coins with a gap over 0.1%.
- Top-5 balances changed by the token-account check: 0 holder balances in 0 coins.
- Largest holder at the signal got its tokens in a transaction signed by the creator (a link shown on-chain): 32 of 98 coins; largest holder is the creator: 1.
- Approximate coins: 0.

28 rules tried; 8 flagged 20–60% of signals. Chosen: **creator >= 15%**.

### All 28 rules (eligible ones marked *)

| Rule | Flagged | Early-crash rate, flagged (95% range) | Unflagged | All | Early crashes caught | Winners wrongly flagged | Random flagging: expected caught (95% range) | Chance random catches as many |
|---|---|---|---|---|---|---|---|---|
| top1 >= 5% | 74 (75.5%) | 31.1% (21.7%–42.3%) | 29.2% (14.9%–49.2%) | 30.6% (22.4%–40.3%) | 23 of 30 | 49 of 64 | 22.7 (19–26) | 0.538 |
| top1 >= 10% | 71 (72.4%) | 31.0% (21.4%–42.5%) | 29.6% (15.9%–48.5%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 21.7 (18–26) | 0.551 |
| top1 >= 15% | 71 (72.4%) | 31.0% (21.4%–42.5%) | 29.6% (15.9%–48.5%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 21.7 (18–26) | 0.551 |
| top1 >= 20% | 71 (72.4%) | 31.0% (21.4%–42.5%) | 29.6% (15.9%–48.5%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 21.7 (18–26) | 0.551 |
| top1 >= 30% | 67 (68.4%) | 29.9% (20.2%–41.7%) | 32.3% (18.6%–49.9%) | 30.6% (22.4%–40.3%) | 20 of 30 | 46 of 64 | 20.5 (16–25) | 0.686 |
| top1 >= 40% | 66 (67.3%) | 30.3% (20.6%–42.2%) | 31.3% (18.0%–48.6%) | 30.6% (22.4%–40.3%) | 20 of 30 | 45 of 64 | 20.2 (16–24) | 0.632 |
| * top1 >= 50% | 46 (46.9%) | 30.4% (19.1%–44.8%) | 30.8% (19.9%–44.3%) | 30.6% (22.4%–40.3%) | 14 of 30 | 32 of 64 | 14.1 (10–19) | 0.600 |
| top5 >= 5% | 93 (94.9%) | 31.2% (22.7%–41.2%) | 20.0% (3.6%–62.4%) | 30.6% (22.4%–40.3%) | 29 of 30 | 60 of 64 | 28.5 (26–30) | 0.513 |
| top5 >= 10% | 83 (84.7%) | 31.3% (22.4%–41.9%) | 26.7% (10.9%–52.0%) | 30.6% (22.4%–40.3%) | 26 of 30 | 54 of 64 | 25.4 (22–28) | 0.489 |
| top5 >= 15% | 79 (80.6%) | 32.9% (23.6%–43.9%) | 21.1% (8.5%–43.3%) | 30.6% (22.4%–40.3%) | 26 of 30 | 51 of 64 | 24.2 (21–28) | 0.237 |
| top5 >= 20% | 73 (74.5%) | 31.5% (22.0%–42.9%) | 28.0% (14.3%–47.6%) | 30.6% (22.4%–40.3%) | 23 of 30 | 48 of 64 | 22.3 (18–26) | 0.476 |
| top5 >= 30% | 72 (73.5%) | 30.6% (21.1%–42.0%) | 30.8% (16.5%–50.0%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 22.0 (18–26) | 0.611 |
| top5 >= 40% | 71 (72.4%) | 31.0% (21.4%–42.5%) | 29.6% (15.9%–48.5%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 21.7 (18–26) | 0.551 |
| top5 >= 50% | 71 (72.4%) | 31.0% (21.4%–42.5%) | 29.6% (15.9%–48.5%) | 30.6% (22.4%–40.3%) | 22 of 30 | 48 of 64 | 21.7 (18–26) | 0.551 |
| * creator >= 5% | 50 (51.0%) | 30.0% (19.1%–43.8%) | 31.3% (19.9%–45.3%) | 30.6% (22.4%–40.3%) | 15 of 30 | 35 of 64 | 15.3 (11–20) | 0.638 |
| * creator >= 10% | 44 (44.9%) | 29.5% (18.2%–44.2%) | 31.5% (20.7%–44.7%) | 30.6% (22.4%–40.3%) | 13 of 30 | 31 of 64 | 13.5 (9–18) | 0.664 |
| * creator >= 15% | 33 (33.7%) | 33.3% (19.8%–50.4%) | 29.2% (19.6%–41.2%) | 30.6% (22.4%–40.3%) | 11 of 30 | 22 of 64 | 10.1 (6–14) | 0.423 |
| * creator >= 20% | 31 (31.6%) | 32.3% (18.6%–49.9%) | 29.9% (20.2%–41.7%) | 30.6% (22.4%–40.3%) | 10 of 30 | 21 of 64 | 9.5 (5–14) | 0.494 |
| creator >= 30% | 0 (0.0%) | – (0.0%–0.0%) | 30.6% (22.4%–40.3%) | 30.6% (22.4%–40.3%) | 0 of 30 | 0 of 64 | 0.0 (0–0) | 1.000 |
| creator >= 40% | 0 (0.0%) | – (0.0%–0.0%) | 30.6% (22.4%–40.3%) | 30.6% (22.4%–40.3%) | 0 of 30 | 0 of 64 | 0.0 (0–0) | 1.000 |
| creator >= 50% | 0 (0.0%) | – (0.0%–0.0%) | 30.6% (22.4%–40.3%) | 30.6% (22.4%–40.3%) | 0 of 30 | 0 of 64 | 0.0 (0–0) | 1.000 |
| firstMin >= 5% | 98 (100.0%) | 30.6% (22.4%–40.3%) | – (0.0%–0.0%) | 30.6% (22.4%–40.3%) | 30 of 30 | 64 of 64 | 30.0 (30–30) | 1.000 |
| firstMin >= 10% | 92 (93.9%) | 31.5% (22.9%–41.6%) | 16.7% (3.0%–56.4%) | 30.6% (22.4%–40.3%) | 29 of 30 | 59 of 64 | 28.2 (26–30) | 0.401 |
| firstMin >= 15% | 85 (86.7%) | 31.8% (22.8%–42.3%) | 23.1% (8.2%–50.3%) | 30.6% (22.4%–40.3%) | 27 of 30 | 54 of 64 | 26.0 (23–29) | 0.390 |
| firstMin >= 20% | 84 (85.7%) | 31.0% (22.1%–41.5%) | 28.6% (11.7%–54.6%) | 30.6% (22.4%–40.3%) | 26 of 30 | 54 of 64 | 25.7 (22–29) | 0.565 |
| * firstMin >= 30% | 53 (54.1%) | 30.2% (19.5%–43.5%) | 31.1% (19.5%–45.7%) | 30.6% (22.4%–40.3%) | 16 of 30 | 34 of 64 | 16.2 (12–21) | 0.626 |
| * firstMin >= 40% | 49 (50.0%) | 28.6% (17.8%–42.4%) | 32.7% (21.2%–46.6%) | 30.6% (22.4%–40.3%) | 14 of 30 | 32 of 64 | 15.0 (11–19) | 0.744 |
| * firstMin >= 50% | 48 (49.0%) | 27.1% (16.6%–41.0%) | 34.0% (22.4%–47.8%) | 30.6% (22.4%–40.3%) | 13 of 30 | 32 of 64 | 14.7 (10–19) | 0.832 |

