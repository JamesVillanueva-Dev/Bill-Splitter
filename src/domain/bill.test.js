import { describe, expect, it } from 'vitest';
import { computeBill, formatSummaryText } from './bill.js';
import { sumCents } from './allocate.js';
import { formatCents } from './money.js';
import { createBill } from './factories.js';

/**
 * Build a bill from a compact spec, so tests read as the scenario they describe.
 *
 * @param {Partial<import('./types.js').Bill>} overrides
 * @returns {import('./types.js').Bill}
 */
function bill(overrides = {}) {
  return { ...createBill(), id: 'bill-1', ...overrides };
}

/**
 * @param {string} id
 * @param {string} name
 * @returns {import('./types.js').Person}
 */
const person = (id, name) => ({
  id,
  name,
  color: /** @type {import('./types.js').PersonColor} */ ('indigo'),
});

/**
 * @param {Partial<import('./types.js').LineItem>} overrides
 * @returns {import('./types.js').LineItem}
 */
const item = (overrides) => ({
  id: 'i1',
  label: 'Item',
  unitPriceCents: 0,
  quantity: 1,
  assigneeIds: [],
  splitMode: /** @type {import('./types.js').SplitMode} */ ('even'),
  shares: {},
  exactCents: {},
  ...overrides,
});

/**
 * Assert the one invariant this whole layer exists to guarantee.
 *
 * @param {import('./types.js').BillBreakdown} breakdown
 */
function expectReconciled(breakdown) {
  const peopleSum = sumCents(breakdown.people.map((p) => p.totalCents));
  expect(peopleSum + breakdown.othersCents + breakdown.unallocatedCents).toBe(
    breakdown.grandTotalCents,
  );
  expect(breakdown.reconciled).toBe(true);
}

describe('computeBill — the worked example from the brief', () => {
  // Alice orders $18.00, Bob $12.00, Carol $0.00 (drank water).
  // Tax 8.75% on the $30.00 subtotal. Tip 20% on the pre-tax subtotal,
  // proportional. A $7.00 delivery fee split evenly three ways.
  const worked = bill({
    people: [person('alice', 'Alice'), person('bob', 'Bob'), person('carol', 'Carol')],
    items: [
      item({ id: 'i1', label: 'Ramen', unitPriceCents: 1800, assigneeIds: ['alice'] }),
      item({ id: 'i2', label: 'Gyoza', unitPriceCents: 1200, assigneeIds: ['bob'] }),
    ],
    globalCharges: [
      {
        id: 'c1',
        label: 'Delivery fee',
        amountCents: 700,
        allocation: /** @type {import('./types.js').Allocation} */ ('even'),
        shares: {},
      },
    ],
    tax: {
      ratePercent: 8.75,
      amountCents: 0,
      pinned: /** @type {'rate'} */ ('rate'),
      allocation: /** @type {'proportional'} */ ('proportional'),
    },
    tip: {
      kind: /** @type {'percent'} */ ('percent'),
      percent: 20,
      flatCents: 0,
      basis: /** @type {'pretax'} */ ('pretax'),
      allocation: /** @type {'proportional'} */ ('proportional'),
      roundToCents: 0,
    },
  });

  const result = computeBill(worked);
  const [alice, bob, carol] = result.people;

  it('computes the subtotal, tax, and tip', () => {
    expect(result.itemsSubtotalCents).toBe(3000);
    expect(result.taxCents).toBe(263); // 8.75% of $30.00 = $2.625 → $2.63
    expect(result.tipCents).toBe(600); // 20% of the PRE-TAX $30.00
    expect(result.globalChargesCents).toBe(700);
    expect(result.grandTotalCents).toBe(4563);
  });

  it('gives Carol no tax and no tip, but her even third of the delivery fee', () => {
    expect(carol.itemSubtotalCents).toBe(0);
    expect(carol.taxCents).toBe(0);
    expect(carol.tipCents).toBe(0);
    expect(carol.chargesCents).toBe(233);
    expect(carol.totalCents).toBe(233);
  });

  it('splits tax and tip proportionally between Alice and Bob', () => {
    expect(alice.taxCents).toBe(158); // largest remainder gives Alice the odd cent
    expect(bob.taxCents).toBe(105);
    expect(alice.taxCents + bob.taxCents).toBe(263);

    expect(alice.tipCents).toBe(360); // 20% of $18.00
    expect(bob.tipCents).toBe(240); // 20% of $12.00
  });

  it('produces the three per-person totals', () => {
    expect(alice.totalCents).toBe(2552);
    expect(bob.totalCents).toBe(1778);
    expect(carol.totalCents).toBe(233);
  });

  it('sums to the penny to the grand total', () => {
    expect(alice.totalCents + bob.totalCents + carol.totalCents).toBe(4563);
    expectReconciled(result);
  });

  it('reports no unallocated money and no issues', () => {
    expect(result.unallocatedCents).toBe(0);
    expect(result.othersCents).toBe(0);
    expect(result.issues).toEqual([]);
  });

  it('gives each person a breakdown line per component', () => {
    expect(alice.lines.map((l) => l.kind)).toEqual([
      'item',
      'tax',
      'globalCharge',
      'tip',
    ]);
    expect(sumCents(alice.lines.map((l) => l.amountCents))).toBe(alice.totalCents);
  });
});

