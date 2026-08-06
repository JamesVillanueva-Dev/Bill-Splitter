# 01 — Mobile bill editor (360–767px)

The primary screen. Single column, scrolls vertically, sticky total bar pinned to the bottom.
This is the layout that gets used at a restaurant table, so it is the one designed first.

```
┌──────────────────────────────────────┐
│ Bill Splitter            [☀/☾] [≡]   │  ← app bar, 56px
├──────────────────────────────────────┤
│ │ Tuesday ramen                    │ │  ← bill name, inline editable
│ Aug 6, 2026                          │
│                                      │
│ ┌ Mode ─────────────────────────────┐│
│ │ (•) Restaurant    ( ) General     ││  ← segmented, 44px tall
│ └───────────────────────────────────┘│
│                                      │
│ ⚠ 2 items unassigned      [Review →] │  ← only when count > 0; see 09
│                                      │
│ PEOPLE                          (3)  │
│ ┌───────────────────────────────────┐│
│ │ ●AL Alice  ●BO Bob  ●CA Carol     ││  ← chips, colour + initials
│ │ [ + Add person                  ] ││
│ └───────────────────────────────────┘│
│                                      │
│ ITEMS                           (5)  │
│ ┌───────────────────────────────────┐│
│ │ Tonkotsu ramen                    ││
│ │ │ 18.00 │ × │ 1 │      $18.00 ‹tnum›│
│ │ ●AL ◐BO ◐CA      [All] [Even] [⋮] ││  ← tap chip to toggle assignment
│ ├───────────────────────────────────┤│
│ │ Gyoza (shared)                    ││
│ │ │  9.00 │ × │ 2 │      $18.00     ││
│ │ ●AL ●BO ●CA      [All] [Even] [⋮] ││
│ ├───────────────────────────────────┤│
│ │ ⚠ Beer pitcher          UNASSIGNED││  ← warn-tinted left edge
│ │ │ 24.00 │ × │ 1 │      $24.00     ││
│ │ ◐AL ◐BO ◐CA      [All] [Even] [⋮] ││
│ └───────────────────────────────────┘│
│ [ + Add item                        ]│
│                                      │
│ ▾ TAX & TIP                          │  ← collapsible; see 05
│ ▸ EXTRA CHARGES                 (1)  │  ← collapsible; see 06
│ ▸ SUMMARY                            │  ← collapsible; see 07
│                                      │
│              (scroll space)          │
├──────────────────────────────────────┤
│ Total          $84.32 ‹tnum›  [Split]│  ← sticky, aria-live region
└──────────────────────────────────────┘
```

## Interactions

| Target | Action | Result |
|---|---|---|
| Bill name | Type | Saves per keystroke; no explicit save control exists |
| Mode segmented control | Tap / ←→ arrows | Shows or hides the tip panel (US-03) |
| Person chip on an item row | Tap / Space | Toggles that person's assignment; totals update immediately |
| `[All]` | Tap | Assigns everyone; tapping again when all are assigned clears the row (US-09) |
| `[Even]` | Tap | Resets the row's split mode to `even`, discarding shares/exact entries |
| `[⋮]` | Tap | Expands the split-mode editor inline beneath the row (see 04) — never a modal |
| `[Review →]` | Tap | Scrolls to and focuses the first unassigned item |
| Section headers | Tap / Enter | Expand/collapse; state persists for the session |
| `[Split]` in total bar | Tap | Jumps to the summary section |

## States

- **Empty** — no people and no items: the people and items cards are replaced by the empty state
  (see 08). The total bar reads `$0.00` and `[Split]` is disabled.
- **People but no items** — items card shows "Add the first thing off the receipt."
- **Unassigned items present** — the warning banner appears below the mode toggle; affected rows get
  a `--color-warn` left edge and an `UNASSIGNED` text label (never colour alone).
- **Unbalanced exact split** — the offending row shows a remainder and is flagged; the summary shows
  a validation message rather than a wrong number.
- **Discount below zero** — a validation message names the affected people (US-13).
- **Recalculating** — there is no loading state. Computation is synchronous and sub-millisecond, so a
  spinner would be a lie; the value simply changes and flashes.

## Layout notes

- Nothing exceeds the viewport width at 360px. Long item labels truncate with an ellipsis and expose
  the full text via `title`; the money column never truncates.
- Money is right-aligned in a fixed-width column so amounts line up down the page (`tabular-nums`).
- The sticky bar is `position: sticky; bottom: 0` with a 1px top border, and `scroll-padding-bottom`
  on `html` keeps it from covering the element the user just focused.
- Primary actions sit at the bottom, in thumb reach.

## A11y

- App bar is `<header>`, sections are `<section>` with `aria-labelledby` pointing at their heading.
- The total bar is `aria-live="polite"` and `aria-atomic="true"` so a screen reader hears the whole
  new total, not a fragment (US-26).
- Person chips are `<button aria-pressed="true|false">` — the selected state is exposed
  semantically, not just as a colour fill.
- Every input has a real `<label>`; the visible unit price and quantity fields are labelled with the
  item name for context ("Unit price for Tonkotsu ramen").
- All targets are ≥44×44px via the `tap-target` utility.
