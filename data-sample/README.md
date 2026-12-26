# Data sample

A small part of the data behind the studies, so the code and the final rule test can be rerun. The full recorder data
(about 1.6 GB, one file per day) and the raw Telegram history are not published. Telegram channels appear only as
TG1-TG19.

## `recorder/`: one hour of pump.fun coins with their full 24 hours
Every coin created on 20 Dec 2026 between 12:00 and 13:00 UTC (727 coins), with every row the recorder wrote for them
over the next 24 hours. These are the same newline-delimited JSON formats the study scripts read
(`scripts/lib/study1Core.ts`); the recorder is `server/research/pumpfunCohort.ts`. Snapshots are taken every 60 s for
the first hour, then every 5 minutes, and written when something changed or at a checkpoint.

**`pumpfun-2026-12-20-1200-1300-coins.ndjson.gz`** (8,604 rows)

| Row type | Count | Fields |
|---|---|---|
| `ev:"create"` | 741 | `t`, `mint`, `name`, `symbol`, `creator`, `creatorCoins` (coins seen from this creator so far), `curve` (bonding-curve account), `mc` (SOL), `devBuySol`, `mayhem`. A few coins have two create rows (noted in the audit). |
| `ev:"launch"` | 353 | Written when the feed's launch market cap was more than 2% off the value read from the curve, or the curve start was custom: `t`, `mint`, `feedMc` (feed value), `launchMc` (value from the curve, used instead), `vSol0` (initial virtual SOL), `custom` (1 = custom curve start) |
| snapshot | 7,510 | see below |

| Snapshot field | Meaning |
|---|---|
| `t`, `mint`, `age` | time, coin, seconds since creation |
| `st` | `curve` (on the bonding curve), `amm` (graduated; price from DexScreener) or `gone` |
| `mh` | 1 = mayhem-mode coin (recorded prices unusable, see the audit) |
| `mc`, `mcUsd`, `solUsd` | market cap in SOL and USD, SOL price |
| `rs`, `bp` | real SOL in the curve, curve progress % |
| `liq` | DexScreener liquidity (USD), after graduation |
| `tx`, `txc` | transactions per minute on the curve (first hour), `txc: 1` when the count was capped |
| `soc` | number of social links in the coin's metadata (website, Telegram, X) |
| `hype`, `hc`, `hv` | pf-hype-0 score, its components, version |
| `hype1`, `hv1` | pf-hype-1 score, version |
| `w` | buyer summary: `ub`/`us` unique buyers/sellers, `bSol`/`sSol` SOL bought/sold, `top3` share bought by the 3 biggest buyers, `snipe`/`snipeSol` buys in the first 3 slots, `devSold` SOL sold by the creator, `bots`, `smart` |
| `sf`, `sg`, `sv` | safety score, grade, version (RugCheck based) |
| `cp` | checkpoint label (`5m`, `15m`, `30m`, `1h`, `6h`, `24h`) when the row is one |

**`buyers-2026-12-20-1200-1300-coins.ndjson.gz`** (7,220 rows): each wallet's first buy in a coin's first hour: `t` (ms),
`m` (mint), `w` (wallet), `s` (SOL), `sl` (slot). Written once a coin's curve passed 10%.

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
