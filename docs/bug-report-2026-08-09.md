# Bug audit — Bill-Splitter — 2026-08-09

**Summary:** 4 findings (1 high, 2 medium, 1 low). The full check suite passes clean: `npm test` (469/469 tests, 23 files), `npm run lint`, `npm run typecheck`, and `npm run build` all succeed with no errors or warnings.

The core money-math modules (`src/domain/allocate.js`, `bill.js`, `split.js`, `charges.js`, `taxTip.js`, `money.js`) are correct as far as this audit could determine — they're already covered by property-based invariant tests (2,000 randomized bills, 20,000 randomized `allocateCents` weight sets) that assert the per-person sum reconciles to the grand total to the penny, and manual review of the rounding, proration, and largest-remainder allocation logic didn't turn up a counterexample. The findings below are in persistence/hydration, undo, and numeric-bounds handling instead.

---

## Finding 1 — Corrupt localStorage payload at the current schema version crashes the app on every load

- **File:** `src/store/useBillStore.js:696-707` (persist config) and `src/domain/bill.js:47-58`, `src/domain/taxTip.js:106-111`
- **Severity:** High

**What's wrong.** Zustand's `persist` middleware only calls the configured `migrate()` function when the version number stored in `localStorage` differs from `SCHEMA_VERSION` (currently `1`). When the stored version already matches, the persisted `state.bills` array is used **as-is**, merged straight into the store with no call to `normalizeBill`. `normalizeBill` — the app's one and only defense against a malformed bill object — is therefore skipped precisely when the version tag says "trust me."

Nothing in `computeBill` defends against this either: `computeBill` defaults `people`, `items`, `globalCharges`, and `splitCharges` with `?? []` (`src/domain/bill.js:52-58`), but not `tax` or `tip`. If a persisted bill is missing (or has a null) `tax` or `tip` field, `computeTaxCents(bill.tax, …)` immediately does `tax.pinned` on `undefined`/`null` (`src/domain/taxTip.js:107`) and throws `TypeError: Cannot read properties of undefined (reading 'pinned')`.

**Concrete failure scenario.** Confirmed by direct reproduction (not merely inferred):

```js
computeBill({
  id: 'b1', name: 'test', mode: 'restaurant',
  people: [], items: [], globalCharges: [], splitCharges: [],
  // tax/tip missing — a bill object that is otherwise shaped correctly
});
// → throws "Cannot read properties of undefined (reading 'pinned')"
```

Any real-world path that leaves a `bills` entry in `localStorage["bill-splitter-state"]` without a well-formed `tax`/`tip` object, but whose stored `version` still equals the app's current `SCHEMA_VERSION`, reproduces this on next load. That includes: manual edits to the stored JSON (browser devtools, a sync/backup tool that round-trips the value, a browser extension), or a future schema change that bumps a nested shape without bumping `SCHEMA_VERSION`. There is no error boundary anywhere in `src/` (confirmed by search), so the failure is an unhandled render exception — React unmounts to a blank screen. Because the bad payload is never rewritten, the crash recurs on every subsequent load until the user manually clears `localStorage`, with no in-app recovery path. This directly undercuts the documented design promise in `normalizeBill`'s own doc comment (`src/domain/factories.js:225`, ADR-013): "a bill that opens with one field reset is strictly better than an app that refuses to boot" — a promise that is only honored when `migrate()` actually runs.

**Suggested fix.** Route every hydration through `normalizeBill`, not just version-mismatched ones — e.g. supply a `merge` option to `persist()` that maps each incoming bill through `normalizeBill` regardless of version, or have `computeBill` itself default `tax`/`tip` the same way it already defaults the four array fields, as a second line of defense.

---

## Finding 2 — Undoing a delete silently discards any edits made in the meantime

- **File:** `src/store/useBillStore.js:678-688` (`undoLastDelete`), `318-333` (`removePerson`), `364-385` (`removeItem`)
- **Severity:** Medium

**What's wrong.** `removePerson`/`removeItem` stash a full deep snapshot of the *entire active bill* (as it was immediately before the delete) into `pendingUndo.snapshot`. `undoLastDelete` restores that snapshot by wholesale-replacing the bill object: `bills.map(bill => bill.id === snapshot.id ? snapshot : bill)`. It does not restore just the deleted person/item — it reverts every field of the bill to that earlier point in time.

