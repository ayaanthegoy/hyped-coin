# One final rule search: data file for days 1-4 and the one-shot test (exploratory, added afterwards)

Fixed 26 Dec 2026, before the file is made and before any rule exists. The version 2 verdict stands and its report is
not changed. This is a new exploratory test, labelled as added after version 2.

## A. The data file (Study III days 1-4 only)

**Coins.** Created 18 Dec 2026 06:00 to 22 Dec 2026 06:00 UTC. Nothing from days 5-7 or from the locked coins (created
from 27 Dec 00:00 UTC) goes into the file. Left out, each counted in `columns.md`:
1. coins affected by restarts or without a 24 h checkpoint (the Study III "complete" rule);
2. the coins with impossible values from a wrong curve address (SOL in curve > 200 or market cap > 1e6 SOL: 185 in the
   whole week, the days 1-4 share counted);
3. **mayhem coins (added by me, not asked for):** their recorded market cap is not a usable price (median 0.78 SOL at
   half-full curve against 67 SOL for standard coins; `../audit-2026-12/AUDIT.md`), so no result can be computed for
   them and a rule found on them could not be checked. The final rule therefore applies to standard coins only.

**Rows.** One row per coin at ages 1, 2, 3, 5, 10, 15, 30 and 60 minutes. The row is the coin as last recorded at
exactly **age + 20 s** (the first snapshot comes 61-74 s after creation for 90% of coins; a fixed offset uses nothing
recorded later). A row is skipped when:
- no snapshot exists yet at that moment, or
- **almost no activity:** the highest SOL in the curve recorded so far is less than 1 SOL above the creator's own
  launch buy (nobody else has put in more than 1 SOL).

The counts of coins, rows and winners each skip removes are reported.

**Clues (only what was recorded at or before the row's moment; unknown = blank, never 0).**
- Day number (1-4, from 06:00 UTC), UTC hour and age.
- Market cap (SOL) and SOL in the curve.
- Price change over 1, 3 and 5 min and since launch, as multiples. Before the first snapshot the corrected launch value
  is used, as in every version 2 rule.
- Drop from the highest recorded price so far.
- Buyers now, 1 min ago and 3 min ago. This is 0 when the coin did not exist yet at that moment, and blank when the
  trade summary is missing or partial.
- SOL bought, and average buy size (SOL bought ÷ buyers).
- Top-3 buyers' share of SOL bought.
- Creator's launch buy, and the creator's coin count as recorded at creation.
- Bot wallets and snipers, as the recorder counts them.
- Telegram: the number of the 19 channels (TG1-TG19) that had posted the coin by then.
- Relaunch: how many earlier coins the same creator launched with the same name or ticker in the previous 24 h,
  counted from the recorder's create events.
- Brand-name flag: the name or ticker contains a word from the product's impersonation list
  (`server/launch/untestedWarnings.json`, committed 19 Dec).
- pf-hype-0 score as recorded, and pf-hype-1 score with the corrected first-minute calculation (tier 95 = rule A).
- **Smart-wallet buyers, without hindsight.** The fixed 499-wallet list was learned from these same days' outcomes, so
  it is not used. Instead, at each row's moment the list is rebuilt from coins whose outcome was already known. The
  learning rule is the same as the 499 list's: a wallet (not the creator) whose first buy came by age 5 min in at least
  3 coins that doubled from their age-5-minute value within 24 h, and in at least half of all coins it bought that
  early. Only standard coins with a 24 h checkpoint and no impossible values are used, each counted once its 24 h
  outcome is known (created + 5 min + 24 h at or before the row's moment). The count is blank while the list is empty,
  and blank until the coin's curve has passed 10% (buyer records are only written from then). The list size at that
  moment is a column of its own.
- **Biggest buyer's share is not in the file:** the recorder stores the top-3 share only, and the buyer files hold each
  wallet's first buy only, so the biggest buyer's total cannot be computed.

**Results (buying 60 s later).**
- Buy price: the first snapshot within one snapshot interval after row + 60 s, otherwise the last price at row + 60 s
  (the convention of every earlier result).
- Win: 2x before falling 60%, within 1 h.
- Highest and lowest recorded price within 1 h as multiples of the buy price.
- Trade: sell at 2x, at the first snapshot at or below -60% (at that snapshot's price), or at the 1 h price. Net at
  low cost (1.25% per side) and high cost (5% per side).

**Format.** `data.csv.gz` (split into parts if over 25 MB; no row is dropped without saying so) and `columns.md`.
- Each coin gets a random made-up ID. The matching list stays local in a separate folder.
- Numbers are rounded to 4 significant figures.
- No credits are needed (snapshot data only).

## B. The one-shot test (fixed now)

1. **The rule.** You send one rule written on the file's clue columns. It is applied in age order, and a coin is
   traded **once**, at the first row where the rule holds. Rows skipped in the file cannot fire. I translate the rule
   to code and show you the translation. Both are committed before any days 5-7 row is built. If the rule is unclear
   or uses a column the file does not have, I ask before running anything.
2. **Days 5-7 (22 Dec 06:00 to 25 Dec 06:00 UTC).**
   - The rows are built by the same committed script, with the same exclusions, skips and definitions. The smart-wallet
     list keeps learning only from outcomes already known at each moment.
   - The rule runs **once**.
3. **Comparators** on the same days 5-7 coins (standard, complete, no impossible values):
   - A = tier 95, corrected first-minute calculation, first snapshot where it holds, the same trade.
   - pf-hype-0 at **exactly** the rule's number of trades: the coins with the highest peak score, with ties at the
     threshold broken by which coin reached it first. This avoids the tie problem found in the audit. The version
     that includes every tied coin is reported but does not decide.
4. **Pass**, all four needed:
   - at least 30 trades;
   - a higher win rate than A;
   - a higher win rate than pf-hype-0 at the same count;
   - an average trade above zero at low cost.

   The 95% ranges and p-values are reported but do not decide.
5. **If it fails:** the trading signal work ends.
6. **If it passes:** one test on the locked coins (created from 27 Dec 00:00 UTC). Before any locked coin is read, a
   commit records the test length: D whole UTC days, D = max(7, ceil(60 ÷ the rule's trades per day on days 5-7)), at
   most 14.
   - Only days whose coins have their full 24 h follow-up and match both backups count.
   - If recording stops before D days are complete, the complete days are used and the report says so.
   - The same four conditions, against A and pf-hype-0 on the same locked coins, in one run.
7. **Honesty notes for the report.**
   - Days 5-7 are not a clean check: A's and pf-hype-0's results there, and Part 3 and Part 4 results, have been seen.
   - The number of rules tried in the other chat is unknown and is stated as such.
   - Only the locked-coin test would be clean.
