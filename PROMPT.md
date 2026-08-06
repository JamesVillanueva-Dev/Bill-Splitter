# BUILD PROMPT — "Bill Splitter"

> Paste this whole file as a single prompt into Claude Code (or run `claude "$(cat PROMPT.md)"`).
> Working directory: the root of this repo. It currently contains only `README.md` and `.git`.

---

## 0. Mission

Build a production-quality **itemized bill splitting web app** in React. The user enters every line
item from a receipt, creates **person profiles**, assigns items to people, and the app computes
exactly what each person owes — including tax, tip, shared/global costs, and arbitrary
"split this between N people" costs.

This is a **long build**. Expect to work for **at least an hour of continuous effort**. Do not
produce a minimal scaffold and stop. Do not stub functions with `// TODO`. Every phase below has a
concrete, checkable deliverable, and the Definition of Done in §10 is the bar. If you find yourself
finishing quickly, you have under-built something — go back and deepen the tests, the docs, the
empty states, the accessibility, and the edge cases.

Work autonomously. Do not stop to ask permission between phases. Make reasonable decisions, write
them down in `docs/decisions.md`, and keep going. Only stop to ask if a choice would be genuinely
unsafe or would waste an hour of work if guessed wrong.

---

## 1. Required deliverables (all of them)

| # | Deliverable | Location |
|---|---|---|
| 1 | Working React app | `src/` |
| 2 | Pure domain/calculation engine, framework-free | `src/domain/` |
| 3 | Automated tests — unit + component, with coverage thresholds | `src/**/*.test.js`, `vitest.config.js` |
| 4 | Wireframes for every screen and key state | `docs/wireframes/` |
| 5 | JSDoc on every exported symbol, type-checked | `jsconfig.json` + inline |
| 6 | User stories with acceptance criteria | `docs/user-stories.md` |
| 7 | Dependabot config | `.github/dependabot.yml` |
| 8 | CI workflow | `.github/workflows/ci.yml` |
| 9 | UI research writeup that justifies the design | `docs/ui-research.md` |
| 10 | Architecture decision log | `docs/decisions.md` |
| 11 | Real README with screenshots-in-words, setup, scripts | `README.md` |

---

## 2. Tech stack (use these unless you have a documented reason not to)

- **React 19** + **Vite** (`npm create vite@latest . -- --template react`)
- **JavaScript, not TypeScript** — but with **full JSDoc types** and `checkJs: true` in
  `jsconfig.json`, so `npx tsc --noEmit` type-checks the whole codebase. The JSDoc is a hard
  requirement from the user; TypeScript syntax would make it redundant, so JSDoc carries the types.
- **Tailwind CSS v4** via the `@tailwindcss/vite` plugin. v4 has no `tailwind.config.js` — configure
  design tokens with `@theme { ... }` inside `src/styles/index.css`. A single `@import "tailwindcss";`
  is the only import needed. Do not scaffold a PostCSS config for it.
- **Zustand** for app state (with `persist` middleware → `localStorage`). Keep the store thin: it
  holds data and calls into `src/domain/`, it does not do math itself.
- **Vitest** + **@testing-library/react** + **@testing-library/user-event** + **jsdom**.
- **ESLint** (flat config) + **Prettier**.
- Optional if they earn their place: `framer-motion` (or CSS transitions) for list animations,
  `lucide-react` for icons, `nanoid` for IDs. No component library — build the components.

Pin nothing to beta/RC versions. After `npm install`, run the dev server once to confirm it boots.

---

## 3. Product spec

### 3.1 Core objects

- **Person profile** — `{ id, name, color, emoji? }`. Created inline, editable, deletable.
  Deleting a person must gracefully unassign them from every item. Assign each person a distinct
  accent color from a fixed palette so they are identifiable at a glance everywhere in the UI.
- **Line item** — `{ id, label, unitPriceCents, quantity, assigneeIds[], splitMode }`. This is one
  row off the receipt.
- **Bill** — `{ id, name, items[], people[], mode, taxCents|taxRate, tip, extraCharges[], createdAt }`.
- **Extra charge** — a cost that is not a receipt line item (see §3.4 and §3.5).

Store **all money as integer cents**. Never store or accumulate floats. Parse user input
("12.50", "12,50", "$12.50", "12") into cents at the edge; format back to currency only for display.

### 3.2 Item assignment

Each item can be assigned to one or more people, with a per-item `splitMode`:

