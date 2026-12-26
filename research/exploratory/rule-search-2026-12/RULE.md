# The one locked rule (received 27 Dec 2026 NZ, committed before any days 5-7 row is built)

- File: `final_rule.py`, copied unchanged. SHA-256
  `80e4d49fe7d3d77f1e07cdef0906a5a7a85aba988c40def7077116dcc78596df` (checked against the user's stated value: match).
- Found by a separate analysis on the days 1-4 file only. The user reports **about 60,000 simple rules and 5 models**
  tried on days 1-4.
- **Rule:** buy a coin at its first row (ages 1, 2, 3, 5, 10, 15, 30, 60 min) where all are true:
  `200 <= mc_sol <= 411`, `buyers_now >= 11` and `snipers / buyers_now >= 0.08`. A blank value makes the condition
  false. One trade per coin. It is not changed in any way.

## How it is run (fixed before running)
1. **Days 1-4 reproduction:** `final_rule.py` on the days 1-4 file must give exactly 77 trades, 27 wins, net_low
   +9.48%, net_high +1.32%. If not, stop.
2. **Look-ahead check:** `snipers` and `buyers_now` must use only facts known at the row's moment. If either does not,
   stop.
3. **Days 5-7 file:** `build.ts` with `--days 5-7`. That mode changes only the creation window (22 Dec 06:00 to 25 Dec
   06:00 UTC), the files read (never one dated 27 Dec or later) and the output folder. Every definition, exclusion,
   skip and setting stays the same. `final_rule.py` then runs once on it.
4. **Pass mark (PLAN.md section B, as written):**
   - at least 30 trades;
   - a higher win rate than A;
   - a higher win rate than pf-hype-0 at exactly the same number of trades;
   - average net_low above zero.

   Comparators, on the same days 5-7 coins (standard, complete, no impossible values):
   - A = tier 95, corrected first-minute calculation, at its first snapshot within 24 h, the same trade function.
   - pf-hype-0 = the N coins with the highest peak score within 24 h (N = the rule's trades). Ties at the threshold are
     broken by the earliest time a coin first reached the threshold, and the signal is that first time. The version
     that includes every tied coin is also reported; it does not decide.
5. **For information only:** a trade "bought a coin that had already crashed in the 60 seconds before the buy" when
   the buy price is at most half of the highest recorded market cap in the 60 s before the buy (snapshot data). The
   count at 0.4x is given too.
6. **If it fails,** trading-signal work ends. **If it passes,** the locked coins stay closed and the report gives the
   clean-test length D = max(7, ceil(60 / trades per day on days 5-7)) days, at most 14 (PLAN.md).

## Results of steps 2 and 3 (before any days 5-7 row was built)
- **Step 2:** `final_rule.py` on the days 1-4 file: 77 trades, 27 wins (35.1%), net_low +9.48%, net_high +1.32%. Exact
  match.
- **Step 3: neither column uses later information.**
  - *Code.* The recorder computes each snapshot's buyer summary `w` from its in-memory trade state at the moment it
    writes the row (`pumpfunCohort.ts`). Trades are added one by one as they arrive on the live feed
    (`CoinWallets.add` in `pumpTrades.ts`), and the file is only ever appended to.
    - `buyers_now` = `w.ub`, the different wallets that had bought so far.
    - `snipers` = `w.snipe`, buys by anyone but the creator in the first trade's slot or the next 2 (about the first
      second of trading).
    - `build.ts` takes both from the last snapshot at or before the row moment, and leaves them blank on partial
      summaries.
  - *Data, days 1-4* (`check-lookahead.ts` → `check-lookahead.json`, 24,175 coins). There are 36,128 row moments that
    can be compared with the buyer files, which hold each wallet's first buy with its on-chain time.
    - At 33,542 (92.8%), `buyers_now` equals the number of wallets in the buyer file up to that snapshot's time.
    - At 237 (0.7%) it is higher. 189 of those differences go away within 1 s and all but 8 within 2 s, which fits
      on-chain timestamps running a second or two ahead of the server clock. 7 stay higher even 60 s later, which
      fits the 3,000-row cap on the buyer file's buffer before a coin passes 10%: those wallets are counted live but
      never written.
    - Otherwise it is lower (1st percentile −7), because trades reach the server a moment after their on-chain time.
    - A count that used later trades would be higher than the file, broadly. It is not.
  - `snipers` never changed after 80 s on any of the 19,915 coins with a summary. The earliest row moment is 80 s, so
    every row's value was fixed in the first seconds of trading.
