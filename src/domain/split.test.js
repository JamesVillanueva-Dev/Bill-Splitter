import { describe, expect, it } from 'vitest';
import { computeItemTotals, lineTotalCents, splitItem } from './split.js';

/** @type {import('./types.js').Person[]} */
const people = [
  { id: 'a', name: 'A', color: 'indigo' },
  { id: 'b', name: 'B', color: 'teal' },
  { id: 'c', name: 'C', color: 'amber' },
];

/**
 * @param {Partial<import('./types.js').LineItem>} overrides
 * @returns {import('./types.js').LineItem}
 */
const item = (overrides = {}) => ({
  id: 'i1',
  label: 'Item',
  unitPriceCents: 0,
  quantity: 1,
  assigneeIds: [],
  splitMode: 'even',
  shares: {},
  exactCents: {},
  ...overrides,
});

describe('lineTotalCents', () => {
  it('multiplies unit price by quantity', () => {
    expect(lineTotalCents(item({ unitPriceCents: 450, quantity: 3 }))).toBe(1350);
  });

  it('returns zero for quantity zero', () => {
    expect(lineTotalCents(item({ unitPriceCents: 450, quantity: 0 }))).toBe(0);
  });

  it('treats negative or fractional quantity as floor/zero', () => {
    expect(lineTotalCents(item({ unitPriceCents: 450, quantity: -2 }))).toBe(0);
    expect(lineTotalCents(item({ unitPriceCents: 450, quantity: 2.9 }))).toBe(900);
  });

  it('treats non-finite fields as zero rather than producing NaN', () => {
    expect(lineTotalCents(item({ unitPriceCents: NaN, quantity: 3 }))).toBe(0);
    expect(lineTotalCents(item({ unitPriceCents: 450, quantity: NaN }))).toBe(0);
  });

  it('supports a negative unit price', () => {
    expect(lineTotalCents(item({ unitPriceCents: -500, quantity: 2 }))).toBe(-1000);
  });
});

describe('splitItem', () => {
  it('marks an item with no assignees as unassigned', () => {
    const split = splitItem(item({ unitPriceCents: 1000 }), people);
    expect(split.unassigned).toBe(true);
    expect(split.amounts).toEqual({});
    expect(split.allocatedCents).toBe(0);
    expect(split.unbalancedCents).toBe(0);
  });

  it('splits evenly and records how each share was derived', () => {
    const split = splitItem(
      item({ unitPriceCents: 1000, assigneeIds: ['a', 'b', 'c'] }),
      people,
    );
    expect(split.amounts).toEqual({ a: 334, b: 333, c: 333 });
    expect(split.details.a).toBe('1 of 3 evenly');
    expect(split.allocatedCents).toBe(1000);
  });

  it('splits by shares and describes the weights', () => {
    const split = splitItem(
      item({
        unitPriceCents: 2400,
        assigneeIds: ['a', 'b'],
        splitMode: 'shares',
        shares: { a: 2, b: 1 },
      }),
      people,
    );
    expect(split.amounts).toEqual({ a: 1600, b: 800 });
    expect(split.details.a).toBe('2 of 3 shares');
  });

  it('treats a missing, zero, or negative share as zero', () => {
    const split = splitItem(
      item({
        unitPriceCents: 1000,
        assigneeIds: ['a', 'b', 'c'],
        splitMode: 'shares',
        shares: { a: 1, b: -5 },
      }),
      people,
    );
    expect(split.amounts).toEqual({ a: 1000, b: 0, c: 0 });
  });

  it('falls back to even when every share is zero', () => {
    const split = splitItem(
      item({
        unitPriceCents: 900,
        assigneeIds: ['a', 'b', 'c'],
        splitMode: 'shares',
        shares: { a: 0, b: 0, c: 0 },
      }),
      people,
    );
    expect(split.usedEvenFallback).toBe(true);
    expect(split.splitMode).toBe('even');
    expect(split.amounts).toEqual({ a: 300, b: 300, c: 300 });
  });

  it('uses exact amounts verbatim', () => {
    const split = splitItem(
      item({
        unitPriceCents: 4000,
        assigneeIds: ['a', 'b'],
        splitMode: 'exact',
        exactCents: { a: 2500, b: 1500 },
      }),
      people,
    );
    expect(split.amounts).toEqual({ a: 2500, b: 1500 });
    expect(split.unbalancedCents).toBe(0);
    expect(split.details.a).toBe('exact amount');
  });

  it('reports the shortfall on an under-allocated exact item', () => {
    const split = splitItem(
      item({
        unitPriceCents: 4000,
        assigneeIds: ['a', 'b'],
        splitMode: 'exact',
        exactCents: { a: 2000 },
      }),
      people,
    );
    expect(split.amounts).toEqual({ a: 2000, b: 0 });
    expect(split.unbalancedCents).toBe(2000);
  });

  it('reports a negative shortfall when over-allocated', () => {
    const split = splitItem(
      item({
        unitPriceCents: 1000,
        assigneeIds: ['a'],
        splitMode: 'exact',
        exactCents: { a: 1500 },
      }),
      people,
    );
    expect(split.unbalancedCents).toBe(-500);
  });

  it('ignores a non-finite exact amount', () => {
    const split = splitItem(
      item({
        unitPriceCents: 1000,
        assigneeIds: ['a'],
        splitMode: 'exact',
        exactCents: { a: NaN },
      }),
      people,
    );
    expect(split.amounts.a).toBe(0);
  });

  it('drops assignees who are not on the bill', () => {
    const split = splitItem(
      item({ unitPriceCents: 1000, assigneeIds: ['a', 'ghost'] }),
      people,
    );
    expect(split.assigneeIds).toEqual(['a']);
    expect(split.amounts).toEqual({ a: 1000 });
  });

  it('orders assignees canonically, not by tap order', () => {
    const split = splitItem(
      item({ unitPriceCents: 1000, assigneeIds: ['c', 'a'] }),
      people,
    );
    expect(split.assigneeIds).toEqual(['a', 'c']);
    // The leading cent goes to 'a' regardless of the order they were tapped.
    expect(split.amounts.a).toBe(500);
  });

  it('tolerates a missing assigneeIds array', () => {
    const raw = item({ unitPriceCents: 1000 });
    // @ts-expect-error deliberately removing a required field
    delete raw.assigneeIds;
    expect(splitItem(raw, people).unassigned).toBe(true);
  });

  it('tolerates missing shares and exactCents maps', () => {
    const raw = item({ unitPriceCents: 900, assigneeIds: ['a'], splitMode: 'shares' });
    // @ts-expect-error deliberately removing an optional-in-practice field
    delete raw.shares;
    expect(splitItem(raw, people).amounts.a).toBe(900);

    const exact = item({ unitPriceCents: 900, assigneeIds: ['a'], splitMode: 'exact' });
    // @ts-expect-error deliberately removing an optional-in-practice field
    delete exact.exactCents;
    expect(splitItem(exact, people).amounts.a).toBe(0);
  });
});

