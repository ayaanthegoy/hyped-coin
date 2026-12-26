# HypedCoin findings in plain words (as of 27 Dec 2026)

The full detail is in the thesis: [`thesis/HypedCoin-thesis.pdf`](thesis/HypedCoin-thesis.pdf) (also `.docx` and `.md`).

## The question
Can early on-chain and social signals pick out newly launched pump.fun coins that are about to rise sharply, and can
that be traded for a profit?

## The answer in one paragraph
HypedCoin **does** find coins far more likely to double than the average new coin: about 20 times the base rate on
fresh coins. But **no trading rule built from these signals made money** on new days, and the improved score
(pf-hype-1) did no better than the original (pf-hype-0) on fresh coins. The trading-signal work has therefore ended.
Under the study protocol (Section 4.6), the product shows probabilities with their track record, never promises, and
turns its focus to safety and legitimacy.

## Results, study by study

| Study | What was tested | Result |
|---|---|---|
| **Study I** (9-17 Dec) | Pre-registered forward study of every new pump.fun coin for 24 h | Coins with a hype score of 70+ doubled 22.3% of the time, against 1.9% for all coins (about 12x). The full score did no better than buy inflow or price speed alone. pf-hype-1's top tier reached 43.7% of 103 signals, but on days seen while designing it. |
| **Study II** | 90 days of public Telegram call channels | A channel's past hit rate did **not** predict its later hit rate. Its risk habits (collapses, late calls, spike-and-dump) did persist. |
| **Safety grade** | Does the red/yellow/green grade mark rugs? | Red-graded coins rugged 19.0% of the time against 4.7% for yellow, so red works as a warning. Green did not mark lower risk. |
| **Data check** | Launch values from the feed | Wrong for 431 of 433 new coins; corrected throughout. |
| **Study III** (18-25 Dec, 113,683 fresh coins) | Pre-registered forward test of pf-hype-1 | Top tier: 31.6% of 76 signals doubled, against a 1.5% base rate, but the same as pf-hype-0 at the same count (30.5%). The revision added nothing measurable. |
| **Version 2** (26 Dec) | Design study: can any rule trade profitably, even firing earlier? | No rule made money, even on the days it was designed on. Verdict: the trading signal stops. |
| **Audit** (26 Dec) | Checking all the work | Study III was reproduced exactly by an independent script. It found that 62% of coins ("mayhem" coins) have unusable recorded prices, that 89% of version 2 Part 3's winners were mayhem coins, and that among standard coins, coins with a listed wallet doubled 23.2% of the time against 12.4% without: a smaller gap than the published 23.0% against 8.1%, which mixed coin types. |
| **Final rule search** (26-27 Dec) | One last rule, found on days 1-4 (about 60,000 simple rules and 5 models tried) and tested once on days 5-7 | **Failed.** Days 1-4: 77 trades, 35.1% wins, +9.5% per trade. Days 5-7: 39 trades, 28.2% wins, **-10.5% per trade** at low cost, the same win rate as pf-hype-0 (28.2%). Trading-signal work ended; the locked coins were never opened. |

## Why a good finder still loses money
Many flagged coins jump, then fall by half before they ever double. A simple "buy the signal" rule therefore loses in
the typical trade, even though the coins it picks double far more often than average. The finder's value is what it
surfaces and how early, not a trading rule.

## Where to read more

| Topic | File |
|---|---|
| Everything, in order | [`thesis/HypedCoin-thesis.pdf`](thesis/HypedCoin-thesis.pdf) |
| How the studies were fixed in advance | [`docs/study-protocol.md`](docs/study-protocol.md) |
| Study III details | [`docs/study3-analysis-details.md`](docs/study3-analysis-details.md), [`data/analysis/study3-primary.md`](data/analysis/study3-primary.md) |
| Version 2 | [`research/exploratory/v2-2026-12/REPORT.md`](research/exploratory/v2-2026-12/REPORT.md) |
| Audit, and how to rerun Study III by hand | [`research/exploratory/audit-2026-12/AUDIT.md`](research/exploratory/audit-2026-12/AUDIT.md), [`RERUN-STUDY3.md`](research/exploratory/audit-2026-12/RERUN-STUDY3.md) |
| Final rule search | [`research/exploratory/rule-search-2026-12/`](research/exploratory/rule-search-2026-12/) (`PLAN.md`, `RULE.md`, `results-days5-7.md`) |
| Study I reports | [`data/analysis/`](data/analysis/) (`study1-*.md`, `pfhype1-*.md`) |
| Telegram | [`data/analysis/telegram-trust.md`](data/analysis/telegram-trust.md), [`data/analysis/study3-telegram.md`](data/analysis/study3-telegram.md) |
| Data you can rerun things on | [`data-sample/`](data-sample/) |

The thesis quotes commit IDs from before this repository's history was rewritten for publishing; look them up in
[`COMMIT-MAP.md`](COMMIT-MAP.md).
