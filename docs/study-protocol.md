# HypedCoin backtest: study protocol (frozen 2026-11-17)

This file was written **before any recorded data was looked at**. The analysis in Phase 3 must follow it exactly. Any change gets a new dated section below, with the reason, and is reported as a deviation.

## Questions
1. **Pump.fun hype (`pf-hype-0`):** do coins with a high live score explode more often than pump.fun coins in general?
2. **X hype (`x-hype-1`):** same question for tokens found on X.
3. **Safety Score (`pf-safety-1`, the Pump.fun Radar score):** do red coins rug more often than green ones, and how often is a green coin wrong?

## Data
- **Recorder:** `server/research/`. Files are in `data/research/`, one NDJSON file per day per stream. Downtime is in `gaps.ndjson`.
- **Pump.fun cohort:**
  - Every new coin from the pump.fun creation feed (sample rate 1 = all) is followed for 24 h. Discovery is not based on any "top" list, so no survivorship filter is applied.
  - Price comes from the bonding-curve account on Solana. After graduation it comes from DexScreener.
  - A coin with no further trades keeps its last value (carried forward), so dead coins count as losses.
- **X cohort:** every token the live hype engine scores, followed 24 h from first sight. Prices come from DexScreener.
- **Scores:** every score is computed live from data available at that moment and stored with its version. Scores are never recomputed afterwards.
- **Units:** market cap is in SOL for pump.fun (so SOL's own price doesn't count) and in USD for X tokens.

## Definitions
- **Signal:** the first snapshot where a coin's live score is at or above the threshold. Thresholds are 60, 70 and 80. Each coin counts once per threshold.
- **Entry:** the first snapshot at least 60 s after the signal. If there is none, the carried-forward value at signal + 60 s.
- **Outcomes, measured from entry:**
  - multiple at 1 h, 6 h and 24 h
  - maximum multiple within 24 h (snapshot resolution, so conservative)
  - whether it hit 2x, 5x or 10x
  - graduation (pump.fun)