describe('computeItemTotals', () => {
  it('totals per person across several items', () => {
    const totals = computeItemTotals(
      [
        item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
        item({ id: 'i2', unitPriceCents: 600, assigneeIds: ['a', 'b'] }),
      ],
      people,
    );
    expect(totals.perPerson).toEqual({ a: 1300, b: 300, c: 0 });
    expect(totals.itemsSubtotalCents).toBe(1600);
    expect(totals.assignedSubtotalCents).toBe(1600);
  });

  it('separates unassigned items from assigned ones', () => {
    const totals = computeItemTotals(
      [
        item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
        item({ id: 'i2', label: 'Steak', unitPriceCents: 4000, assigneeIds: [] }),
      ],
      people,
    );
    expect(totals.itemsSubtotalCents).toBe(5000);
    expect(totals.assignedSubtotalCents).toBe(1000);
    expect(totals.unassignedCents).toBe(4000);
    expect(totals.unassignedItems).toEqual([
      { itemId: 'i2', label: 'Steak', amountCents: 4000 },
    ]);
  });

  it('accumulates unbalanced exact amounts across items', () => {
    const totals = computeItemTotals(
      [
        item({
          id: 'i1',
          unitPriceCents: 1000,
          assigneeIds: ['a'],
          splitMode: 'exact',
          exactCents: { a: 600 },
        }),
        item({
          id: 'i2',
          unitPriceCents: 1000,
          assigneeIds: ['b'],
          splitMode: 'exact',
          exactCents: { b: 1200 },
        }),
      ],
      people,
    );
    expect(totals.unbalancedCents).toBe(400 - 200);
  });

  it('starts everyone at zero even with no items', () => {
    const totals = computeItemTotals([], people);
    expect(totals.perPerson).toEqual({ a: 0, b: 0, c: 0 });
    expect(totals.itemsSubtotalCents).toBe(0);
    expect(totals.unassignedItems).toEqual([]);
  });

  it('handles a bill with no people', () => {
    const totals = computeItemTotals([item({ unitPriceCents: 1000 })], []);
    expect(totals.perPerson).toEqual({});
    expect(totals.unassignedCents).toBe(1000);
  });

  it('keeps assignedSubtotal consistent with the identity it must satisfy', () => {
    const totals = computeItemTotals(
      [
        item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
        item({ id: 'i2', unitPriceCents: 4000, assigneeIds: [] }),
        item({
          id: 'i3',
          unitPriceCents: 2000,
          assigneeIds: ['b'],
          splitMode: 'exact',
          exactCents: { b: 1500 },
        }),
      ],
      people,
    );
    expect(totals.assignedSubtotalCents).toBe(
      totals.itemsSubtotalCents - totals.unassignedCents - totals.unbalancedCents,
    );
  });
});
