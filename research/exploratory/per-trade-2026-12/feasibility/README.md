# EXPLORATORY: per-trade data feasibility (24 Dec 2026)

Five Study I tier-95 coins, free public Solana RPC (api.mainnet-beta.solana.com), no account and no key. Read-only.
No Study III coin was fetched. The rule-grid re-test was **not run**: it waits for approval.

**Price definition** (SOL per token from reserves, shown as market cap = price × 1e9 tokens):
- Bonding curve: TradeEvent virtual SOL ÷ virtual tokens after the trade.
- PumpSwap: the pool's own token and WSOL vault balances after the transaction. The pool is identified by the
  PumpSwap Buy/SellEvent, and the event's pre-trade reserves matched the balances exactly.

| Coin | Type | Transactions in window | Curve snapshots vs chain | Pool snapshots vs chain |
|---|---|---|---|---|
| 4uTE8W | graduated, crashed | 10,369 (4,606 ok), exact | 10/10 within 0.3% | 13–20× too high once dead (DexScreener 18–20 SOL vs pool 0.9–1.5 SOL) |
| 86LrvC | graduated, crashed | ~17,700 (estimate) | 11/11 exact | median 17% off; about 19× too high once dead (19 vs 1.03 SOL) |
| FaNkjT | graduated near the signal, crashed | 69,129 (34,742 ok), exact; 98% within ±2 min of the signal | none (already on PumpSwap) | 1.3–6× too high through the crash and after |
| G6ZV1R | graduated, 15× then rug | ~157,000 (estimate) | 1 check, 8% | 10–25% while active; 2.5–3.7× too high after the rug |
| 9vv3fT | graduated, 26× | ~1.9 million (estimate, 10 sampled points) | 1 check | median 5%, 58/61 within 10% while active |

**Coverage and cost**
- About half of "successful" transactions are not trades of the coin. In one sample, 23 of 25 had no program
  instruction. They cannot be filtered out before fetching.
- Throughput: getTransaction is limited to about 1 per second (429s at concurrency 4). Listing signatures takes
  about 1.1 s per 1,000. Studies of a dead window need block anchors, about 5–10 getBlock calls each.
- Feasibility used about 5,500 requests in about 3 h.
- Full per-trade rebuild of all 201 coins: about 14M–86M transactions in the windows (median coin about 69k,
  mean about 430k). At about 1 per second that is months to years: **not feasible on free RPC**. One coin like
  9vv3fT alone would take 2–3 weeks.

**Data-quality finding (affects the minute-data grid)**
- Curve snapshots are exact.
- After graduation the recorder used DexScreener market cap ÷ SOL price. That is close while a pool trades
  (about 5–25%), but on dead or rugged pools it stays far above the on-chain price for hours (2.5–20×).
- The minute-data results therefore flattered crashed graduated coins. The big losses were not caused by minute
  data; if anything they were understated.
- Around graduation the price moves 20–30% within seconds.

## Correction (25 Dec 2026)
The pool prices in this table used the vault ratio (WSOL ÷ tokens), and PumpSwap does not trade at that ratio. On the
prices swaps actually execute at, the post-graduation snapshots match real trades (median ratio 1.01), so the "× too high"
pool findings and "minute data flattered dead graduated coins" are withdrawn. Curve results, transaction counts and costs
stand. Details: `../HELIUS.md`.
