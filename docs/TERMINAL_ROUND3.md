# Terminal theme: round 3 (22 Dec), frontend only, not deployed

The last frontend changes before 26 Dec. No server, data, score, signal or wording-of-odds changes.

## 1. Coins with no market cap
- They always sort after every coin with a market cap, in every column, every sort and both directions.
- New per-column toggle "Hide: no market cap (N)", on by default. It has a count, a ✕ on its chip, an entry in the filters panel, and a line in the empty-state "why" list.
- **Why they have no market cap** (board at 22 Dec, 1,117 rows, 77 without one):
  - **46 are recorder mayhem-mode coins.** `checkMarketCap` in `server/launch/boardEnrich.ts` blanks the market cap when it disagrees with the curve.
    - This includes the 8–19 h old signal-60 coins (2027, ELK, MSTRJR, STNVNDLF).
    - Their market cap matched DexScreener for 23 of 24 checked (LIVE_DATA_PLAN.md).
    - The fix is already planned as **B5**: keep `mcUsd` and blank only the curve. Worth doing in the post-26 Dec deploy.
  - **2 are recorder non-mayhem coins** where the market cap and the curve disagree. These are hidden on purpose.
  - **29 are DexScreener rows** (22 on the curve, 7 graduated). DexScreener's own API sends no `marketCap`, `fdv` or `priceUsd` for these untraded pairs.
    - The market cap could be computed from the curve reserves over RPC later. Low value.

## 2. New defaults to "age < 1h"
- Shown as the chip "Filter: age < 1h": removable, and editable in the panel. Exactly 1 h old counts as not under 1 h.
- **How the stages work:** a coin is in **New** while its bonding curve is under the final-stretch threshold (70%; corrected in round 4), whatever its age.
  - So New includes called coins and DexScreener-called coins that are hours old: 360 of 520 were older than 1 h.
  - The default chip hides them. Removing the chip shows them all again.
- Saved board setups move to `hc-board-setup-v4` so the new defaults take effect.

## 3. Chip row
- Up to two rows of chips. Whatever doesn't fit collapses into "+N more", which opens the filters panel; its tooltip lists the hidden chips.
- The column's own filters (age, market cap) come first, before the shared hide toggles.
- Checked every column at 980, 1100 and 1440: nothing overflows.

## 4. Candles
- `fillCandles` fills each empty slot with a flat candle at the previous close, marked `filled`. Long gaps fill at most 600 slots.
- **Cards:** candles sit evenly side by side with a 1 px gap, 3–10 px wide.
  - With few candles they stop at 10 px and sit at the right.
  - With many, the latest are shown at 3 px.
  - Filled slots are grey dashes; hovering says "no change seen in this slot · shown at the previous close".
- **Pop-up:** filled slots are grey flat bars instead of blank gaps.
- "Collecting" counts only real candles.

## 5. Card: logo, address, links
- **Logos:**
  - All rows with an image render it: 32 of 32 on screen checked; images off screen lazy-load.
  - On the board, 405 rows have an image and 712 don't: 216 recorder coins whose metadata wasn't fetched or had no image, and 496 DexScreener rows with no `imageUrl`.
  - A failed image falls back to the plain square. A new image for the same coin gets a fresh try.
- **Address:** a shortened address with a copy icon, as its own button.
  - Clicking it copies the full address and shows "Copied" for 1.5 s. It never opens the pop-up.
  - Comfortable: right end of the links row. Compact: beside the age, as the first 4 characters ("3Z6g…"), because every pump.fun address ends in "pump".
- **Links:**
  - "pump.fun ↗" on every card.
  - "DexScreener ↗" (`dexscreener.com/solana/<mint>`) once the coin is 2 min old, or always for DexScreener rows.
  - Coverage: 26 of 26 sampled coins aged 1 min or more had a page; none of the 4 under 1 min did.
- **Hover actions** are now Watch, Hide and Alert. They sit over the chart (Comfortable) or the reason line (Compact). Copy and pump.fun are still in the right-click menu.
- **Heights:**
  - Comfortable: 130/136 → 145/151 px (+15).
  - Compact: 76/82 px, unchanged.
  - Compact stats drop out whole instead of being cut mid-word.

## 6. "Order held · hovering"
- Renamed from "paused", with a new tooltip. Keyboard focus shows "Order held · focus".
- The hold is released when:
  - the pointer leaves the column;
  - the window loses focus;
  - the pointer leaves the document;
  - the page is hidden;
  - 10 s pass without pointer movement.
- New setting "Hold order while hovering", on by default.