describe('computeBill — split modes', () => {
  const three = [person('a', 'A'), person('b', 'B'), person('c', 'C')];

  it('splits shares 2:1', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({
            unitPriceCents: 2400,
            assigneeIds: ['a', 'b'],
            splitMode: 'shares',
            shares: { a: 2, b: 1 },
          }),
        ],
      }),
    );
    expect(result.people[0].itemSubtotalCents).toBe(1600);
    expect(result.people[1].itemSubtotalCents).toBe(800);
    expectReconciled(result);
  });

  it('honours exact amounts when they balance', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({
            unitPriceCents: 4000,
            assigneeIds: ['a', 'b'],
            splitMode: 'exact',
            exactCents: { a: 2500, b: 1500 },
          }),
        ],
      }),
    );
    expect(result.people[0].itemSubtotalCents).toBe(2500);
    expect(result.people[1].itemSubtotalCents).toBe(1500);
    expect(result.unbalancedCents).toBe(0);
    expect(result.issues).toEqual([]);
    expectReconciled(result);
  });

  it('reports an under-allocated exact item without inventing a number', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({
            label: 'Platter',
            unitPriceCents: 4000,
            assigneeIds: ['a', 'b'],
            splitMode: 'exact',
            exactCents: { a: 2000, b: 1250 },
          }),
        ],
      }),
    );
    expect(result.unbalancedCents).toBe(750);
    expect(result.unallocatedCents).toBe(750);
    expect(result.issues.map((i) => i.code)).toContain('exact-unbalanced');
    expect(result.issues[0].message).toContain('$7.50');
    expectReconciled(result);
  });

  it('reports an over-allocated exact item as a negative shortfall', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({
            label: 'Platter',
            unitPriceCents: 4000,
            assigneeIds: ['a', 'b'],
            splitMode: 'exact',
            exactCents: { a: 2500, b: 1800 },
          }),
        ],
      }),
    );
    expect(result.unbalancedCents).toBe(-300);
    expect(result.issues[0].message).toContain('over-allocated');
    expectReconciled(result);
  });

  it('falls back to an even split when all shares are zero', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({
            unitPriceCents: 1000,
            assigneeIds: ['a', 'b'],
            splitMode: 'shares',
            shares: { a: 0, b: 0 },
          }),
        ],
      }),
    );
    expect(result.people[0].itemSubtotalCents).toBe(500);
    expect(result.people[1].itemSubtotalCents).toBe(500);
    expect(result.issues.map((i) => i.code)).toContain('shares-all-zero');
    expectReconciled(result);
  });
});

