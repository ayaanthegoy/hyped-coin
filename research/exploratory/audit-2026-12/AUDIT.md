# Audit of the research work (26 Dec 2026)

Scope: the research results (Study I and its exploratory tests, Study III and its checks, version 2). Dashboard and
product code are not covered. **No committed result was changed.** New numbers here come from two read-only
diagnostics in this folder (`diagnose.ts` → `diagnose.json`, `diagnose2.ts` → `diagnose2.json`), run on the Study III
window (no locked file read).

## 1. Rules, filters, exclusions and assumptions I added that you did not ask for

Things you specified are not listed: 2x before -60% within 1 h, buying 60 s after the signal, costs of 1.25% and 5%
per side, the 900,000-credit cap, the decision rules, and the days 1-4 / 5-7 split. Study I and Study III
choices that went into protocol amendments you approved are listed only where they still affect a current conclusion.

### Study III (the pre-registered result)
| # | What I added | What it did |
|---|---|---|
| 1 | Read the protocol's "restarts handled by the existing incident rule" literally: a coin is excluded if its 24 h overlaps any of the four 18 Dec restarts | Excluded 14,459 of 128,148 coins (11.3%), in effect every coin created 18 Dec 06:00-23:29 UTC. Not chosen on outcomes; smaller sample. |
| 2 | "Complete" also needs a 24 h checkpoint row | Excluded 6 coins. |
| 3 | pf-hype-0 "at the same count" takes **every coin tied at the threshold** | At tier 95's 76 signals the threshold (97) admits **233** pf-hype-0 coins, so the comparison is 76 against 233 (shown in the results table, but never called out). pf-hype-0's top 76 alone might have a higher or lower rate; not measured. Same in version 2 (for example 74 against 446). |
| 4 | Entry price = the first snapshot within one snapshot interval after signal + 60 s (60 s in the first hour, 5 min after), else the last price at signal + 60 s | Real entry is 60-120 s after the signal in the first hour, and up to about 6 min after for older coins (hand-check coin 7tW6zv was bought 5 min 10 s after its signal). Where nothing changed, the buy price is the signal's own snapshot price (coin TrARG6). |
| 5 | Treated every coin's recorded price as valid, including **mayhem coins (70,133 of the 113,683 complete coins, 62%)** | Their recorded market cap is not a usable price: at half-full curve the median is 0.78 SOL against 67 SOL for standard coins. It enters the base rate: 1.5% overall, 2.3% for standard coins, 1.0% for mayhem coins. "About twenty times the base rate" is about 14 times against standard coins. The success rule's first part still holds; the pf-hype-0 comparison is unaffected (none of its 233 picks is a mayhem coin). |

