# Commit ID map

This repository's history was rewritten before publishing so that it carries no personal email address and
no Telegram channel names (channels are TG1-TG19). Commit dates, messages and file contents are otherwise unchanged,
but every commit ID changed. The thesis and reports quote the original short IDs; find the new ID here.

| Original | New | Date (UTC) | Message |
|---|---|---|---|
| `2b36b1e` | `058437f` | 2026-11-17 03:17 | Baseline before Phase 1 (research recorder) |
| `bea2362` | `88312bd` | 2026-11-17 03:44 | Phase 1: research recorder, frozen study protocol, score explanations, tests |
| `0dcf141` | `20ac1cd` | 2026-11-17 04:03 | Research: fetch coin metadata via a working IPFS gateway |
| `65e3c12` | `4962326` | 2026-12-08 21:51 | Phase 1b: swappable X provider (TwitterAPIs), Railway deploy, research export, protocol amendment 2 |
| `b82712b` | `b35828f` | 2026-12-08 22:15 | X_DEFAULT_INTERVAL_SEC: fresh servers can start with dashboard X scans off |
| `ca38261` | `d7f6297` | 2026-12-08 22:20 | Railway: simpler Dockerfile/.dockerignore |
| `e7eeff1` | `6e26333` | 2026-12-08 22:30 | Apify: Kaito actor support (one combined Latest query, maxItems = run total) + apify:check |
| `308e57f` | `c870f52` | 2026-12-08 23:00 | Phase 2 step 0: Telegram login (two-step, session to .env only) + feasibility spike |
| `cc1325b` | `9d010e1` | 2026-12-08 23:34 | Recorder: rebuild launch market cap from the bonding curve; tag custom curves |
| `343e26e` | `fc78d6a` | 2026-12-08 23:40 | Protocol amendment 3: launch market cap from the on-chain curve (most coins use custom curves) |
| `5c0d22d` | `81c6ba5` | 2026-12-09 04:40 | Phase 2: Telegram reader (read-only), channel discovery, call extraction, price stitching and grading; Study I |
| `46a6903` | `0094c83` | 2026-12-09 07:40 | Study II: fixed random sample (300) for high-volume feeds (>=50 calls/day) |
| `a9d2ad8` | `acb38f5` | 2026-12-09 07:42 | Study II: resolve channels via contacts.Search (avoid ResolveUsername flood limit) |
| `390fe6b` | `4887414` | 2026-12-09 11:20 | Study II: treat JSON-RPC errors in classify as failures (retry), not 'no account'; grade channels round-robin |
| `8fbc347` | `bbc4395` | 2026-12-09 19:46 | Study II: require addresses to decode to 32-byte public keys |
| `a257139` | `5d4d262` | 2026-12-09 19:51 | research:pull: also compare modification time so heartbeat/status refresh |
| `38ae576` | `5df53f5` | 2026-12-09 21:05 | Amendment 4: activity measured in first hour only, newest coins first, capped counts flagged, back-off on RPC  |
| `f56e806` | `936605a` | 2026-12-09 21:07 | Protocol: Amendment 4 (activity lookups first hour only) |
| `6f78bca` | `6321a5a` | 2026-12-09 21:46 | Recorder: DexScreener (graduated coins, SOL price) in its own loop so it cannot stall curve snapshots; log sna |
| `62fb23a` | `019bb4d` | 2026-12-09 22:41 | Amendment 4 revision: activity lookups back to queue order (newest-first starved older coins); no pause after  |
| `2e9b867` | `574368a` | 2026-12-10 02:41 | Recorder: 6 s timeout for activity lookups so endpoint slow spells do not stall the queue |
| `67d6cac` | `90f55fb` | 2026-12-10 08:37 | Docker: run node directly so SIGTERM reaches the app (clean shutdown saves state; no false crash report) |
| `2e65690` | `3af1ccd` | 2026-12-12 00:16 | research: hard 60 s deadline per queued job |
| `0431031` | `dc0870d` | 2026-12-15 00:52 | study I: analysis script and Amendment 5 (analysis rules fixed before held-out analysis) |
| `b58211c` | `ff71c3c` | 2026-12-15 04:50 | study I: activity-outage sensitivity split (Day 7 rate limiting), before held-out analysis |
| `a1a607b` | `cc88b94` | 2026-12-15 22:13 | research: size-checked prune of copied files at startup; Amendment 6 (storage outage, replacement Day 8) |
| `39fb2b5` | `1f1b43a` | 2026-12-15 22:16 | research: server health watch; outage window 12:55-22:16 UTC |
| `e41cf16` | `f2feb3c` | 2026-12-16 00:00 | study1: true outage start 16:03 UTC; skip truncated lines from the full-disk write |
| `a54114b` | `2606d3b` | 2026-12-16 21:25 | study1: Day 8 snapshot slowdown (06:36-06:58 UTC) is a documented tracking incident under Amendment 5 |
| `3e27a3a` | `3e75514` | 2026-12-18 00:20 | study1: held-out (days 5-8) results, run once 2026-12-18 00:19 UTC |
| `7f45f12` | `7460afd` | 2026-12-18 00:43 | study1: exploratory threshold runs (80-95) written to separate -explore files |
| `d9954c5` | `a587c81` | 2026-12-18 00:45 | study1: exploratory traits of coins that doubled (discovery days 1-4, replication days 5-8) |
| `bec7e17` | `650780f` | 2026-12-18 00:48 | study1: exploratory dip-before-doubling for signalled coins |
| `a4a13a1` | `cd2dd30` | 2026-12-18 01:45 | study1: move shared loading/entry/outcome code to scripts/lib/study1Core.ts (outputs verified identical) |
| `16cfe13` | `4557f10` | 2026-12-18 02:04 | pf-hype-1: tiered rules learned on tuning days 1-4 (LODO CV), frozen; recorder writes hype1 alongside v0; back |
| `e520814` | `e7f0d06` | 2026-12-18 02:04 | pf-hype-1: backtest on days 5-8 (previously viewed; run once against frozen 16cfe13) |
| `86bb73b` | `c41bd7e` | 2026-12-18 02:06 | Study III pre-registration (forward test of frozen pf-hype-1); backtest --window/--live |
| `a013a04` | `5f88ba2` | 2026-12-18 02:40 | Analyst workbook: per-coin export and xlsx builder (Summary formulas, rule tester, column guide) |
| `24c5803` | `60d58fc` | 2026-12-18 03:31 | Link Telegram/X to pump.fun coins; buyer-wallet recorder from on-chain trade events; served-file retention |
| `7c3cae0` | `d1df582` | 2026-12-18 04:29 | Recorder writes each wallet's first buy only (buyers-*.ndjson, ~6x smaller); Study III amendment 1 (7 days, wa |
| `092ef5c` | `2de9579` | 2026-12-18 05:07 | Backtest of Study III frozen rules on the Study I recording |
| `9431ce2` | `d8b8455` | 2026-12-18 05:18 | Phase 5: Telegram trust engine (tg-trust-2): channel trust from persistent behaviour, call risk, Telegram hype |
| `478ad3c` | `fd70d2b` | 2026-12-18 05:57 | Phase 6 backend: live pump.fun signals and wallet info in the feed, /api/signals, Telegram listener (read-only |
| `bc3d284` | `2498985` | 2026-12-18 06:20 | Phase 6 dashboard: signal chip and 'why it scored' panel, wallet facts, Telegram calls with trust and call ris |
| `3a45a16` | `39312a1` | 2026-12-18 08:06 | Telegram listener reads public t.me channel pages: no login, phone number or session; deleted posts via embed  |
| `63bf5c5` | `0baf94c` | 2026-12-18 08:14 | Study III incident 1: dashboard deploy restart |
| `8093beb` | `b631e64` | 2026-12-18 08:45 | Pump.fun tab keeps coins called on Telegram (48 h, while the recorder follows them); drop invisible direction  |
| `8df1752` | `4615dd8` | 2026-12-18 08:48 | Study III incident 2: dashboard fix restart |
| `8f0af8c` | `0958d6f` | 2026-12-18 08:49 | Telegram listener reloads the last 48 h of calls on start-up; call log keeps risk reasons |
| `4b03152` | `369af88` | 2026-12-18 08:53 | Telegram: keep a channel's repeat posts of a coin (shown as 'posted N times' with links; not scored), restored |
| `5e0e163` | `9c0778a` | 2026-12-18 09:12 | Called on Telegram: every called pump.fun coin reaches the tab (DexScreener details for coins the recorder no  |
| `85681dd` | `eb93b9d` | 2026-12-18 09:16 | Study III incident 3: Telegram fix restart |
| `89aa6f1` | `2eb004a` | 2026-12-18 10:13 | Phase 6b: professional Pump.fun board |
| `da1a24e` | `dcae931` | 2026-12-18 23:20 | Honesty fixes: no 'safer' grades, no 'never seen' claim |
| `6995413` | `0ac048f` | 2026-12-18 23:24 | Signals strip: about 34 strong signals a day at 95 (per the report) |
| `6c45243` | `0cae6ab` | 2026-12-18 23:30 | Study III incident 4: wording-fix restart |
| `3d6ea39` | `c9b41c6` | 2026-12-19 03:05 | Telegram channels shown as TG1-TG19; names hidden by default (SHOW_CHANNEL_NAMES) |
| `095d1b0` | `b236fac` | 2026-12-19 03:07 | Phase A: dashboard map (stack, components, data flow, cap, recorder coupling, available fields) |
| `bf145c1` | `efbe904` | 2026-12-19 03:13 | Plan (no code): split dashboard and recorder into separate services after Study III |
| `9273f9d` | `a5d5b42` | 2026-12-19 03:20 | Merge live fixes (honesty wording, 34/day, TG1-TG19 labels, SHOW_CHANNEL_NAMES) and Phase A docs into main |
| `65154ec` | `9f46ef9` | 2026-12-19 03:21 | Keep Telegram research rows frozen for Study III: mcUsd in memory only; guard test |
| `f324671` | `3fcaae4` | 2026-12-19 03:23 | Split plan rewritten host-neutral: Vercel-ready frontend, always-on recorder service, data move checks, 8 Jan  |
| `c62594e` | `7951ac1` | 2026-12-19 03:25 | Phase 1.1: graduated coins say 'Trading on PumpSwap' (subtitle from the status field) |
| `73ea486` | `7eea415` | 2026-12-19 03:28 | Phase 1.2: hide impossible market caps (mayhem curve % fallback); 'price data inconsistent' |
| `e63446c` | `ea20cf1` | 2026-12-19 03:32 | Phase 1.3: current vs lapsed signal, drawdown from observed peak, Collapsed state |
| `4a557dc` | `a2f5d4d` | 2026-12-19 03:34 | Phase 1.4: untested warnings beside the tested score (serial creator, relaunch spam, impersonation, sellers, b |
| `33568aa` | `7bd24a1` | 2026-12-19 03:35 | Phase 1.5: no 'more buying than selling' label on lifetime totals |
| `d81ac91` | `e2878ed` | 2026-12-19 03:36 | Phase 1.6: one safety label mapping everywhere; chips read 'Safety 79 · No red flags' |
| `675881f` | `200d3c8` | 2026-12-19 03:37 | Phase 1.7: 'rugged about 4x as often in tests' shown only on Pump.fun (the only tab it was tested on) |
| `6e5156e` | `1c8468a` | 2026-12-19 03:39 | Phase 1.8: one search matcher on every tab (case, $/@ prefixes, lookalike and invisible characters, partial CA |
| `589e388` | `70c1806` | 2026-12-19 03:42 | Phase 1.9: stable, stated cap ('From the newest 150 of N coins tracked in the last 24 h') |
| `eca784f` | `b363c91` | 2026-12-19 03:45 | Phase 1.10: strongest-signals message per tier; strip restored above the board |
| `f35f98b` | `7763526` | 2026-12-19 03:48 | Phase 1.11: 'data as of' on every card, stale marks, check and scan time-outs ('Check failed — retry') |
| `d813f4c` | `a7a33ac` | 2026-12-19 03:53 | Phase 1.3 fix: no false drawdown on young mayhem coins |
| `d7a0281` | `e54c158` | 2026-12-19 03:55 | MISSING_DATA.md: fields not available from current sources, with source, cost and timing |
| `e689415` | `03712e8` | 2026-12-19 04:58 | Board trade buffer off until after Study III (pre-deploy memory condition) |
| `d965923` | `cfccc7e` | 2026-12-19 05:03 | Phase 1.6 fix: red grade from unverified checks no longer reads '0 checks failed' (found in browser check) |
| `46d85ae` | `2b3c227` | 2026-12-19 06:39 | Phase 1.6 fix: last 'High risk' wording (alert messages, alerts settings, token-sales count), found in the pai |
| `57d51a2` | `ff44a0c` | 2026-12-19 11:34 | Redesign checkpoint 1: audit and proposal (no code changes) |
| `cb4dcb9` | `237561a` | 2026-12-19 12:13 | Redesign checkpoint 2: tokens, light/dark themes, shared primitives, effects removed, SHOW_BETA_TABS |
| `02d679e` | `42f1032` | 2026-12-19 23:14 | Redesign checkpoint 3a: Sonar screen (radar, tape, header, contact panel, signal feed) |
| `6560257` | `dc83867` | 2026-12-19 23:14 | Sonar: keep the approved neutral blip colour (#3E6A55 passes 3:1 on the radar) |
| `1713bd1` | `5efcf9c` | 2026-12-20 02:40 | Redesign Part A: live coin tiles and coin pop-up replace the Sonar screen |
| `91205b1` | `6dc6da8` | 2026-12-20 04:29 | Coin tiles: candlesticks, chart fixes, traps hidden by default, one-row header |
| `7b70a3f` | `a75d103` | 2026-12-20 09:06 | Charts: every board coin recorded, fixed-width candles, pan/zoom pop-up, Active only |
| `da5dff5` | `d098c39` | 2026-12-20 10:46 | Charts: robust scaling, clipped spikes, smooth rescale, log scale; trade-window label |
| `bca58df` | `9920eff` | 2026-12-20 11:27 | Charts: tile wicks + tooltips; pop-up on TradingView Lightweight Charts |
| `26be55e` | `5ed5b24` | 2026-12-20 12:02 | B1/B1a: price history for charts (in memory, read-only), history on join |
| `919f97c` | `cab74cb` | 2026-12-20 22:53 | History: recorder-safe hooks, run-time off switch, sliced /api/recent, board-priced coins |
| `eeb9e08` | `6af9b52` | 2026-12-20 22:59 | Checkpoint 3a: visual polish proposal (type pairings, scale, colour/elevation with contrast, details, candle-H |
| `cec57e2` | `b6fcd1c` | 2026-12-20 23:08 | Plan B1b (board prebuild + gzip, post-26 Dec); terminal look prep: references, font checks, flat lime candle-H |
| `d46b3cf` | `0a56449` | 2026-12-20 23:15 | Merge branch 'redesign' into terminal-theme |
| `06fa798` | `649bdd1` | 2026-12-21 00:17 | Terminal theme: flat pro trader terminal (board columns, right rail, status bar, coin page pop-up) |
| `127a38c` | `6b5b7ba` | 2026-12-21 01:36 | Terminal theme fixes: SIG line, Top 3 buyers, chart fit, first paint, status bar, stale SOL |
| `1e15ff7` | `ba7bb85` | 2026-12-21 02:57 | Plan B7 (SOL price age, post-26 Dec deploy); page uses the exact 5-min rule once sent; Top 3 note says unteste |
| `5d1b753` | `9d4028b` | 2026-12-22 04:54 | Terminal round 2 (part 1): scan control, per-column filters, card actions, alerts, settings |
| `dca84f1` | `82cc1c6` | 2026-12-22 05:39 | Terminal round 2 (part 2): pop-up chart tools, wording pass, a11y fixes |
| `09270de` | `d3c2cf3` | 2026-12-22 07:00 | Terminal round 3: last frontend changes before 26 Dec |
| `e26f5e6` | `adbe6f4` | 2026-12-22 09:52 | Terminal round 4: "On the curve", auto-size card candles, full coin pop-up rail |
| `e68b1e6` | `5d37e1c` | 2026-12-24 09:32 | Study III incident 5: storage management, no recording interruption |
| `d11669e` | `019f9bb` | 2026-12-24 10:08 | Exploratory rule grid: code, design-day results, locked winner old-TP100-SL50 |
| `5aa174c` | `7aab3bc` | 2026-12-24 10:11 | Exploratory rule grid: unseen days 5-8 results, summary, README |
| `fede3ec` | `071fd1d` | 2026-12-24 11:29 | Exploratory flag filter: lock 'skip serial creator (10+ coins)' on days 1-4 |
| `ae35b1b` | `4fab7a6` | 2026-12-24 11:29 | Exploratory flag filter: unseen days 5-8 result and README section |
| `22049df` | `813025e` | 2026-12-24 15:15 | Exploratory per-trade feasibility: 5 Study I coins on free public RPC |
| `94cc1d0` | `f4740e7` | 2026-12-24 23:15 | Exploratory: Helius on-chain trade check, doubled-result sensitivity check, per-trade plan |
| `78be5f5` | `be48edf` | 2026-12-24 23:39 | Exploratory per-trade test: rules and code, committed before any run |
| `31c8c82` | `c4984fc` | 2026-12-24 23:40 | Exploratory per-trade test: evaluation script (winner rule, side-by-side tables, crash speed), before any run |
| `5cf345b` | `16b4aec` | 2026-12-25 00:11 | Per-trade test: fix pool lookup for busy curves (found in pilot data check, before any results were read) |
| `6877a00` | `58808f2` | 2026-12-25 00:24 | Per-trade test: pilot credits and full-run estimate (337,000 with 5% margin; 709,973 left); retry a failing co |
| `f2bef90` | `5b1dd15` | 2026-12-25 00:30 | Study III incident 5: removal 2 (23 Dec files), storage management, no recording interruption |
| `dd41990` | `5e52f9c` | 2026-12-25 01:02 | Per-trade test: winner locked on days 1-4 (old-TP100-SL60), before any days 5-8 coin is fetched |
| `a0b4ff5` | `e8679db` | 2026-12-25 01:40 | Per-trade test: days 5-8 with the locked winner, final report |
| `99d90ed` | `1fa1ccd` | 2026-12-25 01:53 | Crash-wallet analysis: rules committed before any fetch |
| `2e5e3c6` | `e5805dd` | 2026-12-25 02:19 | Crash-wallet analysis: warning locked on days 1-4 (creator >= 15%), before the days 5-8 test |
| `ebc5edf` | `38ec6e5` | 2026-12-25 02:21 | Crash-wallet analysis: days 5-8 test and report |
| `dddab00` | `6a3b6ff` | 2026-12-25 02:40 | Crash-wallet plan for 25-26 Dec, committed before any Study III result is seen |
| `c87eff8` | `3030ccf` | 2026-12-25 02:46 | Crash wallets: days 5-8 sellers, fixed repeat-wallet list, shared-wallet check, storage check |
| `8adec1c` | `06b6a82` | 2026-12-25 23:37 | Study III analysis runner, restart incidents, and exploratory checks A/B code, before any Study III result is  |
| `044eb65` | `9811883` | 2026-12-25 23:42 | Study III analysis details fixed before any Study III data is examined: window, incidents, final data check, w |
| `90ec81e` | `828d3a7` | 2026-12-26 06:10 | Study III pre-registered result: pf-hype-1 95 (live) better than chance, not shown better than pf-hype-0 |
| `cceff54` | `4592eea` | 2026-12-26 06:11 | Study III wallet rules learned on days 1-4 and frozen before the days 5-7 test |
| `721f9a4` | `8b1d09d` | 2026-12-26 06:11 | Study III wallet rules measured once on days 5-7 (secondary) |
| `d977bfa` | `8ed68eb` | 2026-12-26 06:18 | Study III Telegram calls linked to coins (secondary, descriptive) |
| `217e5dc` | `a631e51` | 2026-12-26 06:48 | Exploratory check A: old-TP100-SL60 on Study III per-trade data (run once) |
| `1183998` | `87e600b` | 2026-12-26 06:54 | Exploratory check B: repeat crash wallets on Study III tier-95 coins (run once) |
| `c9d33b1` | `cb09651` | 2026-12-26 08:09 | Version 2 research definitions, fixed before any version 2 result is computed |
| `f382156` | `9f1127b` | 2026-12-26 08:12 | Version 2 Part 1: are the filters too late? (exploratory, snapshot data) |
| `d05983c` | `2719dbb` | 2026-12-26 08:30 | Version 2 Part 3: winners vs lookalikes (exploratory) |
| `fd4be07` | `bf38059` | 2026-12-26 08:33 | Version 2 Part 4: rules selected on days 1-4, committed before the days 5-7 check |
| `da6decd` | `06ad1a5` | 2026-12-26 08:34 | Version 2 Part 4: the 3 selected rules on every days 5-7 coin - none passes the decision rule |
| `cb848f0` | `637d4ea` | 2026-12-26 08:49 | Version 2 definitions: Part 2a (best case for an earlier signal) and the Part 2 credit ceiling |
| `33ebd4c` | `a654fbd` | 2026-12-26 09:04 | Version 2: recorder artefacts found; post-hoc sensitivity check defined before it is run |
| `23aedfc` | `166e05d` | 2026-12-26 09:07 | Version 2: Parts 2 and 2a results; clean sensitivity Parts 1 and 3; clean Part 4 selection (before its check) |
| `77526d6` | `8e34fb0` | 2026-12-26 09:09 | Version 2 report: no rule passes; the trading signal should stop (protocol Section 4.6) |
| `b0e6e08` | `8bf8474` | 2026-12-26 09:09 | Helius credit ledger after version 2 Part 2: 795,827 of 900,000 |
| `9386a7f` | `3793854` | 2026-12-26 10:13 | Audit of the research work; plan for the final rule search, fixed before the file or any rule exists |
| `65e500b` | `418479b` | 2026-12-26 10:18 | Final rule search: days 1-4 data file built as fixed in PLAN.md (no days 5-7 or locked data read) |
| `b0a038d` | `7222c20` | 2026-12-26 10:39 | Final rule search: the one locked rule, committed before any days 5-7 row is built |
| `3c24981` | `2204363` | 2026-12-26 10:45 | Final rule search: steps 2-3 passed; days 5-7 build mode and comparison code committed before any days 5-7 row |
| `bc1a98c` | `d323c72` | 2026-12-26 10:48 | Final rule search: days 5-7 result FAIL; trading-signal work ends (PLAN.md section B) |
| `1076773` | `ca82898` | 2026-12-26 10:48 | Final rule search: fix a count in the result notes (38 coins above the pf-hype-0 threshold, not 23) |
