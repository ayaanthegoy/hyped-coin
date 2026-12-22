# Terminal round 2: plan (21 Dec, branch `terminal-theme`, local only)

**Scope:** frontend only; no server, recorder or study changes. Every control below uses a field the page already
gets. Anything that would need more data is built disabled, with the tooltip "Needs live trade data (next update)".

**Data sources:**
- `/api/board` every 3 s (BoardRow);
- `/api/recent` once on load (5 min of history; trade counts for curve coins);
- `/api/coin/:mint` and `/api/coin/:mint/history` for the open coin (snapshots back to launch);
- the in-browser price history (up to 60 min per coin).

**Coverage:** measured on the local board on 21 Dec, 1,078 coins: 513 from the recorder and 565 from DexScreener.
The same fields are not filled for both kinds of coin:

| Field | Recorder coins (513) | DexScreener coins (565) |
| --- | --- | --- |
| `buyers`, `sniperSol`, `top3Share` | 176 (trade feed saw them from launch) | none |
| `buys5m`, `sells5m`, `vol5mUsd` | none (the 5-min trade buffer is off until after Study III) | all |
| `safety` | 283 | none |
| `signal` | 505 | none |
| `curvePct` | 454 | 331 |
| `drawdownPct` | 454 | 547 |

A filter on a field a coin doesn't have hides that coin unless "Keep coins with no data for a filter" is on. This
is the existing `includeUnknown` behaviour, kept and shown in the panel.

## 1. Scan control

| Item | Uses | Notes |
| --- | --- | --- |
| Live / Slow / Manual | client only: the board poll interval of 3 s, 15 s or none | Manual and Slow change the real `setInterval`, so no request is made between scans. Checked in the browser by counting `/api/board` requests over 60 s. |
| Scan now | one `/api/board` fetch | Spinner while in flight, then "Updated Ns ago"; disabled for 2 s after each scan. Works in every mode, frozen included. |
| Paused bar | client | Amber bar under the top bar in Manual mode or while frozen. **Conflict with the brief:** the "14 coins changed" count can't be known without asking the server, which Manual mode must not do. The bar shows how long ago the last scan was instead. A cheap "what changed since" endpoint would need the server (later). |
| `R` and `Space` | client | `R` scans now and `Space` toggles freeze, both ignored while typing or when a button has focus (there Space presses the button). |
| History while slow | client | Runs end after a pause longer than 10 s today, which would cut every 15 s sample into its own run. The gap allowance now follows the poll interval (2.5×). |

## 2. Filters per column

**Range filters**

| Filter | Field | Coverage |
| --- | --- | --- |
| Market cap min/max, with presets $5K, $10K, $25K, $50K, $100K | `mcUsd` | all |
| Age min/max (minutes or hours) | `createdAt` | all |
| Bonding curve % min/max | `curvePct` | curve coins; null for graduated coins |
| Signal minimum (none, 60, 80, 90, 95) | current tier (`activeTier`: `signal` while fresh) | recorder coins. 60 is added to the existing 80/90/95. Now per column (it was global). |
| Safety score minimum | `safety.score` | checked coins; disabled on plans without safety |
| Buyers min | `buyers` | recorder coins seen from launch |
| Buys in 5 min min; buy/sell ratio min | `buys5m`, `sells5m` | DexScreener coins only |
| Volume in 5 min min | `vol5mUsd` | DexScreener coins only |
| Telegram calls min; only calls from channels with trust ≥ X | `telegram.calls[].trust` | called coins |
| From peak: max drop % | `drawdownPct` | most coins |
| Existing wallet fields, kept: top 3 buyers, sniper buys (SOL), creator sold (SOL), bot buyers %, creator's coin count | as now | recorder coins |

**Toggles and text**

| Filter | Field | Coverage |
| --- | --- | --- |
| Hide coins with no trades in the last 5 min (on by default; count shown) | known only, see below | |
| Also hide coins with a flat market cap for 5 min (may hide some that traded) (off by default; count shown) | the page's own history | |
| Hide traps (on by default; count shown) | red flags (`safety.grade` red) and collapsed (`collapsed`) | "Dead" coins move to the no-trades toggle, so a coin isn't counted twice. |
| Hide coins with untested warnings | `warnings` (not neutral) | |
| Hide "safety not checked yet" | `safety === null` | only when the plan includes safety |
| Mayhem: any / only mayhem / hide mayhem | `mayhem` | |
| Has website, X or Telegram | `socials` (unknown when `socialsKnown` is false) | |
| Keywords to include or exclude (name, ticker, address) | `name`, `symbol`, `mint` | |

**"No trades in 5 min" is used only where it is known:**
- **DexScreener coins:** `buys5m + sells5m === 0`.
- **Recorder coins on the bonding curve:** the market cap in SOL moves only when someone trades. The coin counts
  as "no trades" when the page's history covers the whole last 5 minutes without a gap and the price never moved.
  The `/api/recent` seed counts towards that cover, and the trade feed must be connected.
- **Everything else is unknown:** graduated recorder coins (priced from snapshots), coins the page hasn't watched
  for 5 minutes, and any gap. Those stay visible; only the second, off-by-default toggle can hide them.

**Needs Part B: built disabled, with the tooltip**

