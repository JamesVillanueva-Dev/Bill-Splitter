import { beforeEach, describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, STORAGE_KEY, migrate, useBillStore } from './useBillStore.js';
import {
  clearBreakdownMemo,
  findPerson,
  selectActiveBill,
  selectBreakdownFor,
  sortBillsByRecency,
} from './selectors.js';
import { computeBill } from '../domain/bill.js';

/** @returns {import('../domain/types.js').Bill} */
const active = () => selectActiveBill(useBillStore.getState());

/** Convenience accessor for store actions. */
const actions = () => /** @type {any} */ (useBillStore.getState());

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
});

describe('bill lifecycle', () => {
  it('starts with one empty bill ready to type into', () => {
    expect(useBillStore.getState().bills).toHaveLength(1);
    expect(active().people).toEqual([]);
    expect(active().mode).toBe('restaurant');
  });

  it('renames the active bill', () => {
    actions().setBillName('Tuesday ramen');
    expect(active().name).toBe('Tuesday ramen');
  });

  it('switches mode', () => {
    actions().setMode('general');
    expect(active().mode).toBe('general');
  });

  it('creates and selects a new bill', () => {
    const firstId = active().id;
    actions().newBill();
    expect(useBillStore.getState().bills).toHaveLength(2);
    expect(active().id).not.toBe(firstId);
  });

  it('duplicates a bill with fresh ids that compute the same total', () => {
    actions().addPerson('Alice');
    actions().addItem({ label: 'Ramen', unitPriceCents: 1800 });
    const source = active();
    actions().toggleAssignee(source.items[0].id, source.people[0].id);

    const before = computeBill(active());
    actions().duplicateBillById(active().id);
    const copy = active();

    expect(copy.id).not.toBe(source.id);
    expect(copy.people[0].id).not.toBe(source.people[0].id);
    expect(computeBill(copy).grandTotalCents).toBe(before.grandTotalCents);
    expect(computeBill(copy).people[0].totalCents).toBe(before.people[0].totalCents);
  });

  it('ignores a duplicate of a bill that does not exist', () => {
    actions().duplicateBillById('nope');
    expect(useBillStore.getState().bills).toHaveLength(1);
  });

  it('deletes a bill and moves the selection', () => {
    const firstId = active().id;
    actions().newBill();
    const secondId = active().id;
    actions().deleteBill(secondId);
    expect(useBillStore.getState().bills).toHaveLength(1);
    expect(active().id).toBe(firstId);
  });

  it('leaves a fresh empty bill when the last one is deleted', () => {
    actions().deleteBill(active().id);
    expect(useBillStore.getState().bills).toHaveLength(1);
    expect(active().people).toEqual([]);
  });

  it('keeps the selection when deleting a different bill', () => {
    const firstId = active().id;
    actions().newBill();
    const secondId = active().id;
    actions().deleteBill(firstId);
    expect(active().id).toBe(secondId);
  });
});

