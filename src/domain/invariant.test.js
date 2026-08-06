/**
 * Property-based-style tests for the one invariant the whole domain layer
 * exists to guarantee:
 *
 *   sum(perPersonTotals) + othersCents + unallocatedCents === grandTotalCents
 *
 * Bills are generated from a seeded PRNG so a failure is reproducible: the seed
 * is included in every assertion message.
 */
import { describe, expect, it } from 'vitest';
import { computeBill } from './bill.js';
import { allocateCents, sumCents } from './allocate.js';

/**
 * Mulberry32 — a small, fast, deterministic PRNG. Seeded explicitly so a failing
 * case can be replayed exactly rather than "sometimes failing in CI".
 *
 * @param {number} seed
 * @returns {() => number} Generator producing floats in [0, 1).
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a random but structurally valid bill.
 *
 * The generator deliberately produces awkward bills: zero people, zero-priced
 * items, unbalanced exact splits, negative charges, all-zero share maps, and
 * headcounts that exceed the number of profiles.
 *
 * @param {() => number} rng
 * @returns {import('./types.js').Bill}
 */
function randomBill(rng) {
  /** @param {number} n */
  const int = (n) => Math.floor(rng() * n);
  /** @param {any[]} arr */
  const pick = (arr) => arr[int(arr.length)];

  const peopleCount = int(7); // 0..6, so zero-person bills are covered
  const people = Array.from({ length: peopleCount }, (_, i) => ({
    id: `p${i}`,
    name: `Person ${i}`,
    color: /** @type {import('./types.js').PersonColor} */ ('indigo'),
  }));
  const ids = people.map((p) => p.id);

  const itemCount = int(9);
  const items = Array.from({ length: itemCount }, (_, i) => {
    // Roughly a fifth of items are left unassigned on purpose.
    const assigneeIds =
      ids.length === 0 || rng() < 0.2 ? [] : ids.filter(() => rng() < 0.6);
    const splitMode = /** @type {import('./types.js').SplitMode} */ (
      pick(['even', 'even', 'shares', 'exact'])
    );
    const unitPriceCents = int(12_000);
    const quantity = int(4);

    /** @type {Record<string, number>} */
    const shares = {};
    /** @type {Record<string, number>} */
    const exactCents = {};

    if (splitMode === 'shares') {
      // Sometimes every share is zero, exercising the even fallback.
      const allZero = rng() < 0.15;
      for (const id of assigneeIds) shares[id] = allZero ? 0 : int(5);
    }
    if (splitMode === 'exact' && assigneeIds.length > 0) {
      const lineTotal = unitPriceCents * quantity;
      if (rng() < 0.5) {
        // Balanced.
        const parts = allocateCents(
          lineTotal,
          assigneeIds.map(() => 1),
        );
        assigneeIds.forEach((id, index) => {
          exactCents[id] = parts[index];
        });
      } else {
        // Deliberately unbalanced, in both directions.
        for (const id of assigneeIds) exactCents[id] = int(6000) - 1000;
      }
    }

    return {
      id: `i${i}`,
      label: `Item ${i}`,
      unitPriceCents,
      quantity,
      assigneeIds,
      splitMode,
      shares,
      exactCents,
    };
  });

  const globalCharges = Array.from({ length: int(4) }, (_, i) => {
    /** @type {Record<string, number>} */
    const shares = {};
    for (const id of ids) shares[id] = rng() < 0.15 ? 0 : int(4);
    return {
      id: `g${i}`,
      label: `Charge ${i}`,
      // Around a third are negative, modelling discounts.
      amountCents: rng() < 0.3 ? -int(4000) : int(9000),
      allocation: /** @type {import('./types.js').Allocation} */ (
        pick(['even', 'proportional', 'shares'])
      ),
      shares,
    };
  });

  const splitCharges = Array.from({ length: int(3) }, (_, i) => {
    const participantIds = ids.filter(() => rng() < 0.5);
    return {
      id: `s${i}`,
      label: `Split ${i}`,
      amountCents: rng() < 0.2 ? -int(3000) : int(9000),
      participantIds,
      // Frequently exceeds the participant count, exercising the Others bucket.
      headcount: int(6),
    };
  });

  return {
    id: 'fuzz',
    name: 'Fuzz bill',
    mode: /** @type {import('./types.js').BillMode} */ (
      pick(['restaurant', 'general'])
    ),
    people,
    items,
    globalCharges,
    splitCharges,
    tax: {
      ratePercent: pick([0, 5, 8.75, 10.25, 23.7]),
      amountCents: int(2000),
      pinned: /** @type {'rate' | 'amount'} */ (pick(['rate', 'amount'])),
      allocation: /** @type {'proportional' | 'even'} */ (
        pick(['proportional', 'even'])
      ),
    },
    tip: {
      kind: /** @type {'percent' | 'flat'} */ (pick(['percent', 'flat'])),
      percent: pick([0, 15, 18, 20, 25, 33.3]),
      flatCents: int(5000),
      basis: /** @type {'pretax' | 'posttax'} */ (pick(['pretax', 'posttax'])),
      allocation: /** @type {'proportional' | 'even'} */ (
        pick(['proportional', 'even'])
      ),
      roundToCents: pick([0, 0, 500, 1000]),
    },
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('the sum invariant holds for randomly generated bills', () => {
  it('holds across 2000 randomized bills', () => {
    let checked = 0;
    let sawUnassigned = false;
    let sawOthers = false;
    let sawNegativePerson = false;
    let sawUnbalanced = false;
    let sawRounding = false;

    for (let seed = 1; seed <= 2000; seed += 1) {
      const source = randomBill(mulberry32(seed));
      const result = computeBill(source);
      const peopleSum = sumCents(result.people.map((p) => p.totalCents));

      expect(
        peopleSum + result.othersCents + result.unallocatedCents,
        `invariant broken for seed ${seed}`,
      ).toBe(result.grandTotalCents);
      expect(result.reconciled, `reconciled false for seed ${seed}`).toBe(true);

      // Each person's total must equal the sum of their own breakdown lines,
      // or the UI would show a breakdown that doesn't add up to the headline.
      for (const entry of result.people) {
        expect(
          sumCents(entry.lines.map((l) => l.amountCents)),
          `person lines mismatch for seed ${seed}`,
        ).toBe(entry.totalCents);
        expect(
          entry.itemSubtotalCents +
            entry.taxCents +
            entry.tipCents +
            entry.chargesCents,
        ).toBe(entry.totalCents);
      }

      checked += 1;
      if (result.unassignedCents !== 0) sawUnassigned = true;
      if (result.othersCents !== 0) sawOthers = true;
      if (result.people.some((p) => p.totalCents < 0)) sawNegativePerson = true;
      if (result.unbalancedCents !== 0) sawUnbalanced = true;
      if (result.roundingAdjustmentCents !== 0) sawRounding = true;
    }

    expect(checked).toBe(2000);

    // Guard against the generator quietly becoming trivial: if it stopped
    // producing awkward bills these tests would pass while testing nothing.
    expect(sawUnassigned, 'generator produced no unassigned items').toBe(true);
    expect(sawOthers, 'generator produced no Others shares').toBe(true);
    expect(sawNegativePerson, 'generator produced no negative person totals').toBe(
      true,
    );
    expect(sawUnbalanced, 'generator produced no unbalanced exact items').toBe(true);
    expect(sawRounding, 'generator produced no round-up adjustments').toBe(true);
  });

  it('is deterministic — the same seed produces the same breakdown', () => {
    for (const seed of [7, 42, 1234]) {
      const a = computeBill(randomBill(mulberry32(seed)));
      const b = computeBill(randomBill(mulberry32(seed)));
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it('never loses a cent when only the tax allocation changes', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const source = randomBill(mulberry32(seed));
      for (const allocation of /** @type {const} */ (['proportional', 'even'])) {
        const result = computeBill({ ...source, tax: { ...source.tax, allocation } });
        const peopleSum = sumCents(result.people.map((p) => p.totalCents));
        expect(peopleSum + result.othersCents + result.unallocatedCents).toBe(
          result.grandTotalCents,
        );
      }
    }
  });
});

describe('allocateCents sum guarantee under randomized weights', () => {
  it('holds for 20000 random (total, weights) pairs', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 20_000; i += 1) {
      const count = 1 + Math.floor(rng() * 12);
      const weights = Array.from({ length: count }, () => Math.floor(rng() * 500));
      const total = Math.floor(rng() * 200_000) - 100_000; // spans negative
      const parts = allocateCents(total, weights);
      expect(parts).toHaveLength(count);
      expect(sumCents(parts)).toBe(total);
    }
  });

  it('never spreads more than one leftover cent per recipient', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 5000; i += 1) {
      const count = 2 + Math.floor(rng() * 9);
      const total = Math.floor(rng() * 10_000);
      const parts = allocateCents(total, new Array(count).fill(1));
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });
});
