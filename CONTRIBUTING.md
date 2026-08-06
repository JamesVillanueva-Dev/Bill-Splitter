# Contributing

Thanks for looking at this. The app is small, but the arithmetic has to be exactly right, so a few
conventions are non-negotiable.

## Getting set up

```bash
npm install
npm run dev
```

Node 20 or 22. There is no backend, no `.env`, and no account — the whole app runs from
`localStorage`.

## The gate

Everything below must pass before a PR is ready. CI runs the same four commands on Node 20 and 22.

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

Coverage thresholds are enforced, not advisory: **100% for `src/domain/`** and ≥85% overall. If a
new branch in the domain layer is hard to reach from a test, that is usually a sign the branch is
unreachable and should be deleted rather than covered.

## The rules that matter

**1. Money is integer cents. Always.**
Never a float, never a `Number` of dollars, never a string in a calculation. Parse at the input edge
with `parseMoneyToCents`, format at the display edge with `formatCents`, and keep integers in
between. See [ADR-001](./docs/decisions.md).

**2. Every division goes through `allocateCents`.**
There is exactly one place in this codebase that divides money, and it uses the largest remainder
method with a deterministic tiebreak. If you find yourself writing `/ people.length`, stop — you are
about to lose a cent, or to make the same bill render two different ways.

**3. The sum invariant is the point of the whole domain layer.**

```
sum(perPersonTotals) + othersCents + unallocatedCents === grandTotalCents
```

This holds for every input, including negative charges, zero-weight people, one-person bills, and
totals that do not divide evenly. It is asserted across 2,000 generated bills in
`src/domain/invariant.test.js`. If a change breaks it, the change is wrong — do not adjust the test.

**4. Money that is not on a person goes in a named bucket.**
Unassigned items, `exact` shortfalls, and charges with nobody to charge are surfaced explicitly.
Never silently split them across the group, and never drop them from the grand total.

**5. The domain layer imports nothing from React.**
`src/domain/` is pure functions over plain data. The store calls into it; it never calls out.

## Code style

- Small files, one responsibility, components under ~150 lines.
- JSDoc on every exported symbol, with real `@typedef`s from `src/domain/types.js`. `checkJs` is on
  and `strict` is on, so untyped parameters fail the build.
- Comment the *why*, never the *what*. The penny-reconciliation code deserves a real explanation;
  `const x = 1 // set x to 1` does not.
- No dead code, no commented-out blocks, no leftover `console.log` (ESLint enforces the last one).
- Design tokens over hardcoded values. Nothing in a component should be a magic hex code, pixel
  value, or duration — add a token in `src/styles/index.css` instead.

## Accessibility

Not optional, and cheap to keep if you never let it slip:

- Semantic HTML first; reach for ARIA only when there is no element for the job.
- Every control has an accessible name, a visible focus ring, and a ≥44px tap target.
- Colour never carries meaning alone — a person's colour always travels with their name or initials.
- Component tests query by role and label, never by test id, so they double as accessibility checks.
  If your test cannot find a control by its accessible name, neither can a screen reader user.

## Tests

- Domain tests go beside the code, in the same commit.
- Component tests drive real interactions with `@testing-library/user-event`.
- No `.only`, no `.skip` in committed code.

## What not to add

- No analytics, telemetry, or network calls. The app is fully offline, and that is a feature.
- No UI component library. The components are the design.
- No fabricated research citations in `docs/`. If you cite a source, read it first.
