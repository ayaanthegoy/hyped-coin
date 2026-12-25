# EXPLORATORY crash-wallet work: plan for 25–26 Dec 2026

Written and committed on 25 Dec 2026, before any Study III result is seen. Results so far are in
[REPORT.md](REPORT.md) and the rules in [RULES.md](RULES.md).

## Decisions

- **The "creator holds 15% or more" warning is dropped.** It did no better than chance (days 1–4: random flagging does
  as well 42% of the time; days 5–8: 48.3% early crashes flagged vs 48.5% all). It stays in REPORT.md as a negative
  result and is **not** run on Study III.
- **After today's steps, no new tests on Study I.** That data has been used too many times for new findings to be
  trustworthy.
- Wallets are described only by what they did on-chain (for example, "this wallet made the crash sell in 8 coins").
  No one is called a scammer, and no guess is made about who owns a wallet.

## Today (25 Dec), saved and Study I data only

1. Identify the crash sellers for days 5–8 with the same method as days 1–4 (RULES.md, Part 1).
2. Report how many days 5–8 crash sellers had already made a crash sell on days 1–4.
3. **Fixed list of repeat crash wallets:** every wallet that made the crash sell in 2 or more Study I tier-95 coins
   (days 1–8). Saved as `repeat-wallets.json` with its SHA-256 in `repeat-wallets.sha256`. Nothing is added later.
4. **Shared-wallet check** for each listed wallet, from on-chain facts only. It is marked "possibly shared (exchange,
   shared trading service or bot used by many people), not treated as one person" if any of these hold:
   - its address is not an ordinary key (off the ed25519 curve, so a program controls it);
   - another account signed or paid for its crash sale;
   - in a sample of its own recent transactions, more than one other account signed or paid for its transactions;
   - that sample is mostly transfers to or from many different wallets rather than its own trades.
   Otherwise it is described as "acts like a single wallet with its own key". The checks and the sample are saved.
5. Current server storage by a read-only check, and confirmation that the 23 Dec files are gone.

## Tomorrow (26 Dec), only after 19:00 NZ, in this order

1. **Final data pull** and its checks (checksums against the server, as in the daily pulls).
2. **The pre-registered Study III analysis, exactly as written** in `docs/study-protocol.md`. That result is reported
   first, before anything below is run.
3. **Two checks, once each, labelled exploratory.** Both use the same tier-95 signals as the pre-registered analysis
   (first row whose live `hype1` is at least 95).
   - **A. old-TP100-SL60 on per-trade data**, with the per-trade test's committed rules
     (`per-trade-2026-12/test/RULES.md`) and engine unchanged. Headline: 2 s, 0.05 SOL trigger filter, high cost (5% each
     way); also 30 s and low cost. Busy coins are flagged and kept, with results also shown without them.
   - **B. Repeat-wallet check** against the fixed list (checksum verified before use):
     - **Present at the signal:** a listed wallet held more than zero tokens after the last transaction at or before
       the signal. Balances come from every transaction naming the token from creation to the signal, plus each
       present listed wallet's own token-account history (RULES.md, Data).
     - Reported: the number of Study III tier-95 coins with a listed wallet present, and that wallet's share of supply
       at the signal (each coin, plus the median).
     - **Crashed by a listed wallet:** a listed wallet made the crash sell, defined as in RULES.md Part 1 (the first
       transaction after the entry that cuts the price by at least half the entry price, contains a sell, inside
       fetched coverage). Counted for coins with a listed wallet present. Coins crashed by a listed wallet that was
       not present at the signal are counted separately.
     - **Comparison**, coins with a listed wallet present vs coins with none: the share with a one-transaction crash
       (by any wallet), and the early-crash rate (old-TP100-SL60's −60% stop before its +100% take-profit), each with
       Wilson 95% ranges.
     - A listed wallet marked "possibly shared" is reported on its own line and not counted as one person.
4. **Credits:** a count pass first, then an estimate ×1.05 before the main fetch. The total stays under the
   900,000 cap. Same append-only ledger (`per-trade-2026-12/test/credits.ndjson`).
5. Commit everything locally on main, then stop and wait. Version 2 of the signal comes in a separate prompt.

## Rules

- No Study III coins before 19:00 NZ on 26 Dec.
- No server changes, restarts or deploys.
- Commits are local, on main.

## Results of today's steps (25 Dec, run after this plan was committed)

1. **Days 5–8 crash sellers:** 74 of 103 coins had a one-transaction crash, and all 74 sellers were identified
   ([results-sellers-days5-8.md](results-sellers-days5-8.md)). 40 sellers held tokens at the signal, 31 were top-5
   holders and 14 the largest holder. 43 bought more after the signal.
2. **Already seen on days 1–4:** 11 of the 74 days 5–8 crash sales were made by 8 wallets that had already made a crash
   sell on days 1–4. One wallet made the crash sell in 7 coins on days 1–4 and 3 more on days 5–8.
3. **Fixed list:** 15 wallets that made the crash sell in 2 or more Study I tier-95 coins, 52 crash sales in all.
   [repeat-wallets.json](repeat-wallets.json), SHA-256 `4bb7c4da3b1bb79131c419274a4d16c298fd8b79957cfde42d997f2bf591b922`. It will not be added to.
4. **Shared-wallet check** ([shared-check.md](shared-check.md)): all 15 are ordinary keys, and none had a crash sale
   paid for by another account. 10 are marked "possibly shared, not treated as one person" because more than one
   other account paid for transactions they signed (2 to 21 accounts each). 5 act like a single wallet with its own
   key. A first run also counted incoming transfers sent by others as the wallet's own transactions. That wrongly
   flagged 4 more wallets and was corrected to the wording above before this commit. Credits for days 5–8 sellers and
   this check: 3,180.
5. **Server storage** (read-only file listing, 25 Dec 02:46 UTC): 168.7 MB. No 23 Dec file remains; the 24 and 25 Dec
   files are there and still being written.
