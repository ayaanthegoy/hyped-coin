# Study III analysis details (fixed 26 Dec 2026, before any Study III outcome was examined)

The Study III protocol and its amendment 1 (`docs/study-protocol.md`) fix the score, the candidate rules, the metrics
and the success rule. This note records the details needed to run that analysis. It was written and committed on
26 Dec 2026, about six hours before the 24-hour follow-up ended, and before any Study III row, outcome or result was
looked at. **Nothing here changes a rule, threshold, metric or the success rule.** Where the protocol named a step
without defining it (the wallet rules and the Telegram linking), the procedure is fixed here so it cannot be chosen
after seeing the data.

## 1. Window
- Coins created from **2026-12-18 06:00 UTC to 2026-12-25 06:00 UTC** (7 days). The recorder restarted with the Study
  III code at 05:12:17 UTC on 18 Dec (`gaps.ndjson`, recorder-down 00:48-05:12), so 06:00 is the first whole UTC hour.
- Each coin is followed for 24 h, so the follow-up ends **2026-12-26 06:00 UTC (19:00 NZ)**.
- Window days 1-4: 18 Dec 06:00 to 22 Dec 06:00 UTC. Days 5-7: 22 Dec 06:00 to 25 Dec 06:00 UTC.

## 2. Completeness and incidents (unchanged Study I rule)
- A coin is complete when it reached its 24 h checkpoint and its 24 h window does not overlap a documented tracking
  incident. The protocol says the four Study III restarts (incidents 1-4) are "handled by the existing incident rule",
  so they are added to the incident list (`scripts/lib/study1Core.ts`, commit 8adec1c). Read literally, this excludes
  every coin created from 18 Dec 06:00 to 23:29:26 UTC (about 17.5 of the 168 window hours). Coverage is reported.
- No other tracking incident was logged during Study III (no snapshot-lag; brief new-coin and trade-feed reconnects
  only, which affect discovery and wallet data, not the tracking of followed coins).

## 3. Final data check (before the analysis)
- Read-only pull with HTTP Range requests (nothing is marked as downloaded, so nothing is deleted on the server).
- SHA-256 of every pulled file equals the server's bytes; every data file's earlier local copy (26 Dec 12:10 NZ) is an
  exact prefix of the new one; both backups updated and re-checked.
- The 24 h checkpoints of the coins created in the window's last hour must be present. If fewer of them have one than
  in the hour before, wait 15 minutes and pull again, once. Then the data are fixed.

## 4. Primary analysis
- `scripts/study3-analyze.ts --window 2026-12-18T06:00:00Z,2026-12-25T06:00:00Z` (commit 8adec1c): live pf-hype-1 at
  95/90/80, C1 and C2, with 2x and +50% within 24 h from entry, Wilson 95% intervals, the base rate and pf-hype-0 at
  the same signal count, and the success rule. The committed instrument `scripts/pfhype1-backtest.ts --window ... --live`
  is run too; its pf-hype-1 figures must agree.
- Success rule, as written: the 95 tier's 2x lower bound is above the base rate's upper bound **and** its interval does
  not overlap pf-hype-0's at the same count. The Study I convention of needing at least 100 signals to call a lift is
  also reported.
- Secondary measures (protocol): signals per day per tier; the simple trade (2x or -50%, else 24 h, 2% cost per side);
  falls before doubling; standard vs mayhem; days 1-4 vs 5-7; live vs recomputed parity.

## 5. Wallet rules (secondary, learn on days 1-4, measure once on days 5-7)
`scripts/study3-wallets.ts`. Complete coins only.
- **Smart-wallet list (learned on days 1-4):** a wallet (not the coin's creator) whose first buy, at or before the
  coin's age of 5 minutes, was in at least 3 days 1-4 coins that doubled from their age-5-minute value within 24 h, and
  in at least half of all days 1-4 coins it bought that early. Source: `buyers-*.ndjson` (each wallet's first buy in a
  coin's first hour, written once the curve passes 10%).
- **Wallet-feature rule (learned on days 1-4):** among days 1-4 tier-95 signals (live score) whose signal row has a
  complete wallet summary, every condition `feature >= cut` and `feature <= cut` for the features ub, us, bSol, sSol,
  top3, snipe, snipeSol, devSold, bots, sSol/bSol, us/ub and bots/ub, with cuts at the 20/40/60/80% points of the
  days 1-4 signal values. Eligible if at least 30 signals pass and not all do. Chosen: the highest Wilson lower bound of
  the 2x rate; tie, more signals.
- Both are written to `data/analysis/study3-wallets-learned.json` and committed before the test.
- **Test (days 5-7, once):** (a) tier-95 signals passing vs failing the feature rule; (b) tier-95 signals with vs
  without a smart wallet's first buy before the signal; (c) coins past 10% of the curve at age 5 min, with vs without a
  smart wallet's first buy by 5 min (2x from the 5-minute value). Wilson intervals; reported as secondary.

## 6. Telegram (secondary, descriptive)
- Read-only post-hoc pull of the 19 approved channels from the window start (`scripts/telegram-pull-window.ts`).
- Linking and tables as Study I (`scripts/link-social.ts`, report Section 6.5): the first post of a coin by a channel
  is its call; linked by mint or curve address; entry 60 s after the call that completes the condition. Table 2 uses the
  live score. Output `scripts/study3-telegram.ts` -> `data/analysis/study3-telegram.md`; channels appear only as TG
  codes or groups. If the pull fails, nothing is substituted silently: the failure is reported, and the live-recorded
  calls (`telegram-*.ndjson`) are used instead and labelled as such.

## 7. After the pre-registered analysis
The two exploratory checks of `research/exploratory/crash-wallets-2026-12/README.md` ("Tomorrow", step 3) are run once
each, labelled exploratory (`research/exploratory/study3-checks-2026-12/`).
