# EXPLORATORY: who causes the crash, and could we have seen it coming?

Study I tier-95 coins only, run 25 Dec 2026 on Helius trade data (free plan). Local only: no server change and no
Study III coin. Rules were committed (99d90ed) before any fetch, and the warning was committed (2e5e3c6) before its
one test. Details: [RULES.md](RULES.md), [results-design.md](results-design.md), [results-test.md](results-test.md).

## Verdict

**There is no real evidence for a "one wallet could crash this" warning that tells early crashes apart.**

- One wallet usually *could* crash the coin. At the signal on days 1–4, the largest holder had a median of about 50%
  of supply, and the top 5 about 75%.
- Coins that crashed early and coins that reached +100% first looked the same at the signal. On days 1–4, the
  largest holder's median share was 49.5% vs 49.6%, and the top 5's was 75.1% vs 75.0%.
- The best of the 28 allowed rules on days 1–4 was no better than chance (random flagging does as well 42% of the
  time). On days 5–8 its flagged coins crashed early 48.3% of the time, against 48.5% for all coins.
- The big holder often does make the crash sale, but usually not before the coin doubles. 46 of the 68 coins with a
  one-trade crash on days 1–4 reached +100% before they fell 60%.

## Part 1: who made the crash sell (days 1–4)

68 of 98 coins had one transaction that cut the price by at least half the entry price. All 68 sellers were
identified, and none of their balances is approximate.

| Crash seller | Coins (of 68) |
|---|---|
| Held tokens at the signal | 43 |
| … was a top-5 holder at the signal (every one of the 43) | 43 |
| … was the largest holder at the signal | 33 |
| Held at the signal at least what it sold in the crash | 38 |
| Bought more after the signal | 32 |
| Got its tokens mainly as the creator | 3 |
| … mainly by buying in the first minute | 9 |
| … mainly by buying later | 50 |
| … mainly by transfer from another wallet (the creator in all 6) | 6 |
| Got tokens in a transaction the creator signed as fee payer (a link shown on-chain) | 25 |
| Sold in the pool, after graduation | 59 |

- The crash sale itself was a median 4.1% of supply. Sellers held a median 26.9% at the signal, so most sold part of a
  much larger holding.
- 50 different wallets made the 68 crash sales. Six wallets made 24 of them: DHLAr4… crashed 8 coins and held about
  49% of supply at the signal in 7 of them. AqD21n… crashed 7 coins and held 42–60%. The other four crashed 2–3 coins
  each.
- DHLAr4… and AqD21n… got their first tokens 15 s to 12 minutes after creation. For example, in one coin a
  transaction signed by the creator bought 60% of supply (67 SOL) for AqD21n… 11 s after creation. The creator held
  15%, and AqD21n… then sold 0.4% every 8 s.
- Linked wallets are reported only where a transaction shows the link: a buy for the seller in a transaction the
  creator signed (25 coins) or a transfer from the creator (6 coins). No crash seller received tokens from another coin's seller,
  and none created another tier-95 coin.

## Part 2: the locked warning (creator holds 15% or more at the signal)

**Dropped (25 Dec): this warning did no better than chance and is not run on Study III. It is kept here as a negative
result.**

Chosen on days 1–4 by the fixed rule: 28 rules tried, 8 of which flagged 20–60% of signals. Early crash = the
accepted test's −60% stop came before its +100% take-profit.

| | Flagged | Early-crash rate, flagged | Unflagged | All coins | Early crashes caught | Winners wrongly flagged | Random flagging: expected caught (95% range) | Chance random does as well |
|---|---|---|---|---|---|---|---|---|
| Days 1–4 (chosen on) | 33 of 98 | 33.3% (19.8–50.4%) | 29.2% (19.6–41.2%) | 30.6% (22.4–40.3%) | 11 of 30 | 22 of 64 | 10.1 (6–14) | 0.42 |
| Days 5–8 (previously seen, not a clean test) | 58 of 103 | 48.3% (35.9–60.8%) | 48.9% (35.0–63.0%) | 48.5% (39.1–58.1%) | 28 of 50 | 29 of 48 | 28.2 (23–33) | 0.60 |
| Days 5–8 without the 5 approximate coins | 58 of 98 | 48.3% (35.9–60.8%) | 42.5% (28.5–57.8%) | 45.9% (36.4–55.8%) | 28 of 45 | 29 of 48 | 26.6 (22–31) | 0.36 |

