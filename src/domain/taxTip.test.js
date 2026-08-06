import { describe, expect, it } from 'vitest';
import {
  computeTaxCents,
  computeTipCents,
  roundingAdjustmentCents,
  spreadAcrossPeople,
} from './taxTip.js';
import { sumCents } from './allocate.js';

/** @type {import('./types.js').Person[]} */
const people = [
  { id: 'a', name: 'A', color: 'indigo' },
  { id: 'b', name: 'B', color: 'teal' },
  { id: 'c', name: 'C', color: 'amber' },
];

const subtotals = { a: 1800, b: 1200, c: 0 };

describe('spreadAcrossPeople', () => {
  it('spreads proportionally, giving a person who ordered nothing nothing', () => {
    const result = spreadAcrossPeople(263, people, 'proportional', subtotals, 0);
    expect(result.amounts).toEqual({ a: 158, b: 105, c: 0 });
    expect(sumCents(Object.values(result.amounts))).toBe(263);
    expect(result.unallocatedCents).toBe(0);
  });

  it('spreads evenly when asked', () => {
    const result = spreadAcrossPeople(100, people, 'even', subtotals, 0);
    expect(result.amounts).toEqual({ a: 34, b: 33, c: 33 });
  });

  it('holds back the share attributable to unassigned items', () => {
    // Half the bill is unassigned, so half the tax stays off people.
    const result = spreadAcrossPeople(
      200,
      people,
      'proportional',
      { a: 1000, b: 0, c: 0 },
      1000,
    );
    expect(result.amounts.a).toBe(100);
    expect(result.unallocatedCents).toBe(100);
    expect(sumCents(Object.values(result.amounts)) + result.unallocatedCents).toBe(200);
  });

  it('ignores the unassigned weight for an even split', () => {
    const result = spreadAcrossPeople(300, people, 'even', subtotals, 5000);
    expect(result.unallocatedCents).toBe(0);
    expect(sumCents(Object.values(result.amounts))).toBe(300);
  });

  it('falls back to even when nothing has been ordered', () => {
    const result = spreadAcrossPeople(
      300,
      people,
      'proportional',
      { a: 0, b: 0, c: 0 },
      0,
    );
    expect(result.usedEvenFallback).toBe(true);
    expect(result.amounts).toEqual({ a: 100, b: 100, c: 100 });
  });

  it('reports everything unallocated when there is nobody on the bill', () => {
    const result = spreadAcrossPeople(300, [], 'proportional', {}, 0);
    expect(result.unallocatedCents).toBe(300);
    expect(result.amounts).toEqual({});
  });

  it('spreads a negative amount', () => {
    const result = spreadAcrossPeople(-300, people, 'proportional', subtotals, 0);
    expect(sumCents(Object.values(result.amounts))).toBe(-300);
  });

  it('treats a missing or negative subtotal as zero weight', () => {
    const result = spreadAcrossPeople(
      100,
      people,
      'proportional',
      { a: 100, b: -50 },
      0,
    );
    expect(result.amounts).toEqual({ a: 100, b: 0, c: 0 });
  });

  it('treats a negative unassigned weight as zero', () => {
    const result = spreadAcrossPeople(100, people, 'proportional', subtotals, -500);
    expect(result.unallocatedCents).toBe(0);
  });

  it('defaults the unassigned weight to zero', () => {
    const result = spreadAcrossPeople(100, people, 'proportional', subtotals);
    expect(sumCents(Object.values(result.amounts))).toBe(100);
  });
});

describe('computeTaxCents', () => {
  it('computes from the rate when pinned to rate', () => {
    expect(
      computeTaxCents(
        {
          ratePercent: 8.75,
          amountCents: 0,
          pinned: 'rate',
          allocation: 'proportional',
        },
        3000,
      ),
    ).toBe(263);
  });

  it('uses the typed amount verbatim when pinned to amount', () => {
    expect(
      computeTaxCents(
        {
          ratePercent: 8.75,
          amountCents: 999,
          pinned: 'amount',
          allocation: 'proportional',
        },
        3000,
      ),
    ).toBe(999);
  });

  it('returns zero for a zero rate', () => {
    expect(
      computeTaxCents(
        { ratePercent: 0, amountCents: 0, pinned: 'rate', allocation: 'proportional' },
        3000,
      ),
    ).toBe(0);
  });

  it('treats a missing rate or non-finite amount as zero', () => {
    expect(
      computeTaxCents(
        // @ts-expect-error deliberately omitting ratePercent
        { amountCents: 0, pinned: 'rate', allocation: 'proportional' },
        3000,
      ),
    ).toBe(0);
    expect(
      computeTaxCents(
        {
          ratePercent: 0,
          amountCents: NaN,
          pinned: 'amount',
          allocation: 'proportional',
        },
        3000,
      ),
    ).toBe(0);
  });
});

describe('computeTipCents', () => {
  /** @type {import('./types.js').TipConfig} */
  const base = {
    kind: 'percent',
    percent: 20,
    flatCents: 0,
    basis: 'pretax',
    allocation: 'proportional',
    roundToCents: 0,
  };

  it('applies the percentage to the pre-tax subtotal', () => {
    expect(computeTipCents(base, 3000, 263, 'restaurant')).toBe(600);
  });

  it('applies the percentage to the post-tax total when asked', () => {
    expect(
      computeTipCents({ ...base, basis: 'posttax' }, 3000, 300, 'restaurant'),
    ).toBe(660);
  });

  it('uses a flat amount and ignores the percentage', () => {
    expect(
      computeTipCents(
        { ...base, kind: 'flat', flatCents: 1234 },
        3000,
        263,
        'restaurant',
      ),
    ).toBe(1234);
  });

  it('returns zero in general mode, whatever is configured', () => {
    expect(computeTipCents(base, 3000, 263, 'general')).toBe(0);
    expect(
      computeTipCents({ ...base, kind: 'flat', flatCents: 5000 }, 3000, 263, 'general'),
    ).toBe(0);
  });

  it('treats a missing percentage or non-finite flat amount as zero', () => {
    const noPercent = { ...base };
    // @ts-expect-error deliberately omitting percent
    delete noPercent.percent;
    expect(computeTipCents(noPercent, 3000, 0, 'restaurant')).toBe(0);
    expect(
      computeTipCents({ ...base, kind: 'flat', flatCents: NaN }, 3000, 0, 'restaurant'),
    ).toBe(0);
  });
});

describe('roundingAdjustmentCents', () => {
  it('tops up to the next multiple', () => {
    expect(roundingAdjustmentCents(6340, 500)).toBe(160);
    expect(roundingAdjustmentCents(6340, 1000)).toBe(660);
  });

  it('adds nothing when already a multiple', () => {
    expect(roundingAdjustmentCents(6500, 500)).toBe(0);
  });

  it('is disabled by a zero or negative step', () => {
    expect(roundingAdjustmentCents(6340, 0)).toBe(0);
    expect(roundingAdjustmentCents(6340, -500)).toBe(0);
  });

  it('never reduces a tip on a zero or negative total', () => {
    expect(roundingAdjustmentCents(0, 500)).toBe(0);
    expect(roundingAdjustmentCents(-1200, 500)).toBe(0);
  });

  it('is disabled by a non-finite step', () => {
    expect(roundingAdjustmentCents(6340, NaN)).toBe(0);
  });

  it('is never negative', () => {
    for (let total = 0; total <= 3000; total += 7) {
      expect(roundingAdjustmentCents(total, 500)).toBeGreaterThanOrEqual(0);
    }
  });
});
