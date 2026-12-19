# HypedCoin redesign: Checkpoint 1, audit and proposal (20 Dec 2026)

Branch `redesign`, made from `master`. `master` was fast-forwarded to the approved Phase 1 work (46d85ae) first, so it is the
"merged main" the task describes. **No code has changed in this checkpoint.** This document needs your approval
before any code is written.

Screenshots: `C:\Users\ayaan\hypedcoin-redesign-screenshots\audit\`. They are named `<width>-<plan>-<view>.png`, with
widths 1440 / 1024 / 768 / 375 at 900 px tall, plans `elite` and `free`, and views `board`, `details`, `account` and
`locked`. They come from a local build: the server ran in an isolated copy, with throwaway local test accounts and no
live accounts or keys, on real pump.fun data.

---

## 1. Current-state audit

### 1.1 Measurements taken from the running app

| Check | 1440 | 1024 | 768 | 375 |
|---|---|---|---|---|
| Page scrolls sideways (content width vs window) | no (1430/1440) | **yes (1091/1024)** | no | no |
| Coin rows visible at once (all columns) | 18 | 15 (cut off) | 5 | 3–4 |
| Header height | 49 px | 83 px (wraps) | 83–115 px | 115 px |
| Click targets under 24×24 px | 78–81 | 79–87 | 26 | 23–24 |
| `<main>` landmark / skip link | missing / missing | same | same | same |
| `<html lang>`, one `h1` | ok / ok | ok | ok | ok |

### 1.2 Problems you listed, checked against today's `main`

The live site still has the old look. The merged `main` already went through a "professional pass" (Phase 6b),
so some of these problems are fixed **on screen**, while the old code is still in the repo underneath.

| Known problem | Status on `main` | Evidence |
|---|---|---|
| Neon glow, gradients, glowing tab pill | **Hidden, not removed.** About 150 lines of glow, sweep, grain, reticle-cursor and shimmer CSS are still in `index.css`, switched off by a second block of `!important` overrides. The locked panel still draws radar rings. | `index.css` lines 118–225; `1440-free-locked.png` |
| "Effects" toggle with animation | The button is gone, but `EffectsProvider` still wraps the app, and `Backdrop.tsx` / `Reticle.tsx` are dead code. | `main.tsx`, `lib/effects.tsx` |
| Low density, cards too tall | Better on the board (18 rows at 1440), but each row is 3–4 lines tall, and the presets toolbar plus the signals strip take about 200 px above it. | `1440-elite-board.png` |
| Unlabeled or duplicated numbers | The board labels Signal and Safety, but there are still unlabeled numbers: "– 5m" (a 5-minute change with no label), Top-3 "100%" coloured amber with no text saying why, and "+1 more". "Owner: Creator wallet" and "on pump.fun" survive only on the old card (`LaunchCard.tsx`), which the board no longer uses. | `375-elite-board.png` |
| Header filler (gas, "SOL quiet", tagline) | Hidden on the Pump.fun tab; still shown on the beta tabs, which are out of scope. I found no chain tagline in the current code. | `Header.tsx` |
| Elite header wraps at laptop width | **Still happens** at 1024 and on the Token Sales tab at 1440 (links, Live dot, wallet). | `1024-elite-board.png` |
| Inconsistent spacing, type, radii, colours | Yes: radii 4/6/8/16 px (`rounded`, `-md`, `-lg`, `-2xl`); type sizes 11/12/13/14/15/16 px plus 3xl; two grey scales (`ink-*` and a remapped `slate-*`); four Tailwind colour names (`blue`, `sky`, `indigo`, `lime`) all remapped to the same blue. | `tailwind.config` |
| Low text contrast | **Partly.** Main and muted text pass (5.3–16:1). Failures: hint text (`slate-500`, 3.4–3.9:1), white on the blue Upgrade button (3.85:1), input and select borders (1.58:1, the minimum is 3:1). Section 3.3 has the full table. | contrast script |

### 1.3 Other problems found in this audit

**Layout**
- At 1024 px the three columns overflow the page, so the column headers and chips get cut off ("Filte…",
  "Safety 52 · No r…").
- At 768 and 375 px the presets toolbar (preset select, name box, Save, Copy link, Reset all, USD/SOL)
  appears before any coin. At 375 px the first coin starts at about 540 px down the screen.
- Filters open in a centred modal at every width; on phones they aren't a bottom sheet.

**Coin details** (`board/Drawer.tsx`)
- **Order is wrong for the goal.** Links, then Market, Wallets, Telegram calls, *then* the hype signal, then untested
  warnings, then Safety. The signal and the risk summary are at the bottom.
- The drawer is `role="dialog"` with `aria-modal="false"`: focus isn't kept inside, and it doesn't return to the row on close.

**Accessibility**
- No modal keeps keyboard focus inside it or returns focus on close. Esc does work.
- The "Live · updated Ns ago" text is inside `aria-live="polite"` and changes every second, so a screen reader
  would announce it constantly.
- Coin logos have `alt=""` (decorative). The task asks for `alt="<name> logo"`.
- Meaning shown by colour alone: the amber Top-3 share, amber "Dev sold", the green/red 5-minute change (the sign is
  shown, so that one passes), and the red "From peak" value (it has a label, but the "bad" state is colour only).
- Coin rows are `div role="button"` and contain other buttons (copy, links). Interactive elements inside a button is
  invalid ARIA, and screen readers flatten them.

**Other**
- The fonts (Inter, JetBrains Mono, Unbounded) load from Google Fonts. That's a third-party request on every visit,
  and the text changes font once they arrive. Nothing is bundled locally.
- Two signal-tier styles (`TIER_STYLE` in `Signals.tsx`, plus the chips in `board/Row.tsx`), two `Section`
  components (Drawer and Signals), two detail views (the board `Drawer` and the old `LaunchModal`), and two
  `CopyButton`-like helpers.

---

## 2. Design direction (one page)

**Tone.** A calm, precise research instrument. Data first, no hype styling, nothing that looks like a casino. The
loudest thing on screen is a **fresh signal**; the second loudest is a **red flag beside it**.

**Theme.**
- Dark is the default. A light theme is added.
- The first visit follows `prefers-color-scheme`. A Theme control in the account menu (System / Dark / Light) is
  saved in `localStorage` under `hc-theme`.
- To avoid a flash on load, a small inline script in `index.html` sets `data-theme` before React starts.

**Colour.**
- A neutral grey base and **one accent (blue)**, used only for interactive things: links, the primary button,
  the selected tab, focus.
- Semantic colours carry meaning only:
  - **red** means red flags or collapsed;
  - **amber** means untested warning or caution (lapsed signal, stale data);
  - **green** only means "this check passed", never "safe".
- The signal tier uses the accent with a solid weight, not green.
- Every coloured state also has a word and/or an icon with an accessible name. For example:
  - "⚠ Red flags" (an icon plus the text);
  - "Collapsed −86%";
  - "Signal 80 · lapsed 2h ago".

**Typography.**
- System UI stack: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Monospace stack for addresses: `ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace`.
- The Google Fonts link is removed.
- Every number uses `font-variant-numeric: tabular-nums`.
- Scale: 12 / 14 / 16 / 20 / 24 px. 12 is the minimum, used only for labels and meta text.

**Spacing and shape.**
- A 4 px scale (4, 8, 12, 16, 24, 32).
- **One radius: 6 px.** Fully round only for dots and avatars.
- 1 px borders instead of glows; at most one soft shadow, for floating layers (menus, dialogs, drawer).
- No gradients anywhere.

**Motion.**
- At most 120 ms colour/opacity transitions.
- No entrance animations, shimmer, spinning or pulsing. Skeletons are static blocks.
- Under `prefers-reduced-motion` all transitions are 0 ms.
- `EffectsProvider`, `Backdrop`, `Reticle` and all their CSS are deleted.

---

## 3. Design tokens

### 3.1 How they're implemented (the project's existing method, extended)

- **CSS variables** in `web/src/index.css`: `:root` (dark) and `:root[data-theme="light"]`. Values are stored as
  `R G B` channels, so Tailwind's opacity modifiers keep working.
- **Tailwind** (`tailwind.config.js`) maps semantic names to the variables, e.g. `bg-surface`, `text-muted`,
  `border-strong`, `text-danger`, `bg-danger-soft`.
- The remapped `blue/sky/indigo/lime/slate/ink` palettes are removed **after** every component is moved, so
  nothing breaks mid-way. A test fails the build if any of those class names are left in the in-scope files.

### 3.2 Colour tokens

| Token | Dark | Light | Used for |
|---|---|---|---|
| `bg` | `#0e1014` | `#f6f7f9` | page |
| `surface` | `#15181d` | `#ffffff` | columns, drawer, menus |
| `surface-2` | `#1c2027` | `#eef0f3` | hovered row, input fill, table header |
| `surface-3` (neutral chip) | `#262b33` | `#e4e7eb` | neutral chips, selected segment |
| `text` | `#e8eaed` | `#14171c` | primary text, numbers |
| `text-muted` | `#b0b6bf` | `#454c56` | labels |
| `text-subtle` | `#959ca7` | `#5b636e` | meta (ages, units). Never for anything you must read to act |
| `accent` (fill) | `#3567d6` | `#2456c4` | primary button, selected tab underline |
| `on-accent` | `#ffffff` | `#ffffff` | text on accent |
| `accent-text` | `#7aa7ff` | `#1f4fb8` | links, signal tier text |
| `accent-soft` | `#1a2a4a` | `#e8effc` | signal chip background |
| `danger` / `danger-soft` | `#ff8a80` / `#3a1f1e` | `#b42318` / `#fdeceb` | red flags, collapsed |
| `warning` / `warning-soft` | `#f0b94a` / `#33270f` | `#8a5300` / `#fdf3e1` | untested warnings, lapsed, stale |
| `success` / `success-soft` | `#5fd38a` / `#14301f` | `#18794e` / `#e6f4ec` | "check passed" only |
| `border` (decorative) | `#2a2f37` | `#dfe3e8` | dividers between rows (no meaning) |
| `border-strong` | `#6b7380` | `#7d8590` | input, select and checkbox borders, focusable outlines |
| `focus` | `#8ab4ff` | `#1f4fb8` | 2 px focus ring, 2 px offset |