- **Tradable rule:** exit at the first snapshot at or above +100% or at or below -50%, otherwise at 24 h. Costs are 2% per side. Report the mean, median and win rate.
- **Rug** (safety question): any of the following within 24 h:
  - (a) on-chain liquidity removed. After graduation, DexScreener liquidity falls by more than 90% from its peak.
  - (b) a red contract finding (honeypot, can't sell, active mint authority) at the time of a check.
  - (c) price falls more than 90% within 1 h of the peak while the coin is still on the curve. This is labelled "dev/holder dump (inferred)", because the recorder does not see individual wallets.
- **Dead:** no curve activity for 6 h with market cap still below 2x the launch level. Counted separately from rugs, because an 80% drop is normal for memecoins.

## Comparisons (a score must beat all of these to be called useful)
1. **Base rate:** all coins in the cohort, entering at age 5 min, with the same outcomes.
2. **Each single input on its own,** at matched signal counts: pump.fun SOL inflow and tx/min; X velocity and reach.
3. **Lift:** score hit rate ÷ base hit rate. It is only claimed when the 95% Wilson intervals don't overlap.

## Sample and split
- **Tuning:** recording days 1–4. Any weight changes for Scoring v2 are made only on these days.
- **Reporting:** recording days 5–7, held out and touched once at the end. Only these numbers go on the website.
- **Minimum size:** no cell with fewer than 100 signals is reported as a rate. Smaller cells are shown as "n too small".
- **Coverage:** coins whose 24 h window overlaps a logged gap are excluded and counted. Coverage % is reported.

## Decision gate (written in advance)
If `pf-hype-0` (or its tuned v1) shows no significant lift on the held-out days, the product does not market hype prediction. The pitch moves to safety and legitimacy, which also means Telegram scam detection.

## Known limitations (to state in every report)
- **Short and one period:** 7 days is short and covers one market period. Results can change.
- **Snapshot spacing:** 1 min, then 5 min, can miss very fast spikes. Maximum multiples are understated.
- **X sample:** the X cohort is small, because scans are limited by Apify credit, and it only contains coins someone was already posting about.
- **Free data sources:** the public RPC and the pump.fun creation feed are free third-party services. Their outages appear as gaps.
- **Not financial advice:** past results do not predict future results.

## Amendment 1 (2026-11-17, before any outcome data existed)
- **Why:** a test run showed most new pump.fun coins (about 6 in 7) are "mayhem mode" coins. Their curve settings are different and they keep almost no SOL in the curve account, so the SOL-inflow input is close to zero for them.
- **Change 1:** every result is reported separately for **standard** and **mayhem** coins (field `mh`), as well as combined.
- **Change 2:** coins qualify for activity, metadata and safety lookups by market cap as well as by SOL in the curve.
- **Effect:** no scoring formula changed.

## Amendment 2 (2026-12-09, before the 7-day recording starts)
- **Why:** the first recording stopped after about 17 hours (17 Nov 18:37 → 18 Nov 10:59 UTC) because the laptop was turned off and the server move failed. The study restarts on a server (Railway).
- **Pilot data:** the 17 Nov recording (2,248 pump.fun coins, 95 X tokens) is a **pilot**. It is used only to check the pipeline and size storage. It is **excluded from tuning and reporting**.
- **New start:** day 1 starts at the first full UTC hour after the server recording is confirmed working (the 1-hour dry run passes). Days 1–4 are for tuning and days 5–7 for reporting, counted from that start. The start time is written into `data/research/` as `study-start.json` and quoted in every report.
- **X source during this study:** unchanged from the 17 Nov design (Apify, scans about every hour within the free monthly credit). X results from this recording are labelled **"early, small sample"** whatever their n.
- **X follow-up (planned, separate):** after the switch to TwitterAPIs (one search a minute, `X_PROVIDER=twitterapis`), an X-only follow-up recording of 7 days is run under these same rules. Its X numbers replace the "early" ones. It never mixes with this recording: different sampling means different cohorts.
- **Effect:** no definition, threshold, outcome, comparison or scoring formula changed.

## Amendment 3 (2026-12-08 23:40 UTC, before Day 1, no study data seen)
**Launch market cap comes from the bonding curve on chain, not from the launch feed.**
- The Step D spot-check found the launch feed (PumpPortal) reports every coin's launch market cap as if it used pump.fun's standard curve (30 virtual SOL). On chain, most coins now start with other virtual reserves: in the first hour 431 of 433 differed by more than 1%, typically far lower (median about 20 SOL; some about 1 SOL) and a few far higher (up to about 1,386 SOL). DexScreener prices agree with the on-chain curve.
- Effect before the fix: the young-coin 5-minute ratio (a hype-score input) was measured against the wrong launch value, so it showed fake crashes or pumps and could fire false signals. Returns after a signal were unaffected, because they are measured from on-chain snapshots.
- Fix (deployed 23:35 UTC): at the first on-chain read, the launch market cap is rebuilt exactly from the curve (constant product), and a `launch` row logs `feedMc`, `launchMc`, `vSol0` and `custom` for every coin.
- Analysis: the starting reserves (`vSol0`) are reported as a coin attribute. Results are also shown split by standard versus custom start as a robustness check. This is not a new tuned parameter.
- Pilot data (17 Nov) is affected and remains excluded (Amendment 2).

## Amendment 4 (2026-12-09 21:07 UTC, Day 1, tuning period; no outcome analysed)

- Activity (transactions per minute) is measured during a coin's first hour only (was 6 h); the newest coins are checked first; a lookup that returns its 1,000-signature maximum is flagged `txc: 1` (true rate 200+/min, value is a lower bound); the recorder pauses 5 s after an endpoint timeout.
- Reason: on Day 1 the measure was missing from 19% of rows for active coins aged 4-60 min (the free Solana endpoint could not serve every lookup). Missing values for inactive coins are by design (they are not looked up). A per-coin trade feed (PumpPortal) needs a paid key; DexScreener failed for new coins.
- Effect: activity after 1 h is no longer recorded; hype scores past 1 h use no activity component. Analysis of activity uses the first hour only.

## Amendment 5 (2026-12-15 01:00 UTC, before the held-out days 5-7 are analysed)

Analysis rules fixed while building the analysis script (`scripts/study1-analyze.ts`). The script was run only on the tuning days 1-4; the held-out days have not been analysed. No scoring formula or threshold changed, and no tuned score was deployed, so the held-out test is of `pf-hype-0`.

- **Completeness and gaps.** `gaps.ndjson` logs only interruptions of the creation feed. These affect discovery (coins created during the few seconds are missed), not the tracking of coins already followed, so they do not exclude coins; read literally, the original rule would exclude every coin. A coin is complete when it reached its 24 h checkpoint (this excludes coins lost at restarts before the 10 Dec shutdown fix) and its 24 h window does not overlap a documented tracking incident (Day 1 snapshot slowdown, 9 Dec 20:16-21:09 UTC). Coverage is reported per day.
- **Follow-up of Day 7.** Coins created on Day 7 are followed for 24 h, so the held-out analysis runs after 17 Dec 00:00 UTC.
- **Entry.** The first snapshot within one snapshot interval after signal + 60 s; otherwise the carried-forward value at signal + 60 s (rows are written on change, so this is the value standing at that moment).
- **Horizon.** Tracking ends at coin age 24 h; an outcome horizon past that point carries the last value forward.
- **Single inputs.** The score's own normalised components (`inflow`, `activity`, `velocity`, `bonding`, `socials`) are each tested at the score's signal count. "Beats an input" means the score's 95% Wilson interval for the 2x rate lies wholly above the input's.
- **Rug (a).** A liquidity fall of more than 90% from peak counts only if it lasts to the end of the 24 h window. On the tuning days 20 of 186 first falls recovered later, which a removed pool cannot do (data glitches).
- **Rug (b)** (red contract finding) cannot be reported separately: the recorded rows hold the score and grade, not the individual findings. **Rug (c)** can only occur after at least a 10x rise, because a bonding-curve value cannot fall below its starting value; this is stated with the results.
- **Sensitivity split (secondary).** About 9% of coins are worth under 1 SOL (about $57) at age 5 min (unusual custom curves). Their multiples are extreme and not realistically tradable, and they dominate mean returns. Results are also shown for entries of at least 1 SOL. The primary results include all coins; medians are the headline for returns.
- **Standard vs custom start.** Almost every coin now starts on a custom curve (on the tuning days 14 standard against 11,433 custom among coins with a launch row), so this robustness split is reported but expected to be "n too small" for standard starts.
- **Activity outages.** Activity was unavailable 11 Dec 14:00 to 12 Dec 00:40 UTC (tuning period). On Day 7 (held out), rate limiting at the public endpoint left it missing for about half of active coins from 02:00 to 04:00 UTC 15 Dec (added 15 Dec 05:30 UTC, still before any held-out analysis). Where activity is missing the score has no activity component, so it can only be lower. Results are also shown excluding coins whose first hour overlaps an outage (`activityIntact`).

## Amendment 6 (2026-12-15 22:20 UTC, corrected 23:05 UTC, after the storage outage; no held-out outcome analysed)

- **What happened.** The recorder's storage volume (about 0.5 GB on the hosting trial) filled and the process stopped at 16:03 UTC on 15 Dec (Day 7); the last row was written at 16:03:19. It was found at 22:00 UTC. Data written before the stop had already been copied locally.
- **Effect.** Day 5 is complete (12,294 tokens followed for 24 h). Day 6 is partial (7,270 of 12,892). Day 7 has no token with a complete 24 h follow-up.
- **Replacement day.** To restore the held-out sample, one further day is recorded under unchanged rules: **Day 8 = 16 Dec 00:00 to 17 Dec 00:00 UTC**, followed for 24 h. The held-out set becomes Days 5-8; tokens whose 24 h window overlaps the outage are excluded by the existing incident rule (`INCIDENTS` in the analysis script, outage 15 Dec 16:03 to 22:16 UTC; recording resumed 22:15 UTC). The held-out set is still analysed once, after Day 8's follow-up ends (18 Dec 00:00 UTC).
- **Storage.** Tuning-day files already copied locally (sizes verified against the server) are deleted from the server to free space. Server storage is now monitored.
- **Effect on definitions:** none. The expected held-out sample is about 32,000 complete tokens instead of about 37,000.

## Study II protocol: 90-day Telegram retrospective (fixed 2026-12-09, before any call was graded)
- **Channels:** public broadcast channels found by search, operator seeds and one level of snowball (channels linked or forwarded by a qualifying channel). **Inclusion rule:** no Telegram scam or fake label; a post in the last 7 days; at least 10 posts with a Solana address in the last 30 days; and at least 15% of posts containing an address. The operator approves the final list (`data/telegram/channels.txt`) before any outcome is computed. Exclusions are kept with their reason.
- **Window:** the 90 days before the history pull.
- **Call:** a channel's first post containing a given token (from text, links or buttons). Later posts of the same token by the same channel are repeats, counted but not graded.
- **Address resolution:** the on-chain owner program decides the type: a token mint is used directly; a pump.fun curve or DEX pool is mapped to its base token (GeckoTerminal). Unresolvable addresses are counted as "unresolved".
- **Price:** GeckoTerminal minute candles in USD from the token's pump.fun curve pool and up to two deepest DEX pools, merged per minute. A price at time t is the close of the last candle that ended at or before t (carry forward).
- **Entry:** the price standing at call + 60 s. If the last trade before that is more than 30 min old, entry is the first trade after call + 60 s, within 30 min. Otherwise the call is "no price" (counted in coverage).
- **Outcomes (from entry, 24 h):** multiples at 1 h, 6 h and 24 h; maximum multiple (candle highs starting at or after entry); hit 2x, 5x and 10x; minutes to peak; **collapse** = price at 24 h below 10% of entry.
- **Risk measures (defined now, reported as observations, never as accusations):**
  - **Late call:** the price at the call is at least 2x the price 1 h before it (`preRun1h ≥ 1`).
  - **Spike-and-dump pattern:** peak within 5 min of entry at ≥ 1.5x, and the 1 h multiple below 0.5.
- **Per-channel report:** calls, graded share, hit rates with Wilson 95% intervals, median maximum multiple, collapse rate, late-call share and spike-and-dump share. Channels with fewer than 30 graded calls are shown as "n too small". Every Study II figure is labelled **exploratory** (deleted posts are invisible, survivorship, selection).
- **Live monitoring** (after the pull) follows the same channels in real time, including deletions, and is reported separately.

## Study III protocol: forward test of pf-hype-1 (fixed 2026-12-18 02:30 UTC, before any Study III data exists)
- **Score under test:** pf-hype-1 exactly as frozen in commit 16cfe13 (`server/research/pfHypeV1.ts`, tiers 95/90/80/60). Its rules were learned on Study I tuning days 1-4; the days 5-8 backtest (commit e520814) is exploratory because those days had already been viewed. No rule may change during or after this study; a revision is pf-hype-2 and needs a new test.
- **Recording:** the pump.fun recorder with unchanged Study I settings, which also writes the live score (`hype1`, `hv1 = pf-hype-1`) on every row. pf-hype-0 keeps being written unchanged for the comparison.
- **Window:** tokens created in the 24 h starting at the first whole hour (UTC) after the recorder restarts, each followed for 24 h, so the analysis runs once, 48 h after the window opens. The exact start and end are recorded in the report as soon as the restart is confirmed.
- **Signal, entry and outcome:** as Study I. The signal is the first row whose live `hype1` is at least T. Entry is 60 s later, outcomes are measured over 24 h, and the completeness and incident rules are unchanged. Primary analysis uses the score written live (`--live`). The recomputed score from the same rows is reported as a parity check.
- **Primary outcome:** the share of signals that reach 2x within 24 h, at T = 95, 90 and 80, with Wilson 95% intervals. These are compared against the base rate (every token at age 5 min) and against pf-hype-0 with the same number of signals (the v0 threshold that makes as many tokens fire).
- **Success (written in advance):** the 95 tier's doubling rate is above the base rate (lower bound above the base's upper bound), **and** its rate is significantly above pf-hype-0 at the same signal count (non-overlapping intervals). If only the first part holds, the result is "better than chance, not shown better than pf-hype-0".
- **Power, stated in advance:** about 30-35 tokens a day reached 95 in the backtest. One day gives an interval of about plus or minus 17 points, so beating pf-hype-0 significantly needs a large real gap. An inconclusive result is a likely outcome and will be reported as such, not extended after looking.
- **Secondary (reported, not decisive):** signals per day per tier; the simple trade (exit at 2x or -50%, else 24 h, 2% cost per side); falls before doubling; standard vs mayhem tokens.