describe('computeBill — unassigned items', () => {
  it('keeps unassigned money out of people and inside the grand total', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A'), person('b', 'B')],
        items: [
          item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
          item({ id: 'i2', label: 'Steak', unitPriceCents: 4000, assigneeIds: [] }),
        ],
      }),
    );

    expect(result.itemsSubtotalCents).toBe(5000);
    expect(result.assignedSubtotalCents).toBe(1000);
    expect(result.unassignedCents).toBe(4000);
    expect(result.unassignedItems).toEqual([
      { itemId: 'i2', label: 'Steak', amountCents: 4000 },
    ]);
    expect(result.people[0].totalCents).toBe(1000);
    expect(result.people[1].totalCents).toBe(0);
    expect(result.grandTotalCents).toBe(5000);
    expectReconciled(result);
  });

  it('does not make the group absorb tax on an unassigned item', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [
          item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
          item({ id: 'i2', unitPriceCents: 1000, assigneeIds: [] }),
        ],
        tax: {
          ratePercent: 10,
          amountCents: 0,
          pinned: 'rate',
          allocation: 'proportional',
        },
      }),
    );

    expect(result.taxCents).toBe(200);
    // Only half the tax belongs to the assigned half of the bill.
    expect(result.people[0].taxCents).toBe(100);
    expect(result.unallocatedCents).toBe(1100); // 1000 item + 100 tax
    expectReconciled(result);
  });

  it('warns about unassigned items with a count and an amount', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [
          item({ id: 'i1', unitPriceCents: 2400, assigneeIds: [] }),
          item({ id: 'i2', unitPriceCents: 800, assigneeIds: [] }),
        ],
      }),
    );
    const issue = result.issues.find((i) => i.code === 'unassigned-items');
    expect(issue?.message).toBe(
      "2 items unassigned — $32.00 isn't on anyone's total yet.",
    );
  });

  it('uses the singular for one unassigned item', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 2400, assigneeIds: [] })],
      }),
    );
    const issue = result.issues.find((i) => i.code === 'unassigned-items');
    expect(issue?.message).toContain('1 item unassigned');
  });

  it('counts a $0 unassigned item in the count but not the amount', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 0, assigneeIds: [] })],
      }),
    );
    expect(result.unassignedItems).toHaveLength(1);
    expect(result.unassignedCents).toBe(0);
  });
});

describe('computeBill — tax', () => {
  const base = {
    people: [person('a', 'A'), person('b', 'B')],
    items: [
      item({ id: 'i1', unitPriceCents: 2000, assigneeIds: ['a'] }),
      item({ id: 'i2', unitPriceCents: 1000, assigneeIds: ['b'] }),
    ],
  };

  it('uses a typed amount verbatim when pinned to amount', () => {
    const result = computeBill(
      bill({
        ...base,
        tax: {
          ratePercent: 8.75,
          amountCents: 999,
          pinned: 'amount',
          allocation: 'proportional',
        },
      }),
    );
    expect(result.taxCents).toBe(999);
    expectReconciled(result);
  });

  it('splits tax evenly when asked', () => {
    const result = computeBill(
      bill({
        ...base,
        tax: { ratePercent: 0, amountCents: 301, pinned: 'amount', allocation: 'even' },
      }),
    );
    expect(result.people[0].taxCents).toBe(151);
    expect(result.people[1].taxCents).toBe(150);
    expectReconciled(result);
  });

  it('charges no tax when the rate is zero', () => {
    const result = computeBill(bill(base));
    expect(result.taxCents).toBe(0);
    expect(result.people.every((p) => p.taxCents === 0)).toBe(true);
  });
});

