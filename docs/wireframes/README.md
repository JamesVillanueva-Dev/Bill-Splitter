# Wireframes

ASCII wireframes for every screen and key state. Each file documents the layout, the interactions
available, the states the screen can be in, and its accessibility contract.

> **These drawings predate the density pass.** The interactions, states, and accessibility contracts
> below still hold, but the *arrangement* of several screens has since changed: the item row is two
> lines rather than four, tax/tip/charges collapse to summary rows, and the people strip holds
> removal inside the rename state. See [../density-audit.md](../density-audit.md) for what moved,
> what it cost, and why — and [../decisions.md](../decisions.md) ADR-016 to ADR-021 for the
> reasoning. Files 01, 02, 03, 05 and 06 are the ones that have drifted.

| File | Screen | Breakpoint |
|---|---|---|
| [01-mobile-bill-editor.md](./01-mobile-bill-editor.md) | Bill editor, primary working screen | 360–767px |
| [02-desktop-editor.md](./02-desktop-editor.md) | Bill editor, two-column | ≥1024px |
| [03-person-manager.md](./03-person-manager.md) | Adding, editing, deleting people | all |
| [04-item-row-split-modes.md](./04-item-row-split-modes.md) | Item row in `even` / `shares` / `exact` | all |
| [05-tax-tip-panel.md](./05-tax-tip-panel.md) | Tax and tip controls | all |
| [06-extra-charges-panel.md](./06-extra-charges-panel.md) | Global costs + split-between-N | all |
| [07-person-summary.md](./07-person-summary.md) | Per-person results and sharing | all |
| [08-empty-state.md](./08-empty-state.md) | First run, nothing entered | all |
| [09-unassigned-warning.md](./09-unassigned-warning.md) | Unassigned-items warning | all |

## Conventions used in these drawings

```
┌─ ─┐   1px border container (the app uses borders, never drop shadows)
[ Label ]      button
( ) / (•)      radio, unselected / selected
[x] / [ ]      checkbox
▸ / ▾          disclosure, collapsed / expanded
◐              person chip, unselected
●              person chip, selected
│ 12.50 │      text input
⚠              warning
‹tnum›         rendered with tabular numerals
```

Every drawing is annotated with **Interactions**, **States**, and **A11y** sections. The layouts
follow the token scale in [../ui-research.md §4](../ui-research.md); no drawing implies a value that
isn't a token.