describe('people', () => {
  it('adds a person with the next palette colour', () => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
    expect(active().people.map((p) => p.name)).toEqual(['Alice', 'Bob']);
    expect(active().people.map((p) => p.color)).toEqual(['indigo', 'teal']);
  });

  it('trims names and ignores empty submissions', () => {
    actions().addPerson('  Alice  ');
    actions().addPerson('');
    actions().addPerson('   ');
    expect(active().people).toHaveLength(1);
    expect(active().people[0].name).toBe('Alice');
  });

  it('allows duplicate names with distinct ids and colours', () => {
    actions().addPerson('Chris');
    actions().addPerson('Chris');
    const [a, b] = active().people;
    expect(a.id).not.toBe(b.id);
    expect(a.color).not.toBe(b.color);
  });

  it('renames a person', () => {
    actions().addPerson('Alice');
    actions().renamePerson(active().people[0].id, 'Alicia');
    expect(active().people[0].name).toBe('Alicia');
  });

  it('detaches a deleted person from every reference', () => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
    const [alice, bob] = active().people;

    actions().addItem({ label: 'Pitcher', unitPriceCents: 2400 });
    const itemId = active().items[0].id;
    actions().toggleAssignee(itemId, alice.id);
    actions().toggleAssignee(itemId, bob.id);
    actions().setItemSplitMode(itemId, 'shares');
    actions().setItemShare(itemId, alice.id, 2);
    actions().setItemShare(itemId, bob.id, 1);
    actions().setItemExact(itemId, alice.id, 1000);

    actions().addGlobalCharge({
      label: 'Wine',
      amountCents: 4500,
      allocation: 'shares',
    });
    const chargeId = active().globalCharges[0].id;
    actions().setGlobalChargeShare(chargeId, alice.id, 3);

    actions().addSplitCharge({ label: 'Cake', amountCents: 6000 });
    const splitId = active().splitCharges[0].id;
    actions().toggleSplitParticipant(splitId, alice.id);

    actions().removePerson(alice.id);

    const bill = active();
    expect(bill.people.map((p) => p.id)).toEqual([bob.id]);
    expect(bill.items[0].assigneeIds).toEqual([bob.id]);
    expect(bill.items[0].shares).not.toHaveProperty(alice.id);
    expect(bill.items[0].exactCents).not.toHaveProperty(alice.id);
    expect(bill.globalCharges[0].shares).not.toHaveProperty(alice.id);
    expect(bill.splitCharges[0].participantIds).toEqual([]);
  });

  it('leaves an item unassigned when its only assignee is deleted', () => {
    actions().addPerson('Alice');
    const aliceId = active().people[0].id;
    actions().addItem({ label: 'Steak', unitPriceCents: 4000 });
    actions().toggleAssignee(active().items[0].id, aliceId);
    actions().removePerson(aliceId);

    const breakdown = computeBill(active());
    expect(breakdown.unassignedItems).toHaveLength(1);
    expect(breakdown.unassignedCents).toBe(4000);
  });

  it('restores the person and all their assignments on undo', () => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
    const [alice] = active().people;
    actions().addItem({ label: 'Pitcher', unitPriceCents: 2400 });
    const itemId = active().items[0].id;
    actions().toggleAssignee(itemId, alice.id);
    actions().setItemSplitMode(itemId, 'shares');
    actions().setItemShare(itemId, alice.id, 2);

    const before = JSON.stringify({ ...active(), updatedAt: 0 });

    actions().removePerson(alice.id);
    expect(active().people).toHaveLength(1);

    actions().undoLastDelete();
    expect(JSON.stringify({ ...active(), updatedAt: 0 })).toBe(before);
    expect(useBillStore.getState().pendingUndo).toBeNull();
  });

  it('offers an undo message naming the person', () => {
    actions().addPerson('Alice');
    actions().removePerson(active().people[0].id);
    expect(useBillStore.getState().pendingUndo?.message).toBe('Removed Alice');
  });

  it('ignores removal of a person who does not exist', () => {
    actions().addPerson('Alice');
    actions().removePerson('ghost');
    expect(active().people).toHaveLength(1);
    expect(useBillStore.getState().pendingUndo).toBeNull();
  });

  it('dismisses an undo without acting on it', () => {
    actions().addPerson('Alice');
    actions().removePerson(active().people[0].id);
    actions().dismissUndo();
    expect(useBillStore.getState().pendingUndo).toBeNull();
    expect(active().people).toHaveLength(0);
  });

  it('does nothing when undo is called with nothing pending', () => {
    actions().addPerson('Alice');
    actions().undoLastDelete();
    expect(active().people).toHaveLength(1);
  });
});

describe('items', () => {
  beforeEach(() => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
  });

  it('adds and updates an item', () => {
    actions().addItem({ label: 'Taco', unitPriceCents: 450, quantity: 3 });
    const item = active().items[0];
    expect(item.label).toBe('Taco');
    actions().updateItem(item.id, { quantity: 5 });
    expect(active().items[0].quantity).toBe(5);
  });

  it('toggles an assignee on and off', () => {
    actions().addItem({ unitPriceCents: 1000 });
    const [item] = active().items;
    const [alice] = active().people;

    actions().toggleAssignee(item.id, alice.id);
    expect(active().items[0].assigneeIds).toEqual([alice.id]);

    actions().toggleAssignee(item.id, alice.id);
    expect(active().items[0].assigneeIds).toEqual([]);
  });

  it('assigns everyone, then clears on a second press', () => {
    actions().addItem({ unitPriceCents: 1000 });
    const itemId = active().items[0].id;

    actions().toggleAssignAll(itemId);
    expect(active().items[0].assigneeIds).toHaveLength(2);

    actions().toggleAssignAll(itemId);
    expect(active().items[0].assigneeIds).toEqual([]);
  });

  it('assign-all is a no-op when there is nobody on the bill', () => {
    useBillStore.getState().resetAll();
    actions().addItem({ unitPriceCents: 1000 });
    actions().toggleAssignAll(active().items[0].id);
    expect(active().items[0].assigneeIds).toEqual([]);
  });

  it('clamps shares to non-negative integers', () => {
    actions().addItem({ unitPriceCents: 1000 });
    const itemId = active().items[0].id;
    const [alice] = active().people;

    actions().setItemShare(itemId, alice.id, -5);
    expect(active().items[0].shares[alice.id]).toBe(0);

    actions().setItemShare(itemId, alice.id, 2.9);
    expect(active().items[0].shares[alice.id]).toBe(2);
  });

  it('rounds exact amounts to whole cents', () => {
    actions().addItem({ unitPriceCents: 1000 });
    const itemId = active().items[0].id;
    const [alice] = active().people;
    actions().setItemExact(itemId, alice.id, 333.6);
    expect(active().items[0].exactCents[alice.id]).toBe(334);
  });

  it('removes an item with an undo offer', () => {
    actions().addItem({ label: 'Steak', unitPriceCents: 4000 });
    const itemId = active().items[0].id;
    actions().removeItem(itemId);
    expect(active().items).toEqual([]);
    expect(useBillStore.getState().pendingUndo?.message).toBe('Removed Steak');

    actions().undoLastDelete();
    expect(active().items).toHaveLength(1);
  });

  it('ignores removal of an item that does not exist', () => {
    actions().removeItem('ghost');
    expect(useBillStore.getState().pendingUndo).toBeNull();
  });
});