| Filter | Why it can't be built yet |
| --- | --- |
| Dev holding % | no holdings data |
| Top 10 holders % | no holder list |
| Holders | no holder count (`buyers` counts buyer wallets, not holders) |
| Bundled buys | no per-transaction grouping |
| Dev wallet history (other coins' outcomes) | only the creator's coin count is known |

Snipers aren't disabled: the board already has `sniperSol` (buys in the first 3 slots) for coins the trade feed saw
from launch, so it stays as a filter.

**Panel**
- Changes apply instantly, with "Showing N of M".
- "Clear all" resets the column to its defaults.
- The column header shows each active filter as a chip; clicking a chip opens the panel scrolled to that field, and
  its ✕ removes it.

**Presets (per column: filters plus sort)**
- Save, pick from a list, rename and delete. They are stored in this browser.
- Three starter presets, all from real fields:

| Preset | Filters | Why it makes sense |
| --- | --- | --- |
| Early movers (New) | age ≤ 15 min, buyers ≥ 20, no trades in 5 min hidden, traps hidden, sort by 5m change | Young coins that real wallets are buying now. Buyers is the strongest early field we have; age keeps it early. |
| Near graduation (Final stretch) | curve ≥ 85%, signal ≥ 60, traps hidden, sort by curve | pf-hype-1's tiers all need a well-filled curve. Coins close to graduating with a live signal are the board's main use. |
| Safer graduates (Graduated) | market cap ≥ $25K, safety ≥ 70, untested warnings hidden, from peak ≤ 50% drop, sort by market cap | Graduated coins that kept their value, passed the on-chain checks and carry no untested warnings. It says "safer", not "safe": the score isn't a guarantee. |

**Sort per column:** signal (the default: signal, then activity), newest, market cap, 1m change (from the page's
history), 5m change, 5m volume, buyers, curve %. Each can be ascending or descending. Coins with no value for the
sort field go last either way.

## 3. Card actions

| Action | Uses |
| --- | --- |
| Watch | existing watchlist (`useWatchlist`) |
| Hide | new: a hidden-coins list, saved in this browser |
| Copy address | `mint` |
| Open on pump.fun ↗ | `https://pump.fun/coin/<mint>` |
| Alert me | opens the alert builder with this coin |

- The action row shows on hover or keyboard focus.
- Right-click, or `.` on a focused card, opens the same actions as a menu.
- Watchlist view: a "Watchlist · N" toggle in the status bar that shows only watched coins, in their own columns.

## 4. Alerts

- **Rules run in the browser on each board refresh (no server):**

| Condition | Uses |
| --- | --- |
| Signal reaches ≥ X | `activeTier` |
| Market cap crosses above or below $X | `mcUsd` |
| A watched coin moves ±X% in Y min | the page's history, up to 60 min |
| Called by a channel with trust ≥ X | `telegram.calls` (a call not seen before) |
| A watched coin gets a red flag or collapses | `safety.grade`, `collapsed` |

- **Optional extra condition:** "and has no red flags".
- **Which coins:** any coin, new coins only, watched coins, or one coin.
- **Firing:** a rule fires when its condition becomes true; coins that already match when the page opens don't fire.
  The same coin and rule fire at most once every 10 minutes.
- **Delivery:**
  - in-app toast, and a short sound (Web Audio, no file; volume in settings);
  - browser notification, asked for only when picked.
- **Telegram:** the server already sends Telegram and Discord alerts, but only for 5 fixed events on watchlist coins
  (Elite plan, existing panel kept). Custom rules can't reach Telegram without server work, so per-rule Telegram is
  shown as "coming soon".
- **Rule list:** on/off, edit, delete and "last fired Nm ago" for each rule.
- **History:** the last 50 alerts fired; clicking one opens the coin.
- **Button:** "Alerts · N on".

## 5. Charts

**Card charts**

| Item | Uses |
| --- | --- |
| Faint line at the market cap when the page opened | history at `openedAt` |
| Lime tick at the moment the signal fired | `signalPeakAt`, only while signal = peak (same rule as the SIG line) |
| Crosshair with time and market cap | the existing tooltip, plus a vertical line |
| Spread-out candles | kept from last round |

**Pop-up chart**

| Item | Uses |
| --- | --- |
| Timeframes 15s / 30s / 1m / 5m, remembered | client |
| Range buttons 15m / 1h / 6h / 24h / All | history span; ranges longer than the data are disabled with "no data yet" |
| Log / Linear | existing |
| Volume on / off | volume is known only for the 5 minutes before open (trade history) |
| Mcap / Price | Mcap with a USD/SOL toggle, approved last round (no per-token price) |
| Marker: signal fired | `signalPeakAt` |
| Markers: Telegram calls | one per call (`telegram.calls`); the crosshair readout names the channel and trust |
| Marker: creator sold | **not possible:** `creatorSoldSol` has no time |
| Marker: collapse | only when `collapsed` is true and the chart itself shows an 80%+ fall from its high: placed at the first candle at or below 20% of that high |
| Reset view | fits the time range and the price scale |
| Readout | full OHLC plus volume (volume shown as "–" where unknown) |
| Overlay | 20-candle moving average (MA 20) toggle: a line series from the closes, no new package. VWAP skipped (it needs per-candle volume, which only the 5 minutes before open have). |

## 6. Settings

All of these are client-only and saved in this browser:
- density: comfortable (132 px cards) or compact (about 96 px: no chart row);
- columns: show or hide each column and the right rail, and reorder the columns;
- default card candle size: 15s, 30s or 1m;
- currency: USD or SOL;
- sound: on/off, volume and a test button;
- flash animations: on/off (separate from reduced motion);
- hidden coins, with Unhide;
- the keyboard shortcuts;
- Reset all settings.

## 7. Wording

Every label is checked; the before → after table is in the round-2 report. Empty states say why they're empty and
what to do.

## Build order

1. Scan control and polling.
2. Filters, activity, presets and sort.
3. Card actions, hidden coins and the watchlist view.
4. Alerts.
5. Charts.
6. Settings.
7. Wording.
8. Tests, axe, performance and screenshots.