describe('computeBill — tip', () => {
  const base = {
    people: [person('a', 'A'), person('b', 'B')],
    items: [
      item({ id: 'i1', unitPriceCents: 2000, assigneeIds: ['a'] }),
      item({ id: 'i2', unitPriceCents: 1000, assigneeIds: ['b'] }),
    ],
    tax: {
      ratePercent: 10,
      amountCents: 0,
      pinned: /** @type {'rate'} */ ('rate'),
      allocation: /** @type {'proportional'} */ ('proportional'),
    },
  };

  /** @param {Partial<import('./types.js').TipConfig>} tip */
  const withTip = (tip) =>
    bill({
      ...base,
      tip: {
        kind: 'percent',
        percent: 0,
        flatCents: 0,
        basis: 'pretax',
        allocation: 'proportional',
        roundToCents: 0,
        ...tip,
      },
    });

  it('tips on the pre-tax subtotal by default', () => {
    const result = computeBill(withTip({ percent: 20 }));
    expect(result.tipCents).toBe(600); // 20% of 3000, not of 3300
  });

  it('tips on the post-tax total when asked', () => {
    const result = computeBill(withTip({ percent: 20, basis: 'posttax' }));
    expect(result.tipCents).toBe(660); // 20% of 3300
  });

  it('accepts a flat tip', () => {
    const result = computeBill(withTip({ kind: 'flat', flatCents: 1234, percent: 20 }));
    expect(result.tipCents).toBe(1234); // the percentage stops applying
  });

  it('splits the tip evenly when asked', () => {
    const result = computeBill(withTip({ percent: 20, allocation: 'even' }));
    expect(result.people[0].tipCents).toBe(300);
    expect(result.people[1].tipCents).toBe(300);
  });

  it('rounds the grand total up to the nearest $5, tip absorbing the difference', () => {
    // items 3000 + tax 300 + tip 600 = 3900 → round to 4000
    const result = computeBill(withTip({ percent: 20, roundToCents: 500 }));
    expect(result.tipBeforeRoundingCents).toBe(600);
    expect(result.roundingAdjustmentCents).toBe(100);
    expect(result.tipCents).toBe(700);
    expect(result.grandTotalCents).toBe(4000);
    expectReconciled(result);
  });

  it('adds nothing when the total is already a multiple', () => {
    // items 3000 + tax 300 + tip 700 = 4000
    const result = computeBill(
      withTip({ kind: 'flat', flatCents: 700, roundToCents: 500 }),
    );
    expect(result.roundingAdjustmentCents).toBe(0);
    expect(result.grandTotalCents).toBe(4000);
  });

  it('never produces a negative rounding adjustment', () => {
    const result = computeBill(withTip({ percent: 20, roundToCents: 1000 }));
    expect(result.roundingAdjustmentCents).toBeGreaterThanOrEqual(0);
  });
});

describe('computeBill — general mode', () => {
  it('stops the tip contributing at all', () => {
    const restaurant = bill({
      mode: 'restaurant',
      people: [person('a', 'A')],
      items: [item({ unitPriceCents: 1000, assigneeIds: ['a'] })],
      tip: {
        kind: 'percent',
        percent: 20,
        flatCents: 0,
        basis: 'pretax',
        allocation: 'proportional',
        roundToCents: 0,
      },
    });
    expect(computeBill(restaurant).tipCents).toBe(200);

    const general = { ...restaurant, mode: /** @type {'general'} */ ('general') };
    const result = computeBill(general);
    expect(result.tipCents).toBe(0);
    expect(result.grandTotalCents).toBe(1000);
    expectReconciled(result);
  });

  it('keeps tax available in general mode', () => {
    const result = computeBill(
      bill({
        mode: 'general',
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 1000, assigneeIds: ['a'] })],
        tax: {
          ratePercent: 10,
          amountCents: 0,
          pinned: 'rate',
          allocation: 'proportional',
        },
      }),
    );
    expect(result.taxCents).toBe(100);
  });

  it('ignores round-up in general mode', () => {
    const result = computeBill(
      bill({
        mode: 'general',
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 1234, assigneeIds: ['a'] })],
        tip: {
          kind: 'percent',
          percent: 0,
          flatCents: 0,
          basis: 'pretax',
          allocation: 'proportional',
          roundToCents: 500,
        },
      }),
    );
    expect(result.roundingAdjustmentCents).toBe(0);
    expect(result.grandTotalCents).toBe(1234);
  });
});