**Concrete failure scenario.** Reproduced directly against the store:

```js
addPerson('Alice'); addPerson('Bob');
removePerson(alice.id);              // snapshot taken here (no items yet)
addItem({ label: 'Steak', unitPriceCents: 4000 });  // user keeps working
undoLastDelete();                    // meant to bring Alice back
// → active().items is now [] — the Steak the user just added is gone,
//   even though Alice is restored correctly.
```

The toast that offers "Undo" (`src/components/ui/Toast.jsx`) stays visible for 6 seconds after a delete, which is exactly long enough for a user to add another item, rename someone, or change the tax rate before clicking it — and any of that intervening work is silently lost the moment they do. This isn't covered by the existing undo tests (`src/store/useBillStore.test.js:171-217`), all of which call `undoLastDelete()` immediately after the delete with no intervening mutation.

**Suggested fix.** Make undo targeted rather than a full-bill snapshot restore: re-insert only the removed person/item (and re-attach only their previously-removed references) into the *current* bill, rather than replacing the whole bill object with a stale copy. Alternatively, if a full-bill snapshot approach is kept intentionally, invalidate `pendingUndo` (or warn) the moment any other mutation touches the same bill.

---

## Finding 3 — A second same-message undo toast doesn't get its own 6-second window

- **File:** `src/components/ui/Toast.jsx:22-26`, `src/App.jsx:229-238`, `src/store/useBillStore.js:37-42`
- **Severity:** Low

