import { describe, expect, it } from 'vitest';
import {
  allocateGlobalCharge,
  allocateSplitCharge,
  computeChargeTotals,
} from './charges.js';
import { sumCents } from './allocate.js';

/** @type {import('./types.js').Person[]} */
const people = [
  { id: 'a', name: 'A', color: 'indigo' },
  { id: 'b', name: 'B', color: 'teal' },
  { id: 'c', name: 'C', color: 'amber' },
];

const subtotals = { a: 3000, b: 1000, c: 0 };

/**
 * @param {Partial<import('./types.js').GlobalCharge>} overrides
 * @returns {import('./types.js').GlobalCharge}
 */
const global_ = (overrides = {}) => ({
  id: 'g1',
  label: 'Charge',
  amountCents: 0,
  allocation: 'even',
  shares: {},
  ...overrides,
});

/**
 * @param {Partial<import('./types.js').SplitCharge>} overrides
 * @returns {import('./types.js').SplitCharge}
 */
const split_ = (overrides = {}) => ({
  id: 's1',
  label: 'Split',
  amountCents: 0,
  participantIds: [],
  headcount: 0,
  ...overrides,
});

describe('allocateGlobalCharge', () => {
  it('splits evenly, giving the leftover cent deterministically', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 700 }),
      people,
      subtotals,
    );
    expect(result.amounts).toEqual({ a: 234, b: 233, c: 233 });
    expect(result.details.a).toBe('1 of 3 evenly');
    expect(sumCents(Object.values(result.amounts))).toBe(700);
  });

  it('splits proportionally to item subtotals', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 1000, allocation: 'proportional' }),
      people,
      subtotals,
    );
    expect(result.amounts).toEqual({ a: 750, b: 250, c: 0 });
    expect(result.details.a).toBe('proportional');
  });

  it('splits by explicit shares', () => {
    const result = allocateGlobalCharge(
      global_({
        amountCents: 4500,
        allocation: 'shares',
        shares: { a: 2, b: 1, c: 1 },
      }),
      people,
      subtotals,
    );
    expect(result.amounts).toEqual({ a: 2250, b: 1125, c: 1125 });
    expect(result.details.a).toBe('2 of 4 shares');
  });

  it('falls back to even when proportional weights are all zero', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 900, allocation: 'proportional' }),
      people,
      { a: 0, b: 0, c: 0 },
    );
    expect(result.usedEvenFallback).toBe(true);
    expect(result.amounts).toEqual({ a: 300, b: 300, c: 300 });
    expect(result.details.a).toBe('1 of 3 evenly');
  });

  it('falls back to even when every share is zero', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 900, allocation: 'shares', shares: { a: 0, b: 0, c: 0 } }),
      people,
      subtotals,
    );
    expect(result.usedEvenFallback).toBe(true);
    expect(result.amounts).toEqual({ a: 300, b: 300, c: 300 });
  });

  it('does not flag an even allocation as a fallback', () => {
    const result = allocateGlobalCharge(global_({ amountCents: 0 }), people, subtotals);
    expect(result.usedEvenFallback).toBe(false);
  });

  it('handles negative amounts as discounts', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: -1000, allocation: 'proportional' }),
      people,
      subtotals,
    );
    expect(result.amounts).toEqual({ a: -750, b: -250, c: 0 });
    expect(sumCents(Object.values(result.amounts))).toBe(-1000);
  });

  it('reports the whole amount as unallocated when there is nobody to charge', () => {
    const result = allocateGlobalCharge(global_({ amountCents: 700 }), [], {});
    expect(result.unallocatedCents).toBe(700);
    expect(result.amounts).toEqual({});
  });

  it('ignores negative and non-finite share weights', () => {
    const result = allocateGlobalCharge(
      global_({
        amountCents: 1000,
        allocation: 'shares',
        shares: { a: 1, b: -3, c: NaN },
      }),
      people,
      subtotals,
    );
    expect(result.amounts).toEqual({ a: 1000, b: 0, c: 0 });
  });

  it('ignores a negative item subtotal when weighting proportionally', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 1000, allocation: 'proportional' }),
      people,
      { a: 1000, b: -500, c: 0 },
    );
    expect(result.amounts).toEqual({ a: 1000, b: 0, c: 0 });
  });

  it('treats a person missing from the subtotals map as zero weight', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: 1000, allocation: 'proportional' }),
      people,
      { a: 1000 },
    );
    expect(result.amounts).toEqual({ a: 1000, b: 0, c: 0 });
  });

  it('labels itself as a global charge', () => {
    expect(allocateGlobalCharge(global_(), people, subtotals).kind).toBe(
      'globalCharge',
    );
  });

  it('treats a non-finite amount as zero', () => {
    const result = allocateGlobalCharge(
      global_({ amountCents: NaN }),
      people,
      subtotals,
    );
    expect(result.amountCents).toBe(0);
  });
});

