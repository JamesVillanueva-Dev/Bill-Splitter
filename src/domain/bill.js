/**
 * @file The top-level bill computation.
 *
 * `computeBill` is the single entry point the rest of the application uses. It
 * is pure: same bill in, same breakdown out, no clocks, no randomness, no
 * mutation of its argument.
 *
 * @import { Bill, BillBreakdown, BreakdownLine, PersonBreakdown } from './types.js'
 */

import { sumCents } from './allocate.js';
import { computeChargeTotals } from './charges.js';
import { computeItemTotals } from './split.js';
import {
  computeTaxCents,
  computeTipCents,
  roundingAdjustmentCents,
  spreadAcrossPeople,
} from './taxTip.js';
import {
  validateCharges,
  validateItemSplits,
  validatePeopleTotals,
} from './validate.js';

/**
 * Compute everything derived from a bill.
 *
 * The order matters: items must be split before tax can be allocated
 * proportionally to what people ordered, and the grand total must be known
 * before the round-up-the-total helper can decide how much tip to add.
 *
 * 1. Split each line item among its assignees.
 * 2. Resolve and allocate tax.
 * 3. Allocate every global and split-between-N charge.
 * 4. Resolve tip, apply any round-up, then allocate it.
 * 5. Sum each person's four components.
 *
 * @param {Bill} rawBill
 * @returns {BillBreakdown}
 *
 * @example
 * const breakdown = computeBill(bill);
 * breakdown.people.map((p) => p.totalCents); // → [3405, 2805, 822]
 * breakdown.grandTotalCents;                 // → 7032
 */
export function computeBill(rawBill) {
  // Collections are resolved once, here, and everything downstream — including
  // validation — reads them from `bill`. Guarding at each use site instead let a
  // hand-edited payload with no `people` array reach the validator ungarded.
  /** @type {Bill} */
  const bill = {
    ...rawBill,
    people: rawBill.people ?? [],
    items: rawBill.items ?? [],
    globalCharges: rawBill.globalCharges ?? [],
    splitCharges: rawBill.splitCharges ?? [],
  };
  const people = bill.people;

  // 1. Items.
  const itemTotals = computeItemTotals(bill.items, people);

  // 2. Tax. Computed on the full items subtotal because that is what the
  //    receipt was taxed on, then spread with a weight for the unassigned
  //    portion so the group never absorbs tax on an unclaimed item.
  const taxCents = computeTaxCents(bill.tax, itemTotals.itemsSubtotalCents);
  const taxSpread = spreadAcrossPeople(
    taxCents,
    people,
    bill.tax.allocation,
    itemTotals.perPerson,
    itemTotals.unassignedCents,
  );

  // 3. Charges.
  const chargeTotals = computeChargeTotals(
    bill.globalCharges,
    bill.splitCharges,
    people,
    itemTotals.perPerson,
  );

  // 4. Tip. The round-up helper needs the grand total, which depends on the
  //    un-rounded tip, so tip is resolved in two passes.
  const tipBeforeRoundingCents = computeTipCents(
    bill.tip,
    itemTotals.itemsSubtotalCents,
    taxCents,
    bill.mode,
  );

  const preRoundTotalCents =
    itemTotals.itemsSubtotalCents +
    taxCents +
    chargeTotals.globalChargesCents +
    chargeTotals.splitChargesCents +
    tipBeforeRoundingCents;

  const roundingAdjustment =
    bill.mode === 'restaurant'
      ? roundingAdjustmentCents(preRoundTotalCents, bill.tip.roundToCents ?? 0)
      : 0;

  const tipCents = tipBeforeRoundingCents + roundingAdjustment;
  const tipSpread = spreadAcrossPeople(
    tipCents,
    people,
    bill.tip.allocation,
    itemTotals.perPerson,
    itemTotals.unassignedCents,
  );

  // 5. Per-person totals, with a breakdown line for every component so the
  //    number can be checked rather than trusted.
  /** @type {PersonBreakdown[]} */
  const peopleBreakdowns = people.map((person) => {
    /** @type {BreakdownLine[]} */
    const lines = [];

    for (const split of itemTotals.splits) {
      const amount = split.amounts[person.id];
      if (amount === undefined) continue;
      lines.push({
        kind: 'item',
        sourceId: split.itemId,
        label: split.label || 'Untitled item',
        // `details` is written alongside `amounts` for every assignee, so if the
        // amount exists above, the detail does too.
        detail: split.details[person.id],
        amountCents: amount,
      });
    }

    // Every map keyed by person id below is seeded from this same `people`
    // array, so a lookup here is always present — no defensive fallback needed.
    const personTax = taxSpread.amounts[person.id];
    if (personTax !== 0) {
      lines.push({
        kind: 'tax',
        sourceId: 'tax',
        label: 'Tax',
        detail: bill.tax.allocation,
        amountCents: personTax,
      });
    }

    for (const allocation of chargeTotals.allocations) {
      const amount = allocation.amounts[person.id];
      if (amount === undefined) continue;
      lines.push({
        kind: allocation.kind,
        sourceId: allocation.chargeId,
        label: allocation.label || 'Untitled charge',
        detail: allocation.details[person.id],
        amountCents: amount,
      });
    }

    const personTip = tipSpread.amounts[person.id];
    if (personTip !== 0) {
      lines.push({
        kind: 'tip',
        sourceId: 'tip',
        label: 'Tip',
        detail: bill.tip.allocation,
        amountCents: personTip,
      });
    }

    const itemSubtotalCents = itemTotals.perPerson[person.id];
    const chargesCents = chargeTotals.perPerson[person.id];

    return {
      personId: person.id,
      itemSubtotalCents,
      taxCents: personTax,
      tipCents: personTip,
      chargesCents,
      totalCents: itemSubtotalCents + personTax + personTip + chargesCents,
      lines,
    };
  });

  const grandTotalCents =
    itemTotals.itemsSubtotalCents +
    taxCents +
    chargeTotals.globalChargesCents +
    chargeTotals.splitChargesCents +
    tipCents;

  // Money in the grand total that is on nobody's card, kept in named buckets so
  // it is always visible where it went. See ADR-004.
  const unallocatedCents =
    itemTotals.unassignedCents +
    itemTotals.unbalancedCents +
    taxSpread.unallocatedCents +
    tipSpread.unallocatedCents +
    chargeTotals.unallocatedCents;

  /** @type {Record<string, number>} */
  const personTotals = {};
  for (const entry of peopleBreakdowns) personTotals[entry.personId] = entry.totalCents;

  const issues = [
    ...validateItemSplits(itemTotals),
    ...validateCharges(chargeTotals.allocations),
    ...validatePeopleTotals(bill, personTotals, itemTotals.itemsSubtotalCents),
  ];

  const peopleSum = sumCents(peopleBreakdowns.map((p) => p.totalCents));

  return {
    people: peopleBreakdowns,
    itemSplits: itemTotals.splits,
    chargeAllocations: chargeTotals.allocations,
    itemsSubtotalCents: itemTotals.itemsSubtotalCents,
    assignedSubtotalCents: itemTotals.assignedSubtotalCents,
    unassignedCents: itemTotals.unassignedCents,
    unassignedItems: itemTotals.unassignedItems,
    unbalancedCents: itemTotals.unbalancedCents,
    unallocatedCents,
    taxCents,
    tipCents,
    tipBeforeRoundingCents,
    roundingAdjustmentCents: roundingAdjustment,
    globalChargesCents: chargeTotals.globalChargesCents,
    splitChargesCents: chargeTotals.splitChargesCents,
    othersCents: chargeTotals.othersCents,
    othersHeadcount: chargeTotals.othersHeadcount,
    grandTotalCents,
    issues,
    reconciled:
      peopleSum + chargeTotals.othersCents + unallocatedCents === grandTotalCents,
  };
}

