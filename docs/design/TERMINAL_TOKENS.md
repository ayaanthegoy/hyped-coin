# Terminal theme: tokens and contrast (21 Dec)

**Where the values live:**
- **Source of truth:** `web/src/tokens.css`, the only place colours, fonts, radii and flash timing are defined.
- **Tailwind:** `tailwind.config.js` reads those variables. It adds no colours of its own; the older palette names
  map onto the tokens.
- **Contrast check:** `python3 scripts/contrast-terminal.py` regenerates the tables below.

## Changes from the brief's tokens

| Token | Brief | Now | Why |
| --- | --- | --- | --- |
| faint | `#7D8693` | `#808996` | 4.49:1 on raised (selected tab, chips): below 4.5. Lightened just enough: 4.68 on raised, 5.5 on the page. |
| line-input | – | `#646E7C` (added) | line and line-strong are 1.0–1.5:1, so they can't be the only edge of a text field (needs 3:1). Inputs use line-input (3.2–3.8). line and line-strong stay as the decorative lines the brief asks for. |
| grid | `#151A20` | `#151A20` (as a token) | So the chart doesn't hard-code a colour. Decorative. |
| Flash, rows | 22% | 14% red, 10% amber, 8% lime | At 22%, muted, faint and down text on a flashing row would drop below 4.5:1 for a moment. Rows with coloured text use the lighter tint. Single values with plain text (market cap, SOL price) keep 22%. |

All other tokens are exactly as in the brief.

## Depth levels

| Level | Colour | Used for |
| --- | --- | --- |
| bg | `#0A0C0F` | page, chart background |
| bg-2 | `#0D1014` | top bar, right rail, status bar |
| surface | `#101318` | cards |
| surface-hover | `#151A21` | card hover |
| raised | `#1A1F27` | selected tab, chips, the plain logo square |

## Contrast on every level

Text needs 4.5:1. A line needs 3:1 only when it alone marks a control; otherwise it's decoration (shown as ·).

| Token | Colour | bg `#0A0C0F` | bg-2 `#0D1014` | surface `#101318` | surface-hover `#151A21` | raised `#1A1F27` | Need |
|---|---|---|---|---|---|---|---|
| text | `#E6E9ED` | 16.1 | 15.7 | 15.3 | 14.4 | 13.6 | 4.5 text |
| text-2 | `#C3C9D1` | 11.7 | 11.4 | 11.2 | 10.5 | 9.9 | 4.5 text |
| muted | `#8A93A0` | 6.3 | 6.1 | 6.0 | 5.6 | 5.3 | 4.5 text |
| faint | `#808996` | 5.5 | 5.4 | 5.3 | 4.9 | 4.7 | 4.5 text |
| up / buy | `#2EBD85` | 8.1 | 7.9 | 7.7 | 7.3 | 6.9 | 4.5 text |
| down / sell / trap | `#F6465D` | 5.6 | 5.4 | 5.3 | 5.0 | 4.7 | 4.5 text |
| signal | `#D7FF3A` | 17.0 | 16.6 | 16.2 | 15.2 | 14.4 | 4.5 text |
| warn | `#F0B429` | 10.5 | 10.2 | 10.0 | 9.4 | 8.9 | 4.5 text |
| line | `#1C2128` | 1.2 · | 1.2 · | 1.1 · | 1.1 · | 1.0 · | decoration |
| line-strong | `#2A313B` | 1.5 · | 1.5 · | 1.4 · | 1.3 · | 1.3 · | decoration (hover, button edges; buttons are identified by their text) |
| line-input | `#646E7C` | 3.8 | 3.7 | 3.6 | 3.4 | 3.2 | 3.0 (text fields) |
| grid (chart) | `#151A20` | 1.1 · | 1.1 · | 1.1 · | 1.0 · | 1.1 · | decoration |
| focus ring (signal) | `#D7FF3A` | 17.0 | 16.6 | 16.2 | 15.2 | 14.4 | 3.0 |

**Other pairs**

| Pair | Ratio |
| --- | --- |
| Primary button text (bg on signal) | 17.0 |
| down tag text on its 12% tint | 4.7 |
| warn tag text on its 12% tint | 8.1 |
| up tag text on its 12% tint | 6.5 |
| signal tag text on its 10% tint | 12.7 |
| text on the 22% value flash (up / down, any level) | 10.5–12.6 |
| text-2 on the 22% value flash | 7.7–9.2 |
| Feed row, red 14% tint over bg-2 | faint 4.7, muted 5.3, down 4.7 |
| Feed row, amber 10% tint over bg-2 | faint 4.6, muted 5.2, warn 8.7 |
| Feed row, lime 8% tint over bg-2 | faint 4.55, muted 5.2, signal 14.0 |

## Type

| Use | Font and size |
| --- | --- |
| Text | Instrument Sans 400–700 (variable, 30 KB) |
| Every number, time, address, ticker and table | JetBrains Mono 400–700 (variable, 40 KB) |

- **Hosting:** both self-hosted under the OFL (licences in `web/public/fonts`), with no font requests to Google.
- **Tabular figures:** on for all mono text and tables.
- **Sizes:**
  - 13 px base;
  - 11–11.5 px meta;
  - 10.5 px uppercase labels (+0.06em);
  - 13.5 px coin names and market caps;
  - 15 px card signal numbers;
  - 44 px for the signal number in the pop-up.
- **Glyph checks:** in `fonts-check.md`.

## Shape and motion

| Item | Rule |
| --- | --- |
| Radius | 3 px for cards, inputs and buttons; 2 px for tags and chips; nothing larger. Tailwind's larger radii all map to 3 px; dots stay round. |
| Shadows, blur, gradients | None. Tailwind's shadow and blur scales are set to none. |
| Value flash | 900 ms fade on a real change only (never on load or on a timer), using the Web Animations API, with no forced layout. None under reduced motion. The +/− sign always shows. |
| New feed rows | Slide in (220 ms) with the tint. None under reduced motion. |