describe('computeBill — charges', () => {
  const three = [person('a', 'A'), person('b', 'B'), person('c', 'C')];

  it('splits a $60 cake four ways with two untracked people', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        splitCharges: [
          {
            id: 's1',
            label: 'Birthday cake',
            amountCents: 6000,
            participantIds: ['a', 'b'],
            headcount: 4,
          },
        ],
      }),
    );
    expect(result.people[0].chargesCents).toBe(1500);
    expect(result.people[1].chargesCents).toBe(1500);
    expect(result.othersCents).toBe(3000);
    expect(result.othersHeadcount).toBe(2);
    expect(result.grandTotalCents).toBe(6000);
    expectReconciled(result);
  });

  it('raises a headcount below the participant count', () => {
    const result = computeBill(
      bill({
        people: three,
        splitCharges: [
          {
            id: 's1',
            label: 'Cake',
            amountCents: 900,
            participantIds: ['a', 'b', 'c'],
            headcount: 2,
          },
        ],
      }),
    );
    expect(result.people.map((p) => p.chargesCents)).toEqual([300, 300, 300]);
    expect(result.othersCents).toBe(0);
    expectReconciled(result);
  });

  it('spreads a proportional discount and keeps the sum exact', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [
          item({ id: 'i1', unitPriceCents: 3000, assigneeIds: ['a'] }),
          item({ id: 'i2', unitPriceCents: 1000, assigneeIds: ['b'] }),
        ],
        globalCharges: [
          {
            id: 'c1',
            label: 'Promo',
            amountCents: -1000,
            allocation: 'proportional',
            shares: {},
          },
        ],
      }),
    );
    expect(result.people[0].chargesCents).toBe(-750);
    expect(result.people[1].chargesCents).toBe(-250);
    expect(result.grandTotalCents).toBe(3000);
    expectReconciled(result);
  });

  it('reports a discount that drives someone below zero rather than clamping', () => {
    const result = computeBill(
      bill({
        people: three.slice(0, 2),
        items: [item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] })],
        globalCharges: [
          {
            id: 'c1',
            label: 'Promo',
            amountCents: -1000,
            allocation: 'even',
            shares: {},
          },
        ],
      }),
    );
    expect(result.people[1].totalCents).toBe(-500);
    const issue = result.issues.find((i) => i.code === 'negative-total');
    expect(issue?.severity).toBe('error');
    expect(issue?.message).toContain('B (-$5.00)');
    expectReconciled(result);
  });

  it('allocates a global cost by explicit shares', () => {
    const result = computeBill(
      bill({
        people: three,
        globalCharges: [
          {
            id: 'c1',
            label: 'Wine',
            amountCents: 4500,
            allocation: 'shares',
            shares: { a: 2, b: 1, c: 1 },
          },
        ],
      }),
    );
    expect(result.people.map((p) => p.chargesCents)).toEqual([2250, 1125, 1125]);
    expectReconciled(result);
  });

  it('reports a charge with nobody to charge it to', () => {
    const result = computeBill(
      bill({
        people: [],
        globalCharges: [
          {
            id: 'c1',
            label: 'Delivery',
            amountCents: 700,
            allocation: 'even',
            shares: {},
          },
        ],
      }),
    );
    expect(result.unallocatedCents).toBe(700);
    expect(result.issues.map((i) => i.code)).toContain('charge-unallocated');
    expectReconciled(result);
  });
});

