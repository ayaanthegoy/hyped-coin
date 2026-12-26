# Version 2 of the signal: design study on the Study III week (exploratory)

**Verdict: no version 2 rule passed the decision rule fixed in advance. The trading signal should stop.** Under
Section 4.6 of the protocol, HypedCoin does not market hype prediction and turns to safety and legitimacy, including
Telegram scam detection. The same verdict holds with recorder artefacts removed. The locked coins (created from
27 Dec 00:00 UTC) stay locked and unread; with no rule passing there is nothing to put to a clean test.

**Data.** The Study III week: 113,683 complete coins created 18 Dec 06:00 to 25 Dec 06:00 UTC. Days 1-4 (56,838
coins) were used to find ideas and days 5-7 (56,845) to check them. **Days 5-7 are not a clean check**: the Study III
results, the wallet and Telegram tables, checks A and B, and the Part 1 table had all shown parts of them before the
Part 4 check. Definitions were committed before any version 2 number (DEFINITIONS.md, c9d33b1; Part 2a and the credit
ceiling added in cb848f0, the artefact sensitivity check in 33ebd4c, each before its results). Every pf-hype-1 version
uses the corrected first-minute calculation.

## What makes the signal late (Part 1)

- Tier 95 fires at a median age of 1.5 minutes, after the price has already risen a median **11.8x from launch**, almost
  all of it in the 5 minutes before the signal. **40 of the 150 tier-95 signals (26.7%) had already reached their
  24-hour high by the buy** (60 s after the signal); without the recorder artefacts below, 31 of 137 (22.6%).
- Loosening the filters does not make the signal earlier. On the coins tier 95 catches, versions B-F fire at the same
  once-a-minute snapshot (median 0 s; at most 11% fire earlier). The first snapshot comes about 62 s after launch and
  already passes, so the minute data cannot fire earlier. Loosening only adds coins.
- Every version loses money on average, even at low cost. D (50 SOL) was best on days 1-4 (26.8% wins, -24.2% at high
  cost) and fell back on days 5-7 (22.3%, -34.4%). pf-hype-0 at tier 95's count did better on days 5-7 (25.4%, -17.2%).
- **Even checked every second (Part 2a, best case, not a real result), the rules fire only 34 s (A) or 43 s (D)
  earlier**, and the price has still risen 9-12x by the buy. The rise happens inside the first minute.

Full tables: results-part1.md.

## Whether buying pressure helps (Part 2, real trades)