describe('allocateSplitCharge', () => {
  it('splits $60 four ways with two people on the bill', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 6000, participantIds: ['a', 'b'], headcount: 4 }),
      people,
    );
    expect(result.amounts).toEqual({ a: 1500, b: 1500 });
    expect(result.othersCents).toBe(3000);
    expect(result.othersHeadcount).toBe(2);
    expect(result.details.a).toBe('1 of 4 ways');
  });

  it('gives everything to participants when headcount matches', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: ['a', 'b'], headcount: 2 }),
      people,
    );
    expect(result.amounts).toEqual({ a: 500, b: 500 });
    expect(result.othersCents).toBe(0);
    expect(result.othersHeadcount).toBe(0);
  });

  it('raises a headcount that is below the participant count', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 900, participantIds: ['a', 'b', 'c'], headcount: 1 }),
      people,
    );
    expect(result.amounts).toEqual({ a: 300, b: 300, c: 300 });
    expect(result.othersHeadcount).toBe(0);
  });

  it('settles the leftover cent on a named person, not on Others', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: ['a'], headcount: 3 }),
      people,
    );
    expect(result.amounts.a).toBe(334);
    expect(result.othersCents).toBe(666);
  });

  it('puts everything in Others when nobody on the bill participates', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: [], headcount: 4 }),
      people,
    );
    expect(result.amounts).toEqual({});
    expect(result.othersCents).toBe(1000);
    expect(result.othersHeadcount).toBe(4);
  });

  it('reports the amount as unallocated when the headcount is zero', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: [], headcount: 0 }),
      people,
    );
    expect(result.unallocatedCents).toBe(1000);
  });

  it('ignores participants who are not on the bill', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: ['a', 'ghost'], headcount: 2 }),
      people,
    );
    expect(result.amounts).toEqual({ a: 500 });
    expect(result.othersCents).toBe(500);
  });

  it('labels itself as a split charge even when nobody is in Others', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: 1000, participantIds: ['a', 'b'], headcount: 2 }),
      people,
    );
    expect(result.othersHeadcount).toBe(0);
    expect(result.kind).toBe('splitCharge');
  });

  it('handles negative amounts', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: -1000, participantIds: ['a', 'b'], headcount: 4 }),
      people,
    );
    expect(sumCents(Object.values(result.amounts)) + result.othersCents).toBe(-1000);
  });

  it('treats a non-finite headcount or amount as zero', () => {
    const result = allocateSplitCharge(
      split_({ amountCents: NaN, participantIds: [], headcount: NaN }),
      people,
    );
    expect(result.amountCents).toBe(0);
    expect(result.unallocatedCents).toBe(0);
  });

  it('tolerates a missing participantIds array', () => {
    const raw = split_({ amountCents: 1000, headcount: 2 });
    // @ts-expect-error deliberately removing a required field
    delete raw.participantIds;
    expect(allocateSplitCharge(raw, people).othersCents).toBe(1000);
  });
});

describe('computeChargeTotals', () => {
  it('combines global and split charges per person', () => {
    const result = computeChargeTotals(
      [global_({ id: 'g1', amountCents: 300 })],
      [split_({ id: 's1', amountCents: 1000, participantIds: ['a'], headcount: 2 })],
      people,
      subtotals,
    );
    expect(result.perPerson.a).toBe(100 + 500);
    expect(result.perPerson.b).toBe(100);
    expect(result.globalChargesCents).toBe(300);
    expect(result.splitChargesCents).toBe(1000);
    expect(result.othersCents).toBe(500);
  });

  it('reports the Others headcount as a lower bound, not a sum', () => {
    const result = computeChargeTotals(
      [],
      [
        split_({ id: 's1', amountCents: 1000, participantIds: ['a'], headcount: 3 }),
        split_({ id: 's2', amountCents: 1000, participantIds: ['a'], headcount: 3 }),
      ],
      people,
      subtotals,
    );
    // Two charges each shared with "2 others" are most likely the same 2 people.
    expect(result.othersHeadcount).toBe(2);
  });

  it('accumulates unallocated amounts', () => {
    const result = computeChargeTotals(
      [global_({ id: 'g1', amountCents: 700 })],
      [split_({ id: 's1', amountCents: 300, participantIds: [], headcount: 0 })],
      [],
      {},
    );
    expect(result.unallocatedCents).toBe(1000);
  });

  it('returns zeroed totals for a bill with no charges', () => {
    const result = computeChargeTotals([], [], people, subtotals);
    expect(result.perPerson).toEqual({ a: 0, b: 0, c: 0 });
    expect(result.allocations).toEqual([]);
    expect(result.othersCents).toBe(0);
  });
});