describe('charges', () => {
  beforeEach(() => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
  });

  it('adds, updates, and removes a global charge', () => {
    actions().addGlobalCharge({ label: 'Delivery', amountCents: 700 });
    const chargeId = active().globalCharges[0].id;
    actions().updateGlobalCharge(chargeId, { allocation: 'proportional' });
    expect(active().globalCharges[0].allocation).toBe('proportional');
    actions().removeGlobalCharge(chargeId);
    expect(active().globalCharges).toEqual([]);
  });

  it('supports a negative global charge as a discount', () => {
    actions().addGlobalCharge({ label: 'Promo', amountCents: -1000 });
    expect(active().globalCharges[0].amountCents).toBe(-1000);
  });

  it('clamps global charge shares', () => {
    actions().addGlobalCharge({
      label: 'Wine',
      amountCents: 4500,
      allocation: 'shares',
    });
    const chargeId = active().globalCharges[0].id;
    const [alice] = active().people;
    actions().setGlobalChargeShare(chargeId, alice.id, -3);
    expect(active().globalCharges[0].shares[alice.id]).toBe(0);
  });

  it('leaves other charges untouched when updating one', () => {
    actions().addGlobalCharge({ label: 'A', amountCents: 100 });
    actions().addGlobalCharge({ label: 'B', amountCents: 200 });
    const [first] = active().globalCharges;
    actions().updateGlobalCharge(first.id, { amountCents: 999 });
    actions().setGlobalChargeShare(first.id, 'x', 1);
    expect(active().globalCharges[1].amountCents).toBe(200);
    expect(active().globalCharges[1].shares).toEqual({});
  });

  it('adds, updates, and removes a split charge', () => {
    actions().addSplitCharge({ label: 'Cake', amountCents: 6000, headcount: 4 });
    const chargeId = active().splitCharges[0].id;
    actions().updateSplitCharge(chargeId, { headcount: 6 });
    expect(active().splitCharges[0].headcount).toBe(6);
    actions().removeSplitCharge(chargeId);
    expect(active().splitCharges).toEqual([]);
  });

  it('keeps headcount at or above the participant count', () => {
    actions().addSplitCharge({ label: 'Cake', amountCents: 6000, headcount: 1 });
    const chargeId = active().splitCharges[0].id;
    const [alice, bob] = active().people;

    actions().toggleSplitParticipant(chargeId, alice.id);
    actions().toggleSplitParticipant(chargeId, bob.id);
    expect(active().splitCharges[0].participantIds).toHaveLength(2);
    expect(active().splitCharges[0].headcount).toBe(2);
  });

  it('toggles a participant off without lowering the headcount', () => {
    actions().addSplitCharge({ label: 'Cake', amountCents: 6000, headcount: 4 });
    const chargeId = active().splitCharges[0].id;
    const [alice] = active().people;
    actions().toggleSplitParticipant(chargeId, alice.id);
    actions().toggleSplitParticipant(chargeId, alice.id);
    expect(active().splitCharges[0].participantIds).toEqual([]);
    expect(active().splitCharges[0].headcount).toBe(4);
  });

  it('leaves other split charges untouched', () => {
    actions().addSplitCharge({ label: 'A', amountCents: 100 });
    actions().addSplitCharge({ label: 'B', amountCents: 200 });
    const [first] = active().splitCharges;
    actions().toggleSplitParticipant(first.id, active().people[0].id);
    expect(active().splitCharges[1].participantIds).toEqual([]);
  });
});

