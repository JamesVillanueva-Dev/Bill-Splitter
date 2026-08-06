# 04 — Item row in all three split modes

The item row is the most-used component in the app. Its split-mode editor expands **inline** beneath
the row, never in a modal (ADR-015).

## Collapsed row — `even` mode (default)

```
┌────────────────────────────────────────────────┐
│ │ Tonkotsu ramen                    │          │  ← label input
│ │ 18.00 │  ×  │ 1 │            $18.00 ‹tnum›   │  ← unit price, qty, line total
│ ●AL ●BO ◐CA              [All] [Even] [⋮]      │
└────────────────────────────────────────────────┘
   Alice $9.00 · Bob $9.00              ← per-person preview, muted
```

Two assignees, `even`: 1800 ÷ 2 = 900 each. With three assignees the preview would read
`$6.00 · $6.00 · $6.00`; with 1000 cents and 3 people it reads `$3.34 · $3.33 · $3.33` — the extra
cent visibly landing on one person rather than being hidden.

## Expanded — `shares` mode (US-10)

```
┌────────────────────────────────────────────────┐
│ │ Beer pitcher                      │          │
│ │ 24.00 │  ×  │ 1 │            $24.00          │
│ ●AL ●BO ◐CA              [All] [Even] [⋮]      │
├─ Split mode ───────────────────────────────────┤
│  ( ) Even    (•) Shares    ( ) Exact           │
│                                                │
│  ●AL Alice   [ − ]  2  [ + ]          $16.00   │
│  ●BO Bob     [ − ]  1  [ + ]           $8.00   │
│                                                │
│  3 shares total · $8.00 per share              │
└────────────────────────────────────────────────┘
```

- Shares are positive integers. A stepper, not a free text field — it is faster on a phone and it
  cannot be given a non-integer.
- Setting a share to 0 is allowed and means "assigned but pays nothing"; the person stays visible so
  it is an explicit statement rather than a silent unassignment.
- If **every** share is 0 the row falls back to an even split across assignees and says so, rather
  than dividing by zero.

## Expanded — `exact` mode with a live remainder (US-10)

```
┌────────────────────────────────────────────────┐
│ │ Shared platter                    │          │
│ │ 40.00 │  ×  │ 1 │            $40.00          │
│ ●AL ●BO ●CA              [All] [Even] [⋮]      │
├─ Split mode ───────────────────────────────────┤
│  ( ) Even    ( ) Shares    (•) Exact           │
│                                                │
│  ●AL Alice   │ 20.00 │                         │
│  ●BO Bob     │ 12.50 │                         │
│  ●CA Carol   │  0.00 │                         │
│                                                │
│  ⚠ $7.50 unallocated          [ Split rest ]   │  ← danger-tinted while ≠ 0
└────────────────────────────────────────────────┘
```

Balanced state:

```
│  ✓ Balanced — $40.00 allocated                 │  ← success-tinted
```

Over-allocated state:

```
│  ⚠ $3.00 over — reduce an amount               │
```

- The remainder recomputes on every keystroke.
- `[ Split rest ]` distributes the outstanding remainder across assignees by largest remainder — the
  same helper everything else uses.
- While unbalanced, the item is reported as invalid: the summary shows a validation message naming
  the item, and the reconciliation line calls it out. The app does not quietly invent a number for
  the difference.

## Unassigned row (see also 09)

```
┌────────────────────────────────────────────────┐
│▌⚠ Beer pitcher                     UNASSIGNED  │  ← warn left edge + text label
│▌│ 24.00 │  ×  │ 1 │           $24.00           │
│▌◐AL ◐BO ◐CA             [All] [Even] [⋮]       │
└────────────────────────────────────────────────┘
```

The `UNASSIGNED` word is present because the colour must never be the only signal.

## Interactions

| Target | Action | Result |
|---|---|---|
| Label / price / qty | Type | Recomputes everything downstream on each keystroke |
| Price field | `$12.50`, `12,50`, `12.5`, `12` | All parse to cents at the edge (US-07) |
| Qty stepper | `[−]` `[+]` / ↑↓ | Integer ≥ 0. Quantity 0 makes the line total $0 but keeps the row |
| Person chip | Tap / Space | Toggle assignment |
| `[All]` | Tap | Assign everyone, or clear if everyone is already assigned |
| `[Even]` | Tap | Reset split mode to `even` |
| `[⋮]` | Tap / Enter | Expand the split-mode editor |
| Mode radios | Tap / ←→ | Switch mode. Switching **out of** `shares`/`exact` keeps the entered values so a mis-tap is not destructive |
| Row delete (in `[⋮]`) | Tap | Deletes with an undo toast |

## States

`even` · `shares` · `exact` · unassigned · exact-unbalanced (under) · exact-unbalanced (over) ·
zero-price · zero-quantity · single-assignee (splitting is a no-op; the preview simply shows the
full amount).

## A11y

- Each row is an `<li>` inside the items `<ul>`, with a group label of the item name.
- `[⋮]` is `aria-expanded` + `aria-controls` pointing at the editor region.
- The mode selector is a real `<fieldset>` + `<legend>Split mode</legend>` with radio inputs, so
  arrow-key navigation works natively.
- The remainder line is `role="status"` so screen reader users hear "7 dollars 50 unallocated"
  as they type, which is the whole point of the feature.
- Money inputs are `inputmode="decimal"` so phones show a numeric keypad.
