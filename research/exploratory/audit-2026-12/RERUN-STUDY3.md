# Rerunning the main Study III result from the raw files (no project code needed)

Result to reproduce: **pf-hype-1 tier 95 (live score) doubled within 24 h for 24 of 76 signals (31.6%)**, against a
base rate of 1.5% and **pf-hype-0 at the same count: 71 of 233 (30.5%)**. Verdict: better than chance, not shown better
than pf-hype-0. Any language that reads JSON lines will do (Python with only the standard library is enough).

## Files
`data/research-server/pumpfun-2026-12-18.ndjson` to `pumpfun-2026-12-26.ndjson` (UTC days). One JSON object per line.
Skip any line that does not parse. Three kinds of line matter:

- **Create** (`"ev":"create"`): `t` (creation time, ISO UTC), `mint`, `mayhem`, `mc`, ...
- **Launch** (`"ev":"launch"`): ignore for this result.
- **Snapshot** (no `ev` field): `t`, `mint`, `mc` (market cap in SOL), `hype` (pf-hype-0 score), `hype1` (pf-hype-1
  score written live), `cp` (checkpoint label, for example `"24h"`), and others. A snapshot is written whenever
  something changes, at least once a minute in the first hour and every 5 min after, plus checkpoints at 5, 15 and
  30 min, 1 h, 6 h and 24 h. Between snapshots the last value holds.

Ignore every other line with an `ev` field.

## Steps
1. **Coins.** Every create line with `t` from `2026-12-18T06:00:00Z` (inclusive) to `2026-12-25T06:00:00Z`
   (exclusive). Expect **128,148**. Collect each coin's snapshots from all nine files and sort them by `t`.
2. **Complete coins.** Keep a coin only if (a) it has a snapshot with `cp == "24h"`, and (b) the interval from its
   creation to 24 h later does not overlap any of these restarts (UTC, 18 Dec 2026): 08:12:00-08:13:24,
   08:47:00-08:48:05, 09:15:00-09:16:21, 23:28:00-23:29:26. Overlap means `created < end and created + 24h > start`.
   Expect **113,683** (14,459 removed by the restarts, 6 without a 24 h checkpoint).
3. **Entry rule** (used for every group below). Given a signal time `s`: `target = s + 60 s`. If
   `target - created < 1 h` the interval is 60 s, otherwise 5 min. The entry is the first snapshot with
   `target <= t <= target + interval`, at its `mc`. If there is none, use the `mc` of the last snapshot at or before
   `target`, at time `target`.
4. **Outcome.** Take every snapshot with `entry time < t <= entry time + 24 h`. The coin **doubled** if any of them has
   `mc >= 2 x entry mc`.
5. **Tier 95.** For each complete coin, the signal is its first snapshot (in time order) with `hype1 >= 95`. Apply
   steps 3 and 4. Expect **76 signals, 24 doubled (31.6%)**.
6. **Base rate.** For each complete coin, `m0` = the `mc` of the last snapshot at or before `created + 5 min` (skip the
   coin if there is none). Apply step 4 with the entry at `created + 5 min` and `m0`. Expect **1,713 of 113,683
   (1.5%)**.
7. **pf-hype-0 at the same count.** For each complete coin, `peak` = the highest `hype` over all its snapshots. Sort
   coins by `peak`, highest first. The threshold is the `peak` of the 76th coin (**97**). Take **every** coin with
   `peak >= 97`, including ties (**233 coins**). For each, the signal is its first snapshot with `hype >= 97`; apply
   steps 3 and 4. Expect **71 of 233 (30.5%)**.
8. **Intervals and verdict.** Wilson 95% intervals: tier 95 22.2-42.7%, base 1.4-1.6%, pf-hype-0 24.9-36.7%. Success
   needed tier 95's lower bound above the base's upper bound (yes) **and** no overlap with pf-hype-0's interval (they
   overlap), so: better than chance, not shown better than pf-hype-0.

## Things to know when checking
- **Repeated create events.** 73 addresses have more than one create line. The published analysis keeps the **last**
  create line for each address (and only the rows after it), which gives 128,148 coins and 113,683 complete. Keeping
  the first create line in the window gives 128,153 and 113,685. Tier 95 and pf-hype-0 come out the same either way;
  the base rate is 1,713 doubled in both cases.
- Of the 76 tier-95 coins, J5TKdY (and very likely the mayhem coin BuybwT) carry impossible values: the recorder read
  an account that is not the coin's curve. Both are counted as in the published result; neither doubled.
- 70,133 of the complete coins are mayhem coins, whose recorded `mc` is not a usable price. They are in the base rate
  as published (standard coins alone: 992 of 43,550, 2.3%). None of the 233 pf-hype-0 coins is a mayhem coin.
- Prices are snapshot values, not trades, so short spikes between snapshots are missed.
- The protocol's original wording is in `docs/study-protocol.md` (Study III protocol and amendment 1); the details
  fixed before the analysis are in `docs/study3-analysis-details.md`.