describe('tax and tip', () => {
  it('pins the rate when a rate is typed and the amount when an amount is typed', () => {
    actions().setTaxRate(8.75);
    expect(active().tax).toMatchObject({ ratePercent: 8.75, pinned: 'rate' });

    actions().setTaxAmount(263);
    expect(active().tax).toMatchObject({ amountCents: 263, pinned: 'amount' });
  });

  it('clamps a negative tax rate to zero', () => {
    actions().setTaxRate(-5);
    expect(active().tax.ratePercent).toBe(0);
  });

  it('switches the tip between percent and flat', () => {
    actions().setTipPercent(20);
    expect(active().tip).toMatchObject({ kind: 'percent', percent: 20 });

    actions().setTipFlat(1560);
    expect(active().tip).toMatchObject({ kind: 'flat', flatCents: 1560 });
  });

  it('clamps negative tip values', () => {
    actions().setTipPercent(-20);
    expect(active().tip.percent).toBe(0);
    actions().setTipRounding(-500);
    expect(active().tip.roundToCents).toBe(0);
  });

  it('sets basis, allocations, and rounding', () => {
    actions().setTipBasis('posttax');
    actions().setTipAllocation('even');
    actions().setTaxAllocation('even');
    actions().setTipRounding(500);
    expect(active().tip.basis).toBe('posttax');
    expect(active().tip.allocation).toBe('even');
    expect(active().tax.allocation).toBe('even');
    expect(active().tip.roundToCents).toBe(500);
  });

  it('keeps tip settings when switching to general mode and back', () => {
    actions().setTipPercent(20);
    actions().setMode('general');
    expect(active().tip.percent).toBe(20);
    actions().setMode('restaurant');
    expect(active().tip.percent).toBe(20);
  });
});

describe('import', () => {
  it('applies a valid imported bill, keeping the current bill id', () => {
    const originalId = active().id;
    const applied = actions().importBill({
      name: 'Imported',
      people: [{ id: 'a', name: 'Alice', color: 'indigo' }],
      items: [{ id: 'i1', label: 'Ramen', unitPriceCents: 1800, assigneeIds: ['a'] }],
    });
    expect(applied).toBe(true);
    expect(active().id).toBe(originalId);
    expect(active().name).toBe('Imported');
    expect(computeBill(active()).grandTotalCents).toBe(1800);
  });

  it('rejects an unrecognisable payload without touching the current bill', () => {
    actions().addPerson('Alice');
    const before = JSON.stringify(active());
    for (const payload of [null, 'nonsense', {}, { foo: 1 }, 42]) {
      expect(actions().importBill(payload)).toBe(false);
    }
    expect(JSON.stringify(active())).toBe(before);
  });

  it('round-trips an exported bill to identical totals', () => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
    actions().addItem({ label: 'Ramen', unitPriceCents: 1800 });
    const bill = active();
    actions().toggleAssignee(bill.items[0].id, bill.people[0].id);
    actions().setTaxRate(8.75);
    actions().setTipPercent(20);

    const exported = JSON.parse(JSON.stringify(active()));
    const before = computeBill(active());

    actions().newBill();
    actions().importBill(exported);

    expect(computeBill(active()).grandTotalCents).toBe(before.grandTotalCents);
  });
});

