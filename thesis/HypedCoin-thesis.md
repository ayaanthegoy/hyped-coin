# HypedCoin: An Empirical Evaluation of Early-Stage Memecoin Hype Signals

ayaanthegoy · Research report · December 2026

- [Abstract](#abstract)
- [1. Introduction](#1-introduction)
  - [1.1 Problem statement](#11-problem-statement)
  - [1.2 Research questions](#12-research-questions)
  - [1.3 Contributions](#13-contributions)
  - [1.4 Status of this document](#14-status-of-this-document)
- [2. Background](#2-background)
  - [2.1 Bonding-curve launches on pump.fun](#21-bonding-curve-launches-on-pumpfun)
  - [2.2 Social signals](#22-social-signals)
  - [2.3 Risks that distort social signals](#23-risks-that-distort-social-signals)
- [3. System Overview](#3-system-overview)
  - [3.1 Data sources](#31-data-sources)
  - [3.2 Recorder](#32-recorder)
  - [3.3 Scores under test](#33-scores-under-test)
  - [3.4 Infrastructure and integrity](#34-infrastructure-and-integrity)
- [4. Methodology](#4-methodology)
  - [4.1 Cohorts](#41-cohorts)
  - [4.2 Signals and entry](#42-signals-and-entry)
  - [4.3 Outcomes](#43-outcomes)
  - [4.4 Comparisons](#44-comparisons)
  - [4.5 Sample split and reporting rules](#45-sample-split-and-reporting-rules)
  - [4.6 Decision rule, fixed in advance](#46-decision-rule-fixed-in-advance)
- [5. Data Quality and Validation](#5-data-quality-and-validation)
  - [5.1 Pilot recording (17–18 November 2026)](#51-pilot-recording-1718-november-2026)
  - [5.2 Dry run on the production server (8 December 2026)](#52-dry-run-on-the-production-server-8-december-2026)
  - [5.3 Spot-check and the launch-value defect](#53-spot-check-and-the-launch-value-defect)
  - [5.4 Open observations](#54-open-observations)
- [6. Study I: Forward Study (9–17 December 2026)](#6-study-i-forward-study-917-december-2026)
  - [6.1 Setup](#61-setup)
  - [6.2 Daily recording log](#62-daily-recording-log)
  - [6.3 Results](#63-results)
  - [6.4 A revised score, pf-hype-1 (exploratory development)](#64-a-revised-score-pf-hype-1-exploratory-development)
  - [6.5 Telegram calls and X sightings linked to pump.fun tokens (exploratory)](#65-telegram-calls-and-x-sightings-linked-to-pumpfun-tokens-exploratory)
  - [6.6 Exploratory trading tests](#66-exploratory-trading-tests)
- [7. Study II: 90-Day Telegram Retrospective](#7-study-ii-90-day-telegram-retrospective)
  - [7.1 Design](#71-design)
  - [7.2 Feasibility results](#72-feasibility-results)
  - [7.3 Finding: channels post pool addresses as often as token addresses](#73-finding-channels-post-pool-addresses-as-often-as-token-addresses)
  - [7.4 Channel discovery and inclusion](#74-channel-discovery-and-inclusion)
  - [7.5 Results](#75-results)
  - [7.6 Telegram trust engine (exploratory)](#76-telegram-trust-engine-exploratory)
  - [7.7 Dashboard and live Telegram listener (live since 18 December 2026)](#77-dashboard-and-live-telegram-listener-live-since-18-december-2026)
- [8. Study III: Forward Test of pf-hype-1](#8-study-iii-forward-test-of-pf-hype-1)
  - [8.1 Setup](#81-setup)
  - [8.2 Results](#82-results)
  - [8.3 Secondary results](#83-secondary-results)
  - [8.4 Exploratory checks on the Study III week](#84-exploratory-checks-on-the-study-iii-week)
  - [8.5 Version 2 design study on the Study III week (exploratory)](#85-version-2-design-study-on-the-study-iii-week-exploratory)
  - [8.6 Audit of the research work, and a final rule search (26 December 2026, exploratory)](#86-audit-of-the-research-work-and-a-final-rule-search-26-december-2026-exploratory)
- [9. Discussion and Limitations](#9-discussion-and-limitations)
  - [9.1 Study I](#91-study-i)
  - [9.2 Study II](#92-study-ii)
  - [9.3 Interpretation](#93-interpretation)
- [10. Conclusion and Future Work](#10-conclusion-and-future-work)
- [Appendix A. Protocol Amendments](#appendix-a-protocol-amendments)
- [Appendix B. Change Log](#appendix-b-change-log)
- [Appendix C. Glossary](#appendix-c-glossary)
- [Appendix D. Data Availability](#appendix-d-data-availability)

## Abstract

This report tests whether early on-chain and social signals can identify newly launched Solana memecoins that go on to rise in value, and whether public Telegram call channels have a measurable track record. Two studies are reported. Study I is a pre-registered forward study. Every new pump.fun token is recorded for 24 hours from launch, together with mentions on X, and the HypedCoin hype score is graded against later price outcomes. Study II is a 90-day retrospective of public Telegram call channels. Each contract-address call is graded against minute-level price history, with entry fixed after the call time so that no future information is used.

**Results.** HypedCoin’s purpose is to find newly launched tokens that are about to rise sharply. In Study I, the pre-registered hype score did this on held-out days: 22.3% of tokens scoring 70 or more reached twice their entry price within 24 hours, against 1.9% of all tokens, a lift of about twelve. Part of that lift may reflect activity alone, because the base rate includes tokens that were already inactive (Section 9.1). The full score did no better than buy inflow or price velocity alone, so the signal lies in those inputs.

A revised score, pf-hype-1, looked sharper on Study I: at its top tier, 43.7% of 103 signals reached 2× within 24 hours, on days that had been viewed during its design. Its pre-registered forward test, Study III (113,683 fresh tokens created 18–25 December 2026), did not confirm the gain. The top tier doubled 31.6% of 76 signals: about twenty times the 1.5% base rate, but no better than the original score at the same count (30.5%). Stricter rules did not do better on new days either. A version 2 design study on the same week found no rule that made money, even when checked every second to fire earlier, so the trading signal stops (Section 8.5).

Finding a pump is not the same as profiting from it. Under a fixed rule (sell at 2× or −50%), the median signalled trade still lost money, because many signalled tokens fall by half before they double; only the top pf-hype-1 tier had a positive mean (+9.9% before slippage). As a supporting feature, a red safety grade marked tokens that rugged more often (19.0% against 4.7% for yellow); a green grade did not mark lower risk. In Study II, a Telegram channel’s past doubling rate did not predict its later rate, so a channel’s popularity or past hits are not a pump signal on their own. Pre-study validation also found that the launch feed misreports the starting market value of almost all new tokens (431 of 433); a correction is applied throughout (Section 5.3).

## 1. Introduction

### 1.1 Problem statement

Thousands of new tokens launch on the Solana memecoin platform pump.fun every day. Most lose nearly all of their value within hours, and a small minority rise many times over. Traders lean heavily on social signals: posts on X, and calls in Telegram channels. Paid promotion, coordinated pump-and-dump schemes and late calls are common, and the accuracy of any given signal is rarely measured. HypedCoin is a scanner that scores new tokens on early on-chain activity and social attention. This report tests whether its scores, and the channels it reads, carry real predictive information.

### 1.2 Research questions

1. **RQ1, on-chain hype.** Do tokens with a high live pump.fun hype score (`pf-hype-0`) reach large price multiples more often than pump.fun tokens in general?
2. **RQ2, X hype.** Does the same hold for tokens scored by the X hype engine (`x-hype-1`)?
3. **RQ3, safety.** Do tokens graded red by the safety score (`pf-safety-1`) rug more often than tokens graded green, and how often is a green grade wrong?
4. **RQ4, Telegram channels.** Over 90 days, how often do the calls of public Telegram call channels reach 2×, 5× and 10×? Which channels show patterns consistent with late calling or pump-and-dump activity?

RQ1 to RQ3 are answered by Study I (Section 6) and RQ4 by Study II (Section 7).

### 1.3 Contributions

- A pre-registered protocol (Section 4) fixed before any held-out outcome data was examined. Every later change is dated and disclosed as an amendment.
- A continuous recorder that follows every new pump.fun token for 24 hours from launch. Discovery does not depend on popularity lists, so no survivorship filter is applied.
- A documented validation process (Section 5) that found and corrected data defects before the study began.
- A method for grading Telegram calls against minute-level prices with a fixed entry delay, so that no look-ahead is possible.

### 1.4 Status of this document

This is a living report. It is updated whenever a stage completes, a defect is found or corrected, or a result becomes available. Appendix B records every change. Sections marked *pending* will be completed when their data exists. No results are reported before the rules in Section 4 allow them to be.

## 2. Background

### 2.1 Bonding-curve launches on pump.fun

A pump.fun token starts life on a bonding curve: an on-chain account that sells tokens for SOL at a price set by formula. The curve is constant-product. Its virtual SOL reserves multiplied by its virtual token reserves stay fixed, so each purchase raises the price. Market capitalisation follows directly from the reserves:

```math
\text{MC}_{\text{SOL}} = \frac{V_{\text{SOL}}}{V_{\text{tok}}} \times S, \qquad V_{\text{SOL}} \cdot V_{\text{tok}} = k
```

Here V is a virtual reserve, S is total supply and k is constant between trades. When enough tokens have been bought, the curve completes and the token *graduates* to a decentralised exchange pool (PumpSwap, Raydium or Meteora), where it trades freely. Because the curve is public, its state can be read from the blockchain at any moment without relying on third-party price feeds.

The standard curve starts with 30 virtual SOL. Section 5.3 shows that, by December 2026, almost all new tokens start from other reserve settings, including pump.fun's "mayhem mode" tokens. This is why the study reads launch values from the blockchain itself.

### 2.2 Social signals

Traders discover new tokens mostly through two channels. On **X**, posts mention a token's ticker or contract address. Volume and acceleration of mentions are commonly read as hype. On **Telegram**, broadcast channels post "calls": a contract address, often with a chart link and a short pitch. Large channels have tens or hundreds of thousands of subscribers, so a call can move a thin market by itself.

### 2.3 Risks that distort social signals

- **Pump-and-dump.** Insiders buy early, promote the token, and sell into the buying they caused. The price typically peaks within minutes of the promotion.
- **Late calls.** A channel posts a token after most of its rise has already happened, so followers buy near the top.
- **Rugs.** The creator or early holders remove liquidity or sell their holdings, collapsing the price.
- **Selective memory.** Channels can delete failed calls, which makes their visible history look better than it was.

A useful signal must therefore be judged against a base rate, at a fixed entry after the signal, and with failures counted. The methodology in Section 4 is built around these requirements.

## 3. System Overview

The study runs on a single always-on recorder that reads four free public data sources. It writes append-only files that are analysed offline under the fixed protocol.

![Figure 1. System architecture: four public data sources feed one recorder; analysis runs offline.](figures/fig1-architecture.svg)

*Figure 1. System architecture: four public data sources feed one recorder; analysis runs offline.*

### 3.1 Data sources

| Source | What it provides | Used for |
| --- | --- | --- |
| PumpPortal launch feed | Every new pump.fun token as it is created | Cohort entry (all tokens, no filtering) |
| Solana public RPC | Bonding-curve account state | Price, curve progress and launch value while on the curve |
| DexScreener | Pool prices and liquidity | Price after graduation |
| X search via Apify (Kaito actor) | Recent posts mentioning tokens | X cohort and the X hype score |

### 3.2 Recorder

The recorder follows every new token for 24 hours. It takes a snapshot every 60 seconds during the first hour and every 5 minutes after that. A row is written whenever the state changes, plus fixed checkpoints at 5, 15 and 30 minutes, 1 hour, 6 hours and 24 hours. Each row stores market capitalisation (in SOL and USD), curve progress, activity and the live hype and safety scores, each tagged with its scoring version. Scores are computed from data available at that moment and are never recomputed later.

### 3.3 Scores under test

| Score | Version | Inputs |
| --- | --- | --- |
| Pump.fun hype | `pf-hype-0` | SOL inflow over 5 minutes, 5-minute price ratio, curve progress per minute, transactions per minute, social links, drawdown from peak |
| X hype | `x-hype-1` | Mention velocity and reach on X |
| Safety | `pf-safety-1` | Contract checks (mint authority, sellability) and launch characteristics |

### 3.4 Infrastructure and integrity

The recorder runs in a Docker container on Railway with a persistent volume, a health check and automatic restart. Downtime is written to a gap log, and any token whose 24-hour window overlaps a gap is excluded and counted. Recorded files are exported through a token-protected endpoint and copied to a local archive daily. The source code is version-controlled, and every change during the study is listed in Appendix B.

## 4. Methodology

The protocol was written and frozen on 17 November 2026, before any recorded data was examined. Changes since then are made only by dated amendment, each stating its reason and its effect. All amendments are listed in Appendix A.

### 4.1 Cohorts

- **Pump.fun cohort.** Every token in the pump.fun creation feed is followed for 24 hours from launch. The sampling rate is one, so no token is skipped. Discovery does not depend on any ranking, which avoids survivorship bias.
- **X cohort.** Every token scored by the live X hype engine is followed for 24 hours from first sighting.
- **Units.** Pump.fun market capitalisation is measured in SOL, so movements in SOL's own price do not count as token performance. X tokens are measured in USD.
- **Dead tokens.** A token with no further trades keeps its last value (carried forward), so abandoned tokens count as losses rather than disappearing.

### 4.2 Signals and entry

A **signal** is the first snapshot at which a token's live score reaches a threshold of 60, 70 or 80. Each token counts once per threshold. **Entry** is the first snapshot at least 60 seconds after the signal. This delay ensures no result uses information from the moment of the signal itself, and approximates the reaction time of a real trader.

### 4.3 Outcomes

| Outcome | Definition |
| --- | --- |
| Multiple at horizon | Market cap at 1 h, 6 h and 24 h divided by market cap at entry |
| Maximum multiple | Highest market cap within 24 h divided by entry; snapshot spacing makes this conservative |
| Hit 2× / 5× / 10× | Maximum multiple reaches the level within 24 h |
| Graduation | Bonding curve completes within 24 h |
| Tradable rule | Exit at the first snapshot at or above +100% or at or below −50%, otherwise at 24 h; 2% cost per side |
| Rug | Liquidity removed (DEX liquidity falls more than 90% from peak), a red contract finding, or a fall of more than 90% within 1 h of the peak while on the curve ("inferred dump") |
| Dead | No curve activity for 6 h with market cap below 2× launch; counted separately from rugs |

### 4.4 Comparisons

A score is called useful only if it beats every comparison below.

1. **Base rate.** All tokens in the cohort, entering at age 5 minutes, with the same outcomes.
2. **Single inputs.** Each score input on its own (for example SOL inflow, or transactions per minute), at a matched number of signals.
3. **Lift.** Score hit rate divided by base hit rate. Lift is claimed only when the two 95% confidence intervals do not overlap.

Confidence intervals for proportions use the Wilson score interval, which behaves well for small samples and rates near zero:

```math
\frac{\hat p + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat p(1-\hat p)}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}, \qquad z = 1.96
```

### 4.5 Sample split and reporting rules

- **Tuning set:** recording days 1 to 4. Any weight changes for a new score version are made only on these days.
- **Reporting set:** recording days 5 to 8 (day 8 replaced day 7 after a storage outage; Amendment 6). These are held out and examined once, at the end. Only these figures are used publicly.
- **Minimum size:** no rate is reported for a cell with fewer than 100 signals; such cells are shown as "n too small".
- **Coverage:** tokens whose 24-hour window overlaps a logged gap are excluded, and coverage is reported.
- **Subgroups:** results are reported for standard and mayhem-mode tokens separately and combined (Amendment 1), and for standard and custom curve starts (Amendment 3).

### 4.6 Decision rule, fixed in advance

If `pf-hype-0`, or its tuned successor, shows no significant lift on the held-out days, HypedCoin will not market hype prediction. The product would instead focus on safety and legitimacy, including Telegram scam detection.

## 5. Data Quality and Validation

The pipeline was validated in three stages before Study I began: a pilot recording, a one-hour dry run on the production server, and a manual spot-check of recorded prices against independent sources. The spot-check found one material defect, which was corrected before the first study day.

### 5.1 Pilot recording (17–18 November 2026)

A first recording ran from 18:37 UTC on 17 November to 10:59 UTC on 18 November, about 17 hours. It captured 2,248 pump.fun tokens and 95 X tokens. It stopped when the host computer was switched off. Under Amendment 2 this recording is treated as a pilot. It was used only to test the pipeline and size storage, and is excluded from all results.

### 5.2 Dry run on the production server (8 December 2026)

The recorder was redeployed to an always-on server and run for one hour, from 22:31 to 23:30 UTC, before the study start was fixed.

| Measure | Pump.fun cohort | X cohort |
| --- | --- | --- |
| Tokens followed | 436 | 8 |
| Rows recorded | 2,526 | 448 |
| Graduations observed | 4 | — |
| Recording errors | 0 | 0 |

A restart during deployment was followed by automatic resumption of 38 tokens already in progress, confirming that the persistent state survives restarts.

### 5.3 Spot-check and the launch-value defect

Five recently recorded tokens were compared with DexScreener and with their bonding-curve accounts read directly from the blockchain.

| Token (prefix) | Recorded MC (USD) | DexScreener MC (USD) | Finding |
| --- | --- | --- | --- |
| 8y4UJZ8C | 7,741 | 7,735 | Agrees |
| 78SwWS21 | 2,672 | 2,673 | Agrees |
| GWjiAekn | 6,981 | 7,716 | Within normal movement between reads |
| FP8QdvSo | 1,680 | 3,341 | Recording correct; DexScreener lagged. On chain, the creator sold a 9.9 SOL launch position and curve progress fell from 40% to 0.2% |
| 45CNaUWQ | 77,400 | 0 | **Defect.** Curve started at abnormal reserves; the launch value was taken from the feed |

The fifth token's curve held 1,386 virtual SOL and no real SOL, so its on-chain price was about 46 times the standard starting price. The launch feed, however, reports every token's launch value as if it used the standard 30-SOL curve. The first on-chain snapshot therefore appeared as an instant 46-fold rise.

A wider check showed the problem was general rather than rare. Of 433 tokens read after the correction was deployed, 431 started with reserves more than 1% away from the standard. The median starting reserve was about 20 virtual SOL, and some started near 1 SOL. In those cases the feed's figure overstated the launch value, and the first snapshot looked like a crash.

**Impact.** Prices recorded after launch were correct, because they come from the curve itself. The error affected only the launch reference, which feeds the hype score's 5-minute price ratio for tokens younger than five minutes. That ratio could therefore show false pumps or crashes and trigger false signals.

**Correction.** Because the curve is constant-product, its launch state can be rebuilt exactly from its current reserves. With real SOL R deposited since launch and a creator purchase of b SOL at launch:

```math
V_0 = V_{\text{SOL}} - R, \qquad \text{MC}_{\text{launch}} = \frac{(V_0 + b)^2 \cdot S}{V_{\text{SOL}} \cdot V_{\text{tok}}}
```

The formula was verified against a standard curve (27.96 SOL, the documented pump.fun launch value) and against token 45CNaUWQ (1,291.9 SOL, matching its on-chain state). Three automated tests were added. The correction went live at 23:35 UTC on 8 December, 25 minutes before Day 1, and is recorded as Amendment 3. Every token now carries a launch record with the feed value, the rebuilt value and its starting reserves.

### 5.4 Open observations

- **RPC rate limiting.** Ten rate-limit errors from the free Solana RPC occurred immediately after the corrective restart, when 951 tokens were re-read at once. They are being monitored; pacing will be added if they recur in normal running.
- **X sample size.** Each hourly X scan currently returns about 20 posts rather than the configured maximum of 100. X results from Study I are labelled "early, small sample" regardless (Amendment 2).

## 6. Study I: Forward Study (9–17 December 2026)

Study I began recording at 00:00 UTC on 9 December 2026. Days 1–4 were used for tuning and days 5–8 were held out, with a replacement day after a storage outage (Amendment 6). The held-out analysis was run once, on 18 December 2026; results are in Section 6.3.

![Figure 2. Study I timeline: days 1 to 4 tune the score; days 5 to 8 are held out for reporting.](figures/fig2-study1-timeline.svg)

*Figure 2. Study I timeline: days 1 to 4 tune the score; days 5 to 8 are held out for reporting.*

### 6.1 Setup

| Item | Value |
| --- | --- |
| Start (written to `study-start.json`) | 2026-12-09 00:00 UTC |
| Pump.fun sampling | Every new token (rate 1) |
| Snapshot spacing | 60 s for the first hour, 5 min to 24 h |
| X scanning | One combined search per hour (Apify, Kaito actor) |
| Scores recorded | `pf-hype-0`, `x-hype-1`, `pf-safety-1` |
| Host | Railway, Docker container with persistent volume |
| Protocol version | Frozen 17 Nov 2026, Amendments 1–6 |

### 6.2 Daily recording log

Each day the recording is checked for row counts, errors and gaps, and copied to a local archive.

| Day | Date (UTC) | Tokens followed | Rows | Errors | Gaps | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 9 Dec 2026 | 8,718 | 102,701 market rows; 28,606 X rows (147 tokens) | About 950, all in the transaction-count lookup (rate limits and timeouts at the public Solana endpoint) | 5 feed interruptions of 3–9 s (35 s in total); two planned restarts for deployments at 21:07 and 21:56; snapshot slowdown 20:16–21:09 (53 min, see Appendix B) | Recording started with the corrected launch values. Observation: the transactions-per-minute measure is absent from 19% of rows for active tokens aged 4–60 minutes, because the free endpoint cannot serve every lookup; addressed by Amendment 4 |
| 2 | 10 Dec 2026 | 10,132 | 116,307 market rows; 46,840 X rows (281 tokens) | 390, almost all activity-lookup timeouts at the public Solana endpoint | 5 feed interruptions of 7–12 s (43 s in total); three planned restarts for deployments (01:54, 04:49, 08:40); no snapshot lag | The feed interruptions recur at the same times each day (about 04:35, 11:45, 16:40, 19:35 and 23:48 UTC), consistent with scheduled reconnections by the provider. Since the timeout correction (04:49) the activity measure was missing for 5.2% of rows for active tokens aged 4–30 minutes (Day 1 healthy hours: 0–5%). 7,383 rows carry the capped flag (200 or more transactions per minute) |
| 3 | 11 Dec 2026 | 9,742 | 114,917 market rows; 50,629 X rows (282 tokens) | About 700, almost all activity-lookup timeouts; none after about 15:00 (see Notes) | 6 feed interruptions of 3–9 s (35 s in total), at the recurring times; no restarts; no snapshot lag | The activity measure was missing for 1–10% of rows for active tokens aged 4–30 minutes until 13:00, then 57% (14:00), 92% (15:00) and 100% from 16:00 to the end of the day. Cause: one activity lookup never returned despite its request timeout, and the activity queue, which processes one lookup at a time, waited behind it. Safety and social checks were unaffected. Correction: a hard 60-second limit on each queued job (commit 2e65690). Activity values for this period are recorded as unavailable and are excluded from any analysis that uses them |
| 4 | 12 Dec 2026 | 11,138 | 128,063 market rows; 44,886 X rows (258 tokens) | About 830, almost all activity-lookup timeouts; the new per-job limit ended at least 20 lookups that had stopped responding | 5 feed interruptions of 3–10 s (33 s in total), at the recurring times; one planned restart for a deployment (00:35); no snapshot lag | Last tuning day. After the correction deployed at 00:35, the activity measure was missing for 4.7% of rows for active tokens aged 4–30 minutes (01:00–23:59; no hour above 9%). The repeated cut-offs show that unresponsive lookups recur at the public endpoint, and that without the limit the Day 3 stall would have repeated. 7,899 rows carry the capped flag. No further recorder changes are planned for the held-out days 5–7 |
| 5 | 13 Dec 2026 | 12,324 | 141,098 market rows; 47,118 X rows (274 tokens) | About 1,000, almost all activity-lookup timeouts | 5 feed interruptions of 3–7 s (27 s in total), at the recurring times; no restarts; no snapshot lag | First held-out day; recorder unchanged. The activity measure was missing for 4.7% of rows for active tokens aged 4–30 minutes (highest hour 13%). 7,962 rows carry the capped flag |
| 6 | 14 Dec 2026 | 12,932 | 144,833 market rows; 46,295 X rows (268 tokens) | About 1,470, almost all activity-lookup timeouts | 5 feed interruptions of 4–30 s (57 s in total), at the recurring times; no restarts; no snapshot lag | Second held-out day; recorder unchanged. The activity measure was missing for 5.0% of rows for active tokens aged 4–30 minutes (highest hour 12%; a 20-minute slowdown at the public endpoint near 04:00 recovered without intervention). 9,516 rows carry the capped flag |
| 7 | 15 Dec 2026 | 11,984 (to 16:03) | 121,379 market rows; 30,205 X rows (213 tokens), to 16:03 | Not available: the status file for this period was lost in the outage | 2 feed interruptions of 8 s, at the recurring times; recorder stopped 16:03–22:16 (server storage full; see Amendment 6) | Third held-out day; recorder unchanged until the stop. The activity measure was missing for 0–10% of rows for active tokens aged 4–30 minutes, except 02:00–04:00 (60–63%), when the public endpoint rate-limited lookups; it recovered without intervention and is handled by the activity-intact sensitivity split (Amendment 5). 8,165 rows carry the capped flag. The storage outage left almost no Day 7 token with a complete 24-hour follow-up, so Day 8 (16 Dec) replaces it (Amendment 6) |
| 8 (replacement) | 16 Dec 2026 | 14,791 | 175,852 market rows; 35,643 X rows (218 tokens) | About 3,500, almost all activity-lookup rate limits and timeouts at the public Solana endpoint | 5 feed interruptions of 7–8 s (39 s in total), at the recurring times; no restarts; snapshot slowdown 06:36–06:58 (21 min) | Replacement held-out day (Amendment 6); recorder unchanged. The snapshot slowdown is a documented tracking incident under the existing completeness rule (Amendment 5), so tokens whose 24-hour window overlaps it, in practice those created before about 06:58, are excluded; it recovered without intervention. The activity measure was missing for 6.0% of rows for active tokens aged 4–30 minutes (highest hour 21%, at 00:00, while the recorder worked through tokens resumed after the outage). 11,221 rows carry the capped flag. Server storage at the end of the day: 283 MB |

### 6.3 Results

The held-out analysis was run once, on 18 December 2026 at 00:19 UTC, after the last held-out tokens completed their 24-hour follow-up, using the analysis script and rules fixed before any held-out outcome was examined (Amendments 5 and 6). The score evaluated is pf-hype-0, unchanged throughout the study. Intervals are Wilson 95% intervals; lift is called significant only when the lower bound for the signal group lies above the upper bound for the base rate and the group has at least 100 tokens.

**Sample.** 54,077 tokens were created on the held-out days; 29,001 are complete (tracked to their 24-hour checkpoint and clear of documented tracking incidents). Coverage by day: Day 5, 100%; Day 6, 56%; Day 7, 0%; Day 8 (replacement), 64%. The losses come from the storage outage on Day 7 and the snapshot slowdown on Day 8 (Section 6.2, Amendment 6).

**RQ1. Does a high hype score predict large moves?**

| Group | Tokens | Reached 2× within 24 h | 5× | 10× | Tuning days 1–4, 2× |
| --- | --- | --- | --- | --- | --- |
| Base rate (every token at age 5 minutes) | 29,001 | 1.9% \[1.7–2.0\] | 0.6% | 0.3% | 2.0% \[1.9–2.2\] |
| Hype score ≥ 60 | 1,901 | 18.4% \[16.7–20.2\], lift 9.8 | 5.3% | 2.3% | 18.4% \[16.7–20.1\] |
| Hype score ≥ 70 | 1,289 | 22.3% \[20.1–24.6\], lift 11.9 | 5.8% | 2.6% | 22.6% \[20.4–25.0\] |
| Hype score ≥ 80 | 947 | 23.3% \[20.8–26.1\], lift 12.4 | 5.6% | 2.6% | 25.0% \[22.3–28.0\] |

All lifts at 2×, 5× and 10× are significant at every threshold, and the held-out rates reproduce the tuning-day rates almost exactly. The result holds in every pre-specified sensitivity split: standard (non-mayhem) tokens, entries worth at least 1 SOL, and tokens whose first hour was clear of activity-measure outages. Mayhem-mode tokens (a third of the sample) almost never reach the thresholds (19 signals at 60), so the score says nothing about them.

**Following the signal does not make money.** Under the pre-specified trading rule (exit at +100% or −50%, otherwise at 24 hours, 2% cost per side), signals at 70 won 20.8% of trades; the median trade returned −52.9% and the mean −15.3%. Results at 60 and 80 are similar. A signal makes a large move about twelve times as likely, but most signalled tokens still fall by half before they double.

**The score is no better than its strongest input.** At matched signal counts, the full score did not differ significantly from buy inflow alone or price velocity alone at any threshold (for example, velocity alone at the 70-matched count: 23.7% \[21.4–26.1\] reached 2×). It was significantly better than activity, bonding progress and social links alone. This reproduces the tuning-day finding.

**RQ3. Does the safety grade separate rugs?**

| First safety grade | Tokens | Rug within 24 h | Dead within 24 h | Tuning days 1–4, rug |
| --- | --- | --- | --- | --- |
| Red | 142 | 19.0% \[13.4–26.3\] | 79.6% | 14.5% \[10.4–19.8\] |
| Yellow | 3,670 | 4.7% \[4.1–5.4\] | 87.6% | 4.7% \[4.0–5.4\] |
| Green | 1,063 | 8.0% \[6.5–9.8\] | 81.5% | 3.7% \[2.8–4.8\] |

A red grade separates rugs: red tokens rugged significantly more often than both yellow and green tokens, on the held-out days as on the tuning days. A green grade does not indicate lower risk than yellow: on the held-out days green tokens rugged more often than yellow ones, the reverse of the tuning-day order. Around four in five tokens were dead within 24 hours whatever their grade.

**Decision gate.** The pre-registered gate asked whether the hype score shows lift on the held-out days. It does, so the gate is passed, but with three qualifications: the signal does not translate into a profitable simple trade; the same lift is available from a single input (buy inflow or price velocity); and the score does not work for mayhem-mode tokens. The safety grade’s red flag is supported as a risk warning; its green grade is not supported as a sign of safety. The two rules answer different questions. Section 4.6 is the go/no-go gate for marketing hype prediction, and it asks only for lift, so it is passed. Section 4.4 is the stricter test of whether the score is useful, and pf-hype-0 fails it: it did not beat buy inflow or price velocity alone. The score therefore shows real lift but adds nothing over its best single input.

*X hype (RQ2)* is reported in Section 6.5. The X data were too thin to judge.

### 6.4 A revised score, pf-hype-1 (exploratory development)

Because pf-hype-0’s tiers at 60, 70 and 80 performed almost identically, a revised score was developed from the traits of tokens that doubled. It is exploratory: its rules were learned after Study I, and its confirmatory test is a separate forward study, Study III, registered on 18 December 2026 before any of its data existed (Appendix B).

**Method.** Rules were learned on the tuning days (1–4) only. Each rule is a short list of readable conditions on values the recorder knows at that moment: SOL in the curve and its change over 1, 3 and 5 minutes; price change over the same windows; bonding progress; fall from the peak; trading activity; social links; mayhem mode; the creator’s launch buy; and the creator’s number of launches. A beam search chose, for each tier, the conditions that maximise the lower bound of the doubling rate subject to a minimum signal count, and leave-one-day-out cross-validation checked that the rules held on a day they were not fitted to. The score is the highest tier whose rule holds. The rules were frozen in commit 16cfe13 before the days 5–8 backtest.

| Tier | Rule (all conditions at the same moment) |
| --- | --- |
| 95 | At least 70.4 SOL in the curve; price up at least 2.33× in the last minute and 6.23× in 5 minutes; creator has launched no more than 22 tokens |
| 90 | Price up at least 6.23× in 5 minutes; at least 51.4 SOL bought in 5 minutes and 15.7 SOL in the last minute; creator has launched no more than 22 tokens |
| 80 | At least 34.9 SOL in the curve; price up at least 2.12× in 5 minutes and 1.18× in the last minute; creator’s launch buy no more than 10.3 SOL |
| 60 | Bonding curve at least 59% full; price not down more than 14% over 5 minutes; not collapsed from its peak |

**Backtest on days 5–8.** These days were previously viewed in the exploratory analysis of doubling tokens, so this is not a clean test. Entry and outcomes follow the Study I conventions; the comparison with pf-hype-0 uses the same number of signals.

| pf-hype-1 score | Signals (per day) | Reached 2× within 24 h | pf-hype-0 at the same count | Trade win rate (2× before −50%) | Mean trade |
| --- | --- | --- | --- | --- | --- |
| 95 or more | 103 (34) | 43.7% \[34.5–53.3\] | 30.7% \[23.8–38.5\] | 42.7% | +9.9% |
| 90 or more | 243 (81) | 34.2% \[28.5–40.3\] | 27.9% \[22.7–33.8\] | 32.9% | −3.4% |
| 80 or more | 604 (201) | 29.8% \[26.3–33.6\] | 28.1% \[24.7–31.7\] | 28.0% | −10.3% |
| 60 or more | 1,441 (480) | 24.4% \[22.3–26.7\] | 19.8% \[18.0–21.9\] | 24.0% | −13.1% |

For comparison, the base rate on these days was 1.9%. On the tuning days, where the rules were learned, the 95 tier doubled 59.2% of the time and 51.3% in cross-validation; the lower 43.7% on days 5–8 is the expected shrinkage when rules meet new data. The 95 tier was the only one whose simple trade had a positive mean (+9.9% per trade before slippage, against −9.9% for pf-hype-0 at the same count); its median trade still lost, because most signals that fail fall by half. Its doubling rate is higher than pf-hype-0’s at every tier, but only the 60 tier’s difference is significant under the study’s conservative rule (non-overlapping intervals). Signals came only from standard tokens: mayhem-mode tokens almost never reached 80 or more. Removing the price jump at migration to the trading pool left every tier’s rate unchanged, so the result is not an artefact of the switch from curve to pool prices.

**On-chain check of the doublings.** All 201 tier-95 outcomes were re-checked against real trades from Helius (exploratory, 24–25 December 2026). On days 5–8, 44 of 45 recorded doublings were real and one could not be checked, so the rate is 42.7–43.7% rather than 43.7%. On days 1–4, 56 of 58 were real (57.1% rather than 59.2%). Both false doublings came from market values the price feed recorded too low at graduation. The original Study I results are unchanged; this is a separate sensitivity check. The same data also checked the recorder’s prices. On the bonding curve, recorded values were within 0.1% of real trades at 22 of 23 checks. After graduation, the recorded market values matched the price real pool trades went through (median ratio 1.01 across 117 moments). An earlier feasibility check had priced pools by their reserve ratio, but swaps execute at about 1.13–1.22 times that ratio on live pools, so its pool findings were withdrawn.

A score of 95 therefore does not mean a token will double: on unseen data, a little under half did.

**How strict can the rules get?** A further search fitted the strictest rules the tuning days allowed, at minimum signal counts from 10 to 100, and measured each on days 5–8. The strictest rules reached 82–90% in-sample but only 30–34% on days 5–8; the best out-of-sample result was 52% (13 of 25, interval 34–70%). The data therefore support a ceiling of roughly half for the doubling rate of any rule built from these measures. Lower targets are reached more often: of the 95-tier signals on days 5–8, 67% rose 20%, 65% rose 30% and 60% rose 50% within 24 hours, against 44% that doubled.

### 6.5 Telegram calls and X sightings linked to pump.fun tokens (exploratory)

To test whether promotion adds information, posts from the 19 approved Telegram channels for 8–18 December were collected read-only and matched to the recorded tokens by mint or bonding-curve address; the X cohort was matched by mint. Each test buys 60 seconds after the moment its condition became known, so no later information is used.

| Condition (entry 60 s after it is met) | Calls | Reached 2× within 24 h | Days 1–4 | Days 5–8 |
| --- | --- | --- | --- | --- |
| A channel’s first call of the token | 876 | 27.1% \[24.2–30.1\] | 26.4% | 27.8% |
| First call by a low-volume channel | 22 | 31.8% \[16.4–52.7\] | 25.0% | 40.0% |
| A second channel calls within 15 minutes | 234 | 32.1% \[26.4–38.3\] | 25.0% | 39.5% |
| A third channel calls within 15 minutes | 62 | 32.3% \[22.0–44.6\] | 22.9% | 44.4% |

A first version of the multi-channel test bought at the first call and showed 46%; that figure used knowledge of the later call and was withdrawn. Telegram calls perform about as well as the lower pf-hype-1 tiers, and the gain from several channels is not consistent between the two halves of the study. Among pf-hype-1 signals, a Telegram call before the signal did not change the doubling rate (95 tier: 51.6% without, 50.0% with, n = 10). The X data are too thin to judge: X was scanned hourly on free credit, only 2 pf-hype-1 signals had an X sighting first, and no token in the X cohort reached an X hype score of 60.

The X cohort continues to follow tokens beyond pump.fun. Bought at first X sighting, 22.6% of tokens from other Solana launchpads and exchanges doubled within 24 hours (n = 328), against 18.6% of pump.fun tokens (n = 673); samples on Ethereum and Base were too small (n = 10 and 13).

### 6.6 Exploratory trading tests

No simple buy-and-sell rule on pf-hype-1 tier-95 signals made money after costs on unseen days. These tests are *exploratory*: they were run on 24 December 2026 on local copies of Study I data only, are not part of any pre-registered analysis, and do not touch Study III. Code and full results are in `research/exploratory/rule-sets-2026-12/`.

**How fast the move comes.** On days 5–8, with entry 60 s after a tier-95 signal (103 signals), 59% of coins rose 50% before they fell 50%. The median peak came 11 minutes after the signal, and 89% of peaks came within an hour. A rule of sell at +50%, at −30% or after 1 hour averaged −3.1% at low cost and −10.3% at high cost, although its median trade was +46%. A few near-total losses outweigh many modest wins, and only an alert that is acted on within minutes could catch the move.

**Rule grid.** 28 rules were compared on the same signals:

- **Grid (24 rules):** two entries (the standard market buy 60 s after the signal, or a limit buy 20% below the signal price within 4 minutes, only when 70.4–78 SOL was in the curve) × take-profit at +50% or +100% × stop-loss at −10% to −60%, otherwise sell at 24 h.
- **References:** sell at 1 hour, and a scale-out plan (half at +35%, 35% at +100%, a trailing stop on the rest, a −25% hard stop and a 20-minute time exit), each with both entries.

Costs were 1.25% (low) or 5% (high) on each buy and each sale. The winning rule was fixed in advance as the highest average trade at high cost on days 1–4 with at least 30 trades. It was committed before days 5–8 were opened.

| Tier 95, average trade | Days 1–4 (chosen on) | Days 5–8 (unseen) |
| --- | --- | --- |
| Chosen rule: market buy, +100% or −50%, high cost | +15.7% (95% CI +0.4 to +30.9) | −12.4% (−27.7 to +3.3), median −67.9% |
| Same rule, low cost | +25.0% | −5.3% (−21.9 to +11.6) |
| Best of all 12 market-buy grid rules, unseen, high cost | — | −7.7% |
| Sell at 1 hour, high cost | −49.7% | −52.0% |
| Scale-out plan, high cost | −4.5% | −20.5% |

The chosen rule’s design-day profit did not hold up: every market-buy rule lost money on the unseen days at both cost levels, and tier 90+ did worse. The limit-buy entry filled only 4 of 103 unseen signals (69 not filled, 16 gapped more than 35% below the signal, 14 outside the SOL zone) and missed 48 coins that doubled. Its apparent gains came from a single coin whose “dip” was the change in measured price at graduation, followed by a roughly 21-fold rise; the other three trades lost 82–91%.

**Risk-flag filter.** A follow-up asked whether flags known at the moment of the signal could remove the big losers. The safety grade was dropped because it existed for only 17% of signals: it is first checked at 5 minutes of coin age, after most signals. Wallet-based flags (creator sold, bot buyers, top-3 buyer share, sniper share) were not recorded before 18 December. Of the remaining flags, skipping serial creators (10 or more coins) was chosen on days 1–4 by a fixed rule and committed. On days 5–8 it moved the average from −12.4% to −10.8% at high cost. It removed 3 of 44 trades that lost 75% or more and 1 of 44 trades that hit +100%. It neither made the rule profitable nor reliably cut the big losers.

**Limits.** Prices are once-a-minute snapshots, not individual trades. Take-profits are assumed to fill exactly at their level, which flatters the results. Stops fill at the next snapshot, and when a stop and a take-profit trigger in the same minute the stop is counted, which penalises them. The −10% and −20% stops are rough at this resolution. The per-trade re-test below removes these limits. The chosen rule was tested once on the Study III week after its pre-registered analysis, labelled exploratory (Section 8.4); the flag filter was not part of the 25 December plan and was not run.

**Per-trade re-test.** On 25 December 2026 the same 28 rules were re-run on every real trade of the 201 tier-95 coins, fetched free from Helius, at the price each trade actually went through on the curve and in the pool. Stops and take-profits fired only on trades of at least 0.05 SOL, stops filled at the first real sale after a 2 s or 30 s delay, and costs were counted once. A new winner was chosen on days 1–4 by the same rule and committed (dd41990) before days 5–8 were fetched. Days 5–8 had already been viewed, so they are not a clean test. Code and results are in `research/exploratory/per-trade-2026-12/test/`.

| Per-trade data, average trade | Days 1–4 (chosen on) | Days 5–8 (previously seen) |
| --- | --- | --- |
| Per-trade winner: market buy, +100% or −60%, 2 s, high cost | +25.6% (95% CI +10.3 to +40.5) | −4.9% (−20.7 to +10.8) |
| Same rule, 30 s reaction, high cost | +25.3% | −6.2% |
| Same rule, 2 s, low cost | +35.8% | +2.8% (−14.3 to +19.7) |
| Minute-data winner (+100% or −50%), 2 s, high cost | +25.4% | −3.6% |

Per-trade prices were a few points kinder than minute snapshots, because short spikes reach the take-profit between snapshots. Still, no market-buy rule made money on days 5–8 at high cost. Speed barely mattered: 189 of 201 coins later fell to a quarter of the entry price, the median fall from −20% to −75% happened within the same second, and 142 of the 189 lost at least half the entry price in a single transaction. The −60% stop therefore filled at about −85% on average at either speed. Re-pricing each +100% take-profit as a market sale 2 s or 30 s after it triggered gave the same price at the median, so the take-profit assumption does not drive the result (a check added after the results were seen). Leaving out the 17 busiest coins, where a fetch cap was hit, made results worse. Ignoring trades under 0.05 SOL moved averages by under 1 point. On this evidence neither a person nor a bot could have made money reliably; a bot with low costs roughly broke even.

**Who makes the crash sale.** A follow-up on 25 December 2026 traced the wallets behind these crashes from on-chain balances, transfers included. On days 1–4, 68 of 98 coins had a one-transaction crash. In 43 of them the seller was already a top-5 holder at the signal, and in 33 it was the largest holder. Six wallets made 24 of the 68 crash sales, each holding roughly 40–75% of supply at the signal. In 25 coins the seller’s tokens were bought in a transaction the creator signed. Big holders were the norm: at the signal the largest holder had a median of about 50% of supply and the top 5 about 75%, in coins that crashed early and in coins that doubled first alike. A warning chosen in advance from 28 allowed rules (the creator holds 15% or more) did no better than chance on days 1–4, and on days 5–8 (previously seen) its flagged coins crashed early 48.3% of the time against 48.5% for all coins. There is no evidence for a “one wallet could crash this” warning that tells early crashes apart, so that warning was dropped and will not be run on Study III. On days 5–8, 11 of 74 one-transaction crash sales were made by wallets that had already made one on days 1–4. The 15 wallets that made the crash sell in two or more Study I coins were frozen in a checksummed list for a single exploratory check on the Study III week; 10 of them are marked as possibly shared (other accounts paid for transactions they signed) and are not treated as one person. No further tests are run on Study I data. Code and results are in `research/exploratory/crash-wallets-2026-12/`.

## 7. Study II: 90-Day Telegram Retrospective

Study II graded every contract-address call made by 19 public Telegram call channels over the 90 days to 9 December 2026. Results are in Sections 7.5 and 7.6. They are exploratory: the channel measures were checked between the two halves of the period, not on a separate held-out period.

### 7.1 Design

1. **Reader.** A read-only Telegram client signed in with a user account. It reads public channel history and never posts, reacts or joins private groups.
2. **Channel selection.** Candidates come from Telegram's public search, from channels the operator names, and from channels that approved channels forward or link to. Each candidate is profiled (subscribers, age, posting rate, share of posts containing a contract address, and Telegram's own scam or fake labels). The final list is approved before any outcome is computed.
3. **Call extraction.** Contract addresses are read from message text, links (pump.fun, DexScreener, GMGN, Photon and similar) and trading-bot buttons. A *call* is a channel's first post of a given token; repeats are kept separately.
4. **Address resolution.** Each address is checked on chain. A token mint is used directly. A pool or bonding-curve account is mapped to the token it trades.
5. **Grading.** Entry is the price 60 seconds after the post. Outcomes follow Section 4.3. Two further measures are recorded: the price change in the hour *before* the call (to identify late calls) and the minutes from call to peak (very fast peaks are consistent with pump-and-dump activity).
6. **Live monitoring.** After the retrospective, the approved channels are followed in real time, including edits and deletions.

### 7.2 Feasibility results

| Question | Result |
| --- | --- |
| Can 90 days of public channel history be read? | Yes. About 100 posts per second, with no rate-limit pauses, across three test channels |
| Does public search find call channels? | Yes, about 20 broadcast channels per batch of searches. Filtering is essential: of the three largest, one returned no posts and one posted no contract addresses in 90 days |
| Is minute-level price history available? | Yes, from GeckoTerminal, for bonding-curve pools and for graduated DEX pools, back at least 90 days |
| Share of sampled calls with a price within 30 minutes of the call | 8 of 10 |

### 7.3 Finding: channels post pool addresses as often as token addresses

In the feasibility sample, 6 of 10 posted addresses were not token mints. They were PumpSwap, Raydium or Meteora pool accounts, or pump.fun bonding-curve accounts. Treating these as token addresses would have lost roughly half of all calls. Resolving each address by its on-chain owner program (Section 7.1, step 4) recovered them. Calls whose token has no trades near the call time are counted as "no price" in coverage figures rather than dropped.

### 7.4 Channel discovery and inclusion

The Study II rules, including the inclusion criteria and the late-call and spike-and-dump definitions, were fixed in the protocol on 9 December 2026, before any call was graded. A channel qualifies if it carries no Telegram scam or fake label, posted in the last seven days, made at least 10 calls in the last 30 days, and has calls in at least 15% of its posts.

| Stage | Channels |
| --- | --- |
| Found by 24 public searches and one level of snowball | 144 |
| Inactive (no post in 7 days) | 90 |
| Active but too few calls | 35 |
| **Meeting all criteria** | **19** |

The qualifying channels fall into two distinct groups, separated by a fixed rule of 50 calls a day, and are graded and reported separately:

- **High-volume feeds (7 channels, 66 to 368 calls a day).** At this rate the channels appear to repost trending tokens mechanically. They serve as a baseline of what an indiscriminate caller achieves, and are graded on a random sample of their calls.
- **Low-volume callers (12 channels, 0.5 to 17 calls a day). These post far less often** and range from 147 to about 104,000 subscribers. Their full 90-day histories are graded.

**Pipeline check.** Before the full pull, eight real historical calls were graded end to end. All eight were graded, including three posted as pool addresses and traced to their tokens, and prices were joined across the bonding curve and later DEX pools. During this check GeckoTerminal limited requests below its documented rate. The price fetcher was changed to 20 requests a minute with a 60-second back-off.

Channel names are withheld in this report until results have been reviewed.

### 7.5 Results

*Exploratory.* These results describe 90 days of history (to 9 December 2026) and were not tested against a held-out period. Intervals are Wilson 95% intervals. Channels are labelled C (low-volume caller) and F (high-volume feed); names are withheld until results have been reviewed. No channel is described as a scam; patterns are reported as risk signals observed.

**Coverage.** 9,120 calls were processed across 19 channels and 8,368 were graded (92%); the rest had no trade near the call time. Applied to the full 90-day histories, the fixed 50-calls-a-day rule placed 11 channels in the low-volume group and 8 in the feed group (the discovery-stage estimate in Section 7.4 was 12 and 7). Each feed was graded on a fixed random sample of up to 300 calls.

| Measure | Low-volume callers (6,469 graded calls) | High-volume feeds (1,899 graded calls) |
| --- | --- | --- |
| Reached 2× within 24 h | 33.5% \[32.4–34.7\] | 29.6% \[27.6–31.7\] |
| Reached 5× within 24 h | 8.4% \[7.7–9.1\] | 9.4% \[8.1–10.8\] |
| Reached 10× within 24 h | 2.8% \[2.5–3.3\] | 4.6% \[3.7–5.6\] |
| Collapsed by 24 h (worth under 0.1× entry) | 48.0% \[46.8–49.2\] | 32.7% \[30.6–34.8\] |
| Late call (price had already doubled in the hour before the post) | 48.9% \[46.9–51.0\] of 2,324 calls with a price an hour earlier | 35.5% \[31.6–39.5\] of 558 |
| Spike-and-dump pattern (peak of at least 1.5× within 5 minutes, then below 0.5× at 1 hour) | 7.5% \[6.9–8.2\] | 7.8% \[6.7–9.1\] |

Across all graded calls, the median call reached a peak of 1.50× entry within 24 hours, but was worth 0.14× entry at 24 hours.

| Channel | Graded calls | Reached 2× | 5× | 10× | Median value at 24 h | Collapsed by 24 h | Spike-and-dump | Median minutes to peak |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | 47 | 40% \[28–55\] | 8% | 0% | 0.03× | 92% | 15% | 4 |
| C2 | 732 | 38% \[34–41\] | 11% | 3% | 0.08× | 62% | 18% | 4 |
| C3 | 996 | 37% \[34–40\] | 10% | 4% | 0.06× | 67% | 8% | 5 |
| C4 | 3,588 | 34% \[32–35\] | 8% | 3% | 0.12× | 47% | 7% | 13 |
| C5 | 583 | 31% \[28–35\] | 5% | 2% | 0.35× | 30% | 5% | 19 |
| C6 | 120 | 30% \[22–39\] | 6% | 3% | 0.70× | 12% | 0% | 207 |
| C7 | 58 | 28% \[18–40\] | 2% | 0% | 0.66× | 21% | 0% | 137 |
| C8 | 56 | 25% \[16–38\] | 5% | 2% | 1.02× | 0% | 0% | 639 |
| C9 | 160 | 20% \[14–27\] | 2% | 1% | 0.49× | 19% | 0% | 169 |
| C10 | 107 | 19% \[12–27\] | 6% | 2% | 0.61× | 32% | 1% | 197 |
| C11 | 22 | n too small |  |  |  |  |  |  |
| F1 | 136 | 37% \[29–45\] | 9% | 3% | 0.05× | 87% | 10% | 4 |
| F2 | 288 | 35% \[30–40\] | 15% | 8% | 0.35× | 23% | 4% | 24 |
| F3 | 291 | 32% \[27–38\] | 11% | 6% | 0.08× | 58% | 11% | 5 |
| F4 | 293 | 29% \[24–34\] | 10% | 3% | 0.29× | 7% | 15% | 1 |
| F5 | 280 | 27% \[22–32\] | 6% | 4% | 0.47× | 38% | 1% | 57 |
| F6 | 279 | 26% \[22–32\] | 9% | 5% | 0.43× | 35% | 2% | 37 |
| F7 | 298 | 26% \[21–31\] | 6% | 3% | 0.36× | 6% | 11% | 1 |
| F8 | 34 | 26% \[15–43\] | 6% | 3% | 0.04× | 76% | 21% | 7 |

F8 had prices for only 34 of its 300 sampled calls (11%), so its figures may not represent its calls as a whole.

**Observations.**

- **A touch of 2× is common and is not the same as a profit.** About one call in three reached 2× at some minute within 24 hours, in both groups, yet the median call had lost 86% of its entry value by 24 hours. The 2× figure uses the highest one-minute price and ignores fees and slippage, so it overstates what a follower could capture.
- **Low-volume callers did not outperform the feeds on large moves.** Their calls reached 2× slightly more often (33.5% against 29.6%), but reached 10× less often (2.8% against 4.6%) and collapsed more often (48% against 33%).
- **Late calls are frequent.** Where a price an hour earlier was available, about half of low-volume calls came after the token had already doubled.
- **Fast peaks go with collapse.** The channels whose calls typically peaked within about five minutes (C1, C2, C3, F1, F3) also had the highest collapse rates (58–92%) and the lowest 24-hour values. Channels whose calls peaked hours later (C6–C10) held value far better (median 0.49× to 1.02× at 24 hours), but rarely produced 5× or 10× moves.
- **Risk signals observed.** The spike-and-dump pattern was most frequent in C2 (18%), F8 (21%, small sample), C1 and F4 (15% each). This is a price pattern consistent with coordinated selling into a call; it does not by itself show intent. Links to the posts concerned will be added after review.

**Limits.** There is no comparison group of uncalled tokens at the same age, so these figures describe channels and do not measure whether a call adds information. They are not comparable with the Study I base rate, which enters every token at five minutes old. Entry is the price 60 seconds after the post; a follower acting more slowly would usually do worse after fast peaks.

### 7.6 Telegram trust engine (exploratory)

The Study II calls were used to build three measures (version tg-trust-2): a Channel Trust Score for each channel, a Call Risk score for each call using only what is known when the call is posted, and a Telegram hype score for each token (distinct channels calling it, weighted by their trust). Channel rates are pulled toward the all-channel average by the weight of 50 calls, so a channel with few calls is not over- or under-rated.

**Which channel habits persist.** The calls were split at their median time (17 October). For each measure, channels were ranked on the first half and their second-half results compared.

| Channel measure | Rank correlation, first half vs second half | Later calls, channels high on the measure | Later calls, channels low on it |
| --- | --- | --- | --- |
| Calls that reached 2× | −0.02 | 32.1% reached 2× | 27.8% |
| Calls that collapsed (90%+ loss in 24 h) | 0.67 | 48.7% collapsed | 14.7% |
| Late calls (price already doubled in the hour before) | 0.95 | 47.0% late | 16.3% |
| Spike-and-dump pattern | 0.89 | 7.2% | 2.0% |

A channel’s past doubling rate did not predict its later doubling rate, while collapse, late calling and spike-and-dump behaviour were stable. A first version of the trust score that included the doubling rate failed the check (channels it rated higher had later calls that doubled less, 26% against 33%) and was replaced. The Channel Trust Score therefore uses only the persistent measures (collapse 35%, late calls 30%, spike-and-dump 25%, audience 10%), with Telegram’s own scam or fake label capping it at 10. The doubling rate is shown alongside for information, with that caveat.

**Check without hindsight.** Trust learned on the first half was applied to second-half calls.

| Second-half calls | Calls | Collapsed (90%+ loss) | Spike-and-dump | Reached 2× |
| --- | --- | --- | --- | --- |
| Channels in the top half by trust | 634 | 28.4% | 1.9% | 26.3% |
| Channels in the bottom half by trust | 3,176 | 48.4% | 7.4% | 32.4% |
| Call Risk under 20 | 3,286 | 36.6% |  | 30.1% |
| Call Risk 20 or more | 896 | 65.4% |  | 34.5% |

Call Risk gives points for the calling channel’s record, a red token safety grade and paid-promotion wording. A price rise before the call is shown to the user but given no points, because on its own it did not predict collapse (34.4% against 42.8% for all calls). The trust measures describe risk, not opportunity: channels with weaker records called tokens that collapsed more often but doubled slightly more often, consistent with more volatile picks.

Channel results are labelled exploratory and anonymised. Wording follows the protocol: “risk signals observed” with evidence, never an accusation. A live listener, which scores calls as they are posted and detects deleted posts, is described in 7.7.

### 7.7 Dashboard and live Telegram listener (live since 18 December 2026)

The research results are now shown in the product, with every number traceable to a test described in this report.

- **Hype signal on each pump.fun coin.** The live recorder computes pf-hype-1 for every coin it follows. Each coin shows its tier, the tier’s conditions in plain words (each marked met or not), the highest tier it has reached, and that tier’s doubling rate on Study I days 5–8, labelled a first estimate because those days were viewed during design (Section 6.4). A list of the strongest current signals sits at the top of the Pump.fun tab.
- **Who is buying.** The wallet summary from on-chain trade events (buyers, top-three share, early snipers, creator sales, bot wallets) is shown as evidence. It is labelled as not part of the score until Study III tests it.
- **Telegram calls.** A listener reads new posts from the 19 channels every minute through Telegram’s public web preview of each channel (the page anyone can open without an account), so it uses no Telegram login, phone number or session. It scores each call with tg-trust-2, keeps 48 hours of calls per token, and re-reads recent calls every 30 minutes to mark posts the channel deleted. Being a public page reader, it cannot post, join or react. Calls are also written to the research store for later study. Posts older than 30 minutes when first read are ignored, so history is never counted as a live call.
- **Channel trust page and methodology page.** Channel cards show the score breakdown and observed risk signals, labelled anonymously unless channel names are switched on. The methodology page labels the pf-hype-1 figures as a first, not fully clean test and states that Study III is pending.
- **Access.** Channel trust scores follow the same plan rule as Safety Scores and are enforced on the server.

During testing it was found that pump.fun withdrew the public coin-list endpoint the Pump.fun tab relied on (HTTP 404 from 18 December). The tab now takes its coins from the research recorder, which follows every new coin directly from the launch feed. A local test showed 134 coins with live signals, and the listener recorded fresh calls within minutes. All 64 automated tests pass.

The dashboard went live on 18 December 2026. Each deploy restarts the recorder; the four restarts during Study III are logged as incidents, and tokens under one hour old at each restart are excluded from the wallet analysis.

Later that day the dashboard wording was corrected to match this report. Safety grades now read “No red flags” or “Red flags”, so a green grade is no longer shown as safer. The safety filter hides red results only. Channel trust is described as a record of call behaviour, not of picking winners.

## 8. Study III: Forward Test of pf-hype-1

On fresh tokens, pf-hype-1’s top tier doubled within 24 hours 31.6% of the time, about twenty times the base rate, but no more often than the original score, pf-hype-0. The pre-registered success rule was therefore half met: better than chance, not shown better than pf-hype-0.

### 8.1 Setup

Study III was registered on 18 December 2026, before any of its data existed (Appendix B). It covers tokens created from 18 December 06:00 to 25 December 06:00 UTC, each followed for 24 hours, and was analysed once after the follow-up ended at 06:00 UTC on 26 December. The analysis code, and the details the protocol left open (the exact window, the wallet rules and the Telegram linking), were committed before any Study III data was examined (commits 8adec1c and 044eb65). The primary score is the one the recorder wrote live; entry is 60 seconds after the signal.

- **Sample.** 128,148 tokens were created and 113,683 (88.7%) were complete. 14,459 were excluded because their 24 hours overlapped one of the four restarts on 18 December (incidents 1–4, Section 7.7). Six had no 24-hour checkpoint.
- **Data check.** In the final read-only pull, every file matched the server’s SHA-256 and every data file had only grown since the previous copy. Both backups were updated and re-checked. Files already removed from the server matched the sizes it had recorded serving, and matched their archived copies byte for byte.

### 8.2 Results

Every rule beat the base rate and none beat pf-hype-0.

| Rule | Signals | Doubled within 24 h | Rose 50% | pf-hype-0, same count: doubled | Difference from pf-hype-0 |
| --- | --- | --- | --- | --- | --- |
| pf-hype-1 95+ (live) | 76 | 31.6% (22.2–42.7) | 53.9% | 30.5% (24.9–36.7) | not significant |
| pf-hype-1 90+ (live) | 158 | 29.7% (23.2–37.3) | 46.2% | 30.5% (24.9–36.7) | not significant |
| pf-hype-1 80+ (live) | 773 | 27.8% (24.8–31.1) | 40.6% | 25.2% (22.9–27.7) | not significant |
| C1 strict rule | 23 | 34.8% (18.8–55.1) | 56.5% | 30.5% (24.9–36.7) | not significant |
| C2 operator rule | 49 | 22.4% (13.0–35.9) | 51.0% | 30.5% (24.9–36.7) | not significant |
| All tokens at 5 minutes | 113,683 | 1.5% (1.4–1.6) | 2.2% |  |  |

Ranges are Wilson 95% intervals. The pf-hype-0 column takes its highest-scoring tokens, at least as many as the rule signalled; ties at its score steps make that 233 tokens for the first, second, fourth and fifth rows and 1,242 for the 80 tier.

**What went against the score.**

- **The Study I estimate did not hold.** The 95 tier doubled 43.7% on Study I’s days 5–8 (Section 6.4) and 31.6% here. pf-hype-0 stayed at about 30% in both studies (30.7%, then 30.5%). The Study I figure came from days that had been viewed during design.
- **Few signals.** The 95 tier gave 76 signals, about 11 a day, below the 100 that Study I required before calling a lift.
- **Buying every signal lost money.** Selling at 2× or −50%, else at 24 hours, with 2% cost each side, the 95 tier’s mean trade was −32.2% and its median −84.0%. Every rule had a negative mean.
- **Most doublers dipped first.** 75% of 95-tier doublers fell below entry before doubling, and 21% fell 50% or more.
- **Days and token types.** The 95 tier doubled 26.2% on days 1–4 (42 signals) and 38.2% on days 5–7 (34). Only one signal was a mayhem token.

**The live and recomputed scores differ.** Recomputing pf-hype-1 from the recorded rows gives 150 tier-95 signals; the live score gave 76, all among those 150. Each of the other 74 fired on the token’s first snapshot, taken about 62 seconds after launch. There the offline code compares the price with the launch price. The live recorder, finding no snapshot from a minute earlier, compares it with the current price, so the one-minute rise reads 1× and the rule cannot hold. The recomputed 95 tier doubled 29.3% (22.6–37.1), also not significantly different from pf-hype-0, so the conclusion is the same either way. 13 of the 150 recomputed signals and 1 of the 76 live ones came from coins with recorder artefacts (Section 8.5).

### 8.3 Secondary results

Neither wallet rule separated winners among tier-95 signals, but an early buy by a listed wallet marked tokens nearly three times as likely to double among tokens already moving at 5 minutes.

- **Buyer-wallet rules.** Both were learned on days 1–4, committed (cceff54), and measured once on days 5–7 (721f9a4).
  - A list of 499 wallets was built. Each made its first buy within 5 minutes of launch in at least 3 days 1–4 tokens that doubled, and in at least half of the tokens it bought that early. Creators were excluded.
  - The best wallet-summary rule was “the creator has sold no more than 44.2 SOL”.
  - On tier-95 signals, tokens passing the summary rule doubled 43.3% (13 of 30) and those failing it 0 of 4. With a listed wallet’s buy before the signal, 35.7% (5 of 14) doubled; without, 40.0% (8 of 20). Both intervals overlap.
  - Among the 4,376 tokens at least 10% along the curve at 5 minutes, those with a listed wallet’s early buy doubled 23.0% (148 of 643), against 8.1% (303 of 3,733), and the intervals do not overlap. Tokens with more early buyers are more likely to include a listed wallet, so this figure alone does not separate the two. Matched on the number of early buyers (Section 8.5), the gap shrinks to 20.3% against 13.1% (risk ratio 1.48, 95% range 1.12–1.97).
- **Telegram calls** (descriptive). The 19 channels were pulled read-only after the window; 938 complete tokens were called (d977bfa).
  - Buying 60 seconds after the first call: 22.4% of 916 doubled.
  - Buying at a second channel’s call within 15 minutes of the first: 29.4% of 187.
  - Only 5 tier-95 signals had a call before the signal, and 1 of them doubled.

Code and outputs are in `scripts/study3-analyze.ts`, `scripts/study3-wallets.ts`, `scripts/study3-telegram.ts` and `data/analysis/study3-*.md` (result commit 90ec81e).

### 8.4 Exploratory checks on the Study III week

Neither exploratory check changed the picture: the locked trading rule lost money, and the repeat crash wallets were almost absent. Both checks planned in Section 6.6 were run once each on the 76 tier-95 signals, after the pre-registered result was committed.

- **Per-trade test of old-TP100-SL60** (commit 217e5dc). Every trade of the 76 tokens was fetched from Helius.
  - At the headline settings (2-second reaction, tiny-trade filter on, 5% cost each way), 75 trades won 33% of the time. They averaged −29.5% (95% range −47.5% to −11.8%), with a median of −77.3%.
  - Every speed, filter, cost and busy-token variant lost money on average; the best upper bound was +1.3%. On Study I days 5–8 the same rule averaged −4.9%.
  - 70 tokens fell to a quarter of the entry price or lower, and 46 of them lost at least half the entry price in a single transaction. A −50% stop at 2 seconds filled at a median of 12% of the entry price.
- **Repeat crash wallets** (commit 1183998). The frozen list of 15 wallets matched its checksum before use.
  - A listed wallet held tokens at the signal in 9 of 76 tokens. In all 9 this was one wallet holding a negligible amount (under 0.001% of supply).
  - In one of the 9, a wallet marked possibly shared also held 69.8% of supply. It made that token’s crash sale about 8 hours after entry, after the take-profit had been reached.
  - With a listed wallet present, 7 of 9 tokens had a one-transaction crash, against 39 of 67 without; early crashes were 5 of 9 against 43 of 66. The intervals overlap, so there is no evidence either way.
  - Balances are approximate for 11 tokens whose history before the signal exceeded 10,000 transactions.
- **Credits.** The two checks used 116,790 Helius credits against estimates of 106,998 and 33,747 (each with a 5% margin, after count passes). The total since the work began is 593,647 of the 900,000 set as the limit.

### 8.5 Version 2 design study on the Study III week (exploratory)

No version 2 rule passed the decision rule fixed in advance, so the trading signal should stop and Section 4.6 applies. The Study III week served as design data: days 1–4 to find ideas, days 5–7 to check them. Days 5–7 had been partly seen, so they were not a clean check. Definitions were committed before any result (research/exploratory/v2-2026-12, c9d33b1 to b0e6e08). The coins created from 27 December 00:00 UTC are locked and were never read.

**Why the signal is late.** Tier 95 fires at a median age of 1.5 minutes, after a median 11.8× rise from launch. 40 of its 150 signals (26.7%) had already reached their 24-hour high by the buy. Loosening its conditions adds coins but does not fire earlier, because the first once-a-minute snapshot already passes. Checked every second on real trades, the rules fire only 34 s (tier 95) or 43 s (the 50 SOL version) earlier, with the price still up 9–12×. This best case still lost money at low cost, whether bought 5 s later by a bot or 60 s later by a person.

**Buying pressure.** Net buying and more buyers than sellers held at the signal itself in almost every coin, so neither filter changed the result. In 18 of 38 one-transaction crashes (47%), net buying held in the minute right before the big sell.

**What set winners apart.** Against matched coins that did not win, winners showed:

- more buying in the minute before the run (score 0.64–0.68, where 0.50 means no difference);
- creators with fewer coins;
- a bigger creator launch buy;
- more concentrated, less bot-driven buying.

Telegram calls made no difference. The effects are modest. The smart-wallet gap (23.0% vs 8.1%) shrinks to 20.3% vs 13.1% among coins with the same number of early buyers (risk ratio 1.48, 95% range 1.12–1.97).

**Rules checked.** 80 candidates were tried on days 1–4, and none made money even at low cost. The three best were committed before the check. On days 5–7 none beat both tier 95 and pf-hype-0 while making money at low cost.

| Rule (fixed on days 1–4) | Days 5–7 trades | Win rate | Avg trade, low cost | Beats tier 95 (21.0%) | Beats pf-hype-0 | Passes |
| --- | --- | --- | --- | --- | --- | --- |
| 50 SOL version + average buy ≥ 2.11 SOL | 14 | 28.6% | +5.5% | yes | no (38.5%) | no |
| 50 SOL version + top-3 buyers’ share ≥ 0.18 | 74 | 23.0% | −24.2% | yes | yes (21.1%) | no |
| 50 SOL version + top-3 buyers’ share ≥ 0.67 | 47 | 27.7% | −5.1% | yes | yes (25.9%) | no |

In all, 170 versions were tried.

**Recorder artefacts.** For 185 coins the recorder read an account that was not the coin’s bonding curve, which gave impossible snapshot values. They include 13 of the 150 tier-95 signals and 1 of the 76 live Study III tier-95 signals. Re-running without them, with the selection redone and committed first, gave the same verdict. A fix belongs in the recorder; no code was changed.

**Clean-test size and credits.** No clean test is due. For reference, at about 21 signals a day, a clean test can detect a 15-point win-rate gap in 7 days, 10 points in 14 days and 7 points in 28 days. The gaps seen on days 5–7 were 2–5 points. Helius credits used: 795,827 of the 900,000 limit.

### 8.6 Audit of the research work, and a final rule search (26 December 2026, exploratory)

An audit found no error in the Study III result, but it found a gap in version 2. The audit changed no committed result (research/exploratory/audit-2026-12, commit 9386a7f).

- **Rerun from the raw files.** An independent script that follows a written guide and uses none of the project’s code reproduced tier 95 (24 of 76, 31.6%), pf-hype-0 (71 of 233, 30.5%) and the base rate (1,713 doubled, 1.5%).
- **pf-hype-0 “at the same count”.** It admits every coin tied at its threshold, so tier 95’s 76 signals were compared with 233 pf-hype-0 coins.
- **Mayhem coins (62% of complete coins) have no usable recorded price.** Their median recorded market cap at half-full curve is 0.78 SOL, against 67 SOL for standard coins. This does not affect the tier 95 and pf-hype-0 comparisons, which pick no mayhem coin among the 233. Against standard coins alone the base rate is 2.3%. It does affect version 2 Part 3: 89% of its winners were mayhem coins, so its clue ranking, and the clues Part 4 could use, mostly describe unusable prices. Parts 3 and 4 therefore do not rule out a clue-based rule on standard coins.
- **Listed wallets.** Among standard coins on days 5–7, coins with a listed wallet doubled 23.2% of the time, against 12.4% without; the published 23.0% against 8.1% mixed coin types.
- **More recorder artefacts.** A second impossible-value coin among the 76 live signals was missed by the artefact cut-off. 73 addresses have repeated create events; the loader keeps the last, which moves 5 coins out of the window but changes no headline figure.

**Final rule search.** In response, a data file of Study III days 1–4 was built (commits 9386a7f and 65e500b). It holds standard coins only, one row per coin at ages 1–60 minutes, clues known at that moment and 1-hour trade results. Another analysis will look for one rule on it.

The test was fixed before any rule exists. The rule runs once on days 5–7 and passes only if it beats tier 95 and pf-hype-0 at exactly the same count, makes money at low cost, and makes at least 30 trades. If it passes, it gets one test on the locked coins; if it fails, the trading-signal work ends.

**Result: the rule failed, and the trading-signal work has ended.** The rule was found on days 1–4 after about 60,000 simple rules and 5 models were tried there. It bought a coin at its first row with a market cap of 200–411 SOL, at least 11 buyers, and snipers making up at least 8% of buyers. On days 1–4 it gave 77 trades, 35.1% wins and +9.5% per trade at low cost.

On days 5–7, run once on 19,193 standard coins, it made 39 trades:

- **Win rate:** 28.2% (95% range 16.5–43.8%).
- **Average per trade:** −10.5% at low cost (−33.8% to +12.9%) and −17.1% at high cost.
- **A (tier 95), on the same coins:** 60 trades, 21.7% wins, −28.0% at low cost.
- **pf-hype-0 at exactly 39 trades:** 28.2% wins, −7.9% at low cost.

The rule did not beat pf-hype-0’s win rate and lost money at low cost, so it failed two of the four conditions. As fixed in advance, the locked coins were not opened. Before the run, a check confirmed that the buyer and sniper counts were the recorder’s live values at each moment, not later information. The same pattern as the earlier studies held: a rule chosen from many tried on past days lost most of its edge on new days.

## 9. Discussion and Limitations

The design reduces the usual sources of bias in memecoin performance claims, but it cannot remove them all. The following limitations apply to every result in this report.

### 9.1 Study I

- **Short, single period.** About one week covers one market regime. Results may not hold in different conditions.
- **Unmatched base rate.** The base rate buys every token at five minutes old, including thousands already inactive. Signal tokens are bought when the signal fires, when they are active by definition. Part of the measured lift may therefore mean “active tokens beat inactive ones”. The single-input comparisons address this only in part; a comparison with tokens matched on age and market value is planned as an exploratory analysis.
- **Snapshot spacing.** Snapshots are one minute apart for the first hour and five minutes apart after that. Very brief spikes can be missed, so maximum multiples are understated.
- **X sample.** X scans run hourly within a limited free budget. The X cohort is small and contains only tokens that were already being discussed, so X results are labelled "early, small sample".
- **Third-party data.** The launch feed, public RPC and DexScreener are free external services. Their outages appear as logged gaps and reduce coverage.
- **Recorder curve-address artefacts.** For some coins the recorder saved an address that was not the coin’s bonding curve, so their snapshots show impossible values (up to 10.7 billion SOL in the curve; a curve graduates at about 85 SOL). 185 complete Study III coins are affected, including 13 of the 150 recomputed tier-95 signals and 1 of the 76 live ones. Re-running version 2 without them gave the same verdict (Section 8.5). The recorder does not yet check the curve address; fixing that is a code change, not yet made.
- **Broad rug definition.** Study I did not track individual wallets, so rapid falls on the curve are labelled "inferred dump" rather than attributed to a holder. Any fall of more than 90% within an hour of the peak counts as a rug, which can also be ordinary price action. Rug rates are therefore likely overstated, and the safety-grade comparison is affected in the same way. Inferred dumps will be reported separately where the recorded fields allow.
- **Selling costs.** Trade results include 2% per side but no slippage. Slippage on a token that has just risen several-fold can be large, so the +9.9% mean for the pf-hype-1 95 tier is an upper bound.
- **Finding coins is not the same as trading them.** The exploratory trading tests (Section 6.6) found no simple exit rule that made money after costs on unseen days. The best rule on days 1–4 fell from +15.7% to −12.4% on days 5–8 at 5% cost per side, and a re-test on every real trade gave the same answer (+25.6% to −4.9%). Most peaks come within minutes and the losing trades lose nearly everything, so pf-hype-1 is best read as an alert to act on quickly, not a trading system. The version 2 study on the Study III week (Section 8.5) found the same: no rule made money, even with the signal checked every second.

### 9.2 Study II

- **Deleted posts.** History shows only posts that still exist. Channels that delete failed calls will look better than they were. Live monitoring corrects this only from the date it starts.
- **Survivorship.** Only channels that still exist can be studied.
- **Selection.** Channels were chosen by the investigators, although by stated criteria and before outcomes were computed.
- **Price gaps.** Some tokens have no trades near the call time. They are counted as "no price", not dropped.
- **Public channels only.** Private and paid groups are outside scope.

### 9.3 Interpretation

Nothing in this report is financial advice. Past results do not predict future results. A statistically significant lift shows that a score separated better from worse tokens in the period studied; it does not guarantee profit.

## 10. Conclusion and Future Work

The aim of this work is a pump finder: software that flags newly launched tokens before they rise sharply. On that aim the evidence is positive. Early on-chain activity, chiefly buy inflow and price velocity, picks out tokens about twelve times as likely to double within 24 hours as the average token. The revised score pf-hype-1 reached about 44% at its top tier on Study I. On fresh tokens in the pre-registered Study III, its top tier doubled 31.6%, against 1.5% for all tokens and 30.5% for the original score at the same count, so the revision added nothing measurable. A version 2 design study found no rule worth a clean test. Every candidate lost money, even on the days it was designed on, and firing earlier did not help. Under Section 4.6 of the protocol, HypedCoin therefore stops marketing hype prediction and turns to safety and legitimacy, including Telegram scam detection.

Two limits shape how the finder should be presented. First, the ceiling: no rule built from these measures doubled much more than half the time on new days, and on Study III’s fresh tokens the best did so about a third of the time, so the product should show a probability with its track record, never a promise. Second, capture: many flagged tokens jump, then fall by half before doubling, so a simple follower lost money in the median case. The finder’s value lies in what it surfaces and how early, not in a trading rule.

Two results support the product around the finder. The red safety grade worked as a warning. Telegram channels’ risk habits (collapses, late calls, spike-and-dump patterns) persisted over time while their hit rates did not, so Telegram calls are treated as context around a signal, not as the signal itself. The pre-study checks also found that feed-reported launch values are wrong for almost all new tokens, which would mis-measure early price movement in any study relying on them.

Remaining work, each stage to be documented here:

1. Study III was analysed once on 26 December 2026 (Section 8). The version 2 design study (Section 8.5) found no rule that passed its decision rule, so the trading signal stops and the product follows Section 4.6. Matched on the number of early buyers, the listed-wallet effect shrinks to a risk ratio of 1.48. If the signal is ever revisited, first fix the recorder’s first-minute comparison and add a check that each coin’s curve account really is its bonding curve. Any new rule would then need a forward test on unseen coins.
2. Coins created from 27 December 2026 00:00 UTC are locked: they are pulled and checksummed, but not read. No clean test is due, because no version 2 rule passed; the locked days stay unread in case a new rule is ever proposed. Under the approval of 26 December, a finished day is removed from the server once it is a full day old and matches both backups; the current day is never removed.
3. Final rule search (Section 8.6): done, and the rule failed on days 5–7. As fixed in advance, the trading-signal work has ended, and the locked coins were not used for it.
4. The two exploratory checks on the Study III week, the per-trade winner (old-TP100-SL60) and the repeat crash-wallet check, were each run once (Section 8.4). No further tests are run on Study I data, which has been used too often for new findings to be trustworthy.
5. Compare signal tokens with tokens matched on age and market value, to confirm the lift is not simply active tokens beating inactive ones (exploratory).
6. Describe what happens after a signal: how high, how fast, and how often a token rises 50% before it falls by half (exploratory, history only; done for Study I in Section 6.6, including per-trade crash timing).
7. Test which Telegram channels move prices at the moment of a post, against the same coins at other times and against similar new coins (exploratory, under way).
8. Report inferred dumps separately from other rugs and repeat the safety-grade comparison (exploratory).
9. Run a separate X follow-up with more frequent searches, replacing the early X figures.
10. To show holdings live, have the recorder save every trade’s wallet, token amount and side from creation (curve and pool), holder shares at each snapshot (largest holder, top 5, creator), who signed each buy, and token transfers. Today it saves only each wallet’s first buy in SOL. This would describe who holds a coin; Section 6.6 found it does not on its own predict an early crash.

## Appendix A. Protocol Amendments

Every change to the frozen protocol, newest first. No amendment was made after any held-out outcome data had been examined. Amendment 5 ran the analysis script on the tuning days only, to settle conventions before the held-out run.

| No. | Date (UTC) | Change | Reason | Effect on definitions |
| --- | --- | --- | --- | --- |
| 6 | 15 Dec 2026, 22:20 | One replacement held-out day is added under unchanged rules: Day 8 (16 Dec 00:00 to 17 Dec 00:00 UTC, each token followed for 24 hours). The held-out set becomes Days 5–8; tokens whose 24-hour window overlaps the outage (15 Dec 16:03 to 22:16 UTC) are excluded under the existing incident rule. The held-out set is still analysed once, after 18 Dec 00:00 UTC | The recorder's storage volume filled and the recorder stopped for about 6 hours. Day 6 is partly incomplete and Day 7 has almost no token with a complete 24-hour follow-up. Copied files were deleted from the server only after their sizes matched the local copies exactly, and recording resumed. Written before any held-out outcome was examined | None. Expected held-out sample about 32,000 complete tokens (planned: about 37,000) |
| 5 | 15 Dec 2026, 01:00 | Analysis rules fixed before the held-out days are analysed: a token is complete when tracked to its 24-hour checkpoint and clear of documented tracking incidents (launch-feed interruptions affect discovery only); entry and horizon conventions; the score is compared with each of its own components at matched signal counts; a liquidity pull must persist to the end of the window; a secondary split for entries of at least 1 SOL; the held-out analysis waits until Day 7 tokens complete their 24-hour follow-up (17 Dec) | The gap log records only launch-feed interruptions, so the original exclusion rule read literally would exclude every token; 20 of 186 apparent liquidity pulls on the tuning days recovered later (data glitches); about 9% of tokens are worth under 1 SOL at five minutes and dominate mean returns. The analysis script was run on the tuning days only | None of the definitions, thresholds or scoring formulas changed; conventions made explicit. Rug type (b) cannot be reported separately from the recorded fields |
| 4 | 9 Dec 2026, 21:07 | Transactions-per-minute is measured during a token's first hour only (previously six hours); the newest tokens are checked first; counts that reach the lookup's 1,000-transaction ceiling are flagged as lower bounds (200 or more per minute); the recorder eases off after endpoint timeouts | On Day 1 the measure was absent from 19% of rows for active tokens aged 4–60 minutes, because the free Solana endpoint could not serve every lookup; per-token trade data from the launch feed is available only for a fee | Activity values after the first hour are no longer recorded. Applied during the tuning period (Days 1–4); reporting days are unaffected |
| 3 | 8 Dec 2026, 23:40 | Launch market cap rebuilt from the on-chain curve; starting reserves logged; results also split by standard versus custom start | Launch feed misreports the launch value of almost all tokens (Section 5.3) | None; corrects an input |
| 2 | 9 Dec 2026 | 17 Nov recording reclassified as a pilot and excluded; new start fixed after a passed dry run; separate X-only follow-up planned | Pilot recording stopped after about 17 hours | None |
| 1 | 17 Nov 2026 | Results reported separately for standard and mayhem-mode tokens; activity lookups also triggered by market cap | Most new tokens are mayhem-mode, with different curve settings | None |

## Appendix B. Change Log

Every event affecting the studies' data or infrastructure, newest first.

| Date (UTC) | Event | Detail |
| --- | --- | --- |
| 26 Dec 2026, 09:30–10:20 | Audit of the research work; final rule-search file and test fixed | Audit (9386a7f) with read-only diagnostics; no committed result changed. Findings in Section 8.6: mayhem prices unusable (62% of coins, 89% of version 2 Part 3 winners), pf-hype-0 compared at 233 coins against 76, the listed-wallet gap among standard coins (23.2% against 12.4%), a second artefact among the live tier-95 signals, and 73 addresses with repeated create events. The Study III result was reproduced from the raw files by an independent script. Final rule search: plan and one-shot test fixed before the file (9386a7f); the days 1–4 file was built from standard coins only (65e500b): 32,772 rows, 4,316 coins, with a random coin ID. No days 5–7 or locked data read, and no Helius credits used. Local only; no server change. |
| 26 Dec 2026, 10:40–11:05 | Final rule: one-shot days 5–7 test, FAIL; trading-signal work ends | The locked rule was received and committed before any days 5–7 row was built (b0a038d). It reproduced exactly on days 1–4, and a look-ahead check of buyers and snipers was clean (3c24981). The days 5–7 file was built by the same script and the rule run once: 39 trades, 28.2% wins, −10.5% at low cost, against A at 21.7% and −28.0%, and pf-hype-0 at exactly 39 at 28.2% and −7.9% (bc1a98c). It failed two conditions. The locked coins were not opened. Local only; no server change, no Helius credits. |
| 26 Dec 2026, 08:09–09:09 | Version 2 design study: no rule passes; the trading signal stops | Definitions committed before any result (c9d33b1; Part 2a and an 800,000 credit ceiling in cb848f0). Part 1 (f382156): loosening tier 95 adds coins but does not fire earlier; 40 of 150 signals had peaked by the buy. Part 3 (d05983c): winners vs matched lookalikes; smart-wallet risk ratio 1.48 within the same early-buyer count. Part 4: three rules picked on days 1–4 (fd4be07), none passed on days 5–7 (da6decd). Parts 2 and 2a on real trades, a random sample of 165 of 304 coins: buying-pressure filters do not help, and even a best-case signal checked every second loses at low cost (23aedfc). Recorder artefacts found in 185 coins; a post-hoc re-run without them, committed before its check (33ebd4c), gives the same verdict. 170 versions tried. Report 77526d6 (Section 8.5); Abstract and Conclusion updated to apply Section 4.6. Helius credits used: 795,827 of 900,000. Locked coins (from 27 Dec) not read. Local only; no server change. |
| 26 Dec 2026, 08:01–08:55 | 24 December files removed from the server | As approved: re-checked against the server and both backups (all matched), marked downloaded, then removed by the recorder’s hourly clean-up between 08:53 and 08:55. Storage 191.7 MB; the server now holds only the 25 and 26 Dec files. Neither backup is on OneDrive (OneDrive is not syncing). The recorder kept running with no restart, code change or deploy. A finished day is now removed daily once it is a full day old and matches both backups; coins created from 27 Dec 00:00 UTC are locked for a clean test. |
| 26 Dec 2026, 06:15–07:00 | Two exploratory checks run once on the Study III week | After the pre-registered result was committed. Check A (217e5dc): old-TP100-SL60 on every real trade of the 76 tier-95 tokens averaged −29.5% at high cost; every variant lost money. Check B (1183998): frozen list checksum verified; a listed wallet was present in 9 of 76 tokens, almost always with a negligible holding, and crash rates did not differ (Section 8.4). One fetch fix: request time bounds rounded to whole seconds, with no change to which trades count. Helius credits: 116,790 for both checks, 593,647 used to date of the 900,000 limit. Local only; no server change. |
| 26 Dec 2026, 06:05–06:20 | Study III analysed once, as pre-registered | Analysis code and the details the protocol left open were committed before any Study III data was examined (8adec1c, 044eb65). Final read-only pull checked: SHA-256 matched on all 16 server files, data files append-only, both backups updated. Result (90ec81e): pf-hype-1 95+ (live) doubled 31.6% of 76 signals, against 30.5% for pf-hype-0 at the same count and a 1.5% base rate, so better than chance but not shown better than pf-hype-0 (Section 8). Wallet rules learned on days 1–4 and frozen (cceff54), then measured once on days 5–7 (721f9a4); Telegram calls linked (d977bfa). Local only; no server change. |
| 25 Dec 2026, 02:30–02:50 | Repeat crash-wallet list frozen; plan for 26 Dec committed | Plan committed (dddab00) before any Study III result: final pull, the pre-registered analysis first, then two exploratory checks (the per-trade winner, and repeat-wallet presence). 15 repeat crash wallets frozen with a SHA-256 checksum (c87eff8). Read-only storage check: 168.7 MB, no 23 Dec file left. Helius credits used to date: 476,857. Local only; no server change. |
| 25 Dec 2026, 01:55–02:25 | Exploratory crash-wallet analysis | Rules committed (99d90ed) before any fetch; warning chosen on days 1–4 (creator holds 15% or more) and committed (2e5e3c6) before its one test. Days 5–8: early-crash rate 48.3% flagged vs 48.5% all, so no warning value (Section 6.6). Helius credits for this analysis: 60,630 of the 150,000 allowed; 473,677 used to date. Local only; no server change; no Study III coin fetched. |
| 25 Dec 2026, 00:25–01:37 | Exploratory per-trade re-test on Helius trade data | Every real trade of the 201 Study I tier-95 coins was fetched from Helius on its free plan. A winner chosen on days 1–4 (+25.6% per trade) was committed (dd41990) before days 5–8 were fetched; on days 5–8 it averaged −4.9% at high cost (Section 6.6). The same data confirmed 44 of 45 recorded doublings on days 5–8 (Section 6.4). Helius credits used to date: 413,047 of the 900,000 set as the limit. Local only; no server change; no Study III coin fetched. |
| 24 Dec 2026, 15:15 | Exploratory per-trade feasibility check (5 Study I coins, free public RPC) | Fetched every trade for 5 tier-95 coins from free public RPC to size a per-trade re-test (commit 22049df). Its pool prices used the pool’s reserve ratio; on 25 Dec the Helius check showed swaps execute at about 1.13–1.22 times that ratio, so its pool findings were withdrawn and the re-test used executed trade prices (Section 6.4). Local only; no server change. |
| 24 Dec 2026, 11:29 | Exploratory risk-flag filter tested | Flags known at signal time were checked against the locked trading rule. Skipping serial creators was chosen on days 1–4 and committed (fede3ec) before days 5–8 were run. On days 5–8 it moved the average trade from −12.4% to −10.8% at high cost. It removed 3 of 44 big losers and did not make the rule profitable (Section 6.6). Study III untouched. |
| 24 Dec 2026, 10:08 | Exploratory trading-rule grid tested | 28 buy and sell rules were run on Study I tier-95 signals. The best on days 1–4 was a market buy 60 s after the signal, selling at +100% or −50%; it was committed (d11669e) before days 5–8 were run. That rule averaged +15.7% on days 1–4 and −12.4% on days 5–8 at high cost. Every market-buy rule lost money on the unseen days (Section 6.6). Local data only; no server change. |
| 24 Dec 2026, 04:36 – 25 Dec 00:29 | Study III incident 5: storage management, no recording interruption | Daily downloads had stopped after 22 Dec 00:20, and the server volume reached 336 MB of 500 MB at 04:37, growing about 150 MB a day. All research files were downloaded read-only, without triggering deletion, and checked by SHA-256 against the server. A second backup of 53 files was also checksummed. The three 22 Dec files were then downloaded in full, and the hourly clean-up deleted them at 06:29:24: storage fell from about 345 MB to 207 MB. No restart, no setting or code change, and no 24 or 25 Dec file touched. On 25 Dec the 23 Dec files went through the same steps: every SHA-256 matched on the server, the local copy and both backups. They were downloaded in full at 00:03, and the clean-up deleted them at 00:29:24. Storage fell to 161 MB. |
| 19–22 Dec 2026 | Dashboard fixes and redesign built locally; not deployed | Wording and safety-label fixes, untested warnings shown beside the tested score (serial creator, relaunch spam, impersonation, bots, sellers) and a trader-terminal redesign with price charts were built and tested locally. To keep Study III free of restarts, none was deployed; the frontend is frozen until after Study III. |
| 19 Dec 2026, 01:15 | Report corrected after an external review | Abstract and Conclusion rewritten around the Study I and II results. Section 7.7 no longer calls the pf-hype-1 days 5–8 figure held-out. Limitations added for the unmatched base rate, the broad rug definition and slippage. Fixed: pf-hype-0 tiers (60, 70, 80), the Study III reference, the location of the X result (RQ2), RQ labels in 6.3 and the wording of Appendix A and Section 1.3. “Curated callers” renamed “low-volume callers”: the split is by call volume only. A second pass stated in 6.3 that pf-hype-0 passes the 4.6 gate but fails the stricter 4.4 usefulness test, and fixed the remaining 7-day labels (4.5, Section 6 heading, 6.1), the 7.7 heading and the order of this log. The Abstract and Conclusion were then reframed around the product’s aim, a pump finder, with safety and Telegram as supporting features. No result changed. |
| 18 Dec 2026, 08:13–23:29 | Dashboard deployed; wording corrected | Dashboard and live Telegram listener went live at 08:13, with two fixes at 08:48 and 09:16. At 23:29 the wording was corrected to match this report: green and yellow safety grades show as “No red flags”, the safety filter hides red results only, the pf-hype-1 figures are labelled a first, not fully clean test, and channel trust is described as call behaviour, not picking winners. Each deploy restarted the recorder once; logged as Study III incidents 1–4 (Section 7.7). |
| 18 Dec 2026, 06:40 | Dashboard and live Telegram listener built | Section 7.7 added. Signals, wallet facts, Telegram calls, channel trust and methodology pages built and tested locally. Pump.fun tab moved to the recorder after pump.fun withdrew its coin list. Not yet deployed. |
| 18 Dec 2026, 02:30 | Revised score pf-hype-1 built and backtested; Study III registered | Tiered rules learned from the tokens that doubled on tuning days 1–4, with leave-one-day-out cross-validation, frozen in commit 16cfe13 (5 automated tests added, 48 of 48 passing). Backtest on days 5–8 (previously viewed, exploratory): the 95 tier reached 2× for 43.7% of 103 signals, against 30.7% for pf-hype-0 at the same count and 1.9% for all tokens (Section 6.4). A forward test (Study III) was pre-registered before any of its data exists; the recorder now also writes the new score live. |
| 18 Dec 2026, 00:19 | Study I held-out analysis (run once) | Days 5–8 analysed once with the fixed script (commit a54114b): 29,001 complete tokens. The hype score’s lift reproduced (score 70 or above: 22.3% reached 2× against 1.9% for all tokens), so the decision gate is passed, with qualifications. Results in Section 6.3. |
| 16 Dec 2026, 09:10 | Study II retrospective complete | The 90-day grading of 19 channels finished: 9,120 calls processed, 8,368 graded (92% price coverage). Results are reported in Section 7.5, labelled exploratory, with channels anonymised. |
| 15 Dec 2026, 16:03 | Recorder stopped: server storage full | The recorder's storage volume (about 0.5 GB on the hosting trial) filled with study data and the process stopped with “no space left on device”; the last row was written at 16:03:19 UTC. It was found at 22:00 UTC. The monitoring in place covered the local backtest and processor load, not server storage, which is a monitoring omission. A first estimate of 12:55 UTC was the time of the last local copy, not of the stop, and was corrected the same day. All data written before the stop was recovered, except two lines cut off by the failed write, which are skipped. Effect on the held-out sample: Day 5 is complete (12,294 tokens, all followed for 24 hours); Day 6 is partial (7,270 of 12,892 tokens followed for 24 hours); Day 7 recorded 11,984 tokens but almost none completed a 24-hour follow-up. No outcome on the held-out days has been analysed. |
| 12 Dec 2026, 00:35 | Recorder correction deployed: hard limit on each queued job | From about 14:00 UTC on 11 December one activity lookup never returned, and the activity queue, which processes one lookup at a time, waited behind it; the activity measure was missing for all active tokens from 16:00 until the deployment. Each queued job now has a hard 60-second limit (commit 2e65690, with a test). The restart resumed all 9,801 tracked coins from saved state. Verified on live data: the activity measure was missing for 0% of rows for active tokens aged 4–30 minutes from 00:40 UTC. The affected period (11 Dec 14:00 to 12 Dec 00:40 UTC) is excluded from any analysis that uses the activity measure. |
| 10 Dec 2026, 07:30 | Shutdown defect found in deployments | The hosting platform reported each replaced deployment as crashed. Cause: the container's start command did not pass the stop signal to the recorder, so it was halted without its final save. On each restart the recorder resumed from its last periodic save (at most 5 minutes old), so tokens first seen in those last minutes were no longer followed (about 20 at the 04:49 restart). Recording itself was unaffected. Correction prepared: the recorder now runs as the container's main process and saves its state on shutdown; deployed 10 Dec, 08:40 UTC (8,800 tokens resumed). That replacement was the last restart affected |
| 10 Dec 2026, 04:49 | Activity-lookup timeout shortened | Lookups now give up after 6 seconds instead of 20 (a healthy reply takes about one second), so spells of endpoint degradation no longer hold up the whole lookup queue. Hours with heavy loss of the activity measure will be identified and reported in the analysis. 41 of 41 tests passing; deployed; all 8,711 tracked tokens resumed |
| 10 Dec 2026, 02:45 | Activity-measure gaps re-attributed | An hour-by-hour breakdown shows the activity measure is complete (0–5% missing for active tokens aged 4–30 minutes) in most hours, with episodes of 27–81% missing at 16:00, 18:00, 20:00–21:00 UTC on Day 1 and 01:00–02:00 on Day 2, some before any change was made. The episodes coincide with surges of timeouts at the public Solana endpoint. The earlier attribution of the 22:00 deterioration to newest-first ordering (row below) was therefore confounded and is withdrawn; the cause is endpoint degradation. Reverting the ordering did no harm |
| 10 Dec 2026, 00:25 | Address-classification defect found and corrected | A routine check found 418 of the first 485 processed calls classed as unknown addresses. Cause: a small number of address-shaped strings in posts (112 of 223,185, mostly Ethereum address fragments) are not valid Solana public keys, and each one made its whole 100-address lookup batch fail; the failure was recorded as "no account". Fix: every address is now checked to decode to a 32-byte public key before lookup, and lookup errors are retried rather than recorded. The 418 affected calls were discarded and regraded; the original output was kept. 1 automated test added, 41 of 41 passing |
| 9 Dec 2026, 22:45 | Amendment 4 evaluated; ordering reverted | Measured on live data, checking the newest tokens first made coverage worse, not better: the activity measure was missing for 30% of active tokens aged 4–10 minutes (15% before), 44% at 10–30 minutes (11%) and 100% at 30–60 minutes (33%), because older tokens were never reached. Lookups were returned to queue order and the pause after timeouts was removed; the first-hour window and the flag for capped counts are kept. The local test had been too small (20 rows) to show this. Deployed 10 Dec, 01:54 UTC; all 8,526 tracked tokens resumed |
| 9 Dec 2026, 21:50 | Snapshot slowdown found; correction prepared | From 20:16 to 21:09 UTC on Day 1, bonding-curve snapshots fell from about 70 to under 5 rows per minute while token discovery continued normally. Cause: DexScreener (used for graduated tokens and the SOL price) returned server errors, and the single snapshot loop waited on its retries. The interval is treated as a data gap. Correction: DexScreener work moved to a separate loop, and late snapshots are now logged as snapshot-lag gaps; 41 of 41 tests passing; deployed 21:56 UTC, all 8,948 tracked tokens resumed |
| 9 Dec 2026, 21:16 | Study II history collected; samples drawn | 90-day history of all 19 channels collected (223,073 valid first-mention calls). Under the pre-registered 50-calls-per-day rule, 8 channels were classed as high-volume feeds and sampled at 300 calls each; 11 are graded in full, for 9,074 calls in scope. One feed was found to post mainly retrospective leaderboards; noted for the limitations section |
| 9 Dec 2026, 21:07 | Amendment 4 deployed | Activity lookups concentrated on the first hour; local test showed no missing values for active tokens (small sample of 20 rows). Recorder resumed all 8,547 tracked tokens after the restart. A paid per-token trade feed and a third-party price source were evaluated and rejected (cost; unreliable for new tokens) |
| 9 Dec 2026, 20:45 | Study II backtest started | 90-day history pull and grading under way. Low-volume callers are graded on every call; high-volume feeds (50 or more calls per day) on a fixed random sample of 300 calls each, drawn once before grading and saved so reruns cannot change it |
| 9 Dec 2026, 20:40 | Telegram lookup limit encountered and resolved | The roughly 220 username lookups made during discovery triggered a 21-hour Telegram limit on that request type. All 19 channels were re-identified through Telegram search instead and their identifiers saved, so later runs make no username lookups. No data was lost |
| 9 Dec 2026, 19:50 | Day 1 daily check | Recorder running; four feed interruptions under 10 seconds each; about 950 lookup errors, all in the activity measure. The data-download tool was found to skip small changed files (status shown as stopped when running) and was corrected |
| 9 Dec 2026 | Channel list approved | All 19 recommended channels approved by the study owner before any call was graded |
| 9 Dec 2026 | Study II channel discovery completed | 144 channels profiled; 19 meet the inclusion rule (7 high-volume feeds, 12 low-volume callers); list submitted for approval |
| 9 Dec 2026 | Price fetcher rate reduced | GeckoTerminal limited requests below its documented rate; fetcher set to 20 per minute with 60-second back-off |
| 9 Dec 2026 | Study II pipeline validated | 8 of 8 real historical calls graded end to end, including 3 posted as pool addresses |
| 9 Dec 2026 | Study II protocol fixed | Inclusion rule, call, entry, outcome and risk-measure definitions written before any call was graded |
| 9 Dec 2026 | Telegram reader built | Read-only reader, call extraction from text, links and buttons, and call grading; 13 automated tests added, 40 of 40 passing |
| 9 Dec 2026 | Report created | This document begun; updated at each stage from now on |
| 9 Dec 2026 | Study II feasibility completed | Telegram reader signed in (read-only); history and price coverage measured (Section 7.2) |
| 9 Dec 2026, 00:00 | Study I Day 1 began | Recording under Amendments 1–3 |
| 8 Dec 2026, 23:40 | Amendment 3 recorded | See Appendix A |
| 8 Dec 2026, 23:35 | Launch-value correction deployed | Rebuild from curve state; 3 automated tests added, 27 of 27 passing |
| 8 Dec 2026, 23:31 | Spot-check of 5 tokens | 3 agreed, 1 explained by source lag, 1 defect found (Section 5.3) |
| 8 Dec 2026, 23:30 | Study start fixed | 9 Dec 2026, 00:00 UTC, written to `study-start.json` |
| 8 Dec 2026, 22:31–23:30 | Dry run passed | 436 tokens, 2,526 rows, 0 errors (Section 5.2) |
| 8 Dec 2026 | X data source changed | From the scweet actor (free trial capped at 3,000 posts, repeatedly at capacity) to the Kaito actor, same hourly schedule |
| 8 Dec 2026 | Recorder moved to Railway | Always-on Docker host with persistent volume; token-protected data export added |
| 18 Nov 2026, 10:59 | Pilot recording stopped | Host computer switched off after about 17 hours |
| 17 Nov 2026 | Protocol frozen | Written before any data was examined; Amendment 1 the same day |

## Appendix C. Glossary

| Term | Meaning |
| --- | --- |
| Bonding curve | On-chain account that prices a new token by formula until it graduates |
| Graduation | Completion of the bonding curve and migration to a DEX pool |
| Mayhem mode | A pump.fun launch mode with different curve settings |
| Call | A Telegram channel's first post of a token's address |
| Late call | A call made after most of a token's rise had already occurred |
| Lift | Score hit rate divided by base hit rate |
| Wilson interval | A confidence interval for a proportion, robust at small samples |
| Carry forward | Using the last known value when no new trade has occurred |

## Appendix D. Data Availability

All raw recordings are stored as daily append-only NDJSON files, with a separate gap log and the fixed study start. They are held on the recording server and copied daily to a local archive. Every recorded score carries its version identifier. The recorder's source code is version-controlled. Data and code are available for inspection on request.