- Coins that did neither (sold at 24 h): 0 of 4 flagged on days 1–4, and 1 of 5 on days 5–8.
- The coin mix shifted between the halves. The creator was the largest holder in 1 of 98 coins on days 1–4 but in 41
  of 103 on days 5–8, so the same cut-off flagged 34% and then 56% of coins.
- Every cut-off and candidate on days 1–4 is in [results-design.md](results-design.md). None had an early-crash rate
  clearly above the 30.6% base rate.

## Days 5–8 sellers and the fixed repeat-wallet list (added 25 Dec)

On days 5–8, 74 of 103 coins had a one-transaction crash. 11 of those crash sales were made by 8 wallets that had
already made one on days 1–4. 15 wallets made the crash sell in 2 or more Study I tier-95 coins (52 sales in all).
They are frozen in [repeat-wallets.json](repeat-wallets.json) with a checksum, for one exploratory check on the Study III
week. 10 of the 15 are marked "possibly shared" ([shared-check.md](shared-check.md)) and are not treated as one person.
Details: [results-sellers-days5-8.md](results-sellers-days5-8.md), [README.md](README.md).

## Data

- **Reused:** prices, entries, outcomes and crash timing from the per-trade test. Those files held no wallets.
- **Fetched:** every transaction naming the token from creation to the signal (289,200 for 201 coins), the 68 crash
  transactions, and the token-account histories of each coin's top 5 holders and of every crash seller
  (1,030 accounts).
- **Balances** come from each transaction's token balances, so transfers are included. The token-account check
  changed 15 top-5 balances in 5 coins.
- **Supply check:** curve + pool + holders matched total supply to within 0.1% for 190 of 201 coins.
- **Approximate:** 5 days 5–8 coins hit the 10,000-transaction cap before the signal (gaps up to 17.6%). They are
  shown above with and without.
- One descriptive count was added after the rules were committed: purchases in transactions signed by the creator.
  The design step was rerun once to add it, and the chosen rule did not change.

## What the recorder would need to show this live

Since 18 Dec, the recorder saves each wallet's first buy of a coin (SOL and time, first hour only) and per-coin
totals (buyers, SOL bought and sold, the top 3 buyers' share of SOL, sniper buys, SOL the creator sold). That is not
enough to see holdings. It would also need:

1. **Every trade's wallet, token amount and side**, on the curve and in the pool, from creation. This gives running
   balances. The curve trade event already carries the wallet and token amount; only the first buy's SOL is saved now.
2. **Holdings at each snapshot:** the largest holder's share, the top 5's share, the creator's share and the
   first-minute bought share, with the curve and pool left out.
3. **Who signed and paid for each buy.** That is how the creator-funded buys above were seen. It is not in the trade
   event, so it needs the full transaction.
4. **Transfers.** These are not in the trade feed, and they were the main source for 6 of 68 crash sellers. Without
   token-account tracking, live balances would be approximate.

Given Part 2, none of this would give a working warning on its own. It would describe who holds the coin, not
predict whether it crashes early.

## Helius credits

| Step | Credits |
|---|---|
| Count pass | 6,090 |
| Creation-to-signal transactions | 31,890 |
| Crash transactions | 1,420 |
| Token-account histories | 21,230 |
| **This analysis** | **60,630 of the 150,000 allowed** (estimate 55,682) |
| Total used to date (ledger) | 473,677 |
| Left under the 900,000 cap | 426,323 |