/**
 * Render a bill breakdown as plain text suitable for pasting into a group chat.
 *
 * Amounts are right-aligned in a fixed-width column so the list stays readable
 * in a monospace chat client (US-20).
 *
 * @param {Bill} bill
 * @param {BillBreakdown} breakdown
 * @param {(cents: number) => string} formatMoney Injected so the caller controls
 *   currency and locale, and so this stays pure.
 * @returns {string}
 *
 * @example
 * formatSummaryText(bill, breakdown, formatCents);
 * // → 'Tuesday ramen\n────────\nAlice   $34.05\n…'
 */
export function formatSummaryText(bill, breakdown, formatMoney) {
  /** @type {Array<[string, string]>} */
  const rows = [];

  for (const person of bill.people) {
    const entry = breakdown.people.find((p) => p.personId === person.id);
    rows.push([person.name || 'Unnamed', formatMoney(entry?.totalCents ?? 0)]);
  }

  if (breakdown.othersCents !== 0) {
    rows.push([
      `Others (${breakdown.othersHeadcount})`,
      formatMoney(breakdown.othersCents),
    ]);
  }

  if (breakdown.unallocatedCents !== 0) {
    rows.push([
      `Unassigned (${breakdown.unassignedItems.length})`,
      formatMoney(breakdown.unallocatedCents),
    ]);
  }

  const labelWidth = Math.max(
    12,
    ...rows.map(([label]) => label.length),
    'Total'.length,
  );
  const amountWidth = Math.max(
    8,
    ...rows.map(([, amount]) => amount.length),
    formatMoney(breakdown.grandTotalCents).length,
  );

  /**
   * @param {string} label
   * @param {string} amount
   * @returns {string}
   */
  const row = (label, amount) =>
    `${label.padEnd(labelWidth)}  ${amount.padStart(amountWidth)}`;

  const divider = '─'.repeat(labelWidth + amountWidth + 2);

  const parts = [
    bill.name || 'Untitled bill',
    divider,
    ...rows.map(([label, amount]) => row(label, amount)),
    divider,
    row('Total', formatMoney(breakdown.grandTotalCents)),
  ];

  /** @type {string[]} */
  const components = [`Items ${formatMoney(breakdown.itemsSubtotalCents)}`];
  if (breakdown.taxCents !== 0)
    components.push(`Tax ${formatMoney(breakdown.taxCents)}`);
  if (breakdown.tipCents !== 0)
    components.push(`Tip ${formatMoney(breakdown.tipCents)}`);
  const chargesTotal = breakdown.globalChargesCents + breakdown.splitChargesCents;
  if (chargesTotal !== 0) components.push(`Charges ${formatMoney(chargesTotal)}`);
  parts.push(components.join(' · '));

  return parts.join('\n');
}