### 3.3 Contrast, calculated with the WCAG 2.x formula (`scripts/contrast-tokens.py`, run with `python3`)

**Proposed: text on backgrounds (minimum 4.5:1)**

| Text token | Dark: bg / surface / surface-2 | Light: bg / surface / surface-2 |
|---|---|---|
| text | 15.80 / 14.76 / 13.56 | 16.76 / 17.96 / 15.73 |
| text-muted | 9.33 / 8.72 / 8.01 | 8.09 / 8.67 / 7.60 |
| text-subtle | 6.88 / 6.43 / 5.91 | 5.67 / 6.08 / 5.32 |
| accent-text | 7.98 / 7.46 / 6.85 | 6.83 / 7.32 / 6.41 |
| danger | 8.34 / 7.79 / 7.16 | 6.13 / 6.57 / 5.76 |
| warning | 10.65 / 9.95 / 9.14 | 5.90 / 6.33 / 5.54 |
| success | 10.13 / 9.46 / 8.69 | 5.04 / 5.41 / 4.74 |

**Proposed: chips (text on its own soft background)**

| Pair | Dark | Light |
|---|---|---|
| danger on danger-soft | 6.60 | 5.75 |
| warning on warning-soft | 8.17 | 5.75 |
| success on success-soft | 7.59 | 4.77 |
| accent-text on accent-soft | 5.97 | 6.34 |
| text on surface-3 | 11.81 | 14.48 |
| on-accent on accent (buttons) | 5.17 | 6.56 |

