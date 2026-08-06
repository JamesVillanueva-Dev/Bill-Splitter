import { describe, expect, it } from 'vitest';
import { allocateCents, allocateEvenly, sumCents } from './allocate.js';

describe('allocateCents', () => {
  describe('the sum guarantee', () => {
    it('sums to the total for an even three-way split that does not divide', () => {
      const parts = allocateCents(1000, [1, 1, 1]);
      expect(parts).toEqual([334, 333, 333]);
      expect(sumCents(parts)).toBe(1000);
    });

    it('sums to the total for the $7.00 delivery fee three ways', () => {
      const parts = allocateCents(700, [1, 1, 1]);
      expect(parts).toEqual([234, 233, 233]);
      expect(sumCents(parts)).toBe(700);
    });

    it('holds for every total from 0 to 500 across 1..8 recipients', () => {
      for (let people = 1; people <= 8; people += 1) {
        const weights = new Array(people).fill(1);
        for (let total = 0; total <= 500; total += 1) {
          expect(sumCents(allocateCents(total, weights))).toBe(total);
        }
      }
    });

    it('holds for lopsided weights across many totals', () => {
      const weights = [1, 7, 13, 2, 99, 41];
      for (let total = 0; total <= 400; total += 1) {
        expect(sumCents(allocateCents(total, weights))).toBe(total);
      }
    });
  });

  describe('largest remainder behaviour', () => {
    it('gives the leftover cent to the largest fractional remainder', () => {
      // 100 * 2/3 = 66.67 (remainder .67), 100 * 1/3 = 33.33 (remainder .33)
      expect(allocateCents(100, [2, 1])).toEqual([67, 33]);
    });

    it('hands out at most one extra cent per recipient', () => {
      const parts = allocateCents(1000, [1, 1, 1, 1, 1, 1, 1]);
      const min = Math.min(...parts);
      const max = Math.max(...parts);
      expect(max - min).toBeLessThanOrEqual(1);
      expect(sumCents(parts)).toBe(1000);
    });

    it('respects proportional weights exactly when they divide cleanly', () => {
      expect(allocateCents(2400, [2, 1])).toEqual([1600, 800]);
      expect(allocateCents(4500, [2, 1, 1])).toEqual([2250, 1125, 1125]);
    });

    it('breaks ties by ascending index, deterministically', () => {
      const a = allocateCents(1000, [1, 1, 1]);
      const b = allocateCents(1000, [1, 1, 1]);
      expect(a).toEqual(b);
      // The tied remainders all equal 1/3; the earliest index wins.
      expect(a[0]).toBe(334);
    });

    it('produces identical output across repeated identical calls', () => {
      const weights = [17, 5, 5, 23, 1];
      const first = allocateCents(9999, weights);
      for (let i = 0; i < 20; i += 1) {
        expect(allocateCents(9999, weights)).toEqual(first);
      }
    });
  });

  describe('negative totals (discounts)', () => {
    it('negates exactly the positive allocation', () => {
      const positive = allocateCents(1000, [3, 2]);
      const negative = allocateCents(-1000, [3, 2]);
      expect(negative).toEqual(positive.map((p) => -p));
    });

    it('sums to the negative total', () => {
      expect(sumCents(allocateCents(-1000, [1, 1, 1]))).toBe(-1000);
      expect(sumCents(allocateCents(-1, [1, 1, 1]))).toBe(-1);
      expect(sumCents(allocateCents(-7, [5, 3, 1]))).toBe(-7);
    });

    it('never produces negative zero, which would render as "-$0.00"', () => {
      const parts = allocateCents(-1000, [3, 1, 0]);
      expect(Object.is(parts[2], -0)).toBe(false);
      expect(parts[2]).toBe(0);
      for (const part of allocateCents(-0, [1, 1])) {
        expect(Object.is(part, -0)).toBe(false);
      }
    });

    it('holds the sum guarantee for negative totals across a sweep', () => {
      const weights = [4, 9, 2];
      for (let total = 0; total >= -300; total -= 1) {
        expect(sumCents(allocateCents(total, weights))).toBe(total);
      }
    });
  });

  describe('edge cases', () => {
    it('returns an empty array for no recipients', () => {
      expect(allocateCents(1000, [])).toEqual([]);
    });

    it('gives everything to a single recipient', () => {
      expect(allocateCents(1234, [1])).toEqual([1234]);
      expect(allocateCents(1234, [999])).toEqual([1234]);
    });

    it('returns zeros for a zero total', () => {
      expect(allocateCents(0, [1, 2, 3])).toEqual([0, 0, 0]);
    });

    it('splits evenly when every weight is zero', () => {
      expect(allocateCents(100, [0, 0])).toEqual([50, 50]);
      expect(allocateCents(100, [0, 0, 0])).toEqual([34, 33, 33]);
      expect(sumCents(allocateCents(101, [0, 0, 0]))).toBe(101);
    });

    it('gives zero-weight recipients nothing when others have weight', () => {
      expect(allocateCents(1000, [1, 0, 1])).toEqual([500, 0, 500]);
      expect(allocateCents(999, [1, 0, 0])).toEqual([999, 0, 0]);
    });

    it('handles 50 recipients', () => {
      const parts = allocateCents(10_000, new Array(50).fill(1));
      expect(parts).toHaveLength(50);
      expect(sumCents(parts)).toBe(10_000);
      expect(new Set(parts)).toEqual(new Set([200]));
    });

    it('handles 50 recipients with an indivisible total', () => {
      const parts = allocateCents(10_049, new Array(50).fill(1));
      expect(sumCents(parts)).toBe(10_049);
      expect(parts.filter((p) => p === 201)).toHaveLength(49);
      expect(parts.filter((p) => p === 200)).toHaveLength(1);
    });

    it('stays exact for very large totals and weights', () => {
      // Large enough that `total * weight` exceeds 2^53 and float arithmetic
      // would silently lose precision.
      const total = 9_007_199_254_740_991;
      const parts = allocateCents(total, [999_999_999, 999_999_998]);
      expect(sumCents(parts)).toBe(total);
    });

    it('stays exact for a large total across many recipients', () => {
      const total = 1_000_000_000_000;
      const weights = Array.from({ length: 37 }, (_, i) => i + 1);
      expect(sumCents(allocateCents(total, weights))).toBe(total);
    });
  });

  describe('input validation', () => {
    it('throws for a non-integer total', () => {
      expect(() => allocateCents(10.5, [1])).toThrow(TypeError);
    });

    it('throws for an unsafe integer total', () => {
      expect(() => allocateCents(Number.MAX_VALUE, [1])).toThrow(TypeError);
    });

    it('throws for a NaN total', () => {
      expect(() => allocateCents(NaN, [1])).toThrow(TypeError);
    });

    it('throws when weights is not an array', () => {
      // @ts-expect-error deliberately wrong type
      expect(() => allocateCents(100, 'nope')).toThrow(TypeError);
    });

    it('throws for a negative weight', () => {
      expect(() => allocateCents(100, [1, -1])).toThrow(TypeError);
    });

    it('throws for a fractional weight', () => {
      expect(() => allocateCents(100, [1, 1.5])).toThrow(TypeError);
    });

    it('throws for a non-finite weight', () => {
      expect(() => allocateCents(100, [1, Infinity])).toThrow(TypeError);
    });
  });
});

describe('allocateEvenly', () => {
  it('matches an equal-weight allocateCents call', () => {
    expect(allocateEvenly(1000, 3)).toEqual(allocateCents(1000, [1, 1, 1]));
  });

  it('returns an empty array for zero recipients', () => {
    expect(allocateEvenly(1000, 0)).toEqual([]);
  });

  it('throws for a negative or fractional count', () => {
    expect(() => allocateEvenly(100, -1)).toThrow(TypeError);
    expect(() => allocateEvenly(100, 1.5)).toThrow(TypeError);
  });
});

describe('sumCents', () => {
  it('sums an array', () => {
    expect(sumCents([334, 333, 333])).toBe(1000);
  });

  it('returns zero for an empty array', () => {
    expect(sumCents([])).toBe(0);
  });

  it('handles negatives', () => {
    expect(sumCents([-600, -400])).toBe(-1000);
  });
});