Random sample within the credit ceiling: 165 of the 304 A or D coins fetched; **8 had no decodable trade** (recorder
artefacts, below) and are left out, leaving 157 coins (76 of A's). Checked every second from the signal to 5 minutes
after. Win = 2x before falling 60% within 1 hour.

| All 7 days | Fired | Win rate | 95% range | Avg trade, low cost | Avg trade, high cost |
|---|---|---|---|---|---|
| A, no filter | 76 of 76 | 22.4% | 14.5-32.9 | -20.3% | -26.2% |
| A + G, H or I | 76 of 76 | 21.1% | 13.4-31.5 | -22.8% | -28.5% |
| D, no filter | 157 of 157 | 28.0% | 21.6-35.5 | -13.1% | -19.5% |
| D + G (net buying) | 156 | 26.9% | 20.6-34.4 | -14.3% | -20.7% |
| D + H (more buyers than sellers) | 157 | 27.4% | 21.0-34.8 | -14.3% | -20.7% |
| D + I (both) | 154 | 27.3% | 20.9-34.8 | -13.8% | -20.2% |

- **Buying pressure does not help.** Right after a 10x rise, buyers almost always outnumber sellers, so G, H and I hold
  at the signal itself (median wait 0 s) and pass almost every coin. The results match the unfiltered signal or are
  slightly worse. On days 5-7 every G/H/I version lost money at low cost (-23.6% to -31.2%), so none passes the
  decision rule.
- **Strong buying gives no warning of a crash.** 38 of the 157 D trades hit a one-transaction crash within 15 minutes.
  **In 18 of them (47%) net buying held in the minute right before the big sell**, and buyers outnumbered sellers in
  21 (55%). For A: 8 of 16 (50%).
- Real trades give somewhat better numbers than snapshots (D: -13.1% vs -22.5% at low cost) because brief spikes to 2x
  that snapshots miss count as wins. They are still losses.

Full tables: results-part2.md.

## Part 2a: the best case for an earlier signal (BEST CASE, NOT A REAL RESULT)

Only coins the minute data already caught; coins that passed for a few seconds and then failed are missed; not
selectable in Part 4. Same 157 coins; each rule checked every second from launch on real trades.

| All 7 days | Fires earlier than the minute signal | Buy after | Win rate | Avg trade, low cost | 95% range (low) | Avg trade, high cost |
|---|---|---|---|---|---|---|
| A, first second | median 34 s; 91% earlier | 5 s (bot) | 30.3% | -15.1% | -33.1 to +2.8 | -21.5% |
| A, first second | | 60 s (person) | 26.3% | -14.3% | -31.5 to +3.0 | -20.6% |
| A, minute signal | | 60 s | 22.4% | -20.3% | -37.0 to -3.6 | -26.2% |
| D, first second | median 43 s; 93% earlier | 5 s (bot) | 38.9% | -4.4% | -17.5 to +8.7 | -11.5% |
| D, first second | | 60 s (person) | 31.2% | -11.3% | -23.8 to +1.2 | -17.9% |
| D, minute signal | | 60 s | 28.0% | -13.1% | -25.1 to -1.0 | -19.5% |

**Even this best case loses money at low cost at both speeds, for A and for D. Firing earlier with these rules does
not rescue the signal.** Firing earlier raises the win rate (D with a bot: 38.9% vs 28.0%) but the average trade stays
below zero; the closest, D bought 5 s after by a bot, averages -4.4% with a range that reaches +8.7%, and that is the
flattering best case.

Full tables: results-part2a.md.

## What was different about the winners (Part 3)

- 6,663 coins had a run (a doubling within 60 minutes without first falling 60%). Most runs (4,399) start at launch or
  in the first minute, before anything can be measured. 2,115 start at minutes 2-120; 2,021 of them were matched to up
  to 3 lookalikes (same age, market cap within 25%, curve within 5 points, time of day within 60 minutes, and not a win
  if bought at that moment).
- Clues that separated winners from lookalikes on days 1-4 **and** on days 5-7, after correcting for 40 tests
  (score: 0.50 = no difference):
  - **buying in the minute before the run** (0.64 on days 1-4, 0.68 on days 5-7);
  - **creators with fewer coins** (median 195 coins for winners' creators vs 2,986 for lookalikes'; 0.42 / 0.40);
  - a bigger creator launch buy (0.56-0.60), a higher top-3 buyers' share (0.56-0.59), fewer bot wallets
    (0.38-0.45), a larger average buy (0.55 / 0.59).
- Clues that failed: number of buyers, snipers, SOL sold by the creator (days 1-4 only), and **Telegram calls (no
  difference at all: calls almost never came before a run)**.
- The scores are modest (0.55-0.68): the clues shift the odds, they do not pick winners. The five real pairs show why:
  most runs that start after minute 2 are quiet coins, a handful of buyers, jumping on one or two large buys.
- **Smart wallets.** On days 5-7 the original result reproduces (23.0% of 643 vs 8.1% of 3,733). Coins with a smart
  wallet had far more early buyers (median 213 vs 15). **Within the same number of early buyers the gap shrinks to
  20.3% vs 13.1%** (Mantel-Haenszel risk ratio 1.48, 95% range 1.12-1.97; 370 of the 643 smart-wallet coins could be
  matched). For the version 2 win: 12.2% vs 9.2% (1.37, 0.94-2.01, not significant). On days 1-4, where the list was
  learned, the ratio is 7.2: most of the list's apparent power was memory of its own learning days.

Full tables and the five pairs: results-part3.md.

## Which rules passed (Part 4)

80 candidates were evaluated on days 1-4 only (A-F; A-F with recorder-based buying-pressure filters; A and D with
each passing Part 3 clue at four cut-offs). **None had a positive average trade on days 1-4, even at low cost.** The
three with the highest average trade at high cost (at least 30 trades) were committed (fd4be07) before the check.

| Rule (fixed on days 1-4) | Days 5-7 trades | Win rate | 95% range | Avg trade, low cost | Beats A (21.0%) | Beats pf-hype-0, same picks | Passes |
|---|---|---|---|---|---|---|---|
| D + average buy size >= 2.11 SOL | 14 | 28.6% | 11.7-54.6 | +5.5% | yes | no (38.5%) | no |
| D + top-3 buyers' share >= 0.178 | 74 | 23.0% | 14.9-33.7 | -24.2% | yes | yes (21.1%) | no |
| D + top-3 buyers' share >= 0.666 | 47 | 27.7% | 16.9-41.8 | -5.1% | yes | yes (25.9%) | no |

No difference from A or pf-hype-0 is near significance (p 0.42-0.84). **No rule passes.** The Part 2 real-trade
versions (G, H, I on A and D) also fail: all lose money at low cost on days 5-7.

**Versions tried in total: 170.** 80 Part 4 candidates (including A-F), 6 real-trade G/H/I versions (Part 2), 4
best-case runs (Part 2a, not selectable) and 80 candidates in the post-hoc clean re-run.

## Recorder artefacts (found during Part 2) and the sensitivity check

- For some coins the recorder's "curve" address is not the coin's bonding curve: one address held the Create
  transactions of several coins. Their snapshots read another account and show impossible values (SOL in curve up to
  10.7 billion; a curve graduates at about 85 SOL). **185 complete Study III coins** are affected, including **13 of the
  150 tier-95 signals** (7 of them created within the same two minutes and pointed at the same wrong account, signalling within seconds of each other) and **1 of the
  76 live tier-95 signals** of the accepted Study III result (7 of 158 at tier 90).
- These coins never win in the snapshot data, so they pull pf-hype-1 win rates down slightly. Re-run without them
  (labelled post hoc; selection re-done on days 1-4 and committed before its check): tier 95 has 137 signals and a 21.9%
  win rate; Part 3 is essentially unchanged; the clean Part 4 picked D + bots <= q20, D + top-3 share >= q40 and D +
  bots <= q40, and **none passed** (results-part4-clean.md). The verdict does not change.
- The recorder should check that a coin's curve account really is its bonding curve before recording. That is a code
  change, not made here.

## How sure we can be

- The verdict does not rest on days 5-7 alone: no candidate made money on days 1-4 either, where the rules were chosen
  to look their best, and the best case for an earlier signal still loses.
- Days 5-7 were partly seen and 170 versions were tried, so any rule that had passed would still have needed the clean
  test. The ranges are wide (14-74 trades per rule), so only large effects could have shown; none did.

## How many days of locked coins a clean test needs

No rule passed, so no clean test is due. For reference, at tier 95's rate (about 21 signals a day, base win rate about
23%), a clean test against pf-hype-0 at the same count detects, with 80% power at the 5% level, a win-rate gap of
**15 points in 7 days, 10 points in 14 days, 7 points in 28 days, 5 points in 60 days**; at D's rate (about 43 a day)
10, 7, 5 and 3.4 points. The gaps seen on days 5-7 were 2-5 points: confirming them would take 68 days (pf-hype-0 vs
A) to 654 days (D + top-3 share >= 0.666). The only rule with a positive low-cost average would need about 148 days to
show it above zero. A clean test of a snapshot rule costs no Helius credits; a real-trade rule needs about 1,000-1,250
credits per coin.

## Credits

Ledger total **795,827 of 900,000** (104,173 left): Part 2 fetch 198,530, count pass 3,640, one diagnostic call 10.
The fetch stopped at the 800,000 ceiling set to keep at least 100,000 for a clean test. The key never appeared in any
output.

## Files

DEFINITIONS.md (fixed first, with sections 6a-6c added before their results) · results-part1.md · results-part2.md ·
results-part2a.md · results-part3.md · candidates-days1-4.md · selected.json · results-part4.md · the -clean versions ·
estimate-part2.json and run-part2.json · scripts lib.ts, part1-4.ts, fetch2.ts, trades.ts.
