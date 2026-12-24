# EXPLORATORY: trading-rule grid on pf-hype-1 signals (Dec 2026)

**Not part of any pre-registered study.** Local data copies only; no server access, no deploy, no change to the
recorder, pf-hype-1, tg-trust-2, the safety grade or anything Study III reads or writes.

## What was run
- Signals: the first pf-hype-1 score ≥ 95 (tier 95) and ≥ 90 (tier 90+) per complete coin, Study I days.
  Design days 1–4 (9–12 Dec): 98 tier-95 / 233 tier-90+ signals. Unseen days 5–8 (13–16 Dec; day 7 has no complete
  coins after the 15 Dec outage): 103 / 243.
- 28 models: old/new entry × TP +50/+100% × SL −10…−60% (24), plus A–D references. The rules are in sim.ts and
  checked by selftest.ts.
- Costs are per side: low 1.25%, high 5%. Net = Σ fraction × exit multiple × (1−c)² − 1.
- Winner rule, fixed before the run: highest average trade, tier 95, high cost, ≥ 30 trades, on days 1–4; a tie goes
  to the smaller drawdown. **Locked in commit d11669e (WINNER.md, winner.json) before days 5–8 were extracted.**
- Study III week (18–25 Dec): **not run.** It is allowed only after 19:00 NZ on 26 Dec and after the pre-registered
  Study III analysis, and it will be labelled exploratory.

## Files
| File | What |
|---|---|
| extract.ts | Builds signals (+24 h 15 min of 1-minute mc path) from data/research-server |
| sim.ts / selftest.ts | Entry and exit rules; synthetic rule checks |
| evaluate.ts | `--mode design` picks and writes winner.json; `--mode unseen` refuses unless winner.json is committed and unchanged |
| results-days1-4.*, results-days5-8.* | Every model × tier × cost: trades, skip reasons, missed winners, win rate, median, average, worst 10%, bootstrap 95% range, equal-stake total and worst drawdown, exit counts; unseen file also has paired comparisons |
| SUMMARY-days5-8-tier95-high.md | The one-table summary |

## Result
- **Winner old-TP100-SL50** (buy 60 s after the signal; +100% or −50%, else 24 h):
  - days 1–4: average +15.7% at high cost;
  - days 5–8: **−12.4%** at high cost (95% range −27.7% to +3.3%) and −5.3% at low cost. The median was −67.9%.
  - It did not hold up.
- On unseen days at tier 95, **every old-entry model has a negative average at both cost levels.** The best is
  −0.3% at low cost. Tier 90+ is worse everywhere.
- **The new entry is unworkable as written.** It filled 4 of 103 signals:
  - outside zone 14;
  - not filled 69;
  - gapped past limit 16.
  - It missed 48 of the coins that doubled.
- The new entry's averages come down to one coin, 9vv3fT…. That coin graduated 25 s after its signal. Its "−20% dip"
  is the curve-to-AMM step at graduation, which is a measurement artifact and not a real dip. It then rose about
  21×. The other three trades lost 82–91%. B's +489% and D's +25% averages rest on that one coin.
- Paired comparisons set an untraded signal to 0. So "B vs A +71%" mostly measures **not trading versus losing
  52%**. It does not show that the new entry picks better coins: on the 4 signals both entries traded, A averaged
  +5.5% and B +489% (n = 4).

## Resolution assumptions and their bias
Data is the recorder's ~1-minute curve snapshots. Exact trades are not used.
- **Take-profit fills at exactly its level** when a snapshot is at or above it. This biases the result **up**:
  thin books and slippage above the cost assumption are ignored.
- **Stop fills at the next snapshot price**, which can be far below the stop. This biases **down** against what a
  live stop could get, but it is realistic for rug-style gaps.
- **Stop is checked before take-profit** at each snapshot. This biases **down**, because a coin that touched +100%
  and then −50% inside one minute counts as a loss.
- **−10% and −20% stops are rough.** Moves inside one minute are unseen, so these stops trigger later than they
  would live. The bias could go either way.
- **Limit buy** fills at exactly −20% at the first snapshot at or below it. This biases **up**: a minute bar can
  overstate the fill chance and miss queue position.