### Version 2 (Parts 1-4)
| # | What I added | What it did |
|---|---|---|
| 6 | Stop-loss fills at the first snapshot at or below -60%, **at that snapshot's price**, not at exactly -60% | Losses are often much worse than -60% (Study I per-trade data: about -85% on average). It lowers every average trade. Real trades say a -60% fill is usually impossible because most crashes happen in one transaction, but this is the largest single assumption behind the averages. Not measured separately. |
| 7 | Take-profit fills at exactly 2x when a snapshot shows 2x or more; otherwise exit at the 1 h snapshot | Conservative for the winners; the time exit takes whatever the 1 h snapshot shows. |
| 8 | Run start, lookalike tolerances (market cap within 1.25x, curve within 5 points, time of day within 60 min, same minute of age, a distance to pick the nearest 3) | You asked for the matching; the tolerances are mine. Effect not measured. |
| 9 | Part 3 statistic (matched pair score, 2,000 bootstrap resamples, Bonferroni over 40 tests), the clue definitions (average buy = SOL per buyer, not per buy; bots and snipers as the recorder defines them; Telegram = channels that had posted the coin) and the 1/3/5/10 min offsets | Choices of method; effect not measured. |
| 10 | **Part 3 included mayhem coins** | **1,879 of the 2,115 winners in the matched range (89%) are mayhem coins**, whose "runs" come from unusable prices. Part 3's clue ranking mostly describes them, not the standard coins that every trading rule (A, D and the Part 4 rules) actually trades. |
| 11 | Part 4 candidate pool: A-F; A-F plus recorder-based versions of G, H and I (my extra); A and D plus one Part 3 clue that passed, at the 20/40/60/80% points | 80 candidates. Clues that failed Part 3, two-clue combinations, other bases and other cut-offs were never tried. |
| 12 | "Beats A and pf-hype-0" = a higher win-rate point estimate (a strict reading was also reported) | Lenient: it makes passing easier. |
| 13 | Part 2: G/H/I checked from the signal to 5 min after it (no trade if never true); take-profit only on a trade of at least 0.05 SOL; stop fills at the first sell at least 2 s after the trigger; snapshots decide after the fetched trades end | Choices of method; effect not measured. |
| 14 | Part 2 used a random sample of 165 of the 304 A or D coins, under an 800,000-credit ceiling I set to keep credits for a clean test; 8 coins with no decodable trade were left out | Wider ranges than all 304 coins would give. |
| 15 | Part 2a rebuilt "SOL in curve" and market cap from trade prices with the curve formula, treated pool trades as past the curve, checked late windows from 60 s before the minute signal, and used the minute signal when the rule never held (8 D coins) | Labelled best case; not selectable. |
| 16 | Artefact sensitivity check: impossible values = SOL in curve > 200 or market cap > 1e6 SOL | Removing the 185 coins raised A's win rate from 20.0% to 21.9% (they all count as losses). Verdict unchanged. |
| 17 | Version 2 used only "complete" coins, although outcomes need only 1 h | Kept the same coins as Study III. |

## 2. Which of these could be hiding a profitable signal

- **Most likely: #10 and #11 together.** The clues Part 4 was allowed to use came from a Part 3 dominated by mayhem
  coins with unusable prices. A clue that separates standard winners could have failed Part 3 and never been tried,
  and no two-clue rule was tried. **This is a real gap: Parts 3 and 4 do not rule out a clue-based rule on standard
  coins.**
- **#5 by extension: nothing about mayhem coins (62% of launches) can be tested** with the recorded prices. A signal
  among them would be invisible.
- **#4 and #6: the snapshot entry and the snapshot stop.** Entry up to 120 s late and stops filled at the snapshot
  price both make results worse than a fast trader might get. Real trades (Part 2) gave better numbers (D at low cost
  -13.1% against -22.5%) but still lost, and the best case (Part 2a: bot entry 5 s after a per-second signal) still lost
  at low cost (-4.4%, 95% range -17.5% to +8.7%). A small edge for a very fast bot is not ruled out by that range.
- **#14: the Part 2 sample** gives wide ranges; it could miss a small effect of G/H/I, not a large one.
- **#13: the 5-minute window** for G/H/I; a later moment of buying pressure was not tested.
- Not hiding a signal: #3 and #12 make beating pf-hype-0 easier, not harder; #16 is a sensitivity check with the same
  verdict; #1, #2, #7 and #17 are not chosen on outcomes.

## 3. Bugs found so far, and what I am unsure about

### Bugs and data defects (with what was done)
1. Launch feed misreports the launch value (431 of 433 coins): rebuilt from the curve formula, live from 8 Dec (Amendment 3).
2. Study II address-classification defect: found and corrected (logged in Appendix B).
3. Container did not pass the stop signal, so restarts lost about 20 newly seen coins each: fixed 10 Dec.
4. Study I Day 3 activity stall (one lookup blocked the queue): 60 s limit per job; the missing activity data is excluded.
5. Wrong cause given for a Day 1 activity drop (ordering): withdrawn; the cause was the public endpoint.
6. Storage full on 15 Dec (6 h stop, a monitoring omission); the first stop time given was wrong and was corrected.
7. Telegram multi-channel figure of 46% used knowledge of the later call: withdrawn.
8. Feasibility check priced pools by reserve ratio (swaps execute at 1.13-1.22 times it): pool findings withdrawn.
9. Two false Study I doublings (feed recorded the market cap too low at graduation): sensitivity check, results kept.
10. **Live recorder's first-minute comparison**: at the first snapshot it compares the price with itself, so the
    1-minute rise reads 1x and tier 95 cannot fire there. Live gave 76 signals, the recomputed score 150. Not fixed
    (no code changes allowed).
