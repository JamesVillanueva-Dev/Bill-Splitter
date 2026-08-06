/**
 * Tests for the per-item split editor — the feature that exists because every
 * competitor forces an even split (see docs/ui-research.md §2.1).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.jsx';
import { useBillStore } from '../store/useBillStore.js';
import { clearBreakdownMemo } from '../store/selectors.js';

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
});

/**
 * Seed a bill with two people and one assigned item, then open its split editor.
 *
 * @param {ReturnType<typeof userEvent.setup>} user
 * @param {number} unitPriceCents
 */
async function openEditor(user, unitPriceCents) {
  const store = /** @type {any} */ (useBillStore.getState());
  store.addPerson('Alice');
  store.addPerson('Bob');
  store.addItem({ label: 'Pitcher', unitPriceCents });

  const bill = useBillStore.getState().bills[0];
  const itemId = bill.items[0].id;
  for (const person of bill.people) store.toggleAssignee(itemId, person.id);
  clearBreakdownMemo();

  render(<App />);
  await user.click(screen.getByRole('button', { name: /Split options for Pitcher/ }));
}

/**
 * The whole split-options panel. Re-queried on each use, and scoped to, because
 * "Even" and "$40.00 unallocated" also appear in the tax/tip panels and the
 * summary — the ambiguity is real in the DOM, not an artefact of the test.
 *
 * @returns {HTMLElement}
 */
function editor() {
  return screen.getByRole('group', { name: 'Split options for Pitcher' });
}

describe('shares mode', () => {
  it('splits a pitcher 2:1 and shows each person their amount', async () => {
    const user = userEvent.setup();
    await openEditor(user, 2400);

    await user.click(within(editor()).getByRole('radio', { name: 'Shares' }));

    // Both start at 0 shares, which falls back to an even split and says so.
    expect(editor()).toHaveTextContent(/split evenly/i);

    await user.click(screen.getByRole('button', { name: /Increase Shares for Alice/ }));
    await user.click(screen.getByRole('button', { name: /Increase Shares for Alice/ }));
    await user.click(screen.getByRole('button', { name: /Increase Shares for Bob/ }));

    expect(screen.getByLabelText('Shares for Alice')).toHaveValue(2);
    expect(screen.getByLabelText('Shares for Bob')).toHaveValue(1);

    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByRole('button', { name: /Alice/ })).toHaveTextContent(
      '$16.00',
    );
    expect(within(summary).getByRole('button', { name: /Bob/ })).toHaveTextContent(
      '$8.00',
    );
  });

  it('cannot be given a negative share', async () => {
    const user = userEvent.setup();
    await openEditor(user, 2400);
    await user.click(within(editor()).getByRole('radio', { name: 'Shares' }));

    expect(
      screen.getByRole('button', { name: /Decrease Shares for Alice/ }),
    ).toBeDisabled();
  });
});

describe('exact mode', () => {
  it('shows a live remainder and flags the item until it balances', async () => {
    const user = userEvent.setup();
    await openEditor(user, 4000);

    await user.click(within(editor()).getByRole('radio', { name: 'Exact' }));

    // Nothing allocated yet: the full amount is outstanding.
    expect(editor()).toHaveTextContent('$40.00 unallocated');

    const aliceField = screen.getByLabelText('Exact amount for Alice');
    await user.clear(aliceField);
    await user.type(aliceField, '25.00');

    expect(editor()).toHaveTextContent('$15.00 unallocated');

    const bobField = screen.getByLabelText('Exact amount for Bob');
    await user.clear(bobField);
    await user.type(bobField, '15.00');

    expect(editor()).toHaveTextContent('Balanced');
    expect(editor()).not.toHaveTextContent('unallocated');
  });

  it('reports an over-allocation rather than silently accepting it', async () => {
    const user = userEvent.setup();
    await openEditor(user, 1000);

    await user.click(within(editor()).getByRole('radio', { name: 'Exact' }));

    const aliceField = screen.getByLabelText('Exact amount for Alice');
    await user.clear(aliceField);
    await user.type(aliceField, '13.00');

    expect(screen.getByText(/\$3\.00 over/)).toBeInTheDocument();
    // The error surfaces in the summary too, where the totals are read.
    const alerts = screen.getAllByRole('alert');
    expect(alerts.some((a) => /over-allocated/.test(a.textContent ?? ''))).toBe(true);
  });

  it('distributes the outstanding remainder with the Split evenly action', async () => {
    const user = userEvent.setup();
    await openEditor(user, 1001);

    await user.click(within(editor()).getByRole('radio', { name: 'Exact' }));
    await user.click(within(editor()).getByRole('button', { name: 'Split evenly' }));

    expect(editor()).toHaveTextContent('Balanced');
    // 1001 does not divide by two: largest remainder puts the odd cent first.
    expect(screen.getByLabelText('Exact amount for Alice')).toHaveValue('5.01');
    expect(screen.getByLabelText('Exact amount for Bob')).toHaveValue('5.00');
  });
});

describe('mode switching', () => {
  it('keeps entered values so a mis-tap is not destructive', async () => {
    const user = userEvent.setup();
    await openEditor(user, 2400);

    await user.click(within(editor()).getByRole('radio', { name: 'Shares' }));
    await user.click(screen.getByRole('button', { name: /Increase Shares for Alice/ }));
    expect(screen.getByLabelText('Shares for Alice')).toHaveValue(1);

    await user.click(within(editor()).getByRole('radio', { name: 'Even' }));
    await user.click(within(editor()).getByRole('radio', { name: 'Shares' }));

    expect(screen.getByLabelText('Shares for Alice')).toHaveValue(1);
  });

  it('explains itself when no one is assigned', async () => {
    const user = userEvent.setup();
    const store = /** @type {any} */ (useBillStore.getState());
    store.addPerson('Alice');
    store.addItem({ label: 'Pitcher', unitPriceCents: 2400 });
    clearBreakdownMemo();

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Split options for Pitcher/ }));

    expect(
      screen.getByText(/Assign someone to this item to choose how it splits/),
    ).toBeInTheDocument();
  });
});
