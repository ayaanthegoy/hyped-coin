# Exploratory: Helius on-chain trades, the "doubled" check, and a per-trade plan (24–25 Dec 2026)

Exploratory, local only. Study I coins only; no Study III coin was fetched or analysed. Nothing on the server changed.
The original Study I results are not changed; step 2 is a separate sensitivity check.

**Per-trade test results (run 25 Dec): [test/REPORT.md](test/REPORT.md).** The winner locked on days 1–4 averaged −4.9% per
trade on days 5–8 at high cost (previously seen, not a clean test).

## Headline

1. **Helius free plan works and is accurate.** On the curve it matches our snapshots to 0.3% (22 of 23 within 0.1%).
   On the pool, executed swap prices match the snapshots within 10% on 44 of 48 checks for the two fully covered coins.
2. **Our earlier "post-graduation snapshots were 2.5–20× too high on dead pools" was wrong, and the error was mine.**
   - I priced PumpSwap pools by the vault ratio (WSOL ÷ tokens in the pool's accounts). PumpSwap does not trade at that ratio.
   - Decoded swaps pay out at about 1.13–1.22× the vault ratio on live pools and 14–21× on drained pools.
   - Using the price swaps actually execute at, the recorded (DexScreener) prices match real trades: median ratio 1.01 across 117 checked moments.
3. **"About 44% doubled" holds.**
   - Days 5–8: 44 of 45 recorded doubles are confirmed by real trades and 1 can't be confirmed, so 42.7–43.7% against 43.7% recorded.
   - Days 1–4: 56 of 58 confirmed and 2 false, so 57.1% against 59.2%.
4. **Every trade for 24 h for all 201 coins does not fit the free plan** (about 1.4M–8.6M credits). A reduced plan of about 0.3–0.7M credits is in step 3. Not run; it needs your OK.

## Step 1: data source

**Cost and plan.** The Helius site is blocked from this machine, so the docs were read through search results.
- **getTransactionsForAddress** is available on every plan, including Free (Helius changelog). It costs **10 credits per 100 full transactions returned** (minimum 10), and failed calls are free.
- **getTransaction** costs 1 credit per transaction. That is cheaper per call, but it needs a signature list first and runs one transaction per request, so 69k transactions take hours at the 10 requests/second limit.
- Enhanced Transactions (parsed) was not used, because we need raw program events to get exact reserves and amounts.
- **Choice: getTransactionsForAddress**, full transactions, `status: succeeded`, in time order, 1,000 per page. The free plan allows 1M credits a month and 10 requests a second. We ran at 8 a second.

**Addresses.** Trades were fetched from the bonding-curve account (from the recorder's create event) up to graduation.
After graduation they came from the PumpSwap pool created by the coin's migrate transaction: the account holding the coin and WSOL vaults after it.
- Each of the 5 coins had 2–4 transactions logging "Migrate". Only one created a pool.
- One query on the mint an hour after graduation found **no other PumpSwap pool** for any of the 5 coins.
- In step 2 the same rule found the pool for all 103 coins.

**Clean-up.** Failed transactions are excluded by the query filter.
- A trade is a pump.fun TradeEvent (curve) or a PumpSwap BuyEvent/SellEvent (pool) for this coin. Everything else is dropped.
  On busy pools that is most transactions: 2,505 trades in 30,000 transactions for FaNkjT, mostly bot transactions that don't swap.
- Liquidity events (migrate, create pool, deposit, withdraw) are kept as a separate list in `helius/test5-results.json`.
  In the fetched windows there was only migrate plus create pool, with 67.4–70.5 SOL put into the pool; G6ZV1R got 7.7. No deposits or withdrawals were seen.

**Price definition (needs your decision for part 2).**
- Curve: SOL per token from the curve's virtual reserves after each trade (vSol ÷ vTok), as before.
- Pool: you asked for SOL per token from the reserves. On PumpSwap that is not the price trades happen at:
  - **Evidence 1, graduation.** The curve's last price is 410.9 SOL market cap on all 5 coins. The first pool swaps execute at 414–447, but the vault ratio shows 327–354, a false 15–20% drop.
  - **Evidence 2, a drained pool** (4uTE8W, 16 Dec 10:36 UTC). Vault: 931.8M tokens and 1.33 SOL, a ratio of 1.43 SOL market cap.
    A sell of 19.5M tokens received 0.388 SOL, and the vault really paid it out (1.328 → 0.939 SOL). That is 19.9 SOL market cap, 14× the vault ratio. DexScreener showed 19.2.
  - **Evidence 3.** Live pools came out at 1.13–1.22× the vault ratio, with the same factor on buys and sells.
  - I could not identify from the data why PumpSwap pays out on these terms. The executed amounts are what traders actually got.
- **Used here, for the pool: each swap's executed price before fees** (event quote amount ÷ base amount). For the small trades that dominate, this is close to the marginal price.
- The vault ratio is kept in the data for reference.
- **Recommendation for part 2:** use executed prices on the pool. Fills at a limit are then "a trade executed at or through the level".

**Test on the 5 feasibility coins** (`helius/test5.ts`, results in `helius/test5-results.json`):

| Coin | Curve trades (txs) | Curve vs snapshots | Pool fetched | Pool vs snapshots (executed price) | Credits | Time |
|---|---|---|---|---|---|---|
| 4uTE8W | 398 (1,569) | 11/12 within 0.1%, max 0.27% | first hour, complete (3,003 txs) | 8/9 within 10%, median +1.4% | 500 | 10 s |
| 86LrvC | 84 (495) | 11/11 exact | first hour, complete (16,739 txs) | 36/39 within 10%, median +2.4% | 1,760 | 28 s |
| FaNkjT | 1,295 (7,571) | no snapshot on the curve after the signal | 30,000 txs = first 2 min only | 1/2 within 10% | 3,780 | 28 s |
| G6ZV1R | 622 (3,083) | 1 check, 3.4% | 30,000 txs = first 9 min only | 6/11 within 10%, 10/11 within 25% | 3,330 | 24 s |
| 9vv3fT | 1,040 (3,589) | 1 check, 11% | 30,000 txs = first 2 min only | 1 check, +60% (graduation minute) | 3,380 | 23 s |

- The few large differences all fall in graduation minutes, when the price moves 20–30% within seconds and DexScreener lags.
- Against the public-RPC feasibility points, Helius gives identical data (86LrvC pool: 50/50 within 1%, median 0.003%). Both had used the vault ratio, so that comparison checks the data, not the price definition.
- **Gaps.** None found in the data. The limits are cost and volume: busy pools see about 15,000 transactions a minute around graduation.

## Step 2: the "doubled" results (sensitivity check)

Folder `doubled-check/`. Scripts are `classify.ts` and `verify.ts`; results are in `verify-results.json` and `verify-summary.json`.

**Which doubles depend on a post-graduation price: all of them.**
- Tier-95 entries are at about 300–340 SOL market cap, and the curve ends at 410.9, so 2× can only happen after graduation.
- Days 1–4: 58 of 58 doubles crossed 2× on a post-graduation row, and 14 also had a post-graduation entry.
- Days 5–8: 45 of 45, and 10.

**Method.**
- Real entry is the recorded entry for curve entries (exact). For post-graduation entries it is the last real pool trade before the entry time.
- Each coin is checked at the recorded moment of doubling, plus up to 12 other recorded moments showing 2× or more, including the maximum. Every pool trade from 180 s before to 15 s after the snapshot counts.
- **Real** means some trade executed at 2× or more of the real entry.
- **False** means trades were found and none reached 2×.
- **Can't confirm** means no pool price at entry.

| | Signals | Recorded doubled | Real | False | Can't confirm | Recorded % | Corrected % |
|---|---|---|---|---|---|---|---|
| Days 1–4 | 98 | 58 | 56 | 2 | 0 | 59.2% | **57.1%** |
| Days 5–8 | 103 | 45 | 44 | 0 | 1 | 43.7% | **42.7–43.7%** |

- 93 of the 100 real doubles were confirmed at the exact recorded moment of doubling.
- The median best real multiple seen is 2.17×.

**Why some recorded prices were wrong: lag at graduation, not dead pools.**
- Both false doubles had a post-graduation entry that DexScreener recorded too low:
  - 2A1Hpu: recorded 194 vs real 443 SOL market cap;
  - 4h9Bcf: 328 vs 466.
  - So the multiple was inflated by the entry, not the top.
- The same lag shows on the step 1 coins: G6ZV1R's first post-graduation row was 191.8 against a real 422, and FaNkjT's was 817 against a real 611.
- The recorder also carries the last value forward when DexScreener returns nothing (`pumpfunCohort.ts`, `snapAmm`). No case was found where that created a false double.
- The can't-confirm coin is 9vv3fT on day 5. It shows two migrate events 17 h apart, and no pool trade before its entry time on the pool the check found.

## Step 3: plan for the per-trade test (not run)

**Every trade for 24 h, all 201 coins: does not fit.**
- The feasibility work estimated about 14M–86M transactions in the windows (median coin about 69k, mean about 430k).
- At 10 credits per 100, that is **about 1.4M–8.6M credits**, against about 758k left under your 900k cap (the free plan gives 1M a month).
- One coin like 9vv3fT (about 1.9M transactions) would take about 190k credits by itself.

**Reduced plan (estimate 0.3–0.7M credits, about 2–4 hours of fetching):**
1. **Every trade from the signal to 15 minutes after it**, curve and pool, capped at 30,000 transactions per coin. The cap only bites on the busiest few, which will be listed. Estimate 150–450k credits.
   This covers the old entry (60 s), the new entry's 4-minute limit window at both speeds, and stops and take-profits hit in the first 15 minutes.
2. **From 15 minutes to 24 hours: the real executed price every 15 minutes** (92 points per coin, 10 credits each). About 185k credits.
3. Run 10 coins first (about 15k credits) to measure volume, then confirm the total before the rest.

**What it can tell us**
- Real entry fills at 2 s and 30 s, and the new entry's fill and gap-past-limit rate, exactly.
- Every exit triggered in the first 15 minutes, filled in on-chain order.
- Crash speed (−20% to −75%, single-transaction and single-block drops) for crashes in the first 15 minutes.

**What it can't**
- After 15 minutes, prices are only known every 15 minutes:
  - take-profits touched briefly between points are missed, which understates winners;
  - stop fills are approximate;
  - crash speed can't be measured.
- The busiest coins are truncated inside the first 15 minutes; those will be listed.

**Alternatives**
- Narrower windows around the moments where minute data says a model would trigger: cheaper, but it biases toward what minute data already saw.
- Wait for next month's credits.

## Credits

| Run | Credits |
|---|---|
| Probes, SOL/USD check, swap decodes | 110 |
| Step 1 test (3 runs: 2 superseded by the price fix) | 29,940 |
| Doubled check (3 runs: 2 superseded by the price fix) | 112,370 |
| **Total used** | **142,420** |
| **Left under the 900k cap** | **757,580** |

- These are computed from the documented cost rule (`helius/ledger.json`). Check them against the Helius dashboard.
- The key is read from `.env` (gitignored) and redacted from every error message. A search of this folder and all logs found no copy of it.

## Correction to `feasibility/README.md` (commit 22049df)

The pool rows of that table used the vault ratio, so these statements there are wrong:
- "13–20× too high once dead";
- "about 19× too high once dead";
- "1.3–6× too high";
- "2.5–3.7× too high after the rug";
- "Minute data flattered dead graduated coins".

On executed prices the snapshots match real trades. The curve rows, transaction counts and costs there stand.