describe('computeBill — adversarial input', () => {
  it('handles a completely empty bill', () => {
    const result = computeBill(bill());
    expect(result.grandTotalCents).toBe(0);
    expect(result.people).toEqual([]);
    expectReconciled(result);
  });

  it('handles a one-person bill', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 1333, assigneeIds: ['a'] })],
        tax: {
          ratePercent: 8.75,
          amountCents: 0,
          pinned: 'rate',
          allocation: 'proportional',
        },
      }),
    );
    expect(result.people[0].totalCents).toBe(result.grandTotalCents);
    expectReconciled(result);
  });

  it('handles 50 people on one item', () => {
    const people = Array.from({ length: 50 }, (_, i) => person(`p${i}`, `P${i}`));
    const result = computeBill(
      bill({
        people,
        items: [item({ unitPriceCents: 10_001, assigneeIds: people.map((p) => p.id) })],
      }),
    );
    expect(result.people).toHaveLength(50);
    expect(sumCents(result.people.map((p) => p.itemSubtotalCents))).toBe(10_001);
    expectReconciled(result);
  });

  it('handles a 100% discount', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A'), person('b', 'B')],
        items: [
          item({ id: 'i1', unitPriceCents: 1000, assigneeIds: ['a'] }),
          item({ id: 'i2', unitPriceCents: 1000, assigneeIds: ['b'] }),
        ],
        globalCharges: [
          {
            id: 'c1',
            label: 'Comped',
            amountCents: -2000,
            allocation: 'proportional',
            shares: {},
          },
        ],
      }),
    );
    expect(result.grandTotalCents).toBe(0);
    expect(result.people.every((p) => p.totalCents === 0)).toBe(true);
    expectReconciled(result);
  });

  it('handles zero-priced and zero-quantity items', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [
          item({ id: 'i1', unitPriceCents: 0, quantity: 5, assigneeIds: ['a'] }),
          item({ id: 'i2', unitPriceCents: 500, quantity: 0, assigneeIds: ['a'] }),
        ],
      }),
    );
    expect(result.itemsSubtotalCents).toBe(0);
    expectReconciled(result);
  });

  it('multiplies unit price by quantity', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 450, quantity: 3, assigneeIds: ['a'] })],
      }),
    );
    expect(result.itemsSubtotalCents).toBe(1350);
  });

  it('handles very large amounts', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A'), person('b', 'B'), person('c', 'C')],
        items: [
          item({
            unitPriceCents: 1_000_000_001,
            assigneeIds: ['a', 'b', 'c'],
          }),
        ],
      }),
    );
    expect(sumCents(result.people.map((p) => p.totalCents))).toBe(1_000_000_001);
    expectReconciled(result);
  });

  it('ignores assignees who are not on the bill', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ unitPriceCents: 1000, assigneeIds: ['a', 'ghost'] })],
      }),
    );
    expect(result.people[0].itemSubtotalCents).toBe(1000);
    expectReconciled(result);
  });

  it('handles unicode and duplicate names', () => {
    const result = computeBill(
      bill({
        people: [person('a', '寿司 🍣'), person('b', 'Chris'), person('c', 'Chris')],
        items: [item({ unitPriceCents: 1000, assigneeIds: ['a', 'b', 'c'] })],
      }),
    );
    expect(result.people.map((p) => p.itemSubtotalCents)).toEqual([334, 333, 333]);
    expectReconciled(result);
  });

  it('warns when there are items but no people', () => {
    const result = computeBill(bill({ items: [item({ unitPriceCents: 1000 })] }));
    expect(result.issues.map((i) => i.code)).toContain('no-people');
  });

  it('tolerates a bill missing its collections entirely', () => {
    const sparse = createBill();
    // @ts-expect-error deliberately removing required collections
    delete sparse.people;
    // @ts-expect-error deliberately removing required collections
    delete sparse.items;
    // @ts-expect-error deliberately removing required collections
    delete sparse.globalCharges;
    // @ts-expect-error deliberately removing required collections
    delete sparse.splitCharges;
    const result = computeBill(sparse);
    expect(result.grandTotalCents).toBe(0);
    expectReconciled(result);
  });

  it('labels an untitled item readably in a person breakdown', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        items: [item({ label: '', unitPriceCents: 1000, assigneeIds: ['a'] })],
      }),
    );
    expect(result.people[0].lines[0].label).toBe('Untitled item');
  });

  it('labels an untitled charge readably in a person breakdown', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A')],
        globalCharges: [
          { id: 'c1', label: '', amountCents: 500, allocation: 'even', shares: {} },
        ],
      }),
    );
    expect(result.people[0].lines[0].label).toBe('Untitled charge');
  });

  it('treats a missing roundToCents as rounding disabled', () => {
    const source = bill({
      people: [person('a', 'A')],
      items: [item({ unitPriceCents: 1234, assigneeIds: ['a'] })],
    });
    // @ts-expect-error deliberately removing a required field
    delete source.tip.roundToCents;
    const result = computeBill(source);
    expect(result.roundingAdjustmentCents).toBe(0);
    expect(result.grandTotalCents).toBe(1234);
  });

  it('labels a split charge as such even when nobody is in Others', () => {
    const result = computeBill(
      bill({
        people: [person('a', 'A'), person('b', 'B')],
        splitCharges: [
          {
            id: 's1',
            label: 'Cake',
            amountCents: 1000,
            participantIds: ['a', 'b'],
            headcount: 2,
          },
        ],
      }),
    );
    expect(result.othersHeadcount).toBe(0);
    expect(result.people[0].lines[0].kind).toBe('splitCharge');
  });

  it('is pure — it does not mutate the bill it is given', () => {
    const input = bill({
      people: [person('a', 'A')],
      items: [item({ unitPriceCents: 1000, assigneeIds: ['a'] })],
    });
    const snapshot = JSON.stringify(input);
    computeBill(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('is deterministic across repeated calls', () => {
    const input = bill({
      people: [person('a', 'A'), person('b', 'B'), person('c', 'C')],
      items: [item({ unitPriceCents: 1000, assigneeIds: ['a', 'b', 'c'] })],
      tax: {
        ratePercent: 8.75,
        amountCents: 0,
        pinned: 'rate',
        allocation: 'proportional',
      },
    });
    const first = JSON.stringify(computeBill(input));
    for (let i = 0; i < 10; i += 1) {
      expect(JSON.stringify(computeBill(input))).toBe(first);
    }
  });
});

describe('formatSummaryText', () => {
  const source = bill({
    name: 'Tuesday ramen',
    people: [person('a', 'Alice'), person('b', 'Bob')],
    items: [
      item({ id: 'i1', unitPriceCents: 1800, assigneeIds: ['a'] }),
      item({ id: 'i2', unitPriceCents: 1200, assigneeIds: ['b'] }),
    ],
  });

  it('renders aligned per-person totals and a grand total', () => {
    const text = formatSummaryText(source, computeBill(source), formatCents);
    expect(text).toContain('Tuesday ramen');
    expect(text).toContain('Alice');
    expect(text).toContain('$18.00');
    expect(text).toContain('Total');
    expect(text).toContain('$30.00');
  });

  it('falls back to a readable name for an untitled bill', () => {
    const text = formatSummaryText(
      { ...source, name: '' },
      computeBill(source),
      formatCents,
    );
    expect(text.startsWith('Untitled bill')).toBe(true);
  });

  it('shows zero for a person missing from the breakdown', () => {
    const mismatched = { ...source, people: [...source.people, person('z', 'Zoe')] };
    const text = formatSummaryText(mismatched, computeBill(source), formatCents);
    expect(text).toContain('Zoe');
    expect(text).toMatch(/Zoe\s+\$0\.00/);
  });

  it('names an unnamed person', () => {
    const anon = { ...source, people: [person('a', '')], items: [] };
    expect(formatSummaryText(anon, computeBill(anon), formatCents)).toContain(
      'Unnamed',
    );
  });

  it('includes Others and Unassigned rows only when non-zero', () => {
    const plain = formatSummaryText(source, computeBill(source), formatCents);
    expect(plain).not.toContain('Others');
    expect(plain).not.toContain('Unassigned');

    const messy = bill({
      ...source,
      items: [
        ...source.items,
        item({ id: 'i3', unitPriceCents: 500, assigneeIds: [] }),
      ],
      splitCharges: [
        {
          id: 's1',
          label: 'Cake',
          amountCents: 1000,
          participantIds: ['a'],
          headcount: 2,
        },
      ],
    });
    const text = formatSummaryText(messy, computeBill(messy), formatCents);
    expect(text).toContain('Others (1)');
    expect(text).toContain('Unassigned (1)');
  });

  it('lists tax, tip, and charges in the components line', () => {
    const full = bill({
      ...source,
      tax: {
        ratePercent: 10,
        amountCents: 0,
        pinned: 'rate',
        allocation: 'proportional',
      },
      tip: {
        kind: 'percent',
        percent: 20,
        flatCents: 0,
        basis: 'pretax',
        allocation: 'proportional',
        roundToCents: 0,
      },
      globalCharges: [
        {
          id: 'c1',
          label: 'Delivery',
          amountCents: 700,
          allocation: 'even',
          shares: {},
        },
      ],
    });
    const text = formatSummaryText(full, computeBill(full), formatCents);
    expect(text).toContain('Tax $3.00');
    expect(text).toContain('Tip $6.00');
    expect(text).toContain('Charges $7.00');
  });
});
