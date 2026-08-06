import { describe, expect, it } from 'vitest';
import {
  hasBlockingIssues,
  validateCharges,
  validateItemSplits,
  validatePeopleTotals,
} from './validate.js';
import { computeItemTotals } from './split.js';
import { createBill } from './factories.js';

/** @type {import('./types.js').Person[]} */
const people = [
  { id: 'a', name: 'Alice', color: 'indigo' },
  { id: 'b', name: 'Bob', color: 'teal' },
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

describe('validateItemSplits', () => {
  it('reports nothing for a clean bill', () => {
    const totals = computeItemTotals(
      [item({ unitPriceCents: 1000, assigneeIds: ['a'] })],
      people,
    );
    expect(validateItemSplits(totals)).toEqual([]);
  });

  it('reports an under-allocated exact item as an error', () => {
    const totals = computeItemTotals(
      [
        item({
          label: 'Platter',
          unitPriceCents: 4000,
          assigneeIds: ['a'],
          splitMode: 'exact',
          exactCents: { a: 3250 },
        }),
      ],
      people,
    );
    const [issue] = validateItemSplits(totals);
    expect(issue.code).toBe('exact-unbalanced');
    expect(issue.severity).toBe('error');
    expect(issue.itemId).toBe('i1');
    expect(issue.message).toBe('"Platter" has $7.50 unallocated.');
  });

  it('reports an over-allocated exact item', () => {
    const totals = computeItemTotals(
      [
        item({
          label: 'Platter',
          unitPriceCents: 1000,
          assigneeIds: ['a'],
          splitMode: 'exact',
          exactCents: { a: 1300 },
        }),
      ],
      people,
    );
    expect(validateItemSplits(totals)[0].message).toBe(
      '"Platter" is over-allocated by $3.00.',
    );
  });

  it('names an untitled over-allocated item readably', () => {
    const totals = computeItemTotals(
      [
        item({
          label: '',
          unitPriceCents: 1000,
          assigneeIds: ['a'],
          splitMode: 'exact',
          exactCents: { a: 1500 },
        }),
      ],
      people,
    );
    expect(validateItemSplits(totals)[0].message).toBe(
      '"Untitled item" is over-allocated by $5.00.',
    );
  });

  it('names an untitled item readably', () => {
    const totals = computeItemTotals(
      [
        item({
          label: '',
          unitPriceCents: 1000,
          assigneeIds: ['a'],
          splitMode: 'exact',
          exactCents: { a: 0 },
        }),
      ],
      people,
    );
    expect(validateItemSplits(totals)[0].message).toContain('"Untitled item"');
  });

  it('warns when shares were all zero', () => {
    const totals = computeItemTotals(
      [
        item({
          label: 'Pitcher',
          unitPriceCents: 900,
          assigneeIds: ['a', 'b'],
          splitMode: 'shares',
          shares: { a: 0, b: 0 },
        }),
      ],
      people,
    );
    const issue = validateItemSplits(totals).find((i) => i.code === 'shares-all-zero');
    expect(issue?.severity).toBe('warning');
    expect(issue?.message).toContain('split evenly');
  });

  it('warns about unassigned items with the plural form', () => {
    const totals = computeItemTotals(
      [
        item({ id: 'i1', unitPriceCents: 2400 }),
        item({ id: 'i2', unitPriceCents: 800 }),
      ],
      people,
    );
    const issue = validateItemSplits(totals).find((i) => i.code === 'unassigned-items');
    expect(issue?.message).toBe(
      "2 items unassigned — $32.00 isn't on anyone's total yet.",
    );
  });

  it('uses the singular form for one unassigned item', () => {
    const totals = computeItemTotals([item({ unitPriceCents: 2400 })], people);
    expect(validateItemSplits(totals)[0].message).toContain('1 item unassigned');
  });

  it('names an untitled item in the shares warning', () => {
    const totals = computeItemTotals(
      [
        item({
          label: '',
          unitPriceCents: 900,
          assigneeIds: ['a'],
          splitMode: 'shares',
          shares: { a: 0 },
        }),
      ],
      people,
    );
    expect(validateItemSplits(totals)[0].message).toContain('"Untitled item"');
  });
});

describe('validatePeopleTotals', () => {
  const bill = { ...createBill(), people, items: [item({ unitPriceCents: 1000 })] };

  it('reports nothing when everyone is positive', () => {
    expect(validatePeopleTotals(bill, { a: 100, b: 200 }, 1000)).toEqual([]);
  });

  it('warns when there are items but no people', () => {
    const issues = validatePeopleTotals({ ...bill, people: [] }, {}, 1000);
    expect(issues.map((i) => i.code)).toContain('no-people');
  });

  it('does not warn about no people on an empty bill', () => {
    const issues = validatePeopleTotals({ ...bill, people: [], items: [] }, {}, 0);
    expect(issues).toEqual([]);
  });

  it('reports negative totals as an error naming the people and amounts', () => {
    const [issue] = validatePeopleTotals(bill, { a: -420, b: 100 }, 1000);
    expect(issue.code).toBe('negative-total');
    expect(issue.severity).toBe('error');
    expect(issue.personIds).toEqual(['a']);
    expect(issue.message).toContain('Alice (-$4.20)');
    expect(issue.message).toContain('Reduce the discount');
  });

  it('names an unnamed person in the negative-total message', () => {
    const anon = {
      ...bill,
      people: [{ id: 'a', name: '', color: /** @type {const} */ ('indigo') }],
    };
    expect(validatePeopleTotals(anon, { a: -100 }, 1000)[0].message).toContain(
      'Unnamed',
    );
  });

  it('treats a missing person total as zero rather than negative', () => {
    expect(validatePeopleTotals(bill, {}, 1000)).toEqual([]);
  });

  it('warns about tax on a bill with no items', () => {
    const taxed = {
      ...bill,
      items: [],
      tax: {
        ratePercent: 0,
        amountCents: 500,
        pinned: /** @type {const} */ ('amount'),
        allocation: /** @type {const} */ ('proportional'),
      },
    };
    expect(
      validatePeopleTotals(taxed, { a: 250, b: 250 }, 0).map((i) => i.code),
    ).toContain('tax-without-items');
  });

  it('does not warn about tax when the tax is pinned to a rate', () => {
    const taxed = {
      ...bill,
      items: [],
      tax: {
        ratePercent: 10,
        amountCents: 500,
        pinned: /** @type {const} */ ('rate'),
        allocation: /** @type {const} */ ('proportional'),
      },
    };
    expect(
      validatePeopleTotals(taxed, { a: 0, b: 0 }, 0).map((i) => i.code),
    ).not.toContain('tax-without-items');
  });
});

describe('validateCharges', () => {
  /**
   * @param {Partial<import('./charges.js').ChargeAllocation>} overrides
   * @returns {import('./charges.js').ChargeAllocation}
   */
  const allocation = (overrides = {}) => ({
    chargeId: 'g1',
    kind: /** @type {const} */ ('globalCharge'),
    label: 'Delivery',
    amountCents: 700,
    amounts: {},
    details: {},
    othersCents: 0,
    othersHeadcount: 0,
    unallocatedCents: 0,
    usedEvenFallback: false,
    ...overrides,
  });

  it('reports nothing for a clean allocation', () => {
    expect(validateCharges([allocation()])).toEqual([]);
  });

  it('reports a charge with nobody to charge it to', () => {
    const [issue] = validateCharges([allocation({ unallocatedCents: 700 })]);
    expect(issue.code).toBe('charge-unallocated');
    expect(issue.severity).toBe('error');
    expect(issue.chargeId).toBe('g1');
    expect(issue.message).toBe('"Delivery" ($7.00) has nobody to charge it to.');
  });

  it('warns about an even fallback', () => {
    const [issue] = validateCharges([allocation({ usedEvenFallback: true })]);
    expect(issue.code).toBe('charge-weights-all-zero');
    expect(issue.severity).toBe('warning');
  });

  it('names untitled charges readably', () => {
    const issues = validateCharges([
      allocation({ label: '', unallocatedCents: 100, usedEvenFallback: true }),
    ]);
    expect(issues).toHaveLength(2);
    expect(issues.every((i) => i.message.includes('"Untitled charge"'))).toBe(true);
  });
});

describe('hasBlockingIssues', () => {
  it('is false for no issues and for warnings alone', () => {
    expect(hasBlockingIssues([])).toBe(false);
    expect(
      hasBlockingIssues([
        { code: 'unassigned-items', severity: 'warning', message: '' },
      ]),
    ).toBe(false);
  });

  it('is true when any issue is an error', () => {
    expect(
      hasBlockingIssues([
        { code: 'unassigned-items', severity: 'warning', message: '' },
        { code: 'exact-unbalanced', severity: 'error', message: '' },
      ]),
    ).toBe(true);
  });
});
