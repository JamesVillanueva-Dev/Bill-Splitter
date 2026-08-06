# 09 — Unassigned-items warning state

The single most important correctness affordance in the app. An item assigned to nobody silently
breaks the totals, so it is surfaced loudly in four places at once (ADR-004, US-11).

## 1. Persistent banner, directly under the mode toggle

```
┌────────────────────────────────────────────────┐
│ ⚠  2 items unassigned — $32.00 isn't on        │
│    anyone's total yet.            [ Review → ] │
└────────────────────────────────────────────────┘
```

- Persistent: it does not dismiss, and there is no close button. It disappears only when the count
  reaches zero, because dismissing it would defeat its entire purpose.
- Shows both the **count** and the **amount**, since "2 items" and "$32.00" carry different urgency.
- `[ Review → ]` moves focus (not just scroll) to the first unassigned item's chip row, so keyboard
  and screen reader users land where the fix happens.

Singular form:

```
│ ⚠  1 item unassigned — $24.00 isn't on         │
│    anyone's total yet.            [ Review → ] │
```

## 2. The item row itself

```
┌────────────────────────────────────────────────┐
│▌⚠ Beer pitcher                     UNASSIGNED  │
│▌│ 24.00 │  ×  │ 1 │           $24.00           │
│▌◐AL ◐BO ◐CA             [All] [Even] [⋮]       │
└────────────────────────────────────────────────┘
 ▲
 └─ 3px --color-warn left edge
```

Three redundant signals — the coloured edge, the `⚠` glyph, and the literal word `UNASSIGNED`. Colour
alone is never the carrier.

## 3. The summary

```
│ ┌──────────────────────────────────────────┐   │
│ │ ⚠   Unassigned (2 items)    $32.00       │   │
│ │      Beer pitcher            24.00       │   │
│ │      Dessert                  8.00       │   │
│ └──────────────────────────────────────────┘   │
│                                                │
│ ✓ 34.05 + 28.05 + 8.22 + 30.00 + 32.00         │
│   = $92.32 — reconciled to the penny           │
```

The unassigned amount is a **term in the reconciliation**, not an exception to it. This is what makes
the arithmetic honest: the grand total still matches the receipt, and the reason the per-person
totals fall short of it is stated on screen.

## 4. The sticky total bar (mobile)

```
├──────────────────────────────────────┤
│ ⚠ 2 unassigned   $92.32     [Split]  │
└──────────────────────────────────────┘
```

## What deliberately does *not* happen

- Unassigned items are **not** silently split across everyone. That would charge people for food
  they did not order, and they would never find out.
- They are **not** dropped from the grand total. That would make the app's total disagree with the
  receipt in the user's hand — the one number they can check.
- The banner is **not** dismissible, and `[Split]` is **not** blocked. The user may legitimately want
  to send a partial summary; the app's job is to make the gap impossible to miss, not to refuse to
  work.

## States

| Condition | Banner | Row edge | Summary card |
|---|---|---|---|
| 0 unassigned | hidden | none | not rendered |
| 1 unassigned | singular copy | on that row | rendered |
| ≥2 unassigned | plural copy + total | on each row | rendered, itemised |
| Unassigned item priced $0 | counted in the item count, contributes $0 | yes | listed at $0.00 |

An item with quantity 0 or price $0 still counts as unassigned if it has no assignees — the count is
about assignment, not about money, and quietly excluding it would make the count disagree with what
the user can see on screen.

## A11y

- The banner is `role="status"` with `aria-live="polite"`. **Not** `role="alert"`: the count changes
  on every chip tap while the user works through the list, and an assertive region would interrupt
  the screen reader on every single one.
- `[ Review → ]` calls `.focus()` on the target row's first chip, and the row has `tabindex="-1"` so
  it can receive focus programmatically.
- The row's accessible name includes the word "unassigned", so the state is available without seeing
  the coloured edge.
- The banner's amount uses `.tnum` and is inside the same live region as the count, so both are
  announced together rather than as two separate updates.
