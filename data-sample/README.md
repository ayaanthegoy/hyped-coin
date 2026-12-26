# Data sample

A small part of the data behind the studies, so the code and the final rule test can be rerun. The full recorder data
(about 1.6 GB, one file per day) and the raw Telegram history are not published. Telegram channels appear only as
TG1-TG19.

## `recorder/`: one hour of pump.fun coins with their full 24 hours
Every coin created on 20 Dec 2026 between 12:00 and 13:00 UTC (727 coins), with every row the recorder wrote for them
over the next 24 hours. These are the same newline-delimited JSON formats the study scripts read
(`scripts/lib/study1Core.ts`).

| File | Rows |
|---|---|
| `pumpfun-2026-12-20-1200-1300-coins.ndjson.gz` | 8,604. `ev:"create"` lines (creator, name, curve, launch buy), `ev:"launch"` lines (launch market cap), and snapshot rows: `t`, `mint`, `age` (s), `st` (curve/amm/gone), `mc` (SOL), `mcUsd`, `solUsd`, `rs` (SOL in curve), `bp` (curve %), `hype` (pf-hype-0), `hype1` (pf-hype-1), `w` (buyer summary: unique buyers and sellers, SOL bought and sold, top-3 share, snipers, creator sold, bots, smart wallets). |
| `buyers-2026-12-20-1200-1300-coins.ndjson.gz` | 7,220. Each wallet's first buy in a coin's first hour: `t` (ms), `m` (mint), `w` (wallet), `s` (SOL), `sl` (slot). Written once a coin's curve passed 10%. |

Coin and wallet addresses are public on-chain data.

## `telegram/`: graded Telegram calls (Study II)
`telegram-calls-graded-TG-labels.ndjson.gz`: 9,120 contract-address calls from the 19 approved channels, with the
channel shown only as its label (`TG1`-`TG19`). Fields: `channel`, `t` (post time), `address`, `token`, `kind`,
`status`, `reason`, `pools`. Post texts are not included.

## `rule-search/`: the final rule test
- `days1-4.csv.gz`, `days5-7.csv.gz`: one row per coin at ages 1-60 minutes, with clues known at that moment and 1-hour
  trade results. Coins have made-up IDs instead of addresses.
- `columns.md`: every column, the exclusions, and how the results were calculated.
- `final_rule.py`: the one locked rule. `python final_rule.py days5-7.csv.gz` reproduces the result in
  `research/exploratory/rule-search-2026-12/results-days5-7.md` (39 trades, 28.2% wins, -10.46% at low cost).
