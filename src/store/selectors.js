/**
 * @file Selectors over the bill store.
 *
 * The store holds only input data; everything derived is computed here. The
 * expensive part — `computeBill` — is memoized on the bill reference, so a
 * re-render that changes nothing costs one identity comparison, and every
 * keystroke that does change something recomputes exactly once (ADR-012).
 *
 * @import { Bill, BillBreakdown } from '../domain/types.js'
 */

import { computeBill } from '../domain/bill.js';

/**
 * Single-entry memo cache. A bill object is replaced wholesale on every edit, so
 * reference equality is a sound cache key, and only the current bill is ever
 * read repeatedly within a render pass.
 *
 * @type {{ bill: Bill | null, breakdown: BillBreakdown | null }}
 */
const memo = { bill: null, breakdown: null };

/**
 * The bill currently being edited.
 *
 * Falls back to the first bill if the active id has gone stale, so a corrupt
 * `activeBillId` degrades to showing the wrong bill rather than crashing.
 *
 * @param {import('./useBillStore.js').BillStoreState} state
 * @returns {Bill}
 */
export function selectActiveBill(state) {
  return state.bills.find((bill) => bill.id === state.activeBillId) ?? state.bills[0];
}

/**
 * The computed breakdown for a bill, memoized on identity.
 *
 * @param {Bill} bill
 * @returns {BillBreakdown}
 *
 * @example
 * const breakdown = selectBreakdownFor(useBillStore(selectActiveBill));
 */
export function selectBreakdownFor(bill) {
  if (memo.bill === bill && memo.breakdown) return memo.breakdown;
  const breakdown = computeBill(bill);
  memo.bill = bill;
  memo.breakdown = breakdown;
  return breakdown;
}

/**
 * Clear the memo. Exported for tests, which reuse bill objects across cases and
 * would otherwise see a stale breakdown.
 *
 * @returns {void}
 */
export function clearBreakdownMemo() {
  memo.bill = null;
  memo.breakdown = null;
}

/**
 * Look up a person by id within a bill.
 *
 * @param {Bill} bill
 * @param {string} personId
 * @returns {import('../domain/types.js').Person | undefined}
 */
export function findPerson(bill, personId) {
  return bill.people.find((p) => p.id === personId);
}

/**
 * Bills for the saved-bills list, newest first.
 *
 * `updatedAt` has millisecond resolution, so two bills touched in the same tick
 * compare equal. Insertion order breaks the tie — later in the array means more
 * recently created — which keeps the list order stable instead of letting it
 * depend on the sort implementation.
 *
 * Deliberately takes the array rather than the store state, so it cannot be
 * passed straight to `useBillStore()`. It builds a new array on every call, and
 * a Zustand selector that never returns a stable reference makes
 * `useSyncExternalStore` re-render forever. Callers wrap it in `useMemo`.
 *
 * @param {Bill[]} bills
 * @returns {Bill[]}
 */
export function sortBillsByRecency(bills) {
  return bills
    .map((bill, index) => ({ bill, index }))
    .sort((a, b) => b.bill.updatedAt - a.bill.updatedAt || b.index - a.index)
    .map((entry) => entry.bill);
}