**What's wrong.** `Toast`'s auto-dismiss timer is set up in a `useEffect` keyed on `[onDismiss, message]` (`Toast.jsx:23-26`). `onDismiss` is always the same stable `store.dismissUndo` reference, so the timer only actually resets when `message` changes text. `<Toast>` is rendered in `App.jsx:231-237` with no `key` prop, so React doesn't remount it either. The `PendingUndo` type's own doc comment (`useBillStore.js:37-42`) says the `id` field exists specifically so "a later toast cannot revert an earlier one" — but no component ever reads `pendingUndo.id` (confirmed by search: it's written once at creation and never read anywhere else in `src/`). It was evidently meant to key the `Toast` (or otherwise reset the timer) and never got wired up.

**Concrete failure scenario.** Reproduced with fake timers against the real rendered `App`:

1. Two people are both named "Sam" (a plausible real name collision at a table, or two items both left unlabeled — either produces an identical toast message).
2. Remove the first Sam at t=0. Toast reads "Removed Sam"; its dismiss timer is armed for t=6000ms.
3. At t=3000ms, remove the second Sam. `pendingUndo` is now the second Sam's snapshot, but the displayed message is still the literal string "Removed Sam" — unchanged — so the effect does not re-run and the timer is **not** reset.
4. At t=6000ms (only 3 seconds after the *second* removal), `dismissUndo` fires from the stale timer and clears `pendingUndo` — confirmed: `useBillStore.getState().pendingUndo` is `null` at that point in the test.

The user who removed the second Sam was promised 6 seconds to hit Undo and got roughly half of that (and in the worst case — deleting again just before the first timer fires — gets almost none of it).

**Suggested fix.** Give `<Toast>` a `key={pendingUndo.id}` in `App.jsx` (or otherwise thread `pendingUndo.id` into `Toast`'s effect dependency array) so each new pending-undo gets a fresh mount and a full 6-second window regardless of whether its message text happens to repeat.

---

## Finding 4 — Unbounded imported quantity/price crashes `computeBill` (non-safe-integer totals)

- **File:** `src/domain/factories.js:274-275` (`normalizeBill` item coercion), `src/domain/split.js:59-64` (`lineTotalCents`), `src/domain/allocate.js:46-51` (`allocateCents` safe-integer guard)
- **Severity:** Medium

**What's wrong.** The on-screen quantity stepper (`src/components/ItemRow.jsx:97-113`) clamps quantity to `[0, 999]`, but that clamp is purely a UI-layer convenience — `normalizeBill`, which is the actual trust boundary for imported JSON (`src/store/useBillStore.js:660-666`, `importBill`) and for persisted-but-stale-version bills going through `migrate()`, applies no upper bound at all: `quantity: Math.max(0, Math.floor(toNumber(item.quantity, 1)))` (`factories.js:275`) accepts any finite number. The same is true of `unitPriceCents` on the line above it. `lineTotalCents` then computes `Math.round(price * quantity)` (`split.js:63`) with no bounds check, and if the result exceeds `Number.MAX_SAFE_INTEGER`, `allocateCents` — which every item split and charge allocation routes through — throws `TypeError: allocateCents: totalCents must be a safe integer` (`allocate.js:47-51`), since that guard exists specifically to reject unsafe totals rather than silently produce a wrong number.

**Concrete failure scenario.** Reproduced directly:

```js
const bill = normalizeBill({
  id: 'b1', name: 'huge', mode: 'restaurant',
  people: [{ id: 'p1', name: 'Alice' }],
  items: [{ id: 'i1', label: 'Mistyped item', unitPriceCents: 500,
            quantity: 1e16, assigneeIds: ['p1'] }],
});
// normalizeBill happily keeps quantity: 10000000000000000

computeBill(bill);
// → throws "allocateCents: totalCents must be a safe integer,
//    received 5000000000000000000"
```

This is reachable through the app's own supported Import-JSON feature (`SummaryView`'s "Import" button → `useBillFile` → `store.importBill` → `normalizeBill`), not just via devtools: any hand-edited or corrupted export file with an oversized `quantity` or `unitPriceCents` field bricks that bill the moment it's opened, with — as in Finding 1 — no error boundary to catch it and no partial-recovery path, since `computeBill` throws synchronously during render.

**Suggested fix.** Clamp `quantity` and `unitPriceCents` (and the analogous `amountCents`/`headcount`/`shares` fields on charges) in `normalizeBill` to the same sane ranges the UI already enforces (e.g. quantity ≤ 999, and a generous but finite cap on price/amount well under `Number.MAX_SAFE_INTEGER / 1000` so that no downstream multiplication or summation can overflow safe-integer range), rather than only bounding them at the input-widget layer.

---

## Checks run

| Check | Result |
|---|---|
| `npm ci` | ✅ Installed clean (323 packages, 0 vulnerabilities) |
| `npm test` | ✅ **PASS** — 469/469 tests, 23 test files, 20.69s |
| `npm run lint` | ✅ **PASS** — `eslint .`, no output, exit 0 |
| `npm run typecheck` | ✅ **PASS** — `tsc -p jsconfig.json --noEmit`, no output, exit 0 |
| `npm run build` | ✅ **PASS** — `vite build`, 1708 modules transformed, built in 289ms |

### `npm test` output (tail)

```
 Test Files  23 passed (23)
      Tests  469 passed (469)
   Start at  10:01:30
   Duration  20.69s (transform 831ms, setup 3.38s, collect 3.07s, tests 32.82s, environment 14.50s, prepare 1.87s)
```

Notable suites: `src/domain/invariant.test.js` (property-based, 2,000 randomized bills + 20,000 randomized `allocateCents` weight sets — the sum-reconciliation guarantee this audit leaned on for confidence in the core money math), `src/a11y.test.jsx`, and `src/App.test.jsx` (25 end-to-end-style tests driving the real app through Testing Library, including "the worked example, driven through the UI").

### `npm run lint` output

```
> bill-splitter@1.0.0 lint
> eslint .
```
(no warnings or errors; exit code 0)

### `npm run typecheck` output

```
> bill-splitter@1.0.0 typecheck
> tsc -p jsconfig.json --noEmit
```
(no output; exit code 0)

### `npm run build` output

```
> bill-splitter@1.0.0 build
> vite build

vite v8.2.1 building client environment for production...
✓ 1708 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   1.41 kB │ gzip:  0.71 kB
dist/assets/index-CR2LbDpd.css   25.52 kB │ gzip:  6.07 kB
dist/assets/index-DNZQrOUf.js   264.48 kB │ gzip: 79.90 kB

✓ built in 289ms
```

---

## Methodology note

All four findings above were confirmed by direct reproduction against the actual source (temporary scratch scripts/tests run against the unmodified codebase and then deleted — no source files were edited). No fixes were applied; this is a report-only audit per the task instructions. `git status` is clean and no source file has been modified as part of this audit.
