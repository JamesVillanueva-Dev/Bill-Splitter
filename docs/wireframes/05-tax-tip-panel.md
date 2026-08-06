# 05 — Tax & tip panel

Visible in `restaurant` mode. In `general` mode the tip section is hidden and tax remains (US-03).

```
┌ TAX & TIP ─────────────────────────────────────┐
│                                                │
│ TAX                                            │
│   Rate            Amount                       │
│   │ 8.75 │ %  ⇄   │ 2.63 │                     │  ← two-way synced (US-15)
│                                                │
│   Allocate:  (•) Proportional   ( ) Even       │
│              └ by each person's item subtotal  │
│                                                │
├────────────────────────────────────────────────┤
│ TIP                                            │
│   [ 15% ] [ 18% ] [ 20%•] [ 25% ]              │  ← 20% shown active
│   Custom  │ 22 │ %      or  Flat │ 15.60 │     │
│                                                │
│   [ Round total up to nearest  ($5) ($10) ]    │  ← US-17
│                                                │
│   Basis:     (•) Pre-tax subtotal  (ⓘ)         │
│              ( ) Post-tax total                │
│                                                │
│   Allocate:  (•) Proportional   ( ) Even       │
│                                                │
│   Tip                              $15.60      │
└────────────────────────────────────────────────┘
```

Tooltip on `(ⓘ)`:

```
┌──────────────────────────────────────────┐
│ Tipping on the pre-tax subtotal is the   │
│ conventional and fairer choice — a       │
│ post-tax tip means tipping on the sales  │
│ tax as well as the food.                 │
└──────────────────────────────────────────┘
```

## Tax rate ⇄ amount sync (US-15)

The two fields are one value with two representations:

- Typing a **rate** sets `taxCents = round(subtotal × rate)`, half-up, and shows it in Amount.
- Typing an **amount** sets `taxCents` verbatim and back-computes the displayed rate. The typed
  amount wins — it came off the receipt, so it is ground truth, and re-deriving it from a rounded
  rate could move it by a cent.
- Changing the item subtotal re-derives whichever side is not currently pinned.
- Subtotal of `$0` — the rate is retained but the derived amount is `$0`, and the back-computed rate
  is left as typed rather than dividing by zero.

## Interactions

| Target | Action | Result |
|---|---|---|
| Rate field | Type | Recomputes amount; allocation updates live |
| Amount field | Type | Sets tax verbatim; recomputes displayed rate |
| Tax allocation radios | Tap / ←→ | Proportional (default) or even |
| Tip preset | Tap | Sets percentage tip; marks that preset active |
| Custom % | Type | Clears any active preset highlight; percentage mode |
| Flat amount | Type | Switches to flat mode; the percentage stops applying (US-16) |
| `Round to $5 / $10` | Tap | Tip absorbs the difference to the next multiple; never negative |
| Basis radios | Tap | Pre-tax (default) or post-tax |
| Tip allocation radios | Tap | Proportional (default) or even |

## States

- **General mode** — the whole TIP section is unmounted, not merely hidden, so it cannot be
  tab-focused. Entered tip settings are retained in state and restored on switching back.
- **Percentage mode** vs **flat mode** — mutually exclusive; the inactive one is visually de-emphasised
  and its value is retained.
- **Rounding applied** — the tip line shows `$15.60 → $17.20 (rounded)` so the adjustment is visible
  rather than mysterious.
- **Already round** — the rounding button reports "already $65.00" instead of appearing to do nothing.
- **Zero subtotal** — proportional allocation of tax and tip yields `$0` per person; the panel says
  so instead of rendering `NaN`.

## A11y

- Presets are a `<fieldset>` of radio-like buttons with `aria-pressed`; the active one is identified
  by both a fill and a `•` marker.
- Basis and allocation are real radio groups with `<legend>`s.
- The tooltip is reachable by keyboard (focus on `(ⓘ)`), uses `aria-describedby`, and its content is
  also available to screen readers without hovering.
- `%` and `$` are rendered as text adjacent to the input and included in the field's accessible name
  ("Tax rate, percent"), so the unit is never implied by position alone.
