# Fonts for the terminal look: Instrument Sans + JetBrains Mono (checked 21 Dec)

Chosen by the user: Instrument Sans for text, JetBrains Mono for every number, ticker, address and table. Both
self-hosted. Specimen: `C:\Users\ayaan\hypedcoin-redesign-screenshots\terminal-prep\glyphs-instrument-jbm.png`.

| Check | Instrument Sans | JetBrains Mono |
| --- | --- | --- |
| Licence | SIL OFL 1.1 (Fontsource) | SIL OFL 1.1 (already in `web/public/fonts`, with its OFL text) |
| File | variable 400–700, Latin woff2 30 KB | static 400 / 600 / 700, 92–95 KB each (a variable Latin subset is 40 KB) |
| Equal-width digits, default | **No.** 1 is 38 units, 0 is 68 (at 100 px) | Yes (monospace, 60) |
| Equal-width digits with `tnum` | Yes (all 60) | Yes |
| 0 vs O | Distinct by width (0 is 67, O is 79), same shape family | Clear: dotted 0 |
| 1 vs l | Clear (1 has a flag) | Clear |
| I vs l | **Not distinct.** Both plain bars (25.4 vs 24 wide); "Ill" reads as three strokes | Clear (I has serifs, l has a tail) |

**What this means for the build:**
- Every number, ticker, address, time, wallet and table cell is JetBrains Mono, so neither sans weakness reaches the
  data.
- Where a number sits in sans prose (e.g. "34% of coins at 90 doubled"), turn on `tnum`, so figures still line up
  when they change.
- Coin names stay in the sans (they are names, not identifiers); the ticker next to them is mono.
