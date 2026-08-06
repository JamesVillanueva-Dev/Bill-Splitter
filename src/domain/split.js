/**
 * @file Dividing line items among the people assigned to them.
 *
 * @import { LineItem, Person, SplitMode } from './types.js'
 */

import { allocateCents, sumCents } from './allocate.js';

/**
 * The result of dividing one line item.
 *
 * @typedef {Object} ItemSplit
 * @property {string} itemId
 * @property {string} label
 * @property {number} lineTotalCents `unitPriceCents × quantity`.
 * @property {SplitMode} splitMode The mode actually used, which may differ from
 *   the item's requested mode when a fallback applied.
 * @property {boolean} unassigned True when nobody is assigned to the item.
 * @property {boolean} usedEvenFallback True when `shares` mode was requested but
 *   every weight was zero, so an even split was used instead.
 * @property {string[]} assigneeIds Assignees that exist on the bill, in the
 *   bill's canonical person order.
 * @property {Record<string, number>} amounts Person id → their share in cents.
 * @property {Record<string, string>} details Person id → how their share was
 *   arrived at, e.g. `"1 of 3 evenly"`.
 * @property {number} allocatedCents Sum of `amounts`.
 * @property {number} unbalancedCents `lineTotalCents - allocatedCents`. Non-zero
 *   only for an `exact` item whose amounts do not add up; negative when the user
 *   has over-allocated.
 */

/**
 * The combined result of dividing every line item on a bill.
 *
 * @typedef {Object} ItemTotals
 * @property {Record<string, number>} perPerson Person id → item subtotal in cents.
 * @property {ItemSplit[]} splits One per item, in bill order.
 * @property {number} itemsSubtotalCents Every item, assigned or not.
 * @property {number} assignedSubtotalCents Only the portion landing on people.
 * @property {number} unassignedCents Line totals of items with no assignees.
 * @property {import('./types.js').UnassignedItem[]} unassignedItems
 * @property {number} unbalancedCents Signed total shortfall across `exact` items.
 */

/**
 * The total cost of a line item.
 *
 * Quantity and unit price are separate fields because receipts print them
 * separately — see [ui-research.md §2.3](../../docs/ui-research.md). A
 * non-finite or negative quantity is treated as zero rather than producing a
 * `NaN` that would poison every downstream total.
 *
 * @param {LineItem} item
 * @returns {number} Integer cents.
 *
 * @example
 * lineTotalCents({ unitPriceCents: 450, quantity: 3, ... }); // → 1350
 */
export function lineTotalCents(item) {
  const price = Number.isFinite(item.unitPriceCents) ? item.unitPriceCents : 0;
  const quantity =
    Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
  return Math.round(price * quantity);
}

/**
 * Divide a single line item among its assignees.
 *
 * Assignees are resolved against the supplied people and returned in the bill's
 * canonical person order, so an id belonging to a deleted person is dropped
 * rather than silently receiving money, and the allocation order — which decides
 * who receives a leftover cent — does not depend on the order the user happened
 * to tap the chips in.
 *
 * @param {LineItem} item
 * @param {Person[]} people Everyone on the bill, in canonical order.
 * @returns {ItemSplit}
 *
 * @example
 * // A $10.00 item split evenly three ways
 * splitItem(item, [alice, bob, carol]).amounts;
 * // → { alice: 334, bob: 333, carol: 333 }
 */
export function splitItem(item, people) {
  const total = lineTotalCents(item);
  const assigned = new Set(item.assigneeIds ?? []);
  const assigneeIds = people.filter((p) => assigned.has(p.id)).map((p) => p.id);

  /** @type {ItemSplit} */
  const result = {
    itemId: item.id,
    label: item.label,
    lineTotalCents: total,
    splitMode: item.splitMode,
    unassigned: assigneeIds.length === 0,
    usedEvenFallback: false,
    assigneeIds,
    amounts: {},
    details: {},
    allocatedCents: 0,
    unbalancedCents: 0,
  };

  if (assigneeIds.length === 0) {
    result.unbalancedCents = 0;
    return result;
  }

  const count = assigneeIds.length;

  if (item.splitMode === 'exact') {
    const amounts = assigneeIds.map((id) => {
      const value = item.exactCents?.[id];
      return Number.isFinite(value) ? Math.round(/** @type {number} */ (value)) : 0;
    });
    assigneeIds.forEach((id, i) => {
      result.amounts[id] = amounts[i];
      result.details[id] = 'exact amount';
    });
    result.allocatedCents = sumCents(amounts);
    // Reported rather than corrected: inventing a number for the difference
    // would hide the fact that the user has not finished entering the split.
    result.unbalancedCents = total - result.allocatedCents;
    return result;
  }

  /** @type {number[]} */
  let weights;
  if (item.splitMode === 'shares') {
    weights = assigneeIds.map((id) => {
      const value = item.shares?.[id];
      return Number.isFinite(value) && /** @type {number} */ (value) > 0
        ? Math.floor(/** @type {number} */ (value))
        : 0;
    });
    if (weights.every((w) => w === 0)) {
      result.usedEvenFallback = true;
      result.splitMode = 'even';
      weights = new Array(count).fill(1);
    }
  } else {
    weights = new Array(count).fill(1);
  }

  const amounts = allocateCents(total, weights);
  const totalWeight = sumCents(weights);

  assigneeIds.forEach((id, i) => {
    result.amounts[id] = amounts[i];
    result.details[id] =
      result.splitMode === 'shares'
        ? `${weights[i]} of ${totalWeight} shares`
        : `1 of ${count} evenly`;
  });

  result.allocatedCents = sumCents(amounts);
  result.unbalancedCents = 0;
  return result;
}

/**
 * Divide every line item on a bill and total the results per person.
 *
 * @param {LineItem[]} items
 * @param {Person[]} people
 * @returns {ItemTotals}
 *
 * @example
 * computeItemTotals(bill.items, bill.people).perPerson;
 * // → { alice: 1800, bob: 1200, carol: 0 }
 */
export function computeItemTotals(items, people) {
  /** @type {Record<string, number>} */
  const perPerson = {};
  for (const person of people) perPerson[person.id] = 0;

  /** @type {ItemSplit[]} */
  const splits = [];
  /** @type {import('./types.js').UnassignedItem[]} */
  const unassignedItems = [];

  let itemsSubtotalCents = 0;
  let unassignedCents = 0;
  let unbalancedCents = 0;

  for (const item of items) {
    const split = splitItem(item, people);
    splits.push(split);
    itemsSubtotalCents += split.lineTotalCents;

    if (split.unassigned) {
      unassignedCents += split.lineTotalCents;
      unassignedItems.push({
        itemId: item.id,
        label: item.label,
        amountCents: split.lineTotalCents,
      });
      continue;
    }

    unbalancedCents += split.unbalancedCents;
    // `perPerson` is seeded with every person above, and `splitItem` only ever
    // returns ids drawn from that same list, so the key always exists.
    for (const [personId, amount] of Object.entries(split.amounts)) {
      perPerson[personId] += amount;
    }
  }

  return {
    perPerson,
    splits,
    itemsSubtotalCents,
    assignedSubtotalCents: sumCents(Object.values(perPerson)),
    unassignedCents,
    unassignedItems,
    unbalancedCents,
  };
}
