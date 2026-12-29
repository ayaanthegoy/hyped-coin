# Commit ID map

This repository's history was rewritten before publishing so that it carries no personal email address and
no Telegram channel names or channel IDs (channels are TG1-TG19). Commit dates and the code are otherwise unchanged,
but every commit ID changed. The thesis and reports quote the original short IDs; find the new ID here.

| Original | New | Date (UTC) | Message |
|---|---|---|---|
| `2b36b1e` | `48c4459` | 2026-11-17 03:17 | Baseline before Phase 1 (research recorder) |
| `bea2362` | `999db59` | 2026-11-17 03:44 | Phase 1: research recorder, frozen study protocol, score explanations, tests |
| `0dcf141` | `6a7611e` | 2026-11-17 04:03 | Research: fetch coin metadata via a working IPFS gateway |
| `65e3c12` | `6013dc5` | 2026-12-08 21:51 | Phase 1b: swappable X provider (TwitterAPIs), Railway deploy, research export, protocol amendment 2 |
| `b82712b` | `253fcf8` | 2026-12-08 22:15 | X_DEFAULT_INTERVAL_SEC: fresh servers can start with dashboard X scans off |
| `ca38261` | `85b0171` | 2026-12-08 22:20 | Railway: simpler Dockerfile/.dockerignore |
| `e7eeff1` | `84d142b` | 2026-12-08 22:30 | Apify: Kaito actor support (one combined Latest query, maxItems = run total) + apify:check |
| `308e57f` | `bcd70b0` | 2026-12-08 23:00 | Phase 2 step 0: Telegram login (two-step, session to .env only) + feasibility spike |
| `cc1325b` | `23126fc` | 2026-12-08 23:34 | Recorder: rebuild launch market cap from the bonding curve; tag custom curves |
| `343e26e` | `0243905` | 2026-12-08 23:40 | Protocol amendment 3: launch market cap from the on-chain curve (most coins use custom curves) |
| `5c0d22d` | `71d7db6` | 2026-12-09 04:40 | Phase 2: Telegram reader (read-only), channel discovery, call extraction, price stitching and grading; Study I |
| `46a6903` | `cef8a42` | 2026-12-09 07:40 | Study II: fixed random sample (300) for high-volume feeds (>=50 calls/day) |
| `a9d2ad8` | `5c23026` | 2026-12-09 07:42 | Study II: resolve channels via contacts.Search (avoid ResolveUsername flood limit) |
| `390fe6b` | `b7766f8` | 2026-12-09 11:20 | Study II: treat JSON-RPC errors in classify as failures (retry), not 'no account'; grade channels round-robin |
| `8fbc347` | `dd3e9e7` | 2026-12-09 19:46 | Study II: require addresses to decode to 32-byte public keys |
| `a257139` | `e6f198c` | 2026-12-09 19:51 | research:pull: also compare modification time so heartbeat/status refresh |
| `38ae576` | `71016fb` | 2026-12-09 21:05 | Amendment 4: activity measured in first hour only, newest coins first, capped counts flagged, back-off on RPC  |
| `f56e806` | `0cbf79e` | 2026-12-09 21:07 | Protocol: Amendment 4 (activity lookups first hour only) |
| `6f78bca` | `0601309` | 2026-12-09 21:46 | Recorder: DexScreener (graduated coins, SOL price) in its own loop so it cannot stall curve snapshots; log sna |
| `62fb23a` | `43a391d` | 2026-12-09 22:41 | Amendment 4 revision: activity lookups back to queue order (newest-first starved older coins); no pause after  |
| `2e9b867` | `aae237a` | 2026-12-10 02:41 | Recorder: 6 s timeout for activity lookups so endpoint slow spells do not stall the queue |
| `67d6cac` | `bf3c847` | 2026-12-10 08:37 | Docker: run node directly so SIGTERM reaches the app (clean shutdown saves state; no false crash report) |
| `2e65690` | `e186718` | 2026-12-12 00:16 | research: hard 60 s deadline per queued job |
| `0431031` | `c29065e` | 2026-12-15 00:52 | study I: analysis script and Amendment 5 (analysis rules fixed before held-out analysis) |
| `b58211c` | `54d79b6` | 2026-12-15 04:50 | study I: activity-outage sensitivity split (Day 7 rate limiting), before held-out analysis |
| `a1a607b` | `d07bd15` | 2026-12-15 22:13 | research: size-checked prune of copied files at startup; Amendment 6 (storage outage, replacement Day 8) |
| `39fb2b5` | `f0a713f` | 2026-12-15 22:16 | research: server health watch; outage window 12:55-22:16 UTC |
| `e41cf16` | `36a7792` | 2026-12-16 00:00 | study1: true outage start 16:03 UTC; skip truncated lines from the full-disk write |
| `a54114b` | `f7b087f` | 2026-12-16 21:25 | study1: Day 8 snapshot slowdown (06:36-06:58 UTC) is a documented tracking incident under Amendment 5 |
| `3e27a3a` | `d8eedd6` | 2026-12-18 00:20 | study1: held-out (days 5-8) results, run once 2026-12-18 00:19 UTC |
| `7f45f12` | `32ebf60` | 2026-12-18 00:43 | study1: exploratory threshold runs (80-95) written to separate -explore files |
| `d9954c5` | `9c4e39a` | 2026-12-18 00:45 | study1: exploratory traits of coins that doubled (discovery days 1-4, replication days 5-8) |
| `bec7e17` | `64fc883` | 2026-12-18 00:48 | study1: exploratory dip-before-doubling for signalled coins |
| `a4a13a1` | `cb6a55f` | 2026-12-18 01:45 | study1: move shared loading/entry/outcome code to scripts/lib/study1Core.ts (outputs verified identical) |
| `16cfe13` | `35388d0` | 2026-12-18 02:04 | pf-hype-1: tiered rules learned on tuning days 1-4 (LODO CV), frozen; recorder writes hype1 alongside v0; back |
| `e520814` | `d90c3a2` | 2026-12-18 02:04 | pf-hype-1: backtest on days 5-8 (previously viewed; run once against frozen 16cfe13) |
| `86bb73b` | `cc36993` | 2026-12-18 02:06 | Study III pre-registration (forward test of frozen pf-hype-1); backtest --window/--live |
| `a013a04` | `0fb0448` | 2026-12-18 02:40 | Analyst workbook: per-coin export and xlsx builder (Summary formulas, rule tester, column guide) |
| `24c5803` | `9e77b6d` | 2026-12-18 03:31 | Link Telegram/X to pump.fun coins; buyer-wallet recorder from on-chain trade events; served-file retention |
| `7c3cae0` | `0fd12e0` | 2026-12-18 04:29 | Recorder writes each wallet's first buy only (buyers-*.ndjson, ~6x smaller); Study III amendment 1 (7 days, wa |
| `092ef5c` | `4ba0a2b` | 2026-12-18 05:07 | Backtest of Study III frozen rules on the Study I recording |
| `9431ce2` | `376eb2a` | 2026-12-18 05:18 | Phase 5: Telegram trust engine (tg-trust-2): channel trust from persistent behaviour, call risk, Telegram hype |
| `478ad3c` | `2597a90` | 2026-12-18 05:57 | Phase 6 backend: live pump.fun signals and wallet info in the feed, /api/signals, Telegram listener (read-only |
| `bc3d284` | `878d04e` | 2026-12-18 06:20 | Phase 6 dashboard: signal chip and 'why it scored' panel, wallet facts, Telegram calls with trust and call ris |
| `3a45a16` | `c0687e7` | 2026-12-18 08:06 | Telegram listener reads public t.me channel pages: no login, phone number or session; deleted posts via embed  |
| `63bf5c5` | `f176b54` | 2026-12-18 08:14 | Study III incident 1: dashboard deploy restart |
| `8093beb` | `4993741` | 2026-12-18 08:45 | Pump.fun tab keeps coins called on Telegram (48 h, while the recorder follows them); drop invisible direction  |
| `8df1752` | `05f71c7` | 2026-12-18 08:48 | Study III incident 2: dashboard fix restart |
| `8f0af8c` | `b69bd00` | 2026-12-18 08:49 | Telegram listener reloads the last 48 h of calls on start-up; call log keeps risk reasons |
| `4b03152` | `5ced28e` | 2026-12-18 08:53 | Telegram: keep a channel's repeat posts of a coin (shown as 'posted N times' with links; not scored), restored |
| `5e0e163` | `bbb7ac7` | 2026-12-18 09:12 | Called on Telegram: every called pump.fun coin reaches the tab (DexScreener details for coins the recorder no  |
| `85681dd` | `33d5727` | 2026-12-18 09:16 | Study III incident 3: Telegram fix restart |
| `89aa6f1` | `324c327` | 2026-12-18 10:13 | Phase 6b: professional Pump.fun board |
| `da1a24e` | `c9c7cf9` | 2026-12-18 23:20 | Honesty fixes: no 'safer' grades, no 'never seen' claim |
| `6995413` | `e8927dc` | 2026-12-18 23:24 | Signals strip: about 34 strong signals a day at 95 (per the report) |
| `6c45243` | `1661b24` | 2026-12-18 23:30 | Study III incident 4: wording-fix restart |
| `3d6ea39` | `4c37ab1` | 2026-12-19 03:05 | Telegram channels shown as TG1-TG19; names hidden by default (SHOW_CHANNEL_NAMES) |
| `095d1b0` | `08a4381` | 2026-12-19 03:07 | Phase A: dashboard map (stack, components, data flow, cap, recorder coupling, available fields) |
| `bf145c1` | `91e0eb2` | 2026-12-19 03:13 | Plan (no code): split dashboard and recorder into separate services after Study III |
| `9273f9d` | `74b6767` | 2026-12-19 03:20 | Merge live fixes (honesty wording, 34/day, TG1-TG19 labels, SHOW_CHANNEL_NAMES) and Phase A docs into main |
| `65154ec` | `3132a48` | 2026-12-19 03:21 | Keep Telegram research rows frozen for Study III: mcUsd in memory only; guard test |
| `f324671` | `601efff` | 2026-12-19 03:23 | Split plan rewritten host-neutral: Vercel-ready frontend, always-on recorder service, data move checks, 8 Jan  |
| `c62594e` | `de78f00` | 2026-12-19 03:25 | Phase 1.1: graduated coins say 'Trading on PumpSwap' (subtitle from the status field) |
| `73ea486` | `46522af` | 2026-12-19 03:28 | Phase 1.2: hide impossible market caps (mayhem curve % fallback); 'price data inconsistent' |
| `e63446c` | `aaf1be0` | 2026-12-19 03:32 | Phase 1.3: current vs lapsed signal, drawdown from observed peak, Collapsed state |
| `4a557dc` | `e54a86d` | 2026-12-19 03:34 | Phase 1.4: untested warnings beside the tested score (serial creator, relaunch spam, impersonation, sellers, b |
| `33568aa` | `54f5fe4` | 2026-12-19 03:35 | Phase 1.5: no 'more buying than selling' label on lifetime totals |
| `d81ac91` | `048f1dd` | 2026-12-19 03:36 | Phase 1.6: one safety label mapping everywhere; chips read 'Safety 79 · No red flags' |
| `675881f` | `ee6de15` | 2026-12-19 03:37 | Phase 1.7: 'rugged about 4x as often in tests' shown only on Pump.fun (the only tab it was tested on) |
| `6e5156e` | `2b3a7fd` | 2026-12-19 03:39 | Phase 1.8: one search matcher on every tab (case, $/@ prefixes, lookalike and invisible characters, partial CA |
| `589e388` | `ec05cdf` | 2026-12-19 03:42 | Phase 1.9: stable, stated cap ('From the newest 150 of N coins tracked in the last 24 h') |
| `eca784f` | `7c7eae1` | 2026-12-19 03:45 | Phase 1.10: strongest-signals message per tier; strip restored above the board |
| `f35f98b` | `05b2565` | 2026-12-19 03:48 | Phase 1.11: 'data as of' on every card, stale marks, check and scan time-outs ('Check failed — retry') |
| `d813f4c` | `a29c6cf` | 2026-12-19 03:53 | Phase 1.3 fix: no false drawdown on young mayhem coins |
| `d7a0281` | `26b0456` | 2026-12-19 03:55 | MISSING_DATA.md: fields not available from current sources, with source, cost and timing |
| `e689415` | `0957ad7` | 2026-12-19 04:58 | Board trade buffer off until after Study III (pre-deploy memory condition) |
| `d965923` | `fb6d7aa` | 2026-12-19 05:03 | Phase 1.6 fix: red grade from unverified checks no longer reads '0 checks failed' (found in browser check) |
| `46d85ae` | `d59271d` | 2026-12-19 06:39 | Phase 1.6 fix: last 'High risk' wording (alert messages, alerts settings, token-sales count), found in the pai |
| `57d51a2` | `9735316` | 2026-12-19 11:34 | Redesign checkpoint 1: audit and proposal (no code changes) |
| `cb4dcb9` | `8f7e431` | 2026-12-19 12:13 | Redesign checkpoint 2: tokens, light/dark themes, shared primitives, effects removed, SHOW_BETA_TABS |
| `02d679e` | `b43b2c9` | 2026-12-19 23:14 | Redesign checkpoint 3a: Sonar screen (radar, tape, header, contact panel, signal feed) |
| `6560257` | `3c59f46` | 2026-12-19 23:14 | Sonar: keep the approved neutral blip colour (#3E6A55 passes 3:1 on the radar) |
| `1713bd1` | `e6f1b8c` | 2026-12-20 02:40 | Redesign Part A: live coin tiles and coin pop-up replace the Sonar screen |
| `91205b1` | `082b247` | 2026-12-20 04:29 | Coin tiles: candlesticks, chart fixes, traps hidden by default, one-row header |
| `7b70a3f` | `8707497` | 2026-12-20 09:06 | Charts: every board coin recorded, fixed-width candles, pan/zoom pop-up, Active only |
| `da5dff5` | `9d62f2c` | 2026-12-20 10:46 | Charts: robust scaling, clipped spikes, smooth rescale, log scale; trade-window label |
| `bca58df` | `a62952c` | 2026-12-20 11:27 | Charts: tile wicks + tooltips; pop-up on TradingView Lightweight Charts |
| `26be55e` | `7950356` | 2026-12-20 12:02 | B1/B1a: price history for charts (in memory, read-only), history on join |
| `919f97c` | `0c721c4` | 2026-12-20 22:53 | History: recorder-safe hooks, run-time off switch, sliced /api/recent, board-priced coins |
| `eeb9e08` | `3f44bc6` | 2026-12-20 22:59 | Checkpoint 3a: visual polish proposal (type pairings, scale, colour/elevation with contrast, details, candle-H |
| `cec57e2` | `df9e828` | 2026-12-20 23:08 | Plan B1b (board prebuild + gzip, post-26 Dec); terminal look prep: references, font checks, flat lime candle-H |
| `d46b3cf` | `f29f317` | 2026-12-20 23:15 | Merge branch 'redesign' into terminal-theme |
| `06fa798` | `9314421` | 2026-12-21 00:17 | Terminal theme: flat pro trader terminal (board columns, right rail, status bar, coin page pop-up) |
| `127a38c` | `bd14a97` | 2026-12-21 01:36 | Terminal theme fixes: SIG line, Top 3 buyers, chart fit, first paint, status bar, stale SOL |
| `1e15ff7` | `190a31b` | 2026-12-21 02:57 | Plan B7 (SOL price age, post-26 Dec deploy); page uses the exact 5-min rule once sent; Top 3 note says unteste |
| `5d1b753` | `969aab1` | 2026-12-22 04:54 | Terminal round 2 (part 1): scan control, per-column filters, card actions, alerts, settings |
| `dca84f1` | `dfc3222` | 2026-12-22 05:39 | Terminal round 2 (part 2): pop-up chart tools, wording pass, a11y fixes |
| `09270de` | `340965e` | 2026-12-22 07:00 | Terminal round 3: last frontend changes before 26 Dec |
| `e26f5e6` | `5cead51` | 2026-12-22 09:52 | Terminal round 4: "On the curve", auto-size card candles, full coin pop-up rail |
| `e68b1e6` | `2003eb0` | 2026-12-24 09:32 | Study III incident 5: storage management, no recording interruption |
| `d11669e` | `302b726` | 2026-12-24 10:08 | Exploratory rule grid: code, design-day results, locked winner old-TP100-SL50 |
| `5aa174c` | `0ae22c3` | 2026-12-24 10:11 | Exploratory rule grid: unseen days 5-8 results, summary, README |
| `fede3ec` | `e50ce69` | 2026-12-24 11:29 | Exploratory flag filter: lock 'skip serial creator (10+ coins)' on days 1-4 |
| `ae35b1b` | `0c2b2c3` | 2026-12-24 11:29 | Exploratory flag filter: unseen days 5-8 result and README section |
| `22049df` | `01812a1` | 2026-12-24 15:15 | Exploratory per-trade feasibility: 5 Study I coins on free public RPC |
| `94cc1d0` | `baaaac4` | 2026-12-24 23:15 | Exploratory: Helius on-chain trade check, doubled-result sensitivity check, per-trade plan |
| `78be5f5` | `e1cf76c` | 2026-12-24 23:39 | Exploratory per-trade test: rules and code, committed before any run |
| `31c8c82` | `45fd5ce` | 2026-12-24 23:40 | Exploratory per-trade test: evaluation script (winner rule, side-by-side tables, crash speed), before any run |
| `5cf345b` | `b47f4a6` | 2026-12-25 00:11 | Per-trade test: fix pool lookup for busy curves (found in pilot data check, before any results were read) |
| `6877a00` | `17b0732` | 2026-12-25 00:24 | Per-trade test: pilot credits and full-run estimate (337,000 with 5% margin; 709,973 left); retry a failing co |
| `f2bef90` | `b669f5b` | 2026-12-25 00:30 | Study III incident 5: removal 2 (23 Dec files), storage management, no recording interruption |
| `dd41990` | `5421c1e` | 2026-12-25 01:02 | Per-trade test: winner locked on days 1-4 (old-TP100-SL60), before any days 5-8 coin is fetched |
| `a0b4ff5` | `4d93b0e` | 2026-12-25 01:40 | Per-trade test: days 5-8 with the locked winner, final report |
| `99d90ed` | `dff4547` | 2026-12-25 01:53 | Crash-wallet analysis: rules committed before any fetch |
| `2e5e3c6` | `5ba174b` | 2026-12-25 02:19 | Crash-wallet analysis: warning locked on days 1-4 (creator >= 15%), before the days 5-8 test |
| `ebc5edf` | `4b386e1` | 2026-12-25 02:21 | Crash-wallet analysis: days 5-8 test and report |
| `dddab00` | `1707468` | 2026-12-25 02:40 | Crash-wallet plan for 25-26 Dec, committed before any Study III result is seen |
| `c87eff8` | `ed46b75` | 2026-12-25 02:46 | Crash wallets: days 5-8 sellers, fixed repeat-wallet list, shared-wallet check, storage check |
| `8adec1c` | `2725b26` | 2026-12-25 23:37 | Study III analysis runner, restart incidents, and exploratory checks A/B code, before any Study III result is  |
| `044eb65` | `68342b6` | 2026-12-25 23:42 | Study III analysis details fixed before any Study III data is examined: window, incidents, final data check, w |
| `90ec81e` | `8ab2b53` | 2026-12-26 06:10 | Study III pre-registered result: pf-hype-1 95 (live) better than chance, not shown better than pf-hype-0 |
| `cceff54` | `337a5ba` | 2026-12-26 06:11 | Study III wallet rules learned on days 1-4 and frozen before the days 5-7 test |
| `721f9a4` | `b2b9966` | 2026-12-26 06:11 | Study III wallet rules measured once on days 5-7 (secondary) |
| `d977bfa` | `13241b2` | 2026-12-26 06:18 | Study III Telegram calls linked to coins (secondary, descriptive) |
| `217e5dc` | `a1f7e6b` | 2026-12-26 06:48 | Exploratory check A: old-TP100-SL60 on Study III per-trade data (run once) |
| `1183998` | `26b582b` | 2026-12-26 06:54 | Exploratory check B: repeat crash wallets on Study III tier-95 coins (run once) |
| `c9d33b1` | `a15944a` | 2026-12-26 08:09 | Version 2 research definitions, fixed before any version 2 result is computed |
| `f382156` | `5ace776` | 2026-12-26 08:12 | Version 2 Part 1: are the filters too late? (exploratory, snapshot data) |
| `d05983c` | `317a872` | 2026-12-26 08:30 | Version 2 Part 3: winners vs lookalikes (exploratory) |
| `fd4be07` | `ce08daf` | 2026-12-26 08:33 | Version 2 Part 4: rules selected on days 1-4, committed before the days 5-7 check |
| `da6decd` | `cd761b1` | 2026-12-26 08:34 | Version 2 Part 4: the 3 selected rules on every days 5-7 coin - none passes the decision rule |
| `cb848f0` | `044431f` | 2026-12-26 08:49 | Version 2 definitions: Part 2a (best case for an earlier signal) and the Part 2 credit ceiling |
| `33ebd4c` | `99c53e3` | 2026-12-26 09:04 | Version 2: recorder artefacts found; post-hoc sensitivity check defined before it is run |
| `23aedfc` | `d844cd9` | 2026-12-26 09:07 | Version 2: Parts 2 and 2a results; clean sensitivity Parts 1 and 3; clean Part 4 selection (before its check) |
| `77526d6` | `d2bafa4` | 2026-12-26 09:09 | Version 2 report: no rule passes; the trading signal should stop (protocol Section 4.6) |
| `b0e6e08` | `7ff7cbc` | 2026-12-26 09:09 | Helius credit ledger after version 2 Part 2: 795,827 of 900,000 |
| `9386a7f` | `f9c7de2` | 2026-12-26 10:13 | Audit of the research work; plan for the final rule search, fixed before the file or any rule exists |
| `65e500b` | `580740b` | 2026-12-26 10:18 | Final rule search: days 1-4 data file built as fixed in PLAN.md (no days 5-7 or locked data read) |
| `b0a038d` | `9385b05` | 2026-12-26 10:39 | Final rule search: the one locked rule, committed before any days 5-7 row is built |
| `3c24981` | `03ca1e1` | 2026-12-26 10:45 | Final rule search: steps 2-3 passed; days 5-7 build mode and comparison code committed before any days 5-7 row |
| `bc1a98c` | `d8443a9` | 2026-12-26 10:48 | Final rule search: days 5-7 result FAIL; trading-signal work ends (PLAN.md section B) |
| `1076773` | `0ebc479` | 2026-12-26 10:48 | Final rule search: fix a count in the result notes (38 coins above the pf-hype-0 threshold, not 23) |
