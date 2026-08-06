import { describe, expect, it } from 'vitest';
import {
  PERSON_COLORS,
  createBill,
  createGlobalCharge,
  createItem,
  createPerson,
  createSplitCharge,
  duplicateBill,
  nextPersonColor,
  normalizeBill,
} from './factories.js';
import { computeBill } from './bill.js';

describe('nextPersonColor', () => {
  it('starts at the first palette colour', () => {
    expect(nextPersonColor([])).toBe('indigo');
  });

  it('picks the first unused colour', () => {
    expect(nextPersonColor([createPerson('A', 'indigo', 'a')])).toBe('teal');
  });

  it('reuses colours round-robin once the palette is exhausted', () => {
    const people = PERSON_COLORS.map((color, i) =>
      createPerson(`P${i}`, color, `p${i}`),
    );
    expect(people).toHaveLength(8);
    expect(nextPersonColor(people)).toBe('indigo');
  });

  it('fills a gap left by a deleted person', () => {
    const people = [createPerson('A', 'indigo', 'a'), createPerson('C', 'amber', 'c')];
    expect(nextPersonColor(people)).toBe('teal');
  });
});

describe('constructors', () => {
  it('creates a person with the supplied id', () => {
    expect(createPerson('Alice', 'rose', 'p1')).toEqual({
      id: 'p1',
      name: 'Alice',
      color: 'rose',
    });
  });

  it('generates an id when none is supplied', () => {
    const person = createPerson('Alice', 'rose');
    expect(person.id).toMatch(/^[\w-]{10}$/);
  });

  it('creates an item with even-split defaults', () => {
    const item = createItem();
    expect(item.splitMode).toBe('even');
    expect(item.quantity).toBe(1);
    expect(item.assigneeIds).toEqual([]);
    expect(item.shares).toEqual({});
  });

  it('accepts item overrides', () => {
    expect(createItem({ label: 'Taco', unitPriceCents: 450 }).label).toBe('Taco');
  });

  it('creates charges with defaults', () => {
    expect(createGlobalCharge().allocation).toBe('even');
    expect(createSplitCharge().headcount).toBe(2);
    expect(createGlobalCharge({ amountCents: -500 }).amountCents).toBe(-500);
  });

  it('creates a bill with the fairness defaults from the ADRs', () => {
    const bill = createBill();
    expect(bill.mode).toBe('restaurant');
    expect(bill.tip.basis).toBe('pretax'); // ADR-005
    expect(bill.tip.allocation).toBe('proportional'); // ADR-006
    expect(bill.tax.allocation).toBe('proportional');
    expect(bill.people).toEqual([]);
  });

  it('accepts bill overrides', () => {
    expect(createBill({ name: 'Ramen' }).name).toBe('Ramen');
  });

  it('gives distinct ids to successive bills', () => {
    expect(createBill().id).not.toBe(createBill().id);
  });
});