- **Graduation:** mc is measured differently on the curve and on the AMM, so a step at graduation looks like a
  price move. This mainly affects new-entry fills.
- **60 s market entry** uses the first snapshot at or after 60 s. That is close to the real delay, give or take one
  snapshot.
- **Fixed costs** (1.25% or 5% per side) cover fees and slippage. Real slippage on pump.fun curves at these sizes
  can be larger, so the result is biased **up**.

## Part B: per-trade re-test (ready plan; blocked on data)
- **What is missing.** No per-trade price data exists for Study I days.
  - `buyers-*.ndjson` starts on 18 Dec.
  - It holds only each wallet's **first buy** (t, mint, wallet, SOL, slot), with no sells and no price.
  - Curve prices cannot be rebuilt from it.
- **What it would need.** The trade recorder in the Part B plan (`server/research/pumpTrades.ts`: on-chain
  TradeEvent via logsSubscribe, writing `trades-YYYY-MM-DD.ndjson` with t, mint, wallet, sol, tokens, side and
  reserves).
  - That is a code change plus a deploy, which needs separate approval after Study III ends.
- **Re-test once trades exist:**
  1. replay entries at the real price at signal+60 s;
  2. fill limit and stop orders against actual trades, with size impact from the reserves;
  3. rerun the same 28 models, keeping the old-TP100-SL50 lock as the declared winner;
  4. report the same tables;
  5. compare each model's minute-resolution result with its trade-resolution result.

## Follow-up: can risk flags remove the big losers? (EXPLORATORY)
Code: `flags.ts`. Results: `flags-days1-4.*` and `flags-days5-8.*`. The lock is `flag-filter.json` (commit fede3ec),
committed before days 5–8 were run.

**Flags available at signal time (tier 95)**

| Flag | Days 1–4 (98 signals) | Days 5–8 (103) |
|---|---|---|
| Safety grade red / yellow / green / not checked yet | 0 / 12 / 5 / 81 | 0 / 8 / 4 / 91 |
| Serial creator (10+ coins) | 9 | 5 |
| Creator unknown | 0 | 0 |
| Relaunch spam (more than 2 in 24 h) | 24 | 23 |
| Impersonation name | 13 | 42 |

- **Dropped: safety grade.** It was known for only 17% of design signals. The grade is checked from 5 minutes of
  coin age, so most pf-hype-1 signals come before it exists.
- **Not recorded for Study I.** Wallet data starts on 18 Dec, so these flags have no data: creator sold, bot buyers,
  top-3 share of 50% or more, sniper share, sellers per buyer. Red flags (`findRedFlags`) apply to X-launch post
  text only, and the safety factors behind the grade were not written to research rows.
- **Cut-offs.** The serial (10), relaunch (2 per 24 h) and impersonation word list come from
  `server/launch/untestedWarnings.json`. They were added on 19 Dec, after the Study I signals, as untested
  warnings, and were not set using returns. No percentage flag had data, so no percentage cut-off was needed.

**Rule (fixed in advance)**
- Take the single available flag whose skip gives the highest average for old-TP100-SL50 at high cost on days 1–4,
  with at least 30 trades.
- It must beat the unfiltered average. A tie goes to the smaller drawdown.
- Chosen: **skip serial creator (10+ coins)**. Days 1–4 average +18.4% versus +15.7%; it removed 4 of 57 winners
  and 4 of 27 worst trades.

**Unseen days 5–8**
- **High cost:** −10.8% average (range −26.9% to +5.8%) versus −12.4% unfiltered. Median −62.9%, worst drawdown
  −18.5 versus −20.5 stakes.
- **Low cost:** −3.6% versus −5.3%.
- It removed 5 trades: 3 of the 44 worst (≤ −75%), 1 of the 44 winners (+100%), and 1 other.

**Verdict.** No: the filter does not make the locked rule profitable after costs on the unseen days. It cuts very
few of the big losers (3 of 44), because only 5% of signals carry the flag.

The other candidates' unseen rows are background only. The impersonation flag fired on 42 of 103 signals on days
5–8 versus 13 of 98 on days 1–4, so the flag behaves differently between periods. Switching to it now would be
choosing after seeing the results.

The Study III week test of this lock runs once, after 19:00 NZ on 26 Dec and after the pre-registered analysis.
