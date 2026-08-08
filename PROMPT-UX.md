# UX PROMPT — "Bill Splitter": easy, simple, dense

> Run against the existing repo, after `PROMPT.md` has been completed.
> `claude "$(cat PROMPT-UX.md)"` from the repo root.

---

## 0. Mission

The app is correct and complete. It is not yet **pleasant**. This pass makes it **easy to use,
simple, and space-efficient** — in that order of priority when they conflict.

The scenario that decides every judgement call: **one person, standing, holding a phone in one hand
at a restaurant table, entering a 14-line receipt for 5 people while everyone waits.** They are not
reading documentation. They will not scroll to find a control. Every second of scrolling and every
extra tap is the product failing.

This is a **refinement pass, not a rewrite**. The domain layer, the store, and the test suite are
load-bearing. You are changing layout, density, and disclosure — not arithmetic.

Work autonomously. Do not stop between phases. Record every change of substance in
`docs/decisions.md` as a new ADR.

---

## 1. The three goals, defined so they can be checked

**Easy to use** — the common path is the shortest path. Adding an item, naming it, pricing it, and
assigning it should be doable without leaving the keyboard and without hunting. Nothing that a
first-time user needs is behind a disclosure; nothing an expert needs is more than one tap away.

**Simple** — fewer things visible at rest. The app currently renders every panel, every control, and
every option all of the time. Most bills use tax, tip, and nothing else. Advanced controls (split
modes, tip basis, allocation strategy, split-between-N) are correct and must stay reachable — but
they should be *collapsed to their current value*, not permanently expanded.

**Space-efficient** — vertical pixels are the scarcest resource in this app. The receipt is the
content; everything else is chrome. Chrome shrinks, receipt grows.

---

## 2. Phase A — Measure first (do this before editing anything)

Do not guess where the space goes. Produce `docs/density-audit.md` containing **real measured
numbers**, not estimates:

1. Boot the app, seed a representative bill — **5 people, 14 items, tax, 20% tip, one delivery
   charge** — and at a **360 × 640** viewport record:
   - total document height in px
   - height consumed before the first item row appears
   - height of a single collapsed `ItemRow`
   - how many item rows are visible in the first viewport
   - the same four numbers at 768 and 1280
2. List each top-level block in [src/App.jsx](src/App.jsx) — header, unassigned banner,
   `PersonManager`, `ItemList`, the tax/tip `<section>`, `ExtraChargesPanel`, `SummaryView`,
   `StickyTotalBar` — with its measured height and a one-line verdict: *earns its space* /
   *should collapse* / *should merge with something else*.
3. Count taps and keystrokes for the core loop: **add item → name it → price it → set quantity 2 →
   assign to 3 of 5 people**. Write the actual sequence down. That number is the thing to beat.

Every later claim in this pass gets checked against this file. Re-measure at the end and put the
before/after table in `docs/density-audit.md`. If a number got worse, say so.

---

## 3. Phase B — Targets

From the seeded 5-person / 14-item bill at 360 × 640:

| Target | Bar |
|---|---|
| Item rows fully visible in the first viewport | **≥ 4** (currently measure and beat it) |
| Height before the first item row | **≤ 220px** |
| Collapsed `ItemRow` height | **≤ 88px** with a 5-person chip strip |
| Taps for the core loop above | **strictly fewer than today** |
| Controls visible at rest, whole page | **cut by ~a third** |
| Horizontal scroll at 320px | **zero** |

These are targets, not laws. If you miss one, miss it deliberately and write down why in the audit —
"I could hit 4 rows only by dropping tap targets below 44px, which breaks the standing-at-a-table
case" is a good answer. Fabricating a number is not.

---

## 4. Phase C — The specific work

### 4.1 The item row is the whole game

[src/components/ItemRow.jsx](src/components/ItemRow.jsx) currently stacks **four** blocks per item:
name, then price × quantity + line total, then the person chip strip + action buttons, then the
split preview. Fourteen items means fourteen of those. This is the single largest space win
available.

Collapse it. The constraints:

- Name, price, quantity, and line total should read as **one line** at 360px where they fit, wrapping
  gracefully rather than always occupying two rows. Money stays `tnum` and stays right-aligned.
- Quantity is `1` on most rows. Do not spend a full `NumberStepper` on a value that is almost always
  1 — show quantity only when it is meaningful, with a cheap way to raise it from 1.
- The chip strip repeats every person under every item — cost grows as items × people. Keep
  tap-a-chip assignment (it is the fastest interaction in the app and research backs it) but make
  the strip cost less height: smaller chips, tighter gaps, and no wrap to a second line at five
  people on a 360px screen.
- The three trailing icon buttons (all/clear, split options, delete) plus the chips compete for the
  same row. Decide what genuinely belongs at row level and what belongs inside the expanded editor.
- The `preview` line is duplicated information when the chips already show who is on the item.
  Justify it or cut it.
- Keep the unassigned treatment intact: warn-coloured left edge **and** glyph **and** the literal
  word. That redundancy is deliberate — colour never carries meaning alone.

### 4.2 Progressive disclosure for the settings panels

