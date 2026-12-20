# Visual polish: proposal (Checkpoint 3a)

**Status:** proposal only. No product code has changed. Pick a type pairing (and approve or adjust the rest), then
Checkpoint 3b implements it at 1440 / 980 / 768 / 375 / 320 with axe, contrast, focus, reduced-motion and
performance checks and before/after screenshots. Nothing is deployed.

**Unchanged by any of this:** scores, signals, safety grades, untested warnings, TG labels (TG1–TG19), plan gating,
filters, and the wording of all risk text. Polish only changes how they look.

Screenshots are in `C:\Users\ayaan\hypedcoin-redesign-screenshots\part-3a-polish-proposal\`. The tile and pop-up
shots are the real running app on live data (frozen at one moment), with each pairing swapped in.

- `tiles-current.png`, `tiles-A.png`, `tiles-B.png`, `tiles-C.png`: one row of three tiles per pairing.
- `popup-*.png`: the pop-up header and stats per pairing.
- `header-*.png`: the app header per pairing.
- `glyphs.png`: glyph check (0/O, 1/l/I, 8/B, 5/S, tabular figures) for all four.
- `sheet.png`: logo marks, wordmarks, elevation swatches, icon set, control states, chips.

Logo SVGs are in `docs/polish/`.

## 1. Type: three pairings

All are SIL Open Font License 1.1 (checked on Fontsource, 21 Dec) and self-hostable: one variable woff2 per family,
22–40 KB each for the Latin subset.

| | Sans (names, labels, prose) | Mono (prices, %, addresses, times) | Size (both, woff2) |
| --- | --- | --- | --- |
| Current | Space Grotesk (excluded from now on) | JetBrains Mono | – |
| **A** | **Geist** | **Geist Mono** | 29 + 23 KB |
| **B** | **Manrope** | **JetBrains Mono** (kept) | 25 + 40 KB |
| **C** | **Hanken Grotesk** | **Red Hat Mono** | 35 + 22 KB |

**Checks, measured in the browser (`glyphs.png`):**
- **Tabular figures:** all six faces have equal-width digits with `tnum` on (`1111111111` and `0000000000` measured
  the same width at 40 px).
- **0 vs O:** clear in every mono face. Geist Mono and Red Hat Mono use a slashed zero (with `zero`); JetBrains Mono
  uses a dotted zero. In the sans faces 0 is narrower than O.
- **1 vs l:** clear in all six (1 has a flag).
- **Not perfect anywhere:** capital I vs lower-case l look alike in all three sans faces, and in the current one. So
  tickers, addresses and anything to be copied stay in the mono face, as now.

**How they read on our screens:**
- **A · Geist + Geist Mono:** one family, so sans and mono share proportions; slashed zero; crisp at 11–12 px. It
  reads most like a trading terminal. Numbers are the same width as now (240 units), so no tile layout changes.
- **B · Manrope + JetBrains Mono:** smallest change (the mono stays). Manrope is wider and rounder, friendlier, but
  less dense; names truncate a little sooner on 375 px tiles.
- **C · Hanken Grotesk + Red Hat Mono:** warmer and calmer. Hanken's figures are 7% narrower (224 vs 240 units), so
  more fits on small tiles. Red Hat Mono has the lightest texture of the three monos.

**Recommendation: A.** It has the most terminal-like numbers, a shared family and a slashed zero, without any
layout change.

## 2. Type scale

Base 14 px for UI, numbers in mono with `tnum` (and `zero` where available). Line heights are on a 4 px grid.

| Token | Size / line | Weight | Used for |
| --- | --- | --- | --- |
| `micro` | 11 / 16 | 500 mono | chart captions, axis notes, "30s candles · last 5 min" |
| `xs` | 12 / 16 | 400–500 | captions, chips, badges, meta lines |
| `sm` | 14 / 20 | 400 | body, buttons, table cells |
| `base` | 16 / 24 | 500 | tile names, pop-up section text |
| `lg` | 20 / 28 | 600 | section titles, pop-up stat values |
| `xl` | 24 / 32 | 600 | page title, pop-up coin name |
| `num-l` | 28 / 32 | 600 mono | tile market cap |
| `num-xl` | 36 / 40 | 600 mono | pop-up market cap |

Uppercase tracking +0.08em only on the 12 px section labels (SIGNAL, RISK). Names get −0.01em, display −0.02em.

## 3. Colour: refinement with elevation

Same identity (deep green-black, signal green), but with clearer depth and stronger control borders.

| Level | Colour | Used for |
| --- | --- | --- |
| e0 page | `#05090B` | page background |
| e1 tile | `#0A1311` | tiles, table rows, panels |
| e2 raised / hover | `#0F1B17` | tile hover, chips, input fill |
| e3 pop-up / dialog | `#13221C` | pop-up, drawers; plus shadow `0 16px 48px rgb(0 0 0 / .55)` and a 1 px `#1B3027` edge |
| e4 tooltip / menu | `#192C24` | tooltips, menus, candle tooltip |

