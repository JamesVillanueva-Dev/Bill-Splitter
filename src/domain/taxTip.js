/**
 * @file Computing and allocating tax and tip.
 *
 * @import { BillMode, Person, SimpleAllocation, TaxConfig, TipConfig } from './types.js'
 */

import { allocateCents } from './allocate.js';
import { percentOfCents, roundUpToMultiple } from './money.js';

/**
 * The result of spreading a single amount across the people on a bill.
 *
 * @typedef {Object} SpreadResult
 * @property {Record<string, number>} amounts Person id → share in cents.
 * @property {number} unallocatedCents The portion attributable to unassigned
 *   items, or the whole amount when there is nobody to allocate to.
 * @property {boolean} usedEvenFallback True when proportional allocation had no
 *   non-zero weights and fell back to an even split.
 */

/**
 * Spread an amount across people, proportionally or evenly.
 *
 * Proportional allocation includes a weight for the unassigned portion of the
 * bill. That is what stops the group from quietly absorbing tax on a steak
 * nobody has claimed: while an item is unassigned, its share of the tax sits in
 * `unallocatedCents` alongside the item itself, and moves onto people the moment
 * the item is assigned.
 *
 * @param {number} amountCents Amount to spread. May be negative.
 * @param {Person[]} people Everyone on the bill, in canonical order.
 * @param {SimpleAllocation} allocation
 * @param {Record<string, number>} itemSubtotals Person id → item subtotal.
 * @param {number} unassignedWeightCents Item value not on anyone's card.
 * @returns {SpreadResult}
 *
 * @example
 * spreadAcrossPeople(263, [alice, bob, carol], 'proportional', subtotals, 0);
 * // Carol ordered nothing, so she pays no tax:
 * // → { amounts: { alice: 158, bob: 105, carol: 0 }, ... }
 */
export function spreadAcrossPeople(
  amountCents,
  people,
  allocation,
  itemSubtotals,
  unassignedWeightCents = 0,
) {
  /** @type {SpreadResult} */
  const result = { amounts: {}, unallocatedCents: 0, usedEvenFallback: false };

  if (people.length === 0) {
    result.unallocatedCents = amountCents;
    return result;
  }

  if (allocation === 'even') {
    const amounts = allocateCents(amountCents, new Array(people.length).fill(1));
    people.forEach((person, i) => {
      result.amounts[person.id] = amounts[i];
    });
    return result;
  }

  const personWeights = people.map((p) =>
    Math.max(0, Math.round(itemSubtotals[p.id] ?? 0)),
  );
  const unassignedWeight = Math.max(0, Math.round(unassignedWeightCents));
  const totalWeight = personWeights.reduce((sum, w) => sum + w, 0) + unassignedWeight;

  if (totalWeight === 0) {
    // Nothing ordered yet. Proportional has no meaning, so treat everyone
    // equally rather than dividing by zero.
    result.usedEvenFallback = true;
    const amounts = allocateCents(amountCents, new Array(people.length).fill(1));
    people.forEach((person, i) => {
      result.amounts[person.id] = amounts[i];
    });
    return result;
  }

  const amounts = allocateCents(amountCents, [...personWeights, unassignedWeight]);
  people.forEach((person, i) => {
    result.amounts[person.id] = amounts[i];
  });
  result.unallocatedCents = amounts[amounts.length - 1];
  return result;
}

/**
 * Resolve the tax amount for a bill.
 *
 * When the user has typed an amount off the receipt (`pinned: 'amount'`) that
 * figure is used verbatim — it is ground truth, and re-deriving it from a
 * rounded percentage could move it by a cent. Otherwise it is computed from the
 * rate. See ADR-009.
 *
 * @param {TaxConfig} tax
 * @param {number} itemsSubtotalCents The base, including unassigned items,
 *   because that is what the receipt was taxed on.
 * @returns {number} Integer cents.
 *
 * @example
 * computeTaxCents({ ratePercent: 8.75, pinned: 'rate', ... }, 3000); // → 263
 */
export function computeTaxCents(tax, itemsSubtotalCents) {
  if (tax.pinned === 'amount') {
    return Number.isFinite(tax.amountCents) ? Math.round(tax.amountCents) : 0;
  }
  return percentOfCents(itemsSubtotalCents, tax.ratePercent ?? 0);
}

/**
 * Resolve the tip amount for a bill, before any round-up adjustment.
 *
 * Returns zero in `general` mode: hiding the tip panel must actually stop the
 * tip contributing, not merely stop showing it (US-03).
 *
 * @param {TipConfig} tip
 * @param {number} itemsSubtotalCents
 * @param {number} taxCents
 * @param {BillMode} mode
 * @returns {number} Integer cents.
 *
 * @example
 * computeTipCents({ kind: 'percent', percent: 20, basis: 'pretax', ... }, 3000, 263, 'restaurant');
 * // → 600  (20% of the pre-tax subtotal, not of 3263)
 */
export function computeTipCents(tip, itemsSubtotalCents, taxCents, mode) {
  if (mode !== 'restaurant') return 0;

  if (tip.kind === 'flat') {
    return Number.isFinite(tip.flatCents) ? Math.round(tip.flatCents) : 0;
  }

  const base =
    tip.basis === 'posttax' ? itemsSubtotalCents + taxCents : itemsSubtotalCents;
  return percentOfCents(base, tip.percent ?? 0);
}

/**
 * How much extra tip is needed to round the grand total up to a clean figure.
 *
 * Always zero or positive: the total is only ever rounded up, so this can never
 * reduce a tip below what the user chose (US-17).
 *
 * @param {number} preRoundTotalCents The grand total including the un-rounded tip.
 * @param {number} roundToCents Multiple to round to, e.g. `500` for $5. `0`
 *   disables rounding.
 * @returns {number} Integer cents to add to the tip.
 *
 * @example
 * roundingAdjustmentCents(6340, 500); // → 160
 * roundingAdjustmentCents(6500, 500); // → 0
 */
export function roundingAdjustmentCents(preRoundTotalCents, roundToCents) {
  if (!Number.isFinite(roundToCents) || roundToCents <= 0) return 0;
  // Rounding a negative total "up" toward zero would reduce the tip, which the
  // helper promises never to do.
  if (preRoundTotalCents <= 0) return 0;
  return roundUpToMultiple(preRoundTotalCents, roundToCents) - preRoundTotalCents;
}
