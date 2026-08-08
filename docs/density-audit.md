# Density audit

Where the vertical space in this app goes, measured rather than estimated.

## Method

jsdom does no layout, so every height it reports is `0`. These numbers come from a real Chromium
(Playwright, `deviceScaleFactor: 1`) loading the dev server with a fixed bill seeded into
`localStorage` before first paint, then reading `getBoundingClientRect()` off the rendered page.

**The bill**: 5 people (Alice, Bob, Carol, Dan, Erin), 14 line items off a ramen receipt, every item
assigned, tax 8.75%, tip 20% pre-tax proportional, one $7.00 delivery charge allocated evenly.
Three of the 14 lines have a quantity above 1, and the items subtotal is $165.70.

**Viewports**: 360×640 (the phone the app is designed around), 768×1024, 1280×800, plus 320×640 as
the horizontal-overflow floor.

**"Rows visible in the first screen"** counts item rows whose top *and* bottom fall inside the
viewport minus the sticky total bar — a row half-hidden behind the bar is not visible.

**"Visible controls"** counts `button, input, select, textarea, a[href]` that are rendered, not
`aria-hidden`, and not `sr-only`. It is a proxy for how much the page is asking of the user at rest.

The harness lives outside the repo (it needs a browser, and this app ships no browser-test
dependency). It is reproducible from this description; the seed and the collector are ~150 lines.

---

## Before / after

At **360×640**, the design viewport:

| | Before | After | |
|---|---:|---:|---|
| Document height | 6155px | 2478px | **−60%** |
| Height before the first item row | 514px | 253px | **−51%** |
| Collapsed item row (median) | 265px | 97px | **−63%** |
| Item rows fully visible in the first screen | **0** | **3** | — |
| Visible controls, whole page | 223 | 149 | **−33%** |
| Horizontal overflow | **yes** (425px wide) | no | fixed |
| Taps for the core loop | 7 | 6 | −1 |

Every viewport:

| Metric | 320 | 360 | 768 | 1280 |
|---|---:|---:|---:|---:|
| Document height, before | 6671 | 6155 | 4747 | 4205 |
| Document height, after | 2542 | 2478 | 1707 | 1121 |
| Row height, before | 301 | 281 | 185 | 185 |
| Row height, after | 97 | 97 | 53 | 53 |
| Rows visible, before | 0 | 0 | 2 | 1 |
| Rows visible, after | 2 | 3 | **14 of 14** | 11 |
| Overflow, before | yes (425) | yes (425) | no | no |
| Overflow, after | no | no | no | no |

From 768px up the item row folds to a single line — the chip strip was taking a row of its own with
around 400px of empty space beside it. The whole 14-line receipt fits on one screen at 768×1024.

Block heights at 360, before → after:

| Block | Before | After | Verdict acted on |
|---|---:|---:|---|
| Header | 106 + 60 (Bills row) | 89 | Merged the orphan Bills row in; dropped the date |
| People | 266 | 110 | One strip; removal moved into the rename state |
| Items card | 3853 | 1449 | Rows rebuilt; header band slimmed (833 at ≥768px) |
| Tax + tip | 762 | 136 | Collapsed to summary rows, joined by Charges |
| Charges | 358 | (in the 136) | Same card as tax and tip |
| Summary | 585 | 585 | Earns its space — it is the output |

---

## The core loop, counted

**Add an item → name it → price it → set quantity 2 → assign it to 3 of 5 people.**

Before (7 taps):

1. tap **Add item**
2. tap the name field — *type the name*
3. tap the price field — *type the price*
4. tap **+** on the quantity stepper
5. tap chip · 6. tap chip · 7. tap chip

After (6 taps, 1 extra keystroke):

1. tap **Add item** — the new row takes the cursor, *type the name*
2. tap the price field — *type the price*
3. tap the quantity field — *type `2`*
4. tap chip · 5. tap chip · 6. tap chip

The tap saved is the one that used to be needed to reach the field the user had just created; on a
14-line receipt that is 14 taps. The quantity stepper's `+` was one tap for `2` and *n* taps for
*n*; the field is one keystroke for any value. Focus landing in the new row is asserted in
`src/App.test.jsx` ("puts the cursor in the row it just created"), not assumed.

---

## Where the space went, before

At 360px an item row was 265px because it stacked four blocks and two of them wrapped:

| Part | Height | Why |
|---|---:|---|
| Name field | 32 | — |
| Price × quantity + line total | 76 | Wrapped to two lines: the stepper alone is 144px wide |
| Person chips + 3 action buttons | 92 | Wrapped to two lines: 5×44px chips + All + ⋮ + delete = 358px |
| Per-person preview line | 32 | `Alice $1.30 · Bob $1.30 · …` |
| Padding | 24 | `p-3` |

Fourteen of those is 3.7 screens of scrolling before tax, tip, or the summary.

### The horizontal overflow

