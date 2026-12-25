# EXPLORATORY crash-wallet warning: creator >= 15%, days 1–4 and days 5–8 (previously seen, not a clean test)

Generated 2026-12-25T02:20:05.721Z. Chosen on days 1–4 and committed before this test. Rules: RULES.md.

| Rule | Flagged | Early-crash rate, flagged (95% range) | Unflagged | All | Early crashes caught | Winners wrongly flagged | Random flagging: expected caught (95% range) | Chance random catches as many |
|---|---|---|---|---|---|---|---|---|
| Days 1–4 (chosen on): creator >= 15%| 33 (33.7%) | 33.3% (19.8%–50.4%) | 29.2% (19.6%–41.2%) | 30.6% (22.4%–40.3%) | 11 of 30 | 22 of 64 | 10.1 (6–14) | 0.423 |
| Days 5–8 (previously seen, not a clean test)| 58 (56.3%) | 48.3% (35.9%–60.8%) | 48.9% (35.0%–63.0%) | 48.5% (39.1%–58.1%) | 28 of 50 | 29 of 48 | 28.2 (23–33) | 0.603 |

### Without approximate coins

| Rule | Flagged | Early-crash rate, flagged (95% range) | Unflagged | All | Early crashes caught | Winners wrongly flagged | Random flagging: expected caught (95% range) | Chance random catches as many |
|---|---|---|---|---|---|---|---|---|
| creator >= 15% | 33 (33.7%) | 33.3% (19.8%–50.4%) | 29.2% (19.6%–41.2%) | 30.6% (22.4%–40.3%) | 11 of 30 | 22 of 64 | 10.1 (6–14) | 0.423 |
| creator >= 15% | 58 (59.2%) | 48.3% (35.9%–60.8%) | 42.5% (28.5%–57.8%) | 45.9% (36.4%–55.8%) | 28 of 45 | 29 of 48 | 26.6 (22–31) | 0.361 |

### Days 5–8 data

- 103 coins; outcomes: 50 early crash, 48 reached +100% first, 5 neither.
- Supply check (curve + pool + holders vs supply at the signal): median gap 0.0%, largest 17.6%; 9 coins with a gap over 0.1%.
- Top-5 balances changed by the token-account check: 15 holder balances in 5 coins.
- Largest holder at the signal got its tokens in a transaction signed by the creator (a link shown on-chain): 14 of 103 coins; largest holder is the creator: 41.
- Approximate coins: 5 (creation-to-signal history capped at 10,000 transactions).

