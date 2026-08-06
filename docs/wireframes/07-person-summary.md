# 07 — Per-person summary & sharing

The output of the app. One card per person, plus an "Others" card and an "Unassigned" line when
those are non-zero.

```
┌ SUMMARY ───────────────────────────────────────┐
│                                                │
│ ┌ Grand total ─────────────────────────────┐   │
│ │                 $84.32 ‹tnum›            │   │  ← aria-live region
│ │ Items 78.00 · Tax 2.63 · Tip 15.60       │   │
│ │ Charges 7.00                             │   │
│ └──────────────────────────────────────────┘   │
│                                                │
│ ┌──────────────────────────────────────────┐   │
│ │ ●AL  Alice                  $34.05  ▾    │   │  ← expanded
│ │──────────────────────────────────────────│   │
│ │  Tonkotsu ramen  (all)          18.00    │   │
│ │  Gyoza           (⅓ of 18.00)    6.00    │   │
│ │  Tax             proportional    0.79    │   │
│ │  Tip 20%         proportional    4.80    │   │
│ │  Delivery fee    even            2.34    │   │
│ │  Promo SAVE10    proportional   -6.00    │   │
│ │  Birthday cake   1 of 4 shares  15.00    │   │
│ │──────────────────────────────────────────│   │
│ │  Total                          34.05    │   │
│ └──────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────┐   │
│ │ ●BO  Bob                    $28.05  ▸    │   │  ← collapsed
│ └──────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────┐   │
│ │ ●CA  Carol                   $8.22  ▸    │   │
│ └──────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────┐   │
│ │ ◌   Others (2 people)       $30.00  ▸    │   │  ← not a profile (ADR-008)
│ └──────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────┐   │
│ │ ⚠   Unassigned (1 item)     $24.00       │   │  ← see 09
│ └──────────────────────────────────────────┘   │
│                                                │
│ ✓ 34.05 + 28.05 + 8.22 + 30.00 + 24.00         │
│   = $84.32 — reconciled to the penny           │
│                                                │
│ [ Copy summary ]  [ Export JSON ]  [ Import ]  │
└────────────────────────────────────────────────┘
```

Carol's card demonstrates the worked example from the brief: she drank water, so her item subtotal
is `$0.00`, and proportional allocation gives her `$0.00` of tax and `$0.00` of tip — but she still
pays her even third of the delivery fee.

## Copy summary output (US-20)

Plain text, aligned, designed to paste into a group chat:

```
Tuesday ramen — Aug 6, 2026
────────────────────────────
Alice              $34.05
Bob                $28.05
Carol               $8.22
Others (2)         $30.00
Unassigned (1)     $24.00
────────────────────────────
Total              $84.32
Items $78.00 · Tax $2.63 · Tip $15.60 · Charges $7.00
```

## States

- **No people** — the empty state (08) replaces the cards; the grand total still shows the item
  total so the user sees their entry is not lost.
- **Copy succeeded** — the button label becomes "Copied ✓" for 2 seconds.
- **Copy failed / clipboard unavailable** — an error message appears with the summary text in a
  read-only, pre-selected `<textarea>` so the user can copy it manually (US-20).
- **Import failed** — a readable parse error; the current bill is untouched (US-21).
- **Unbalanced exact item** — a validation block replaces the reconciliation line and names the
  offending items, because the totals cannot be trusted until it is resolved.
- **Negative person total** — rendered in `--color-danger` with an explicit minus sign, plus the
  discount warning from 06.
- **Others = 0 / Unassigned = 0** — those cards are not rendered at all. Zero rows are noise.

## Interactions

| Target | Action | Result |
|---|---|---|
| Person card header | Click / Enter / Space | Toggles the itemised breakdown |
| `[ Copy summary ]` | Click | Writes plain text to the clipboard, confirms inline |
| `[ Export JSON ]` | Click | Downloads `<bill-name>.json` including `schemaVersion` |
| `[ Import ]` | Click | Opens a file picker; validates and normalises before applying |

## A11y

- The grand total block is `aria-live="polite" aria-atomic="true"` — the single live region on the
  page (US-26).
- Card headers are `<button aria-expanded aria-controls>`; the breakdown is a real region.
- Breakdowns are `<dl>` pairs (line label / amount), which screen readers read as associated pairs
  rather than as two unrelated columns.
- The reconciliation line is text, and it states the arithmetic — a sighted user can verify the app's
  claim without trusting it.
- All amounts carry `.tnum`, and negative amounts include a literal `-` in the text content so the
  sign survives being read aloud or copied.