- `even` — divide the item equally among its assignees (default).
- `shares` — each assignee holds an integer weight (e.g. 2 shares vs 1 share of a shared pitcher).
- `exact` — each assignee is assigned an explicit cent amount; the UI must show the running
  remainder and refuse to leave the item unbalanced.

An item with **zero assignees** is *unassigned*. Unassigned items must be surfaced loudly — a
persistent warning banner with a count and a "review" jump link — because they silently break the
totals. Never quietly absorb them into the group.

### 3.3 Restaurant mode & tip

The bill has a **mode**: `restaurant` or `general`. Mode is a visible toggle, and it changes the UI:

- `restaurant` → show the **tip** panel and the **tax** panel.
- `general` → hide tip; tax remains optional.

Tip supports:
- **Percentage** presets (15 / 18 / 20 / 25) plus a custom percentage field.
- **Flat amount** entry.
- **Round-up-the-total** helper ("round total to nearest $5 / $10, tip absorbs the difference").
- A choice of tip basis: **pre-tax subtotal** (default, and the fairer one — say so in a tooltip)
  or **post-tax total**.
- A choice of tip allocation: **proportional** to each person's subtotal (default) or **even**
  across all people.

Tax allocates **proportionally to each person's pre-tax subtotal** by default, with an even-split
option. Tax may be entered as a rate (%) or as a flat amount read off the receipt — support both,
and make the two fields keep each other in sync.

### 3.4 Global costs (required feature)

A **global cost** is a charge that applies to the whole table — delivery fee, service charge,
corkage, a bottle of wine everyone shared. For each global cost the user picks an allocation:

- `even` — same amount for every person on the bill.
- `proportional` — weighted by each person's item subtotal.
- `shares` — weighted by explicit per-person integer shares.

Multiple global costs can coexist, each with its own allocation. Global costs must also be able to
be **negative** — that is how a group discount, coupon, or promo code gets modelled. Guard against a
discount driving anyone's total below zero and show a clear validation message if it would.

### 3.5 Split-between-N costs (required feature)

Separate from global costs, support a cost **split between an arbitrary subset of exactly N people**:
the user enters an amount, picks the specific people (or just types a headcount for people who are
not profiles on the bill, e.g. "split this $60 cake 4 ways"). If the headcount exceeds the number of
selected profiles, the surplus shares are attributed to an "Others" bucket that is displayed in the
summary but is not a person profile. This keeps the arithmetic honest when someone at the table
isn't being tracked individually.

### 3.6 The math — get this exactly right

This is the heart of the app and the most-tested code in the repo.

1. Compute each person's **item subtotal** in cents from their item assignments.
2. Allocate **tax** across people per the chosen tax allocation.
3. Allocate each **global cost** and each **split-between-N cost** per its own allocation.
4. Compute **tip** from the chosen basis, then allocate per the chosen tip allocation.
5. Each person's total = item subtotal + tax share + charge shares + tip share.

**Penny reconciliation is mandatory.** Any proportional or even division of integer cents will leave
a remainder. Use the **largest remainder method** (a.k.a. Hamilton / Hare–Niemeyer): give everyone
`floor(share)`, then hand the leftover cents out one at a time to the people with the largest
fractional remainders, breaking ties deterministically by a stable key (person id) so results never
flicker between renders. Write this as one reusable, exhaustively tested helper —
`allocateCents(totalCents, weights[]) → number[]` — and route **every** division through it.

**The invariant that must always hold and must be asserted in tests:**

```
sum(perPersonTotals) === billGrandTotal
```

for every input, including negative charges, zero-weight people, one-person bills, and totals that
do not divide evenly. Property-based-style tests (loop over many randomized bills) are strongly
encouraged here.

Worked example to encode as a test fixture:

> Alice orders $18.00, Bob $12.00, Carol $0.00 (drank water). Tax 8.75% on the $30.00 subtotal.
> Tip 20% on the pre-tax subtotal, proportional. A $7.00 delivery fee split evenly three ways.
> Verify the three per-person totals sum to the penny to the grand total, and that Carol pays
> $0 of tax and tip but her even third of the delivery fee.

### 3.7 Output & sharing

- A **summary view**: one card per person, their color, their total, and an expandable itemized
  breakdown (which items, their share of each, tax, tip, each charge as its own line).
- **"Copy summary"** — plain-text, paste-into-a-group-chat format.
- **Export JSON** and **import JSON** to round-trip a bill.
- Optional and nice: encode the bill into the URL hash so a link restores it.

### 3.8 Persistence & multi-bill

