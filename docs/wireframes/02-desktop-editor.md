# 02 — Desktop editor, two-column (≥1024px)

At desktop width the receipt and the results sit side by side, so the organiser can watch totals
change while editing rather than scrolling between them.

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ Bill Splitter                                    [Bills ▾]  [☀/☾]  [Export ▾] │
├───────────────────────────────────────────────────────────────────────────────┤
│ │ Tuesday ramen                    │   Aug 6, 2026   (•)Restaurant ( )General │
├──────────────────────────────────────────┬────────────────────────────────────┤
│ EDITOR (fluid, ~60%)                     │ RESULTS (sticky, ~40%, max 460px)  │
│                                          │                                    │
│ ⚠ 2 items unassigned        [Review →]   │ ┌ Grand total ───────────────────┐ │
│                                          │ │            $84.32 ‹tnum›       │ │
│ PEOPLE                            (3)    │ │ Items 78.00 · Tax 2.63         │ │
│ ┌──────────────────────────────────────┐ │ │ Tip 15.60 · Charges 7.00       │ │
│ │ ●AL Alice  ●BO Bob  ●CA Carol        │ │ └────────────────────────────────┘ │
│ │ [ + Add person                     ] │ │                                    │
│ └──────────────────────────────────────┘ │ ┌ ●AL Alice ──────────  $34.05 ▾ ┐ │
│                                          │ │  Tonkotsu ramen         18.00  │ │
│ ITEMS                             (5)    │ │  Gyoza ⅓                 6.00  │ │
│ ┌──────────────────────────────────────┐ │ │  Tax (proportional)      0.79  │ │
│ │ Tonkotsu ramen                       │ │ │  Tip 20% (proportional)  4.80  │ │
│ │ │ 18.00 │ × │ 1 │          $18.00    │ │ │  Delivery (even)         2.34  │ │
│ │ ●AL ◐BO ◐CA        [All] [Even] [⋮]  │ │ ├────────────────────────────────┤ │
│ ├──────────────────────────────────────┤ │ │ ●BO Bob              $28.05 ▸  │ │
│ │ Gyoza (shared)                       │ │ ├────────────────────────────────┤ │
│ │ │  9.00 │ × │ 2 │          $18.00    │ │ │ ●CA Carol             $8.22 ▸  │ │
│ │ ●AL ●BO ●CA        [All] [Even] [⋮]  │ │ ├────────────────────────────────┤ │
│ ├──────────────────────────────────────┤ │ │ ◌ Others (2)         $30.00 ▸  │ │
│ │ ⚠ Beer pitcher            UNASSIGNED │ │ ├────────────────────────────────┤ │
│ │ │ 24.00 │ × │ 1 │          $24.00    │ │ │ ⚠ Unassigned         $24.00    │ │
│ │ ◐AL ◐BO ◐CA        [All] [Even] [⋮]  │ │ └────────────────────────────────┘ │
│ └──────────────────────────────────────┘ │                                    │
│ [ + Add item                           ] │ ✓ 34.05+28.05+8.22+30.00+24.00     │
│                                          │   = 84.32  reconciled              │
│ ▾ TAX & TIP        ▾ EXTRA CHARGES       │                                    │
│                                          │ [ Copy summary ]                   │
└──────────────────────────────────────────┴────────────────────────────────────┘
```

## Interactions

- Identical to mobile — the same components, re-flowed. There is no desktop-only behaviour, so
  nothing has to be learned twice.
- The results column is `position: sticky; top: …` and scrolls independently once it is taller than
  the viewport.
- Person summary cards expand in place (`▸`/`▾`); more than one may be open at once.
- `[Bills ▾]` opens the saved-bill list: create, rename, duplicate, delete (US-23).
- `[Export ▾]` offers Copy summary / Export JSON / Import JSON.

## States

- **< 1024px** — the results column drops below the editor and the sticky total bar from 01 returns.
  There is exactly one breakpoint; no intermediate layout to maintain.
- **Reconciliation line** — always shown at the bottom of the results column. It is the app's own
  proof of the sum invariant, rendered for the user: per-person totals + Others + unassigned = grand
  total. If it ever disagreed, it would be visible rather than hidden behind a passing test.
- **No people** — the results column shows the empty state (see 08) instead of cards.

## A11y

- The two columns are separate landmarks: editor is `<main>`, results is
  `<aside aria-labelledby="results-heading">`.
- Summary cards are `<button aria-expanded>` controlling a region — a real disclosure pattern, not a
  div with a click handler.
- Grand total block is the `aria-live="polite"` region at this breakpoint (the sticky bar is hidden).
  Only one live region is ever active, so screen readers do not hear the total twice.
- The reconciliation line is readable text, not an icon-only checkmark.