11. **Recorder curve-address artefacts**: 185 coins with impossible values, including 13 of the 150 recomputed and
    1 of the 76 live tier-95 signals (hand-check coin J5TKdY below is that one).
12. **Mayhem prices unusable** (known for SOL in curve since the protocol's Change 1; its effect on Part 3 and the base
    rate was found in this audit).
13. Part 4 clue-label bug (names taken from Part 3's rank order): fixed before commit; the selection did not change.
14. Part 2 snapshot cross-check compared with the previous snapshot: fixed; the check then read 1.000.
15. Check A fetch: request time bounds rounded to whole seconds; no change to which trades count.
16. My free credit estimate for Part 2 was unusable (transactions per SOL varied 12-685); replaced with a paid count.
17. Server clean-up: I assumed the hourly timer ran at xx:29; it runs at about xx:54 (files removed 08:53-08:55).
18. **Repeated create events (found in this audit):** 73 coin addresses appear in more than one create event in the
    18-26 Dec files, one about 90 times, which a real coin cannot do. The loader keeps the last create event and drops
    the rows recorded before it, silently. Effect on the main result: 5 coins fall out of the window (128,148 created
    and 113,683 complete, against 128,153 and 113,685 when the first in-window event is kept). Tier 95 (24 of 76) and
    pf-hype-0 (71 of 233) are identical either way; the base rate is 1,713 of 113,683 or of 113,685. This is probably
    the same feed problem as the wrong curve addresses (#11).

### Unsure
- Whether any mayhem-coin price in the files is usable, and whether pf-hype-0's or the base rate's mayhem doublings
  mean anything (721 "doublings" among mayhem coins).
- The Study III smart-wallet result (23.0% against 8.1%) mixed coin types: checked below.
- The mayhem coin among the 76 live tier-95 signals: checked below.
- Snapshot prices after graduation are refreshed less often (coin TrARG6 has no new row within 60 s); Study I's
  on-chain check found graduated prices matched real pool trades (median ratio 1.01), but on a different sample.
- The creator's coin count is taken as recorded at creation; I have not checked how the source counts.
- Buyer data covers each wallet's first buy only and is written once the curve passes 10%; the recorder's top-3 share
  and bot and sniper counts cannot be checked against it.
- Telegram history was pulled after the window; deleted posts are missing.
- Days 5-7 were partly seen before the version 2 check, so that check was not clean.

### What the two "unsure" checks found
- **Smart wallets, Study III days 5-7, coins past 10% of the curve at 5 min (2x from the 5-minute value within 24 h):**
  standard coins 23.2% with a listed wallet (148 of 639) against **12.4%** without (221 of 1,781); mayhem coins 0 of 4
  with, 4.2% without (82 of 1,952). The published 23.0% against 8.1% was inflated because more than half of the
  "without" group were mayhem coins. Among standard coins the gap is about 1.9 times, close to the version 2 matched
  result (risk ratio 1.48). (Days 1-4, in-sample: standard 35.2% against 8.8%.)
- **The mayhem coin among the 76 live tier-95 signals** (BuybwT, age 123 s) shows 123.9 SOL in the curve with the curve
  47.6% full and a market cap of 2,631 SOL. That is impossible for a normal curve (a full one holds about 85 SOL), so it is
  very likely another artefact. My cut-off of 200 SOL did not catch it, so **the artefact count of 185 is a minimum**.
  At least 2 of the 76 live signals (J5TKdY and BuybwT) carry impossible values.

## 4. How to rerun the main Study III result from the raw files, without this code

See `RERUN-STUDY3.md` in this folder. **It was tested:** an independent Python script that follows the guide and uses none of the project's code (`rerun_study3.py`, standard library only) reproduced tier 95 24 of 76 (31.6%, 22.2-42.7%), pf-hype-0 71 of 233 at threshold 97 (30.5%, 24.9-36.7%) and the base rate 1,713 (1.5%). The only difference was the 5 coins of bug #18.

## 5. Five random tier-95 coins for a hand check

Drawn from the 76 live tier-95 signals, sorted by creation time, with a fixed random seed (20261227, linear
congruential generator in `diagnose.ts`). Times are UTC. Market caps are in SOL as recorded (USD at the recorder's SOL
price in brackets). Win in 24 h = the Study III outcome (2x the buy price within 24 h). Check on any chart that shows
market cap, for example pump.fun/coin/ADDRESS, dexscreener.com/solana/ADDRESS or solscan.io/token/ADDRESS.

| Address | Created | Signal (age) | Market cap at signal | Buy (60 s later rule) | Buy price | What happened next (recorded) | Win in 24 h | Version 2 trade (1 h) |
|---|---|---|---|---|---|---|---|---|
| J5TKdYuURaxXVKNAWQoJ8d9Bznv3e1pw8F9iTRpj3Sa2 | 22 Dec 03:05:24 | 03:10:33 (5 min 9 s) | 2,368,053 SOL (recorded; impossible) | 03:11:38 | 3,253,872 SOL (impossible) | **Artefact coin** (one of the 185): the recorder read another account, so a chart will show a far lower value. As recorded: peak 1.08x at 03:16:39, below half at 03:17:39, 0.08x at 1 h | no | stop, 0.27x |
| 9QnLDoEHLfLGhYnwFGzTzgfAXTFBDyhewM6bieMipump | 23 Dec 20:16:36 | 20:18:46 (2 min 10 s), already graduated | 580.5 SOL ($34,422) | 20:19:46 | 251.6 SOL ($14,922): fell 57% in that minute | peak 1.12x at 20:20:46, below half at 20:27:51, 0.10x at 1 h, 0.09x at 24 h | no | stop, 0.18x |
| EF8o4W59a8xGPTPpy5NymPBK7P4vAT3DCnVDVce9MLfp | 22 Dec 06:09:19 | 06:11:33 (2 min 14 s), graduated | 537.3 SOL ($30,453) | 06:12:33 | 542.6 SOL ($30,756) | 2x at 06:25:38, peak 2.12x ($65,635) at 06:26:38, below half at 06:36:38, 0.04x at 1 h | **yes** | win, 2x |
| TrARG6V3a5NbASPzaADcxxrjFHaDKZycP2ECsQypump | 22 Dec 20:11:11 | 20:13:21 (2 min 10 s), graduated | 726.5 SOL ($42,121) | 20:14:21 | 726.5 SOL: no new snapshot, so the signal's price was used | peak 1.20x ($50,722) at 20:17:26, below half at 20:21:26, 0.03x at 1 h | no | stop, 0.03x |
| 7tW6zvF7QCiMeF8d8rbQEorqzBNjdn3LNpGKHD4TFcRU | 20 Dec 15:32:51 | 21 Dec 00:48:09 (9 h 15 min), on the curve (97%) | 349.8 SOL ($20,626) | 00:53:19 (5 min 10 s later: snapshots are 5 min apart after the first hour) | 350.4 SOL ($20,643) | 2x at 01:09:08, peak 3.02x ($62,133) at 01:19:08, below half at 01:54:08, 2.69x at 1 h, 0.05x at 24 h | **yes** | win, 2x |

2 of the 5 doubled within 24 h (the study's rate was 31.6%). Each doubled coin then lost more than 90% within 24 h.
