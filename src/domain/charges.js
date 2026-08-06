/**
 * @file Allocating costs that are not receipt line items.
 *
 * Two distinct kinds, kept separate on purpose (ADR-007): global costs apply to
 * everyone on the bill, split-between-N costs apply to a named subset plus an
 * optional number of people who are not profiles here.
 *
 * @import { GlobalCharge, Person, SplitCharge } from './types.js'
 */

import { allocateCents, sumCents } from './allocate.js';

/**
 * The result of allocating one charge.
 *
 * @typedef {Object} ChargeAllocation
 * @property {string} chargeId
 * @property {'globalCharge' | 'splitCharge'} kind Which of the two kinds this
 *   came from. Carried explicitly rather than inferred from `othersHeadcount`,
 *   which would mislabel a split charge whose headcount exactly matches its
 *   participants.
 * @property {string} label
 * @property {number} amountCents The charge's face value.
 * @property {Record<string, number>} amounts Person id → their share in cents.
 * @property {Record<string, string>} details Person id → how it was derived.
 * @property {number} othersCents Shares owed by people who are not profiles on
 *   this bill. Always zero for a global cost.
 * @property {number} othersHeadcount How many untracked people that represents.
 * @property {number} unallocatedCents Money that could not be placed — reached
 *   when a charge exists but there is nobody to place it on.
 * @property {boolean} usedEvenFallback True when a proportional or shares
 *   allocation had no non-zero weights and fell back to an even split.
 */

/**
 * Allocate a global cost across everyone on the bill.
 *
 * Proportional weights come from item subtotals. If every subtotal is zero —
 * nothing ordered yet, or everything still unassigned — an even split is used,
 * because a proportional split of nothing has no defensible answer and dividing
 * by zero is not one.
 *
 * Unassigned items deliberately do **not** carry a weight here, unlike tax: a
 * delivery fee attaches to the order as a whole and the people are the whole
 * table, whereas tax attaches to specific items.
 *
 * @param {GlobalCharge} charge
 * @param {Person[]} people Everyone on the bill, in canonical order.
 * @param {Record<string, number>} itemSubtotals Person id → item subtotal, used
 *   for `proportional` allocation.
 * @returns {ChargeAllocation}
 *
 * @example
 * // A $7.00 delivery fee split evenly three ways
 * allocateGlobalCharge(fee, [alice, bob, carol], subtotals).amounts;
 * // → { alice: 234, bob: 233, carol: 233 }
 */
export function allocateGlobalCharge(charge, people, itemSubtotals) {
  const amountCents = Number.isFinite(charge.amountCents)
    ? Math.round(charge.amountCents)
    : 0;

  /** @type {ChargeAllocation} */
  const result = {
    chargeId: charge.id,
    kind: 'globalCharge',
    label: charge.label,
    amountCents,
    amounts: {},
    details: {},
    othersCents: 0,
    othersHeadcount: 0,
    unallocatedCents: 0,
    usedEvenFallback: false,
  };

  if (people.length === 0) {
    // Nobody to charge. Reported rather than dropped, so the grand total still
    // reconciles and the UI can say where the money went.
    result.unallocatedCents = amountCents;
    return result;
  }

  /** @type {number[]} */
  let weights;
  /** @type {string} */
  let detailBase;

  if (charge.allocation === 'proportional') {
    weights = people.map((p) => Math.max(0, Math.round(itemSubtotals[p.id] ?? 0)));
    detailBase = 'proportional';
  } else if (charge.allocation === 'shares') {
    weights = people.map((p) => {
      const value = charge.shares?.[p.id];
      return Number.isFinite(value) && /** @type {number} */ (value) > 0
        ? Math.floor(/** @type {number} */ (value))
        : 0;
    });
    detailBase = 'shares';
  } else {
    weights = new Array(people.length).fill(1);
    detailBase = 'even';
  }

  if (weights.every((w) => w === 0) && charge.allocation !== 'even') {
    result.usedEvenFallback = true;
    weights = new Array(people.length).fill(1);
    detailBase = 'even (no weights)';
  }

  const amounts = allocateCents(amountCents, weights);
  const totalWeight = sumCents(weights);

  people.forEach((person, i) => {
    result.amounts[person.id] = amounts[i];
    result.details[person.id] =
      detailBase === 'shares'
        ? `${weights[i]} of ${totalWeight} shares`
        : detailBase === 'proportional'
          ? 'proportional'
          : `1 of ${people.length} evenly`;
  });

  return result;
}