describe('normalizeBill', () => {
  it('produces a valid bill from null, undefined, and non-objects', () => {
    for (const input of [null, undefined, 42, 'nope', []]) {
      const bill = normalizeBill(input);
      expect(bill.people).toEqual([]);
      expect(bill.items).toEqual([]);
      expect(bill.mode).toBe('restaurant');
      expect(() => computeBill(bill)).not.toThrow();
    }
  });

  it('round-trips a well-formed bill', () => {
    const original = createBill({
      name: 'Ramen',
      people: [createPerson('Alice', 'indigo', 'a')],
      items: [
        createItem({
          id: 'i1',
          label: 'Taco',
          unitPriceCents: 450,
          assigneeIds: ['a'],
        }),
      ],
    });
    const restored = normalizeBill(JSON.parse(JSON.stringify(original)));
    expect(computeBill(restored).grandTotalCents).toBe(
      computeBill(original).grandTotalCents,
    );
    expect(restored.name).toBe('Ramen');
  });

  it('drops assignee ids referring to people who are not on the bill', () => {
    const bill = normalizeBill({
      people: [{ id: 'a', name: 'A', color: 'indigo' }],
      items: [{ id: 'i1', assigneeIds: ['a', 'ghost'], shares: { a: 1, ghost: 5 } }],
    });
    expect(bill.items[0].assigneeIds).toEqual(['a']);
    expect(bill.items[0].shares).toEqual({ a: 1 });
  });

  it('drops split-charge participants who are not on the bill', () => {
    const bill = normalizeBill({
      people: [{ id: 'a', name: 'A', color: 'indigo' }],
      splitCharges: [{ id: 's1', participantIds: ['a', 'ghost'], headcount: 4 }],
    });
    expect(bill.splitCharges[0].participantIds).toEqual(['a']);
    expect(bill.splitCharges[0].headcount).toBe(4);
  });

  it('raises a headcount below the participant count', () => {
    const bill = normalizeBill({
      people: [
        { id: 'a', name: 'A', color: 'indigo' },
        { id: 'b', name: 'B', color: 'teal' },
      ],
      splitCharges: [{ id: 's1', participantIds: ['a', 'b'], headcount: 1 }],
    });
    expect(bill.splitCharges[0].headcount).toBe(2);
  });

  it('replaces invalid enum values with defaults', () => {
    const bill = normalizeBill({
      mode: 'chaos',
      people: [{ id: 'a', name: 'A', color: 'chartreuse' }],
      items: [{ id: 'i1', splitMode: 'telepathy' }],
      globalCharges: [{ id: 'g1', allocation: 'vibes' }],
      tax: { pinned: 'guess', allocation: 'vibes' },
      tip: { kind: 'vibes', basis: 'whenever', allocation: 'vibes' },
    });
    expect(bill.mode).toBe('restaurant');
    expect(bill.people[0].color).toBe('indigo');
    expect(bill.items[0].splitMode).toBe('even');
    expect(bill.globalCharges[0].allocation).toBe('even');
    expect(bill.tax.pinned).toBe('rate');
    expect(bill.tip.kind).toBe('percent');
    expect(bill.tip.basis).toBe('pretax');
  });

  it('coerces bad numbers to safe defaults', () => {
    const bill = normalizeBill({
      items: [
        { id: 'i1', unitPriceCents: 'lots', quantity: -3 },
        { id: 'i2', unitPriceCents: 12.7, quantity: 2.9 },
      ],
      tax: { ratePercent: -5, amountCents: NaN },
      tip: { percent: -20, roundToCents: -500 },
    });
    expect(bill.items[0].unitPriceCents).toBe(0);
    expect(bill.items[0].quantity).toBe(0);
    expect(bill.items[1].unitPriceCents).toBe(13);
    expect(bill.items[1].quantity).toBe(2);
    expect(bill.tax.ratePercent).toBe(0);
    expect(bill.tax.amountCents).toBe(0);
    expect(bill.tip.percent).toBe(0);
    expect(bill.tip.roundToCents).toBe(0);
  });

  it('discards non-object entries in arrays', () => {
    const bill = normalizeBill({
      people: [null, 'nope', { id: 'a', name: 'A', color: 'indigo' }],
      items: [null, 42],
      globalCharges: ['x'],
      splitCharges: [null],
    });
    expect(bill.people).toHaveLength(1);
    expect(bill.items).toEqual([]);
    expect(bill.globalCharges).toEqual([]);
    expect(bill.splitCharges).toEqual([]);
  });

  it('replaces non-array collections with empty arrays', () => {
    const bill = normalizeBill({ people: 'nope', items: {}, globalCharges: 7 });
    expect(bill.people).toEqual([]);
    expect(bill.items).toEqual([]);
    expect(bill.globalCharges).toEqual([]);
  });

  it('generates ids for entries that lack them', () => {
    const bill = normalizeBill({
      people: [{ name: 'A' }],
      items: [{}],
      globalCharges: [{}],
      splitCharges: [{}],
    });
    expect(bill.people[0].id).toBe('person-0');
    expect(bill.items[0].id).toBe('item-0');
    expect(bill.globalCharges[0].id).toBe('charge-0');
    expect(bill.splitCharges[0].id).toBe('split-0');
  });

  it('keeps an emoji when present and omits it otherwise', () => {
    const withEmoji = normalizeBill({ people: [{ id: 'a', name: 'A', emoji: '🐙' }] });
    expect(withEmoji.people[0].emoji).toBe('🐙');
    const without = normalizeBill({ people: [{ id: 'a', name: 'A', emoji: 7 }] });
    expect(without.people[0]).not.toHaveProperty('emoji');
  });

  it('discards non-numeric values inside share maps', () => {
    const bill = normalizeBill({
      people: [{ id: 'a', name: 'A', color: 'indigo' }],
      items: [{ id: 'i1', shares: { a: 'two' }, exactCents: { a: NaN } }],
    });
    expect(bill.items[0].shares).toEqual({});
    expect(bill.items[0].exactCents).toEqual({});
  });

  it('replaces a non-object share map with an empty one', () => {
    const bill = normalizeBill({
      people: [{ id: 'a', name: 'A', color: 'indigo' }],
      items: [{ id: 'i1', shares: 'nope', exactCents: [1, 2] }],
    });
    expect(bill.items[0].shares).toEqual({});
    expect(bill.items[0].exactCents).toEqual({});
  });

  it('assigns palette colours round-robin to people missing one', () => {
    const bill = normalizeBill({
      people: Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
    });
    expect(bill.people[0].color).toBe('indigo');
    expect(bill.people[8].color).toBe('indigo');
  });

  it('preserves timestamps when valid and defaults them when not', () => {
    expect(normalizeBill({ createdAt: 123, updatedAt: 456 }).createdAt).toBe(123);
    expect(normalizeBill({ createdAt: 'yesterday' }).createdAt).toBeGreaterThan(0);
  });

  it('never throws on deeply hostile input', () => {
    const hostile = {
      people: [{ id: {}, name: [], color: null }],
      items: [{ assigneeIds: [1, 'a', null], shares: null }],
      tax: 'nope',
      tip: [],
    };
    expect(() => computeBill(normalizeBill(hostile))).not.toThrow();
  });
});