`TaxPanel`, `TipPanel`, and `ExtraChargesPanel` are always fully expanded, and they sit between the
receipt and the summary. Convert each to a **collapsed summary row that states its current value and
expands on tap**:

- Tax → `Tax 8.75% · $2.63` — expands to rate/amount/allocation.
- Tip → `Tip 20% · $6.00 · pre-tax` — expands to presets, custom, flat, basis, allocation, round-up.
- Charges → `Delivery $7.00 · even` per charge, plus an add control. Zero charges means one quiet
  add affordance, not an empty panel with a heading.

Rules for the collapsed state: it must show the value, not just the label — a collapsed row that
says only "Tip" forces a tap to answer "did I set a tip?". Anything non-default (even-split tax, a
round-up, post-tax basis) must be visible in the collapsed line, because a hidden non-default setting
is how people lose trust in the number. State persists per bill so a user who opens tip options does
not have to reopen them on every edit.

### 4.3 Reclaim the chrome

- The Bills button sits alone in a right-aligned row above everything, spending a full row on one
  control. Fold it into `BillHeader` alongside the theme toggle.
- `BillHeader` carries name, date, mode toggle, and theme toggle across multiple lines. Compress.
  The created-at date is the least valuable pixel in the app — question whether it belongs on the
  editor at all.
- The `gap-4` / `p-4` rhythm is applied uniformly regardless of what is being separated. Introduce a
  deliberate density scale: tight *inside* a card, looser *between* sections. Related things should
  look related.
- `EmptyState` and the empty `PersonManager` both teach the same lesson at once on a fresh bill.
  One teacher.
- The `StickyTotalBar` occupies fixed bottom space permanently. Verify it never covers the last item
  row or the last focusable control (`scroll-padding-bottom` is set to `6rem` — confirm that is
  actually right after your changes, do not assume).

### 4.4 Use the width you already have

At ≥1024px the layout is a `3fr / 2fr` grid and the left column still renders one narrow stack. Tax
and tip are two small panels sitting vertically when they could sit side by side. Sweep 768px and
1280px specifically for wasted horizontal space — but do not build a desktop-first layout. Phone
first, always.

### 4.5 Simplicity of language

Shorten every label that can be shorter without becoming cryptic. "Assign everyone to Tacos" is a
good *accessible* name and a bad *visible* one — the visible text and the accessible name are allowed
to differ, as long as the visible text is contained in the accessible name. Never remove an
accessible name to save space.

---

## 5. Hard constraints — do not break these

- **Do not touch `src/domain/`.** No file in it changes. If a UI change seems to require a domain
  change, you have misunderstood the UI change.
- **The invariant holds:** `sum(perPersonTotals) + othersCents + unallocatedCents === grandTotalCents`.
- **Every existing test keeps passing**, including [src/a11y.test.jsx](src/a11y.test.jsx) and
  [src/App.test.jsx](src/App.test.jsx). Tests query by accessible role and name — if a test can no
  longer find a control, a screen reader user cannot either. Fix the component, not the test.
  Updating a test is legitimate only when the interaction genuinely changed (e.g. a control now lives
  behind a disclosure), and then the test must open the disclosure and still find it by role and
  name.
- **Coverage thresholds stay where they are.** 100% on `src/domain/`, ≥85% overall. Do not lower one.
- **Tap targets stay ≥44px** on anything a finger actually presses. Density comes from removing and
  collapsing content, never from shrinking touch targets. The `.tap-target` utility exists; keep
  using it.
- **No magic values.** Everything routes through the `@theme` tokens in
  [src/styles/index.css](src/styles/index.css). If you need a new density token, add it there with a
  comment saying what it is for.
- **No new dependencies.** No component library, no UI kit, no headless-primitives package.
- **No network calls, no analytics, no telemetry.** The app is offline and stays offline.
- **Keep both themes first-class** and contrast ≥4.5:1 in each. Denser layouts lean harder on 1px
  borders — check them in dark.
- **Local commits only.** Do not push, do not open a PR.

---

## 6. Where a component grows a disclosure, add a test

Every panel you collapse gets a component test that:

1. asserts the collapsed row displays the current value,
2. opens it by accessible name,
3. finds the controls inside by role and name,
4. changes one and asserts the collapsed row updates.

That is the contract that stops progressive disclosure from becoming hidden state.

---

## 7. What "done" is not

- Not done if the audit numbers are estimated rather than measured.
- Not done if density came from shrinking tap targets below 44px.
- Not done if a control that used to be reachable by keyboard now is not.
- Not done if a non-default tax/tip setting can be active while invisible.
- Not done if a test was changed to match a regression instead of the regression being fixed.
- Not done if the receipt is denser but the page is not actually shorter — measure it.

---

## 8. Final gate

Run all four and paste real output:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

Then report:

- the before/after table from `docs/density-audit.md`, with the real numbers
- the tap count for the core loop, before and after
- every target from §3 you missed, and why
- anything you removed that a user might miss, and your reasoning for removing it
- update `README.md` §"What it looks like" so it describes the app as it now is — that section is
  currently a prose screenshot and will be wrong the moment you touch the layout