/**
 * Allocate a cost split between a fixed headcount, some of whom may not be
 * profiles on this bill.
 *
 * The headcount is raised to at least the number of selected participants, so
 * selecting three people and typing a headcount of two cannot silently drop
 * someone. Any surplus beyond the selected participants accumulates in the
 * "Others" bucket, which is an output-only concept — never a Person record, for
 * the reasons in ADR-008.
 *
 * @param {SplitCharge} charge
 * @param {Person[]} people Everyone on the bill, in canonical order.
 * @returns {ChargeAllocation}
 *
 * @example
 * // "$60 cake, 4 ways" with only Alice and Bob on the bill
 * const r = allocateSplitCharge(cake, [alice, bob]);
 * r.amounts;          // → { alice: 1500, bob: 1500 }
 * r.othersCents;      // → 3000
 * r.othersHeadcount;  // → 2
 */
export function allocateSplitCharge(charge, people) {
  const amountCents = Number.isFinite(charge.amountCents)
    ? Math.round(charge.amountCents)
    : 0;

  const known = new Set(charge.participantIds ?? []);
  const participants = people.filter((p) => known.has(p.id));

  const requested =
    Number.isFinite(charge.headcount) && charge.headcount > 0
      ? Math.floor(charge.headcount)
      : 0;
  const headcount = Math.max(requested, participants.length);

  /** @type {ChargeAllocation} */
  const result = {
    chargeId: charge.id,
    kind: 'splitCharge',
    label: charge.label,
    amountCents,
    amounts: {},
    details: {},
    othersCents: 0,
    othersHeadcount: Math.max(0, headcount - participants.length),
    unallocatedCents: 0,
    usedEvenFallback: false,
  };

  if (headcount === 0) {
    result.unallocatedCents = amountCents;
    return result;
  }

  // One equal share per head. Participants occupy the leading slots, so the
  // deterministic tiebreak in allocateCents settles any leftover cent on a named
  // person rather than on the anonymous bucket.
  const shares = allocateCents(amountCents, new Array(headcount).fill(1));

  participants.forEach((person, i) => {
    result.amounts[person.id] = shares[i];
    result.details[person.id] = `1 of ${headcount} ways`;
  });

  result.othersCents = sumCents(shares.slice(participants.length));
  return result;
}

/**
 * Allocate every charge on a bill and total the results per person.
 *
 * @param {GlobalCharge[]} globalCharges
 * @param {SplitCharge[]} splitCharges
 * @param {Person[]} people
 * @param {Record<string, number>} itemSubtotals Person id → item subtotal.
 * @returns {{
 *   perPerson: Record<string, number>,
 *   allocations: ChargeAllocation[],
 *   globalChargesCents: number,
 *   splitChargesCents: number,
 *   othersCents: number,
 *   othersHeadcount: number,
 *   unallocatedCents: number
 * }}
 */
export function computeChargeTotals(
  globalCharges,
  splitCharges,
  people,
  itemSubtotals,
) {
  /** @type {Record<string, number>} */
  const perPerson = {};
  for (const person of people) perPerson[person.id] = 0;

  /** @type {ChargeAllocation[]} */
  const allocations = [];
  let globalChargesCents = 0;
  let splitChargesCents = 0;
  let othersCents = 0;
  let othersHeadcount = 0;
  let unallocatedCents = 0;

  for (const charge of globalCharges) {
    const allocation = allocateGlobalCharge(charge, people, itemSubtotals);
    allocations.push(allocation);
    globalChargesCents += allocation.amountCents;
    unallocatedCents += allocation.unallocatedCents;
    for (const [personId, amount] of Object.entries(allocation.amounts)) {
      perPerson[personId] += amount;
    }
  }

  for (const charge of splitCharges) {
    const allocation = allocateSplitCharge(charge, people);
    allocations.push(allocation);
    splitChargesCents += allocation.amountCents;
    othersCents += allocation.othersCents;
    // Max, not sum: two charges each shared with "2 others" are most likely the
    // same two people at the table, so summing would report four diners who
    // aren't there. The money still sums; only the displayed headcount is a
    // lower bound.
    othersHeadcount = Math.max(othersHeadcount, allocation.othersHeadcount);
    unallocatedCents += allocation.unallocatedCents;
    for (const [personId, amount] of Object.entries(allocation.amounts)) {
      perPerson[personId] += amount;
    }
  }

  return {
    perPerson,
    allocations,
    globalChargesCents,
    splitChargesCents,
    othersCents,
    othersHeadcount,
    unallocatedCents,
  };
}