describe('duplicateBill', () => {
  const original = createBill({
    name: 'Ramen',
    people: [createPerson('Alice', 'indigo', 'a'), createPerson('Bob', 'teal', 'b')],
    items: [
      createItem({
        id: 'i1',
        label: 'Pitcher',
        unitPriceCents: 2400,
        assigneeIds: ['a', 'b'],
        splitMode: 'shares',
        shares: { a: 2, b: 1 },
      }),
    ],
    globalCharges: [
      createGlobalCharge({
        id: 'g1',
        amountCents: 700,
        allocation: 'shares',
        shares: { a: 1, b: 1 },
      }),
    ],
    splitCharges: [
      createSplitCharge({
        id: 's1',
        amountCents: 6000,
        participantIds: ['a'],
        headcount: 4,
      }),
    ],
  });

  const copy = duplicateBill(original);

  it('names the copy', () => {
    expect(copy.name).toBe('Ramen (copy)');
    expect(duplicateBill(original, 'Custom').name).toBe('Custom');
    expect(duplicateBill({ ...original, name: '' }).name).toBe('Untitled bill (copy)');
  });

  it('gives every object a fresh id', () => {
    expect(copy.id).not.toBe(original.id);
    expect(copy.people[0].id).not.toBe(original.people[0].id);
    expect(copy.items[0].id).not.toBe(original.items[0].id);
    expect(copy.globalCharges[0].id).not.toBe(original.globalCharges[0].id);
    expect(copy.splitCharges[0].id).not.toBe(original.splitCharges[0].id);
  });

  it('remaps assignments, share maps, and participants to the copy own people', () => {
    const [alice, bob] = copy.people;
    expect(copy.items[0].assigneeIds).toEqual([alice.id, bob.id]);
    expect(copy.items[0].shares).toEqual({ [alice.id]: 2, [bob.id]: 1 });
    expect(copy.globalCharges[0].shares).toEqual({ [alice.id]: 1, [bob.id]: 1 });
    expect(copy.splitCharges[0].participantIds).toEqual([alice.id]);
  });

  it('computes to identical totals', () => {
    expect(computeBill(copy).grandTotalCents).toBe(
      computeBill(original).grandTotalCents,
    );
    expect(computeBill(copy).people.map((p) => p.totalCents)).toEqual(
      computeBill(original).people.map((p) => p.totalCents),
    );
  });

  it('does not mutate the original when the copy is edited', () => {
    const snapshot = JSON.stringify(original);
    const edited = duplicateBill(original);
    edited.items[0].label = 'Changed';
    edited.people[0].name = 'Changed';
    expect(JSON.stringify(original)).toBe(snapshot);
  });

  it('copies tax and tip by value, not by reference', () => {
    const edited = duplicateBill(original);
    edited.tax.ratePercent = 99;
    edited.tip.percent = 99;
    expect(original.tax.ratePercent).not.toBe(99);
    expect(original.tip.percent).not.toBe(99);
  });

  it('handles an empty bill', () => {
    expect(() => duplicateBill(createBill())).not.toThrow();
  });
});