**Proposed: non-text (minimum 3:1)**

| Pair | Dark | Light |
|---|---|---|
| border-strong vs surface / bg | 3.72 / 3.98 | 3.73 / 3.48 |
| focus ring vs bg / surface | 9.12 / 8.52 | 6.83 / 7.32 |
| border (decorative divider, no meaning, so exempt) | 1.32 | 1.29 |

**Current (for comparison):** text 14.1–16.4 ✓; muted `ink-400` 5.3–6.1 ✓; hint `slate-500` **3.4–3.9 ✗**;
white on the Upgrade button **3.85 ✗**; input border vs surface **1.58 ✗**.

### 3.4 Other tokens

| Group | Values |
|---|---|
| Type | `text-xs` 12/16, `text-sm` 14/20, `text-base` 16/24, `text-lg` 20/28, `text-xl` 24/32; weights 400 / 500 / 600 |
| Spacing | Tailwind's default 4 px steps; only 1, 2, 3, 4, 6, 8 (4–32 px) in new code |
| Radius | `--radius: 6px` (`rounded`); `rounded-full` for dots and avatars only |
| Shadow | `--shadow-float: 0 8px 24px rgb(0 0 0 / .35)` dark, `0 8px 24px rgb(16 24 40 / .12)` light. Menus, dialogs and the drawer only |
| Z-index | base 0 · sticky headers 10 · drawer 30 · menu/popover 40 · dialog 50 · toast 60 · skip link 70 |
| Row height | Compact 56 px, Comfortable 88 px, fixed so live updates never move the list |

