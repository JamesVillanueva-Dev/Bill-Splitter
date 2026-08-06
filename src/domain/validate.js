/**
 * @file Finding problems a user needs to know about.
 *
 * Validation is separate from computation on purpose: `computeBill` always
 * produces a reconciled arithmetic result, and these functions describe how much
 * that result should be trusted. An `error` means the totals do not yet reflect
 * what the user intends; a `warning` means the bill is computable but probably
 * not what they meant.
 *
 * @import { Bill, ValidationIssue } from './types.js'
 * @import { ItemTotals } from './split.js'
 */

import { formatCents } from './money.js';

/**
 * Describe a count of items in readable English.
 *
 * @param {number} count
 * @returns {string}
 */
function pluralItems(count) {
  return count === 1 ? '1 item' : `${count} items`;
}

/**
 * Issues arising from how line items have been split.
 *
 * @param {ItemTotals} itemTotals
 * @returns {ValidationIssue[]}
 *
 * @example
 * validateItemSplits(totals);
 * // → [{ code: 'exact-unbalanced', severity: 'error', ... }]
 */
export function validateItemSplits(itemTotals) {
  /** @type {ValidationIssue[]} */
  const issues = [];

  for (const split of itemTotals.splits) {
    if (split.unbalancedCents !== 0) {
      const over = split.unbalancedCents < 0;
      const magnitude = formatCents(Math.abs(split.unbalancedCents));
      issues.push({
        code: 'exact-unbalanced',
        severity: 'error',
        itemId: split.itemId,
        message: over
          ? `"${split.label || 'Untitled item'}" is over-allocated by ${magnitude}.`
          : `"${split.label || 'Untitled item'}" has ${magnitude} unallocated.`,
      });
    }

    if (split.usedEvenFallback) {
      issues.push({
        code: 'shares-all-zero',
        severity: 'warning',
        itemId: split.itemId,
        message: `"${split.label || 'Untitled item'}" has every share set to zero, so it was split evenly.`,
      });
    }
  }

  if (itemTotals.unassignedItems.length > 0) {
    issues.push({
      code: 'unassigned-items',
      severity: 'warning',
      message: `${pluralItems(itemTotals.unassignedItems.length)} unassigned — ${formatCents(
        itemTotals.unassignedCents,
      )} isn't on anyone's total yet.`,
    });
  }

  return issues;
}

/**
 * Issues arising from the people on the bill and what they end up owing.
 *
 * A negative person total is reported rather than clamped: clamping would break
 * the sum invariant and hide the fact that a discount is larger than what
 * someone ordered (US-13).
 *
 * @param {Bill} bill
 * @param {Record<string, number>} personTotals Person id → final total.
 * @param {number} itemsSubtotalCents
 * @returns {ValidationIssue[]}
 */
export function validatePeopleTotals(bill, personTotals, itemsSubtotalCents) {
  /** @type {ValidationIssue[]} */
  const issues = [];

  if (bill.people.length === 0 && bill.items.length > 0) {
    issues.push({
      code: 'no-people',
      severity: 'warning',
      message: 'Add people to see who owes what.',
    });
  }

  const negative = bill.people.filter((p) => (personTotals[p.id] ?? 0) < 0);
  if (negative.length > 0) {
    const names = negative
      .map((p) => `${p.name || 'Unnamed'} (${formatCents(personTotals[p.id])})`)
      .join(', ');
    issues.push({
      code: 'negative-total',
      severity: 'error',
      personIds: negative.map((p) => p.id),
      message: `A discount puts ${names} below zero. Reduce the discount, or allocate it proportionally so it follows what people actually ordered.`,
    });
  }

  if (
    bill.tax.pinned === 'amount' &&
    bill.tax.amountCents > 0 &&
    itemsSubtotalCents === 0
  ) {
    issues.push({
      code: 'tax-without-items',
      severity: 'warning',
      message: 'There is tax on a bill with no items.',
    });
  }

  return issues;
}

/**
 * Issues arising from charges that could not be placed on anybody.
 *
 * @param {import('./charges.js').ChargeAllocation[]} allocations
 * @returns {ValidationIssue[]}
 */
export function validateCharges(allocations) {
  /** @type {ValidationIssue[]} */
  const issues = [];

  for (const allocation of allocations) {
    if (allocation.unallocatedCents !== 0) {
      issues.push({
        code: 'charge-unallocated',
        severity: 'error',
        chargeId: allocation.chargeId,
        message: `"${allocation.label || 'Untitled charge'}" (${formatCents(
          allocation.unallocatedCents,
        )}) has nobody to charge it to.`,
      });
    }

    if (allocation.usedEvenFallback) {
      issues.push({
        code: 'charge-weights-all-zero',
        severity: 'warning',
        chargeId: allocation.chargeId,
        message: `"${allocation.label || 'Untitled charge'}" had no usable weights, so it was split evenly.`,
      });
    }
  }

  return issues;
}

/**
 * Whether a set of issues contains anything that makes the totals untrustworthy.
 *
 * @param {ValidationIssue[]} issues
 * @returns {boolean}
 *
 * @example
 * hasBlockingIssues([{ code: 'unassigned-items', severity: 'warning', message: '' }]); // → false
 */
export function hasBlockingIssues(issues) {
  return issues.some((issue) => issue.severity === 'error');
}
