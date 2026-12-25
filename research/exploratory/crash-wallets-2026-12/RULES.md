# EXPLORATORY: who causes the crash, and could we have seen it coming? Rules

Written and committed before any data for this analysis is fetched or any wallet is looked at. Study I tier-95 coins
only (the same 201 signals as the per-trade test). No Study III coin, no server change. The per-trade test is accepted
as it stands: no entry or exit is re-tuned here.

## Data

- **Reused, not refetched:** the per-trade cache (`data/analysis/per-trade-cache/<mint>.json` and `.trades.json`):
  signal time S, the old entry (first real buy at or after S + 60 s), every fetched trade, coverage, curve and pool.
  Those files hold prices, sizes and sides but no wallets, so wallets come from the fetches below.
- **Creation to signal (every coin, both halves):** every successful transaction that names the mint, from 120 s before
  the recorded creation to S (Helius `getTransactionsForAddress` on the mint address). Each transaction's pre- and
  post-token balances give exact balances for every token account it touched. That covers buys and sells (curve and
  pool) and transfers that name the mint.
- **Transfer check:** for the five largest holders at S of every coin, and for every crash seller, the full history of
  each of their token accounts for this mint (fetched by token-account address), from creation to S for holders and to
  the crash for sellers. This catches transfers that do not name the mint. Where it gives a different balance, it wins.
- **Crash transaction (days 1–4):** the block of the crash transaction, refetched from the curve or pool address, to
  read who sold.
- **Approximate:** a balance is marked approximate when a fetch cap was hit (10,000 transactions per coin before the
  signal; 2,000 per token account), or when a holder's own history disagrees with the mint history and cannot be
  reconciled. Every coin also gets a supply check: curve + pool + all holders = total supply at S; the gap is reported.

## Definitions

- **Supply:** the tokens minted in the create transaction (expected 1,000,000,000). Shares are of total supply.
- **Holders:** token-account owners, with balances summed per owner. The bonding curve and pool accounts (owner = the
  curve or pool address) are left out.
- **Creator:** the creator wallet in the recorder's create row (Study I files, 8–17 Dec only).
- **Creation time:** block time of the create transaction.
- **Known at the signal:** the balance after the last transaction with block time at or before S.

### Part 1: crash sellers (days 1–4 only)

- **Crash transaction:** the first transaction after the entry where the last trade before it, minus the first trade
  after it, is at least 0.5 × the entry price, inside contiguous fetched coverage (the definition used in the per-trade
  report), and the transaction contains a sell. Coins with no such transaction are not in Part 1.
- **Seller:** the owner whose balance of this token fell the most in that transaction (curve and pool excluded).
- **How it got its tokens:** creator, if the seller is the creator wallet. Otherwise the source that gave it the most
  tokens before the crash: first-minute buyer (bought from the curve or pool within 60 s of creation), later buyer, or
  sent from another wallet (the sender is recorded, and whether it is the creator, another crash seller or a top-5
  holder at the signal).
- **Held before the signal or bought later:** the seller's balance at S, compared with the amount it sold in the crash.
- **Repeat sellers:** the same wallet as crash seller in more than one coin.
- **Visible at the signal:** the seller held any tokens at S, was a top-5 holder at S, or was the largest holder at S.
- **Linked wallets:** only where a transaction shows it: a token transfer between the two wallets in this coin, or the
  same wallet in two roles.

### Part 2: was there a warning at the signal?

- **Outcome (from the accepted per-trade test, unchanged):** the old-TP100-SL60 position at 2 s with the 0.05 SOL
  trigger filter.
  - **Early crash:** it exited at its stop: a trade of at least 0.05 SOL at or below 40% of the entry price, before any
    such trade at or above 200% of it.
  - **Reached +100% first:** it exited at its take-profit.
  - **Neither:** it was sold at 24 h. Reported separately.
- **Candidates (known at S), each a share of total supply:**
  1. largest single holder's share;
  2. top 5 holders' combined share;
  3. creator's share;
  4. share of supply bought from the curve within 60 s of creation (gross buys, before any sells).
- **Rules:** flag a coin when the candidate is at or above a cut-off. Cut-offs: 5%, 10%, 15%, 20%, 30%, 40%, 50%.
  4 × 7 = 28 rules; no others are tried.
- **Selection (days 1–4 only):** among the rules that flag between 20% and 60% of the 98 signals (20 to 58 coins), pick
  the one whose flagged coins have the highest early-crash rate. It must be higher than the early-crash rate of all
  98 coins; if no rule is, say so and stop there. Ties: fewer flagged coins that reached +100% first; then the earlier
  candidate in the list above; then the lower cut-off.
- **Commit the chosen rule**, then test it once on days 5–8, labelled "previously seen, not a clean test".
- **Report for both halves:** early-crash rate among flagged, unflagged and all coins, with Wilson 95% ranges; early
  crashes caught (flagged early crashes ÷ all early crashes); winners wrongly flagged (flagged coins that reached
  +100% first ÷ all such coins); and the same number of coins flagged at random: expected early crashes, the
  hypergeometric 95% range, and the chance that random flagging catches at least as many. Neither coins, separately.

## Credits

- At most 150,000 Helius credits for this analysis, counted in the same append-only ledger as the per-trade test
  (`per-trade-2026-12/test/credits.ndjson`, tag `crash-*`). The fetch script stops on its own at that limit.
- A signature-only count pass comes first, and its estimate ×1.05 is reported before the main fetch. If the estimate
  is over 150,000, stop and ask.
