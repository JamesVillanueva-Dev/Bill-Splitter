# Architecture Decision Log

Running log of decisions made while building this app. Format: context, options considered, the
choice, and why. Newest decisions are appended at the bottom.

---

## ADR-001 — Money is integer cents, everywhere

**Context.** The app's only real job is arithmetic on money. Floating point cannot represent `0.10`
exactly, and repeated addition of float dollars accumulates error that eventually shows up as a
total that is off by a cent.

**Options.**

1. `number` dollars (floats) — simplest to type, wrong.
2. A decimal library (`decimal.js`, `big.js`) — correct, but adds a dependency and a wrapper type
   through every layer.
3. Integer cents in plain `number` — exact for any realistic bill.

**Choice.** Integer cents in a plain JS `number`.

**Rationale.** JS numbers are IEEE-754 doubles with 53 bits of integer precision, so they represent
every integer up to 9,007,199,254,740,991 exactly. That is ~$90 trillion in cents. A restaurant bill
will not reach it. Parsing happens once at the input edge (`parseMoneyToCents`) and formatting once
at the display edge (`formatCents`); nothing in between ever sees a fraction. This also makes the
sum-invariant testable with `===` rather than an epsilon comparison, which matters — an epsilon
comparison would hide exactly the bug we most care about.

---

## ADR-002 — Largest remainder method for penny reconciliation

**Context.** Splitting 100 cents three ways gives 33.33… each. Someone has to get the extra cent, and
the choice must be deterministic or the UI will flicker.

**Options.**

1. Round each share and let the total drift — breaks the sum invariant. Rejected outright.
2. Give the remainder entirely to the first/last person — simple, but visibly unfair on large
   remainders (splitting $1.00 five ways with a 4c remainder dumps 4c on one person).
3. Largest remainder / Hamilton method — floor everyone, then distribute leftover cents one at a
   time by descending fractional remainder.