Bills persist to `localStorage` through Zustand's `persist` middleware, with a **schema version
number and a migration function** so future changes don't corrupt saved data. Support a list of
saved bills — create, rename, duplicate, delete. Deletes get an undo affordance, not a
`window.confirm`.

---

## 4. UI & design direction

Do your own research first (§5), but the target aesthetic is **calm, precise, and engineered** —
the stripped-down clarity of tools like Linear, not a candy-colored fintech app.

- **Tokens over hardcoded values.** Define color, spacing, radius, type scale, and motion timing as
  CSS variables in `@theme`. Nothing in a component should be a magic hex code.
- Charcoal/near-black base, generous negative space, **1px solid borders** rather than blurred drop
  shadows, one saturated accent color used sparingly for the primary action and totals.
- **Light and dark themes**, both first-class, driven by `prefers-color-scheme` with a manual toggle
  that overrides it and persists.
- **Tabular numerals** for all money (`font-variant-numeric: tabular-nums`) so columns align.
  Money is the content — it should be the most confident typography on the page.
- **Real-time recalculation.** Every keystroke updates the totals with no "calculate" button.
  Animate the changing totals subtly so the user notices what moved.
- **Mobile-first.** This gets used at a restaurant table on a phone. Tap targets ≥ 44px, thumb-
  reachable primary actions, a sticky bottom bar showing the running grand total, and no horizontal
  scrolling at 360px wide.
- **Assigning items must be fast** — this is the make-or-break interaction. Tapping person avatar
  chips on an item row to toggle assignment beats opening a modal per item. Add a "assign to
  everyone" and a "split evenly across the table" shortcut.
- **Empty states, loading states, and error states** for every view. An empty bill should teach the
  user what to do next, not show a blank box.
- **Accessibility is not optional**: semantic HTML, labels tied to inputs, visible focus rings,
  full keyboard operation, `aria-live` on the totals region so screen readers hear updates, and
  contrast ≥ 4.5:1 in both themes. Never encode meaning in color alone — person colors always
  travel with a name or initials.

---

## 5. Phase-by-phase plan

Work these in order. Commit at the end of each phase with a clear message.

### Phase 0 — Research (do this before writing code)
Search the web for current bill-splitting UX patterns and 2026 UI design direction. Look at how
Splitwise, Tab, Settle Up, and Apple Card's bill split handle item assignment, and at what
"itemized split" apps get wrong. Write `docs/ui-research.md`: what you found, the patterns you're
adopting, the ones you're rejecting and why, and the resulting design tokens. Cite your sources as
links. This document must visibly shape the UI you build — a research doc that doesn't change the
design is wasted work.

### Phase 1 — Docs first
- `docs/user-stories.md` — at least 15 stories in
  *"As a &lt;role&gt;, I want &lt;capability&gt;, so that &lt;benefit&gt;"* form, each with **Given/When/Then
  acceptance criteria**, grouped by epic (Bill setup, People, Items, Charges, Tip & tax, Summary,
  Persistence, Accessibility). Mark each P0/P1/P2. Every P0 story must be implemented by the end.
- `docs/wireframes/` — ASCII or inline-SVG wireframes, one file per screen, covering at minimum:
  mobile bill editor, desktop two-column editor, person manager, item row in all three split modes,
  tip/tax panel, extra-charges panel, per-person summary, empty state, unassigned-items warning
  state. Annotate each with the interactions and the states it can be in.
- `docs/decisions.md` — running log: decision, options considered, choice, rationale.

### Phase 2 — Scaffold
Vite + React, Tailwind v4, ESLint flat config, Prettier, Vitest + jsdom + Testing Library,
`jsconfig.json` with `checkJs`. Wire up `npm scripts`: `dev`, `build`, `preview`, `test`,
`test:coverage`, `lint`, `format`, `typecheck`. Add a sensible `.gitignore`. Confirm
`npm run dev`, `npm run build`, and `npm test` all work on an empty project before moving on.

### Phase 3 — Domain engine (`src/domain/`, zero React imports)
`money.js` (parse/format/round in cents), `allocate.js` (`allocateCents` + largest remainder),
`split.js` (item → per-person subtotals), `charges.js` (global + split-between-N),
`taxTip.js`, `bill.js` (the top-level `computeBill(bill) → BillBreakdown`), `validate.js`.
Every function pure, every export JSDoc'd with `@param`/`@returns`/`@typedef`/`@example`.
**Write the tests for this layer alongside the code, not after.**

