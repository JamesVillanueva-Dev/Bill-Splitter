## What changed

<!-- One or two sentences. What does this do that the app did not do before? -->

## Why

<!-- The problem this solves. Link an issue or a user story from
     docs/user-stories.md if one applies. -->

## Checklist

- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] `npm run test:coverage` passes, with `src/domain/` still at 100%
- [ ] `npm run build` passes
- [ ] New or changed money arithmetic routes every division through `allocateCents`
- [ ] The sum invariant still holds: per-person totals + Others + unallocated = grand total
- [ ] New interactive controls have accessible names, ≥44px targets, and visible focus
- [ ] Any architectural choice worth remembering is recorded in `docs/decisions.md`

## Notes for the reviewer

<!-- Anything you are unsure about, deliberately left out, or want a second
     opinion on. -->