4. A divisor method (Sainte-Laguë, D'Hondt) — better proportionality properties, but does not
   guarantee the allocated total equals the requested total.

**Choice.** Largest remainder, ties broken by ascending index (which callers map to person id order).

**Rationale.** It is the only option that both preserves the exact total and spreads the remainder
one cent per person. Its known pathologies (Alabama paradox, new-state paradox — see
[ui-research.md §2.8](./ui-research.md)) move a single cent and are an acceptable price for the exact-sum
guarantee, which is non-negotiable. The deterministic tiebreak is the part that matters most for the
UI: without it, re-rendering the same bill could move a cent between two people, which reads as a bug.

**Consequence.** Every division in the codebase routes through one function, `allocateCents`. No
component and no other domain module is allowed to divide money itself.

---

## ADR-003 — Negative weights are rejected; negative totals are supported

**Context.** `allocateCents` needs to handle discounts (negative totals). Should it also handle
negative weights?

**Choice.** A negative `totalCents` is fully supported. A negative *weight* throws.

**Rationale.** A negative total is meaningful — it is a discount being shared out. A negative weight
is not: it would mean a person's share of a cost is negative *because of how much they ate*, which
has no interpretation any user would expect. Failing loudly on a nonsense input is better than
silently producing a number nobody can explain. Negative totals are handled by allocating the
absolute value and negating, which keeps the largest-remainder logic in one place and makes
`allocate(-n, w) === allocate(n, w).map(negate)` hold exactly.

---

## ADR-004 — Unassigned items are excluded from people, not absorbed

**Context.** An item assigned to nobody has to go somewhere in the arithmetic.

**Options.**

1. Silently split it across everyone — the totals add up, but people are charged for food they
   didn't order and never find out.
2. Drop it from the bill entirely — the grand total no longer matches the receipt.
3. Keep it in the grand total, exclude it from every person's subtotal, and surface it loudly.

**Choice.** Option 3, plus a persistent warning banner with a count and a jump link.

**Rationale.** Options 1 and 2 are both silent wrongness in different directions. Option 3 makes the
app's state honest: the grand total still matches the receipt, the per-person totals visibly don't
sum to it yet, and the UI says exactly why and where to fix it. The sum invariant is therefore
stated precisely as: `sum(perPersonTotals) + unassignedCents === grandTotal`.

---

## ADR-005 — Tip defaults to a pre-tax basis

**Context.** Tip can be computed on the pre-tax subtotal or the post-tax total.

**Choice.** Pre-tax subtotal is the default; post-tax is available as an explicit option with a
tooltip explaining the difference.

**Rationale.** Tipping on tax means tipping the government's cut, which nobody intends. It is the
conventional advice and it is the fairer number. Making it the default while keeping the alternative
one tap away respects users who prefer to tip on the total without quietly overcharging the ones who
don't think about it.

---

## ADR-006 — Tax and tip allocate proportionally by default

**Context.** How should tax and tip be spread across people?

**Choice.** Proportional to each person's pre-tax item subtotal, with an even-split option.

**Rationale.** Directly from the research: the person who ordered $20 of food should pay tax and tip
on $20, not on the table average. Even-split remains available because some groups genuinely prefer
it and forcing proportional would be paternalistic. Notably, proportional allocation means a person
who ordered nothing (drank water) pays exactly $0 of tax and tip, which is the behaviour the worked
example in the brief asserts.

---

## ADR-007 — Global costs and split-between-N costs are separate concepts

**Context.** Both are "a charge that isn't a line item." Should they be one type with a mode, or two?

**Choice.** Two distinct types (`GlobalCharge`, `SplitCharge`) sharing an `allocation` vocabulary.

**Rationale.** They differ in who is in scope. A global cost applies to *everyone on the bill* and
its participant set is implicit and changes when people are added or removed. A split-between-N cost
applies to *an explicit subset plus an optional untracked headcount*, and its participant set is
data the user typed. Collapsing them into one type would mean a nullable participant list whose
`null` means "everyone" — a distinction that is easy to get wrong in exactly the code that must not
be wrong. Two types, each with a narrow contract, is cheaper than one type with a mode flag.

---

## ADR-008 — The "Others" bucket is a first-class output, not a person

**Context.** §3.5 requires supporting "split this $60 cake 4 ways" when only 2 of the 4 are profiles
on the bill.

**Choice.** Surplus headcount shares accumulate into a single `othersCents` field on the breakdown,
rendered as its own summary card, never inserted into `people`.

**Rationale.** Making phantom Person records would corrupt every other calculation — they would
appear in the person manager, be assignable to items, and receive proportional tax shares weighted by
a subtotal of zero. Keeping "Others" purely in the *output* means it participates in the grand-total
arithmetic (so the money adds up) without polluting the input model. The sum invariant becomes
`sum(perPersonTotals) + othersCents + unassignedCents === grandTotal`.

---

## ADR-009 — One tax rate per bill in v1, with a flat-amount escape hatch

**Context.** Research surfaced real complaints about mixed tax rates (groceries untaxed in MA; two
rates in CO). Should items carry individual tax rates?

**Options.**

1. Per-item tax rate — models reality fully, but every item row grows a field, and the tax panel
   becomes a summary of many rates rather than an input.
2. Single bill-level rate only — simple, wrong for mixed receipts.
3. Single bill-level rate **or** a flat amount typed off the receipt.

**Choice.** Option 3 for v1, with the two fields kept in sync.

**Rationale.** The flat-amount path fully solves the mixed-rate case in practice: the receipt already
prints the correct tax total, so the user types that number and the app allocates that exact figure
proportionally. Per-item rates would buy accuracy the flat-amount path already delivers, at
meaningful UI cost on the most-used screen. Revisit if users report allocating a mixed-rate tax
proportionally across *all* items feels unfair (it slightly over-charges whoever ordered the untaxed
items).

---

## ADR-010 — JSDoc types checked by `tsc -p jsconfig.json`

**Context.** The brief requires JavaScript with full JSDoc types and `checkJs: true`.

**Choice.** `jsconfig.json` with `strict: true` and `checkJs: true`; the `typecheck` script is
`tsc -p jsconfig.json --noEmit`.

**Rationale.** Bare `tsc --noEmit` looks for `tsconfig.json`, which the deliverable list does not ask
for; pointing `-p` at `jsconfig.json` gets identical checking without adding a second config file
that would need to be kept in sync. `maxNodeModuleJsDepth: 0` is set because `checkJs` otherwise
follows imports into dependencies' untyped `.js` sources and type-checks *them* — which produced 40+
errors from inside `jsdom` on the first run.

---

## ADR-011 — Semantic CSS custom properties over Tailwind `dark:` variants

**Context.** Two first-class themes. Tailwind v4 offers a `dark:` variant, or tokens can be
redefined per theme.

**Choice.** Semantic tokens (`--color-surface`, `--color-text`, …) redefined under
`:root[data-theme='dark']`. The `dark:` variant is registered but almost never used.

**Rationale.** With `dark:` variants, every themed element carries two class names and it is possible
to update one and forget the other — a whole class of bug where dark mode slowly rots. With semantic
tokens, a component says `bg-surface` once and is correct in both themes by construction. The
`:root[data-theme=…]` selector (specificity 0,2,0) is used rather than a bare attribute selector so
it reliably outranks the `:root` block Tailwind emits for `@theme`, independent of stylesheet order.

**Consequence.** The theme is an attribute on `<html>`, set by an inline script in `index.html`
before first paint so there is no flash of the wrong theme.

---

## ADR-012 — Derived totals are computed, never stored

**Context.** Zustand store holds the bill. Should it also hold the computed breakdown?

**Choice.** No. `computeBill(bill)` is called from a memoized selector; the store holds only input
data.

**Rationale.** Storing derived data means every mutation must remember to recompute it, and the
persisted `localStorage` blob would contain totals that could disagree with the items that produced
them after a schema migration. Computing on read makes staleness structurally impossible. The whole
computation is pure arithmetic over a few dozen items — memoizing on the bill reference is more than
enough, and it means "every keystroke recalculates" is free rather than something to optimise.

---

## ADR-013 — Persisted state is versioned from v1, with a real migration

**Context.** `localStorage` data outlives the code that wrote it.

**Choice.** `persist` with `version: 1` and a `migrate` function that is exercised by tests, plus a
defensive normalisation pass that fills in fields missing from older or hand-edited payloads.

**Rationale.** Adding versioning after the first release is too late — by then there is unversioned
data in the wild with no way to identify it. Shipping v1 with the migration hook already wired (and
tested against a synthetic v0 payload) means the next schema change is a one-line addition instead of
a data-loss incident. The normalisation pass also covers imported JSON, which is untrusted input from
the user's filesystem and may be arbitrarily malformed.

---

## ADR-014 — Deletes use undo, not `window.confirm`

**Context.** §3.8 requires an undo affordance for deletes.

**Choice.** Optimistically delete, show a toast with an Undo action for 6 seconds, keep the deleted
record in a `lastDeleted` slot until then.

**Rationale.** A confirm dialog interrupts every delete to prevent the rare mistaken one, and users
learn to dismiss it without reading. Undo makes the common case (a correct delete) free and the rare
case (a mistake) recoverable. `window.confirm` is also modal to the whole browser, unstyleable, and
untestable through Testing Library without stubbing a global.

---

## ADR-015 — No item-level modal for assignment

**Context.** The make-or-break interaction is assigning items to people.

**Choice.** Person chips render inline on each item row and toggle on tap. Split-mode editors expand
inline beneath the row. Only genuinely secondary flows (split-between-N, import) use a dialog.

**Rationale.** Straight from the research — a modal per item is the single biggest speed killer, and
assignment is the interaction the user repeats once per line on a 15-line receipt. Inline chips make
it one tap with no open/close cost, and keep the whole receipt visible so the user can see what is
still unassigned while they work.