**Text and marks**

| Token | Colour | Change |
| --- | --- | --- |
| fg | `#E2F1E9` | was `#DCEFE6` |
| muted | `#A3C4B4` | was `#9CC2B0` |
| subtle | `#86A898` | was `#7FA894` |
| up % | `#45F09E` | – |
| down % | `#FF7A84` | – |
| warning | `#FFCB62` | – |
| danger text | `#FF959D` | – |
| line-strong | `#4A8A6B` | was `#3F7A5E`: 3.9 → 4.6 on tiles |
| candle up | `#3FE596` | – |
| candle down | `#FF5D6A` | – |

Accent and focus stay `#4DFFA6`.

**WCAG contrast (measured; text needs 4.5:1, borders, focus and candles need 3:1)**

| Token | Colour | e0 page | e1 tile | e2 raised / hover | e3 pop-up / dialog | e4 tooltip / menu | Need |
|---|---|---|---|---|---|---|---|
| fg (body, numbers) | `#E2F1E9` | 17.1 | 16.1 | 15.1 | 14.1 | 12.6 | AA 4.5 |
| muted (labels) | `#A3C4B4` | 10.6 | 10.0 | 9.3 | 8.7 | 7.8 | AA 4.5 |
| subtle (captions) | `#86A898` | 7.7 | 7.2 | 6.8 | 6.3 | 5.7 | AA 4.5 |
| accent text | `#4DFFA6` | 15.4 | 14.5 | 13.6 | 12.7 | 11.3 | AA 4.5 |
| up (+%) | `#45F09E` | 13.5 | 12.8 | 11.9 | 11.2 | 10.0 | AA 4.5 |
| down (−%) | `#FF7A84` | 8.0 | 7.5 | 7.0 | 6.6 | 5.9 | AA 4.5 |
| warning text | `#FFCB62` | 13.3 | 12.5 | 11.7 | 11.0 | 9.8 | AA 4.5 |
| danger text (risk) | `#FF959D` | 9.6 | 9.0 | 8.4 | 7.9 | 7.0 | AA 4.5 |
| line (dividers, decorative) | `#1B3027` | 1.4 | 1.3 | 1.3 | 1.2 | 1.1 | – |
| line-strong (control borders) | `#4A8A6B` | 4.9 | 4.6 | 4.3 | 4.0 | 3.6 | 3:1 |
| focus ring | `#4DFFA6` | 15.4 | 14.5 | 13.6 | 12.7 | 11.3 | 3:1 |
| candle up | `#3FE596` | 12.2 | 11.5 | 10.8 | 10.1 | 9.0 | 3:1 |
| candle down | `#FF5D6A` | 6.7 | 6.3 | 5.9 | 5.5 | 4.9 | 3:1 |

Every pair passes. Up and down are never shown by colour alone: ▲/▼ and the sign stay. The light theme gets the same
structure (five levels), checked in 3b.

