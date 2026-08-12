# Bill Splitter

An itemized bill splitter that gets the arithmetic exactly right.

Type every line off the receipt, tap who ordered what, and the app works out what each person owes —
including tax, tip, shared costs, and "split this $60 cake four ways" — reconciled to the penny.

Everything runs on your device. No account, no server, no network calls.

**[Try it →](https://jamesvillanueva-dev.github.io/Bill-Splitter/)**

---

## Why this exists

Most bill-splitting apps handle *itemized* splits badly. The research behind this build
([docs/ui-research.md](./docs/ui-research.md)) turned up the same failures again and again:

- **Coarse item assignment.** Splitwise lets you assign only 0%, 50%, or 100% of an item to someone,
  and has said it does not plan to add weighted shares to itemized bills. Splitting a pitcher 2:1 is
  not exotic; it happens at every table with a heavy drinker and a designated driver.
- **Tax and tip split the wrong way.** Several popular apps divide tax and tip evenly, so the person
  who ordered a $20 main subsidises the person who ordered a $45 steak.
- **No quantity field.** One Splitwise user described doing the multiplication in a calculator and
  typing the result into the item's description. The entire point of the app is to not use a
  calculator.
- **Unassigned items disappear quietly.** Either the totals silently stop adding up, or the item is
  absorbed into the group and someone pays for food they never ordered.

This app fixes each of those specifically, and says so in the docs.

---

## What it looks like

**Mobile (360–767px).** A single column, built so the receipt gets the pixels and everything else
gets out of the way. The bill name is an editable field on the top line; the Restaurant/General
toggle, the theme button, and the bills button share the line below it. If anything is unassigned,
an amber-bordered banner appears reading "2 items unassigned — $32.00 isn't on anyone's total yet"
with a **Review →** button that moves focus to the first offending row.

People are one strip: a coloured ring with the person's initials, their name beside it, and the
field that adds the next one flowing along after the last chip. Tapping a person opens their name
for editing, with the Remove button there.

Then the receipt. Each line item is two rows of 44px controls: the item name, its `$` price and a
`× n` quantity field on the first; the person chips and a **⋯** button on the second. Tapping a chip
fills it with that person's colour and adds them to the item — no modal, one tap. The line total
appears once quantity is anything other than 1. **⋯** expands the split-mode editor, which also
holds *assign everyone* and *delete*. An unassigned row carries a 3px amber left edge, a warning
triangle, and the literal word `UNASSIGNED` at the head of its chip strip, next to the chips that
fix it.

Tax, tip and charges are three collapsed rows in one card, each stating its own value —
`TAX 8.75% · $2.63`, `TIP 20% · $6.00`, `CHARGES Delivery $7.00` — and expanding on tap. Anything
you chose that is not the default is named in the collapsed row too, so a post-tax tip basis or an
even tax split can never be quietly changing the numbers behind a closed panel.

Pinned to the bottom of the viewport is a bar with a 1px top border showing the running grand total
in large tabular numerals, with a **Split** button beside it. The total flashes faintly whenever it
changes.

**Desktop (≥1024px).** The same components re-flow into two columns: the receipt on the left, a
sticky results panel on the right. From 768px the item row folds to a single line — name, price,
quantity and the whole chip strip — so a 14-line receipt fits on one screen. The results
panel shows the grand total in the accent colour with a component breakdown beneath it
(`Items $78.00 · Tax $2.63 · Tip $15.60 · Charges $7.00`), then one card per person. Expanding a
card reveals every line behind their number — each item and their share of it, their tax share,
their tip share, and each charge separately. At the bottom, a green reconciliation line spells out
the arithmetic: `$34.05 + $28.05 + $8.22 = $70.32 — reconciled to the penny`.

The layout is measured, not asserted: [docs/density-audit.md](./docs/density-audit.md) records real
browser numbers for every viewport, including the ones this pass failed to hit.

**Both themes are first-class.** Light is a warm off-white (`#fbfbfa`) with near-black text; dark is
a true near-black (`#0d0d0f`) with a lifted indigo accent. Separation comes from 1px borders, never
drop shadows. It follows your OS setting until you press the theme toggle, after which your choice
wins and persists.

Full annotated wireframes for every screen and state are in
[docs/wireframes/](./docs/wireframes/).

---

## Features

**Items**

- Unit price × quantity per line, so `3 × Taco @ $4.50` is one row.
- Three split modes per item: **even**, **shares** (integer weights, for a 2:1 pitcher), and
  **exact** (explicit amounts with a live running remainder that refuses to call the item settled
  until it balances).
- Tap-a-chip assignment with no modal. Adding a line puts the cursor straight into it, so add-then-
  type is one motion. "Assign everyone" (which clears the row on a second press) and delete live in
  the row's **⋯** panel.
- Unassigned items surfaced in four places at once: a persistent banner, the row itself, the
  summary, and the sticky total bar.

**People**

- Added inline with one field and one Enter press; the field keeps focus for the next name.
- Eight-colour palette assigned round-robin. Colour always travels with initials.
- Deleting someone detaches them from every item, share map, and charge — and offers a single Undo
  that restores all of it.

**Tax & tip**

- Tax as a rate **or** as the flat figure printed on the receipt, kept in sync. The typed amount
  wins, because it came off the paper.
- Tip presets (15/18/20/25%), a custom percentage, or a flat amount.
- Round the grand total up to the nearest $5 or $10, with the tip absorbing the difference.
- Tip basis: pre-tax subtotal (default, and the fairer one) or post-tax total.
- Tax and tip allocate proportionally by default, evenly on request.

**Charges**

- **Global costs** — delivery, service, corkage, a shared bottle — allocated evenly, proportionally,
  or by explicit shares.
- **Negative global costs** to model a coupon or group discount, with a validation message naming
  anyone the discount would push below zero.
- **Split-between-N costs** for a subset of people plus untracked heads, with the surplus shown in
  an "Others" bucket.

**Output**

- Per-person cards with a full expandable breakdown.
- Copy a plain-text summary for a group chat, with a fallback textarea if the clipboard is blocked.
- Export and import JSON. Imported files are treated as untrusted and normalised before they load.

**Persistence**

- Everything in `localStorage` through Zustand's `persist`, with a schema version and a migration.
- Multiple saved bills: create, switch, duplicate (fresh ids throughout), delete.

---

## The math

All money is **integer cents**. Nothing is ever a float. Input is parsed to cents at the edge and
formatted back only for display.

### Order of operations

1. Split each line item among its assignees.
2. Compute tax (from the rate, or use the typed amount) and allocate it.
3. Allocate every global and split-between-N charge.
4. Compute the tip, apply any round-up, then allocate it.
5. Each person's total = item subtotal + tax share + charge shares + tip share.

### Penny reconciliation

Any division of integer cents leaves a remainder. Every division in this codebase — without
exception — routes through one function:

```js
allocateCents(totalCents, weights) → number[]
```

It uses the **largest remainder method** (Hamilton / Hare–Niemeyer): everyone gets
`floor(total × weight / totalWeight)`, then the leftover cents are handed out one at a time to
whoever has the largest fractional remainder. Ties break by ascending index, which callers map to
person order — without a deterministic tiebreak the same bill could render a cent differently on
each re-render, which reads as a bug and destroys trust in the numbers.

The arithmetic uses `BigInt` internally so `total × weight` stays exact past 2⁵³.

### The invariant

```
sum(perPersonTotals) + othersCents + unallocatedCents === grandTotalCents
```

This holds for **every** input — negative charges, zero-weight people, one-person bills, 50-person
bills, totals that do not divide evenly. It is asserted across 2,000 randomly generated bills and
20,000 random allocations in [`src/domain/invariant.test.js`](./src/domain/invariant.test.js), with
guards that fail the suite if the generator ever stops producing awkward cases.

`unallocatedCents` is the honest bucket: unassigned items, `exact`-mode shortfalls, the tax and tip
attributable to unassigned items, and any charge with nobody to charge. Money in the grand total is
never silently absorbed by the group and never dropped.

### Worked example

> Alice orders $18.00, Bob $12.00, Carol $0.00 (drank water). Tax 8.75% on the $30.00 subtotal. Tip
> 20% on the pre-tax subtotal, proportional. A $7.00 delivery fee split evenly three ways.

| | Items | Tax | Tip | Delivery | **Total** |
|---|---:|---:|---:|---:|---:|
| Alice | $18.00 | $1.58 | $3.60 | $2.34 | **$25.52** |
| Bob | $12.00 | $1.05 | $2.40 | $2.33 | **$17.78** |
| Carol | $0.00 | $0.00 | $0.00 | $2.33 | **$2.33** |
| | $30.00 | $2.63 | $6.00 | $7.00 | **$45.63** |

Carol drank water, so proportional allocation gives her no tax and no tip — but she still pays her
even third of the delivery fee. Tax is $2.625 exactly; it rounds to $2.63, and the odd cent goes to
Alice, who has the larger fractional remainder. `$25.52 + $17.78 + $2.33 = $45.63`.

This case is encoded twice: as a domain fixture in
[`src/domain/bill.test.js`](./src/domain/bill.test.js), and as a full end-to-end test that drives
the real UI and reads each total off the rendered DOM in
[`src/App.test.jsx`](./src/App.test.jsx).

---

## Getting started

```bash
npm install
npm run dev
```

Requires Node 20 or 22. Then open http://localhost:5173.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Re-run tests on change |
| `npm run test:coverage` | Tests plus coverage, with thresholds enforced |
| `npm run lint` | ESLint (flat config) |
| `npm run lint:fix` | ESLint with autofix |
| `npm run format` | Prettier, writing changes |
| `npm run format:check` | Prettier in check mode (what CI runs) |
| `npm run typecheck` | `tsc -p jsconfig.json --noEmit` — JSDoc types, `checkJs` + `strict` |

## Deployment

Pushes to `main` publish to GitHub Pages via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs the test suite first so a
red commit cannot reach the live site.

Pages serves a project site from `/<repo>/` rather than the domain root, so the build needs that
prefix baked into every asset URL. The workflow passes it as `BASE_PATH`; locally the Vite config
defaults to `/`, so `dev` and `preview` need no extra setup. To reproduce the deployed build exactly:

```bash
BASE_PATH=/Bill-Splitter/ npm run build
```

Enabling this on a fork is a one-time repo setting: **Settings → Pages → Source → GitHub Actions**.

## Keyboard shortcuts

Single keys, ignored while you are typing in a field or while a dialog is open.

| Key | Action |
|---|---|
| `a` | Add an item |
| `p` | Focus the add-person field |
| `t` | Toggle light/dark |
| `s` | Jump to the summary |
| `Esc` | Close the open dialog |

---

## Project structure

```
src/
  domain/            Pure calculation engine — zero React imports
    types.js         JSDoc typedefs shared across the layer
    money.js         Parse, format, and round money
    allocate.js      allocateCents — largest remainder, the only divider
    split.js         Line items → per-person amounts
    charges.js       Global costs and split-between-N costs
    taxTip.js        Tax and tip resolution and allocation
    validate.js      Errors vs warnings
    bill.js          computeBill + plain-text summary
    factories.js     Constructors, normalisation, duplication
  store/
    useBillStore.js  Zustand + persist, versioned schema, migration
    selectors.js     Derived state, memoized on the bill reference
  components/        Feature components and ui/ primitives
  hooks/             useTheme, useBillFile, useKeyboardShortcuts
  lib/               Small display helpers
  styles/index.css   Design tokens (@theme) and both themes
docs/
  ui-research.md     What the research found and what it changed
  user-stories.md    28 stories with Given/When/Then criteria
  decisions.md       21 architecture decision records
  density-audit.md   Measured layout: where the vertical space goes
  wireframes/        Annotated wireframes, one file per screen
```

## Architecture in three rules

1. **The domain layer is pure and imports nothing from React.** The store calls into it; it never
   calls out.
2. **Derived data is computed, never stored.** `computeBill` runs from a memoized selector, so a
   total can never go stale relative to the items that produced it.
3. **One function divides money.** Everything else calls `allocateCents`.

The reasoning behind each, plus twelve more decisions, is in [docs/decisions.md](./docs/decisions.md).

## Tech

React 19 · Vite 8 · Tailwind CSS v4 (tokens via `@theme`, no config file) · Zustand 5 · Vitest 3 +
Testing Library · ESLint 9 flat config · Prettier · JavaScript with JSDoc types checked by
TypeScript in `strict` mode.

No UI component library — the components are the design.

## Accessibility

Semantic HTML, real `<fieldset>`/`<legend>` radio groups, labels tied to every input, visible focus
rings, full keyboard operation, focus trapping and restoration in dialogs, `aria-live="polite"` on
the totals, and ≥44px tap targets.

Colour never carries meaning alone: person colours always travel with initials, unassigned rows
carry the word `UNASSIGNED`, and negative amounts include a literal minus sign.

Component tests query by accessible role and name, never by test id, so they double as
accessibility checks — a control a test cannot find by name is one a screen reader user cannot find
either. Thirteen further contract tests in [`src/a11y.test.jsx`](./src/a11y.test.jsx) assert that
every interactive control in a fully populated bill has an accessible name.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). The short version: money is integer cents, every division
goes through `allocateCents`, and the sum invariant is not negotiable.

## Docs

- [UI research](./docs/ui-research.md) — sources, findings, and the design tokens they produced
- [User stories](./docs/user-stories.md) — 28 stories with acceptance criteria
- [Decisions](./docs/decisions.md) — 21 ADRs
- [Density audit](./docs/density-audit.md) — measured heights, tap counts, and the targets that were missed
- [Wireframes](./docs/wireframes/) — every screen and key state, drawn before the density pass