---

## 4. Wireframes

Notation: `[ ]` button, `▾` select, `⚠` warning icon, `⛔` red-flag icon, `●` accent dot. All text in quotes is
existing wording or wording from the code.

### 4.1 Board, 1440 px, Compact

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [skip to main content]  (visible only on focus)                                                      │
│ ■ HypedCoin  Pump.fun   Channel trust  Methodology         ● Live · updated 4s ago   ELITE   Cg7B6…Jv8 ▾│  48 px, one line
├──────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ Strongest signals now  (95+)(90+)(80+)  "34% doubled within 24 h in testing"                          │  one line;
│ "No coin is at 90+ right now…"  (or up to 5 compact entries)                                         │  collapsible
├──────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 🔍 Search name, ticker, address  [/]   Filters (2) ▾   Preset ▾   USD|SOL   Density: Compact|Comfortable│  single bar
├───────────────────────────────┬──────────────────────────────┬───────────────────────────────────────┤
│ New 157  "newest 150 of 11,188│ Final stretch 4              │ Graduated 29 of 226                   │
│ tracked in 24 h"  Sort ▾ [⏸]  │ Sort ▾ [⏸]                   │ Sort ▾ [⏸]   Market cap ≥ $5k ×       │
├───────────────────────────────┼──────────────────────────────┼───────────────────────────────────────┤
│ ▣ PROB  Probex          $1.8K │ ▣ KURO Kuro Inu       $16.8K │ ▣ QPANIC Quantum Panic        $49.0K  │ row = 56 px
│ ● Signal 80 · 2m   ⛔ Red flags│ ● Signal 60 · 4m  Safety 73  │ Signal 60 · lapsed 2h  ⚠ 1 untested  │
│ Curve 3% · Peak −4% · 3s  ☆ ⧉ │ Curve 93% · Peak −2% · 17h   │ Peak −35% · TG13 ×2 · 4h      ☆ ⧉    │
└───────────────────────────────┴──────────────────────────────┴───────────────────────────────────────┘
```

**Row hierarchy:**
1. Logo, ticker, name, market cap.
2. **Signal tier and how long ago it fired**, with risk right beside it:
   - an active signal gets an accent chip;
   - a lapsed one is neutral and reads "lapsed 2h";
   - then "⛔ Red flags" / "⚠ N untested" / "Collapsed −86%".
3. Curve, From peak (labelled "Peak −35%"), TG label and call count, age.
4. Actions (☆ watchlist, ⧉ copy). The row itself opens details.

**A coin with red flags** gets a 3 px red left edge, plus the red-flag chip. It never looks like a clean
opportunity, even with a strong signal.

**Tested odds:** the code and methodology state **only "doubled within 24 h" per tier**
(`TIER_RESULTS`: 95 → 44%, 90 → 34%, 80 → 30%, 60 → 24%). There are no +20% or +50% figures, so they aren't shown.
The odds appear in the signal chip's tooltip and accessible name ("Signal 80: 30% doubled within 24 h in testing"),
and in full in the details view, to keep rows compact.

**Compact vs Comfortable:**
- Compact: 3 lines, 56 px. That fits about 13 rows per column at 1440×900, about 39 on screen, against **18 today**,
  so more than twice as many.
- Comfortable: 88 px, 4 lines, adding buyers, Top-3 share and creator sold.

### 4.2 Board, 375 px

```
┌───────────────────────────────┐
│ ■ HypedCoin   ELITE   ☰ / ▾   │  header 48 px; Channel trust/Methodology/theme in the menu
│ 🔍 Search…        [Filters 2] │  filters open a bottom sheet
│ (New 157)(Final 4)(Grad. 29)  │  segmented column switch
│ Strongest signals: none at 90+│  one line, tap to expand
├───────────────────────────────┤
│ ▣ PROB  Probex          $1.8K │
│ ● Signal 80 · 2m  ⛔ Red flags │
│ Curve 3% · Peak −4% · 3s  ☆ ⧉ │
└───────────────────────────────┘
```

Presets, USD/SOL and density move into the Filters sheet. Coin details open full-screen with a back button.

### 4.3 Coin details (drawer at ≥768 px, full-screen at 375)

```
┌ PROB  Probex                                 [×] ┐
│ 5BpW…UWNwG ⧉     pump.fun ↗  Chart ↗  Solscan ↗  │
├──────────────────────────────────────────────────┤
│ SIGNAL                      │ RISK                │  side by side ≥ 440 px,
│ ● Signal 80 · fired 2m ago  │ ⛔ Red flags: 1 check│  stacked below that
│ "30% doubled within 24 h    │   failed            │
│  in testing"                │ ⚠ 2 untested        │
│ Peak tier 90 at 14:02       │ Peak −4% from $1.9K │
│ Conditions met: ✓ ✓ ✗ ✓     │ (Collapsed banner   │
│ (lapsed: "checked … ago")   │  when −80%+)        │
├──────────────────────────────────────────────────┤
│ TELEGRAM CALLS: TG13 · trust 62 · 12m ago · at $8.2K → +140%  │
├──────────────────────────────────────────────────┤
│ WHO IS BUYING: Buyers 3 · Top-3 share 100% (high) · Snipers … │
├──────────────────────────────────────────────────┤
│ KEY FACTS: market cap, 5m change, curve, created, creator…    │
├──────────────────────────────────────────────────┤
│ SAFETY CHECK: Safety 73 · No red flags. Factor list           │
├──────────────────────────────────────────────────┤
│ "Research data, not financial advice. Most new coins go to    │
│  zero; a signal or a call is not a promise."                  │
└──────────────────────────────────────────────────┘
```

Untested warnings stay labelled "Untested warning" with "not part of the tested score". The Free plan shows the
safety section as locked, exactly as today.

### 4.4 Plan gate (Free)

```
┌──────────────────────────────────────────────┐
│ 🔒 Hype Feed is part of Pro                  │
│ "Coins already trading that are trending on X.│
│  Your Free plan includes Pump.fun."          │
│ [See Pro plans]   (secondary: Back to Pump.fun)│
└──────────────────────────────────────────────┘
```

There's no radar animation, no countdown and no fake urgency. The way out has equal weight to the upgrade button.
(The beta tabs are hidden by default once `SHOW_BETA_TABS=false`. For Free users the gates that remain are the
locked safety score and the locked channel-trust page.)

---

## 5. Component inventory

**Restyle (keep the logic):**
- `Header.tsx`, `ModeTabs.tsx`, `WalletButton.tsx` (account menu)
- `Locked.tsx` (`LockedPanel`, `LockedScore`, `PlanChip`)
- `board/Board.tsx`, `board/Row.tsx`, `board/Drawer.tsx`, `board/FilterPanel.tsx`
- `Signals.tsx` (`SignalChip`, `SignalPanel`, `TelegramPanel`, `TopSignals`, the page shell for Channel trust and Methodology)
- `Badges.tsx` (`SafetyBadge`), `AlertsModal.tsx`

**Merge duplicates:**

| Duplicate | Into |
|---|---|
| `Section` (Drawer) + `Section` (Signals) | `ui/Section` |
| Tier styles in `Signals.tsx` + `board/Row.tsx` | one `SignalChip` |
| `CopyButton` (Row) + the copy buttons in modals | `ui/CopyButton` |
| `Toggle` (FilterPanel), `Segmented` / `PillSelect` / `SearchPill` (Controls) | `ui/Toggle`, `ui/Segmented`, native `ui/Select`, `ui/SearchInput` |
| `Page` (Signals), `FilterPanel` dialog, `AlertsModal` and `WalletModal` shells | one `ui/Dialog` (focus trap, return focus, Esc) |
| `board/icons.tsx` + `LockIcon` | `ui/icons` |

**New primitives in `web/src/ui/`, no new libraries:**
- Button, IconButton (≥24 px, 44 px on touch), Chip/Badge, Input, Select (native `<select>`), Checkbox, Toggle
  (`role="switch"`), Tooltip (with keyboard focus), Menu (WAI-ARIA menu button), Dialog/Sheet/Drawer.
- Tabs (WAI-ARIA tabs), Table (real `<table>` for the channel-trust and safety-factor lists).
- Toast. None exists today; it's needed for "Address copied" and watchlist feedback, announced through a polite live region.
- Skeleton (static), EmptyState, SkipLink, and a `useFocusTrap` hook.

**Delete:**
- `lib/effects.tsx`, `Backdrop.tsx`, `Reticle.tsx`, and the effect CSS in `index.css`.
- The Google Fonts `<link>` in `index.html`.

**Unchanged (out of scope):** `LaunchView`, `LaunchCard`, `LaunchModal`, `TokenCard`, `SecurityModal`,
`FilterBar` and `TimeRangeSlider`. They move behind `SHOW_BETA_TABS`. They keep working, and shared primitives
may change their look slightly.

**The coin row becomes valid HTML.** Today it's a `div role="button"` with buttons inside it. The new row is a list
item whose ticker is a real `<button>` that opens details (the whole row stays clickable for the mouse), with the
star and copy buttons as separate siblings.

---

## 6. Decisions I need from you before Checkpoint 2

1. **Approve this direction and the tokens** (or change colours, radius, row heights).
2. **axe-core as a dev dependency**, for the automated accessibility check:
   - version 4.14.1, 3.4 MB unpacked, MPL-2.0 licence, **no dependencies of its own**;
   - it would be injected into the headless browser I already use, so no Playwright is needed;
   - it's dev-only, never shipped to users.

   Without it, the "zero serious/critical violations" check can't be run.
3. **No screen reader is installed** (NVDA is not on this machine). Windows Narrator is built in. I can do a
   Narrator spot check, or you can install NVDA if you want that specifically.
4. **`SHOW_BETA_TABS`** is a build-time flag (`VITE_SHOW_BETA_TABS`). Changing it means a rebuild, which on Railway
   is a deploy. A server-side flag would need a server change, which this task forbids, so I propose the build-time
   version.
5. **Coin logo alt text:** the task asks for `alt="<name> logo"`. The name is already next to the logo, so screen
   readers would say it twice. WCAG treats such logos as decorative (`alt=""`). I recommend keeping `alt=""`. Your call.

## 7. Not verified in this checkpoint

- No automated accessibility tool was run (axe isn't installed). The findings above come from code reading, measuring
  the page in the browser, and the screenshots.
- No screen-reader testing.
- 200% zoom and 320 px width were not tested yet (375 px was).
- I couldn't render the light theme yet, because it doesn't exist. Its contrast is calculated, not seen.