## 4. Premium details

- **Icons:** one inline-SVG set on a 20 px grid, 1.5 px stroke, `currentColor`, round caps. Each icon has a text label
  or `aria-label`; decorative icons are `aria-hidden`. It replaces the text glyphs ★ ⚠ ✕ ❚❚ ● ↕ and any emoji. The
  first 13 icons are in `sheet.png`: watch, alert, copy, external, close, freeze, filter, search, signal, telegram,
  risk, safety, clipped.
- **Radii:** tiles 12 px, pop-up 16 px, controls 8 px, chips and badges fully rounded, tooltips 8 px.
- **Shadows:** none on e0–e2 (borders do the work); e3 and e4 get the soft shadow above. No glows.
- **States:**

| State | Treatment |
| --- | --- |
| Hover | background one level up, border to line-strong; 120 ms |
| Press | 1 px down, e3 background; 80 ms |
| Focus-visible | 2 px accent outline, 2 px offset; always on for keyboard, never for mouse |
| Disabled | 45% opacity plus `aria-disabled`, still focusable where it explains why |

- **Price flash:** the price text background tints up or down for 300 ms (under the 400 ms limit), ease-out, once per
  real change. It does not flash on seeded or first load. It is off entirely with `prefers-reduced-motion`.
- **Tile lift:** on hover, translateY(−1px) plus a border change, 120 ms; no lift with reduced motion (border only).
- **Pop-up open/close:** fade with scale 0.98 → 1, 160 ms open and 120 ms close; reduced motion fades only, 0 ms
  scale. Focus goes to the close button, as now.
- **Skeletons:** static e2 blocks in the exact tile layout (no layout shift when data lands). A slow 1.6 s pulse,
  none with reduced motion.
- **Empty, quiet and collecting states:** keep the current wording; give each a small icon and a consistent box (dashed
  e1, 12 px radius), so "Chart builds from when you opened the page", "No trades in 5 min" and "Collecting 1/2
  candles" look like one family.
- **Badges and chips:** five tones, each a tinted fill plus a 1 px border of the same hue, so they hold up for colour
  blindness and in greyscale:
  - signal: accent;
  - neutral: e2;
  - untested: warning;
  - red flag: danger;
  - TG: neutral, mono.

  Text inside is mono, 12 px. The risk wording itself does not change.
- **Number formatting (all in mono, tabular):**
  - USD: `$1.9K`, `$12.4K`, `$1.25M`, with 3 significant figures on the chart axis.
  - SOL: 2 dp under 10, whole numbers above.
  - Percent: one decimal under 100 (`+12.4%`), whole above (`+340%`), with a real minus sign (U+2212) and ▲/▼.
  - Times: 24-hour local; seconds only on 15 s and 30 s candles.
  - Addresses: `C8bF…irsU`.

## 5. Logo: refined candle-H

The current mark is a plain H on a green square. Proposed: the H is drawn as two candlesticks with wicks, joined by a
rising price line. The right candle sits higher than the left, so the mark itself reads as an up move. It is still an
H at a glance, and it says "charts" instead of a generic letter.

| File | Use |
| --- | --- |
| `docs/polish/mark-candle-h-solid.svg` | app icon, social, 32 px and up |
| `docs/polish/mark-candle-h-16.svg` | favicon: no wicks, since wicks blur at 16 px |
| `docs/polish/mark-candle-h-dark.svg` | header: dark tile, grey left candle, green right candle and line |
| `docs/polish/mark-current.svg` | the current mark, for comparison |

- **Wordmark:** "Hyped" in fg, "Coin" in accent, semibold, −0.02em, in the chosen sans. It is shown per pairing in
  `sheet.png`.
- **Clear space:** half the mark's width on every side.

## 6. Decide

1. **Type pairing:** A (recommended), B or C.
2. **Colour refinement and elevation:** as proposed, or adjust.
3. **Logo:** candle-H as proposed, or keep the plain H.
4. **Anything in section 4** to drop or change.
