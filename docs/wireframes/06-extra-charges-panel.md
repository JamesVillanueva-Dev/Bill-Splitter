# 06 — Extra charges panel

Two distinct kinds of charge share this panel (ADR-007): **global costs** that apply to everyone on
the bill, and **split-between-N costs** that apply to a chosen subset plus an optional untracked
headcount.

```
┌ EXTRA CHARGES ──────────────────────────── (3) ┐
│                                                │
│ GLOBAL COSTS            applies to everyone    │
│ ┌────────────────────────────────────────────┐ │
│ │ │ Delivery fee        │  │ 7.00 │      ×   │ │
│ │ Allocate: (•)Even ( )Proportional ( )Shares│ │
│ │   Alice $2.34 · Bob $2.33 · Carol $2.33    │ │
│ ├────────────────────────────────────────────┤ │
│ │ │ Promo code SAVE10   │  │ -10.00 │    ×   │ │  ← negative = discount
│ │ Allocate: ( )Even (•)Proportional ( )Shares│ │
│ │   Alice -$6.00 · Bob -$4.00 · Carol $0.00  │ │
│ └────────────────────────────────────────────┘ │
│ [ + Add global cost ]                          │
│                                                │
│ SPLIT BETWEEN N                                │
│ ┌────────────────────────────────────────────┐ │
│ │ │ Birthday cake       │  │ 60.00 │      ×  │ │
│ │ Split between  [ − ]  4  [ + ]  people     │ │
│ │ On this bill:  ●AL [x]  ●BO [x]  ●CA [ ]   │ │
│ │   Alice $15.00 · Bob $15.00                │ │
│ │   ◌ Others (2)              $30.00         │ │  ← ADR-008
│ └────────────────────────────────────────────┘ │
│ [ + Add split-between charge ]                 │
└────────────────────────────────────────────────┘
```

## Global cost with `shares` allocation

```
│ │ Wine bottle          │  │ 45.00 │       ×  │
│ Allocate: ( )Even ( )Proportional (•)Shares  │
│   ●AL Alice   [ − ]  2  [ + ]        $22.50  │
│   ●BO Bob     [ − ]  1  [ + ]        $11.25  │
│   ●CA Carol   [ − ]  1  [ + ]        $11.25  │
```

## Discount validation (US-13)

When a negative charge would drive someone below zero:

```
┌────────────────────────────────────────────────┐
│ ⚠ This discount puts Carol at -$4.20.          │
│   Reduce the discount, or allocate it          │
│   proportionally so it follows what people     │
│   actually ordered.                            │
└────────────────────────────────────────────────┘
```

The message names the affected people and suggests the specific fix. The negative total is still
displayed truthfully rather than clamped to zero — hiding it would mean the per-person totals no
longer sum to the grand total.

## Interactions

| Target | Action | Result |
|---|---|---|
| Label | Type | Renames the charge |
| Amount | Type | Accepts negative values (leading `−` or `-`) for discounts |
| Allocation radios | Tap / ←→ | Even / proportional / shares — per charge, independently |
| Share steppers | `[−]` `[+]` | Positive integers; all-zero falls back to even |
| Headcount stepper | `[−]` `[+]` | Minimum is the number of selected participants (US-14) |
| Participant checkbox | Tap | Selects which profiles are in the split |
| `×` | Tap | Deletes with an undo toast |

## States

- **Empty (0 charges)** — the panel collapses to two add buttons plus one line of explanation:
  "Delivery fees, service charges, a shared bottle, or a coupon."
- **Positive / negative charge** — negatives render in `--color-danger` **and** with an explicit
  leading minus sign, never colour alone.
- **Proportional allocation with a zero subtotal everywhere** — falls back to an even split and says
  so inline, rather than dividing by zero.
- **Shares with no people on the bill** — the charge is retained but contributes to the unallocated
  total; it cannot silently vanish.
- **Headcount > selected participants** — surplus shares go to the "Others" bucket, previewed inline.
- **Headcount < selected participants** — the headcount is raised to match the selection; the stepper
  will not go below it, so the state is unreachable rather than merely handled.

## A11y

- Each charge is a `<fieldset>` with the charge name as its `<legend>`, so a screen reader announces
  which charge a radio group belongs to.
- Allocation radio groups have `<legend>Allocation</legend>` and unique names per charge.
- The headcount stepper is `<input type="number" inputmode="numeric">` with `aria-describedby`
  pointing at the "Others" explanation.
- Validation messages are `role="alert"` so they are announced immediately when a discount goes out
  of range.
- Per-person preview amounts are plain text in the DOM, so they are readable without expanding
  anything.
