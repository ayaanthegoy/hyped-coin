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