## Study III amendment 1 (2026-12-18 04:40 UTC, before the recorder restarts; no Study III data exists)
- **Longer window, wallet data added.** The recording runs **7 days** instead of 24 h. The recorder also writes each token's buyer-wallet summary (`w`: unique buyers and sellers, SOL bought and sold, top-3 buyer share, early snipers, creator selling, bot buyers, smart-wallet buyers) and each wallet's first buy in a token's first hour (`buyers-*.ndjson`, only once the curve passes 10%). Source: pump.fun TradeEvents from the public Solana websocket (free); checked on a 1-hour dry run on 18 Dec (no missing trades for 18 active tokens).
- **Window:** tokens created in the 7 days from the first whole UTC hour after the restart, each followed for 24 h; analysed once, 8 days after the window opens.
- **Frozen rules tested on all 7 days** (primary): pf-hype-1 tiers (commit 16cfe13), plus two candidate rules frozen now, each with the signal at the first snapshot where it holds:
  - **C1 (strict search):** price up at least 4.24x over 3 min, at least 70.6 SOL in the curve, at least 2 social links, creator has launched no more than 5 tokens, creator's launch buy no more than 9.88 SOL (`mr3 >= 4.24 and rs >= 70.6 and soc >= 2 and creatorCoins <= 5 and devBuy <= 9.88`).
  - **C2 (operator's rule):** at the 5-minute mark, curve at least 60% full, at least 60 SOL in the curve, at least 2 social links, not mayhem.
- **Metrics:** reached 2x and +50% within 24 h from entry (signal + 60 s), with Wilson intervals; compared with the base rate and with pf-hype-0 at the same signal count. Success rule for pf-hype-1 is unchanged; with 7 days it is expected to have about 7 times the signals.
- **Wallet rules (secondary, learn then test):** wallet features and a smart-wallet list (wallets that bought early in tokens that doubled) are learned from **window days 1-4 only**, frozen with a commit, then measured once on **days 5-7**. The smart-wallet list is never built from days it is tested on.
- **Telegram:** the 19 approved channels are pulled read-only after the window; calls are linked by mint or curve with the entry at the call that completes a condition. Deleted posts cannot be seen (stated caveat).
- **Storage:** day files older than 1 day are deleted on the server only after being downloaded in full (`RESEARCH_SERVED_KEEP_DAYS=1`); data are pulled daily.

## Study III incident 1 (2026-12-18, logged at deploy)
- **Planned restart for the dashboard deploy** (deployment d00f955c): the server stopped at about 08:12 UTC and resumed at 08:13:24 UTC (15,749 tokens resumed). Rows, pf-hype-1 and C1/C2 are unchanged by this deploy (it adds the dashboard, a live Telegram reader of public channel pages, and the Pump.fun tab feed).
- **Effect:** snapshots missed for about 1-2 minutes, handled by the existing incident rule. Tokens created before 08:13:24 UTC have trade data only from then on and carry `wi = 1`; for the wallet analysis, tokens created 07:13-08:13 UTC are excluded (their first-hour wallet data are incomplete).
- **Telegram, new:** calls are now also recorded live (`telegram-*.ndjson`, including deleted-post checks), in addition to the read-only pull after the window. The post-hoc pull stays the primary source for the analysis so the method matches Study I.

## Study III incident 2 (2026-12-18, logged at deploy)
- **Planned restart for a dashboard fix** (deployment 8b0035a3: coins called on Telegram kept on the Pump.fun tab). Server stopped at about 08:47 UTC and resumed at 08:48:05 UTC (16,320 tokens resumed). Rows and scoring unchanged.
- **Effect:** same handling as incident 1. Tokens created 07:48-08:48 UTC are excluded from the wallet analysis. The live Telegram call log restarts with empty memory, so calls made before 08:48 UTC are not re-linked to coins on the dashboard (they remain in telegram-2026-12-18.ndjson).

## Study III incident 3 (2026-12-18, logged at deploy)
- **Planned restart for Telegram dashboard fixes** (deployment 82a57aff: called coins always listed, repeat posts kept, calls reloaded on start-up). Server stopped at about 09:15 UTC and resumed at 09:16:21 UTC (16,365 tokens resumed; 128 Telegram calls restored). Rows and scoring unchanged.
- **Effect:** same handling as incident 1; tokens created 08:16-09:16 UTC are excluded from the wallet analysis. Live call logging now also writes `repost` rows.

## Study III incident 4 (2026-12-18, logged at deploy)
- **Planned restart for wording fixes** (deployment 7a50549e, branch `live-honesty` at 6995413, built on 85681dd: safety grades shown as "No red flags" / "Red flags", no "never seen" claim, channel-trust wording). Deployed at 23:28 UTC; the new process resumed at 23:29:26 UTC (16,410 coins resumed; 2,213 Telegram calls restored; new-coin and trade feeds reconnected within a second). Display text only: recorder, rows and scoring unchanged.
- **Effect:** same handling as incident 1; tokens created 22:29-23:29 UTC are excluded from the wallet analysis.

## Study III incident 5 (2026-12-24, storage management, no recording interruption)
- **Cause:** the daily download stopped after 22 Dec 00:20 UTC, so the server's clean-up (`RESEARCH_SERVED_KEEP_DAYS=1`, which deletes a day file only after it has been downloaded in full) removed nothing after 23 Dec 00:29 UTC. Server storage reached 336 MB of the 500 MB volume on 24 Dec at 04:37 UTC and was growing about 150 MB a day, which would have filled it before the follow-up ended (26 Dec 06:00 UTC).
- **Read-only pull, 24 Dec 04:36-04:38 UTC:** all 16 server files copied with HTTP Range requests (not recorded as downloads, so nothing changed on the server). Each file was fetched a second time and its SHA-256 compared with the local copy: all 11 data files matched. A second copy of `data/research-server/` was made (53 files, all SHA-256 matches). Checksums: `data/research-server/checksums-2026-12-24.json`.
- **Removal 1, approved by the user:** the three 22 Dec day files were downloaded in full at 05:44 UTC (SHA-256 matched the verified copies), and the server's hourly clean-up deleted them at **06:29:24 UTC on 24 Dec** (server log): `buyers-2026-12-22.ndjson` (31,803,787 bytes), `pumpfun-2026-12-22.ndjson` (103,487,870 bytes), `telegram-2026-12-22.ndjson` (3,151,707 bytes). Storage fell from about 345 MB to 207.1 MB.
- **Removal 2, pre-approved by the user (25 Dec):** read-only pull of all 16 server files at 00:01-00:02 UTC (HTTP Range; server held 304.1 MB). The three 23 Dec files' SHA-256 matched in every copy (server, local, the 24 Dec backup, a new second backup `backups-study3-2026-12-25` with all 16 files matching the server, and the checksums recorded on 24 Dec): `pumpfun-2026-12-23.ndjson` (109,507,964 bytes, 648fe96f…), `buyers-2026-12-23.ndjson` (33,104,483 bytes, 3b882d57…), `telegram-2026-12-23.ndjson` (2,745,198 bytes, cffd59b0…). Those three files only were then downloaded in full at 00:03:20-00:03:28 UTC (SHA-256 matched again), and the server's hourly clean-up deleted them at **00:29:24 UTC on 25 Dec** (server log, 00:29:24.640-.656). Storage fell to 160.7 MB.
- **Effect:** none on the recording. No restart, no setting or code change; the recorder kept writing throughout. The deleted files exist only as the verified local copy and its backups. No 24 or 25 Dec file, and nothing the follow-up period needs, was touched.