describe('migrate', () => {
  it('returns a fresh state for a missing or non-object payload', () => {
    for (const payload of [null, undefined, 'nope', 42]) {
      const state = migrate(payload, SCHEMA_VERSION);
      expect(state.bills).toHaveLength(1);
      expect(state.activeBillId).toBe(state.bills[0].id);
    }
  });

  it('returns a fresh state when there are no bills', () => {
    expect(migrate({ bills: [] }, SCHEMA_VERSION).bills).toHaveLength(1);
  });

  it('normalises a v0 payload that predates versioning', () => {
    const legacy = {
      bills: [
        {
          id: 'old',
          name: 'Legacy',
          people: [{ id: 'a', name: 'Alice' }],
          items: [
            { id: 'i1', label: 'Ramen', unitPriceCents: 1800, assigneeIds: ['a'] },
          ],
          // No globalCharges, splitCharges, tax, or tip — all added since.
        },
      ],
    };
    const state = migrate(legacy, 0);
    expect(state.bills).toHaveLength(1);
    expect(state.bills[0].globalCharges).toEqual([]);
    expect(state.bills[0].splitCharges).toEqual([]);
    expect(state.bills[0].tax.allocation).toBe('proportional');
    expect(state.bills[0].tip.basis).toBe('pretax');
    expect(computeBill(state.bills[0]).grandTotalCents).toBe(1800);
  });

  it('repairs a corrupt bill rather than dropping it', () => {
    const state = migrate(
      { bills: [{ id: 'x', people: 'nope', items: null, mode: 'chaos' }] },
      SCHEMA_VERSION,
    );
    expect(state.bills[0].mode).toBe('restaurant');
    expect(() => computeBill(state.bills[0])).not.toThrow();
  });

  it('falls back to the first bill when activeBillId is stale', () => {
    const state = migrate(
      { bills: [{ id: 'a' }, { id: 'b' }], activeBillId: 'ghost' },
      SCHEMA_VERSION,
    );
    expect(state.activeBillId).toBe('a');
  });

  it('preserves a valid activeBillId', () => {
    const state = migrate(
      { bills: [{ id: 'a' }, { id: 'b' }], activeBillId: 'b' },
      SCHEMA_VERSION,
    );
    expect(state.activeBillId).toBe('b');
  });

  it('never persists a pending undo', () => {
    const state = migrate(
      { bills: [{ id: 'a' }], pendingUndo: { id: 'u', message: 'x', snapshot: {} } },
      SCHEMA_VERSION,
    );
    expect(state.pendingUndo).toBeNull();
  });
});

describe('persistence', () => {
  it('writes the bills and the active id to localStorage, but not the undo', () => {
    actions().addPerson('Alice');
    actions().removePerson(active().people[0].id);

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(/** @type {string} */ (raw));
    expect(parsed.version).toBe(SCHEMA_VERSION);
    expect(parsed.state).toHaveProperty('bills');
    expect(parsed.state).toHaveProperty('activeBillId');
    expect(parsed.state).not.toHaveProperty('pendingUndo');
  });
});

describe('selectors', () => {
  it('falls back to the first bill when the active id is stale', () => {
    useBillStore.setState({ activeBillId: 'ghost' });
    expect(selectActiveBill(useBillStore.getState())).toBe(
      useBillStore.getState().bills[0],
    );
  });

  it('memoizes the breakdown on the bill reference', () => {
    actions().addPerson('Alice');
    const bill = active();
    const first = selectBreakdownFor(bill);
    expect(selectBreakdownFor(bill)).toBe(first);
  });

  it('recomputes when the bill changes', () => {
    actions().addPerson('Alice');
    const first = selectBreakdownFor(active());
    actions().addItem({ unitPriceCents: 1000 });
    const second = selectBreakdownFor(active());
    expect(second).not.toBe(first);
    expect(second.itemsSubtotalCents).toBe(1000);
  });

  it('recomputes after the memo is cleared', () => {
    const bill = active();
    const first = selectBreakdownFor(bill);
    clearBreakdownMemo();
    expect(selectBreakdownFor(bill)).not.toBe(first);
  });

  it('sorts bills newest-updated first', () => {
    actions().setBillName('First');
    actions().newBill();
    actions().setBillName('Second');
    const sorted = sortBillsByRecency(useBillStore.getState().bills);
    expect(sorted[0].name).toBe('Second');
  });

  it('does not mutate the array it sorts', () => {
    actions().newBill();
    const bills = /** @type {import('../domain/types.js').Bill[]} */ (
      useBillStore.getState().bills
    );
    const before = bills.map((b) => b.id);
    sortBillsByRecency(bills);
    expect(bills.map((b) => b.id)).toEqual(before);
  });

  it('breaks a same-millisecond tie by insertion order, not sort stability', () => {
    actions().newBill();
    const bills = /** @type {import('../domain/types.js').Bill[]} */ (
      useBillStore.getState().bills
    );
    const stamped = bills.map((b, i) => ({ ...b, updatedAt: 1000, name: `B${i}` }));
    useBillStore.setState({ bills: stamped });

    // Later in the array means more recently created, so it leads.
    expect(sortBillsByRecency(stamped).map((b) => b.name)).toEqual(['B1', 'B0']);
  });

  it('finds a person by id and returns undefined for one who is gone', () => {
    actions().addPerson('Alice');
    actions().addPerson('Bob');
    const bill = active();

    expect(findPerson(bill, bill.people[1].id)?.name).toBe('Bob');
    expect(findPerson(bill, 'ghost')).toBeUndefined();
  });

  it('stops finding a person once they are removed', () => {
    actions().addPerson('Alice');
    const personId = active().people[0].id;
    expect(findPerson(active(), personId)).toBeDefined();

    actions().removePerson(personId);
    expect(findPerson(active(), personId)).toBeUndefined();
  });
});