### Phase 4 — State
Zustand store with `persist`, versioned schema, migrations, and selectors. Actions for every
mutation in the spec. The store never duplicates derived data — totals are always computed from
`computeBill`, memoized.

### Phase 5 — UI
Build small, focused, documented components: `BillHeader`, `ModeToggle`, `PersonChip`,
`PersonManager`, `ItemRow`, `ItemList`, `SplitModeEditor`, `TaxPanel`, `TipPanel`,
`ExtraChargesPanel`, `SplitBetweenDialog`, `PersonSummaryCard`, `SummaryView`, `StickyTotalBar`,
`EmptyState`, `UnassignedBanner`, `ThemeToggle`, plus primitives (`Button`, `Input`, `MoneyInput`,
`NumberStepper`, `Toggle`, `Dialog`, `Toast`). Compose them into the app. Handle every state
described in §4.

### Phase 6 — Tests
- Unit-test the whole domain layer, including adversarial inputs: 0 people, 1 person, 50 people,
  negative charges, 100% discount, items priced $0, quantity 0, huge numbers, non-dividing totals,
  unicode names, duplicate names.
- Randomized invariant tests: generate hundreds of bills, assert
  `sum(perPersonTotals) === grandTotal` every time.
- Component tests with Testing Library driving **real user interactions** via `user-event` — add a
  person, add an item, assign it, set a tip, read the totals off the rendered DOM. Query by
  accessible role and label, not by test id, so the tests double as accessibility checks.
- At least one full end-to-end-ish flow test: empty bill → three people → five items → tax → tip →
  delivery fee → assert every person's rendered total.
- Set coverage thresholds in `vitest.config.js`: **100% for `src/domain/`**, ≥85% overall. Make them
  pass honestly — do not lower a threshold to make a run go green.

### Phase 7 — Polish
Keyboard shortcuts, focus management in dialogs, `aria-live` totals, reduced-motion support,
responsive sweep at 360 / 768 / 1280px, favicon, page title, meta description, and a check that
nothing overflows horizontally on mobile.

### Phase 8 — Repo hygiene
- `.github/dependabot.yml` — weekly `npm` updates **and** weekly `github-actions` updates, grouped
  minor+patch into a single PR per ecosystem, sensible `open-pull-requests-limit`, commit message
  prefixes, and labels.
- `.github/workflows/ci.yml` — on push and PR: checkout, setup-node with npm cache, `npm ci`,
  `lint`, `typecheck`, `test:coverage`, `build`. Pin actions to major versions. Matrix over Node 20
  and 22.
- Consider `.github/PULL_REQUEST_TEMPLATE.md` and a `CONTRIBUTING.md`.

### Phase 9 — Verify and document
Run the full gate yourself (§10). Then rewrite `README.md`: what it is, a feature list, the
splitting math explained with the worked example, screenshots described in words or committed as
files, setup steps, every npm script, project structure, and links to the docs.

---

## 6. Code quality bar

- Small files, single responsibility, no component over ~150 lines.
- No `any`-shaped JSDoc. Define real `@typedef`s in `src/domain/types.js` and import them with
  `@import` / `import('./types.js').Person` style references.
- Pure functions where possible; side effects at the edges.
- Descriptive names. `allocateCents` not `calc2`.
- Comment the *why*, never the *what*. The penny-reconciliation code deserves a real explanatory
  comment; `const x = 1 // set x to 1` does not.
- No dead code, no commented-out blocks, no leftover `console.log`.

---

## 7. What "done" is not

- Not done if `npm test` fails, or if you skipped/`.only`'d a test to get green.
- Not done if `npm run build` warns about unresolved imports.
- Not done if the domain layer imports React.
- Not done if money is stored as a float anywhere.
- Not done if per-person totals can fail to sum to the grand total.
- Not done if any deliverable in §1 is missing or is a placeholder.

---

## 8. Guardrails

- Do not `git push`, open a PR, or publish anything. Local commits only.
- Do not add analytics, telemetry, or any network call. This app is fully offline.
- Do not install a UI component library and call it a design.
- Do not fabricate research citations — if you cite a source, you actually read it.
- If a library version doesn't behave as expected, check the current docs rather than guessing.

---

## 9. Reporting

When finished, report honestly: what you built, the test/coverage numbers as actually printed by the
run, anything you cut and why, and anything you're unsure about. If something is broken, say so with
the output — do not describe it as working.

---

## 10. Definition of Done — final gate

Run these and paste real output:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

All four green, coverage thresholds met, and every row of the §1 table exists as a real file with
real content.