At both 320px and 360px the document was **425px wide**. `body { overflow-x: hidden }` meant the
user could not scroll to what was off-screen — it was simply clipped.

The cause was one element: the three-option allocation `fieldset` (`Even / Proportional / Shares`)
inside a global-charge row is 366px of unshrinkable `inline-flex` content, and no ancestor in the
flex column carried `min-width: 0`. A flex item defaults to `min-width: auto`, so that fieldset set
the width of the whole editor column, and every sibling — including the per-person preview line —
stretched to match.

Fixed by putting `min-w-0` on both grid columns, which lets the segmented control's existing
`flex-wrap` do its job. Worth noting that the README claimed "no horizontal scrolling at 360px" and
the a11y suite has a comment saying the responsive sweep is "a static check plus manual testing" —
neither caught it, because neither could measure.

### The invisible person palette

Screenshotting the result turned up a second defect that no test could see: **in light mode the
person colours did not exist.** Selected chips rendered white initials on a white circle.

Tailwind v4 emits a `@theme` variable only where it can see a utility class using it. The eight
`--color-person-*` tokens are read exclusively through an inline `style={{ backgroundColor:
'var(--color-person-indigo)' }}` in `PersonChip`, so the whole palette was tree-shaken out of the
light `:root`. The dark theme is hand-written CSS in a `:root[data-theme='dark']` block, which is
never tree-shaken — so the bug existed only in the default theme, which is why it survived.

Fixed by moving the palette into its own `@theme static` block. Verified in the built stylesheet:
both `--color-person-indigo:#4c5fd7` (light) and `#93a4ff` (dark) are now emitted.

---

## Targets: what was hit and what was not

| Target | Bar | Result |
|---|---|---|
| Item rows visible in the first screen | ≥ 4 | **3** — missed, see below |
| Height before the first item row | ≤ 220px | **253px** — missed, see below |
| Collapsed row height | ≤ 88px | **97px** — missed by 9px, see below |
| Taps for the core loop | fewer than before | **6 vs 7** — hit |
| Controls visible at rest | ~⅓ fewer | **223 → 149, −33%** — hit |
| Horizontal scroll at 320px | zero | **hit** (and it was broken before) |

### Why three rows and not four

The three misses are one miss. A row is two 44px tap targets stacked — one line for name, price and
quantity, one for the person chips — plus 8px of padding and a 1px divider: 97px. That floor is not
negotiable without dropping below the 44px minimum, which is the wrong trade for someone standing at
a restaurant table.

Given a 97px row, four fully-visible rows need 388px. A 360×640 viewport minus the 61px sticky total
bar leaves 579px, so the chrome above the first row would have to fit in 191px. What is up there is
the bill name and its four controls (89px), the people strip with five named chips and the add field
(110px), the Items header band (28px), page padding and gaps (26px) — 253px. Getting to 191px means
deleting one of those blocks outright, and each one is load-bearing: you cannot assign an item to a
person who has not been added.

Two things would move the number, and both were rejected:

- **Shrinking tap targets to ~32px** buys 4 rows immediately. Explicitly out of scope.
- **Collapsing the people strip once it has people** buys ~70px and would hit the target. Rejected
  because adding a latecomer mid-meal is common, and the strip is where a user checks they have
  everyone before assigning anything — hiding the roster to fit one more receipt line is a bad
  trade.

Three rows against a starting point of **zero** is the real result. Nothing was fully visible before.

---

## What was removed, and why

- **The per-item preview line** (`Alice $1.30 · Bob $1.30 · …`). The chips directly above it already
  say who is on the item, and for the default even split the amount is the line total divided by the
  number of lit chips. The exact per-person figures are still one tap away in the split-options
  panel, where they matter (shares and exact modes), and in the summary breakdown.
- **The created-at date** in the header. It was never acted on while editing, and the bills list —
  where you actually choose between two bills — has always shown it.
- **The per-person delete button** in the people strip. It doubled the width of every chip and put a
  destructive control one mis-tap from the name it deletes. It now lives inside the rename state,
  which is a single tap away and is where a user goes when they mean to change that person.
- **The line total at quantity 1.** It repeated the price field character for character. It appears
  the moment quantity is anything else.
- **`Assign everyone` and `Delete item` from the row itself.** Both moved into the split-options
  panel, which is where the rest of "what else about this line?" already lived.
- **The duplicate teaching copy** in the people strip. The empty state already says "Add everyone at
  the table"; the strip now asks the short question only.

## What was deliberately kept

- All three unassigned signals: the warn-coloured left edge, the warning glyph, and the literal word
  `UNASSIGNED`. The word moved to the head of the chip strip, next to the chips that fix it, and the
  row is allowed to grow taller in that state — density is for the good case.
- The reconciliation line, the full per-person breakdown, and the summary card. The summary is the
  output; it is not chrome.
- The Items header band with its count, which is the skip link's target and the only place a user
  can confirm they typed all 14 lines.
