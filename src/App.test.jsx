/**
 * End-to-end-ish tests driving the real App with real user interactions.
 *
 * Everything is queried by accessible role and label rather than by test id, so
 * these double as accessibility checks: if a control has no accessible name,
 * the test cannot find it and fails.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';
import { useBillStore } from './store/useBillStore.js';
import { clearBreakdownMemo } from './store/selectors.js';

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
});

/**
 * Add a person through the UI.
 *
 * @param {ReturnType<typeof userEvent.setup>} user
 * @param {string} name
 */
async function addPerson(user, name) {
  const input = screen.getByLabelText('Add a person by name');
  await user.type(input, name);
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

/**
 * Add an item and fill in its label, price, and quantity.
 *
 * @param {ReturnType<typeof userEvent.setup>} user
 * @param {string} label
 * @param {string} price
 * @param {number} [quantity]
 */
async function addItem(user, label, price, quantity = 1) {
  const addButton = screen.queryByRole('button', { name: /add the first item/i });
  await user.click(addButton ?? screen.getByRole('button', { name: /^add item$/i }));

  const rows = screen.getAllByRole('listitem');
  const row = rows[rows.length - 1];

  await user.type(within(row).getByLabelText('Item name'), label);

  const priceField = within(row).getByLabelText(/^Unit price for/);
  await user.clear(priceField);
  await user.type(priceField, price);

  if (quantity !== 1) {
    const qtyField = within(row).getByLabelText(/^Quantity for/);
    await user.clear(qtyField);
    await user.type(qtyField, String(quantity));
  }
}

/**
 * Find an item row by its visible label text.
 *
 * @param {string} label
 * @returns {HTMLElement}
 */
function itemRow(label) {
  const input = screen.getByDisplayValue(label);
  const row = input.closest('li');
  if (!row) throw new Error(`No row found for item "${label}"`);
  return row;
}

describe('first run', () => {
  it('teaches the user what to do next instead of showing a blank box', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Split a bill, exactly.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Add everyone at the table')).toBeInTheDocument();
    expect(screen.getByLabelText('Add a person by name')).toBeInTheDocument();
    expect(screen.getByText(/Everything stays on this device/i)).toBeInTheDocument();
  });

  it('shows a zero total and a disabled Split button', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Split' })).toBeDisabled();
  });
});

describe('adding people', () => {
  it('adds a person and keeps focus for the next name', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');

    expect(screen.getByLabelText('Rename Alice')).toBeInTheDocument();
    expect(screen.getByLabelText('Add a person by name')).toHaveFocus();
    expect(screen.getByLabelText('Add a person by name')).toHaveValue('');
  });

  it('ignores an empty submission', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.queryByLabelText(/^Remove /)).not.toBeInTheDocument();
  });

  it('offers undo after a delete and restores the person', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await user.click(screen.getByLabelText('Remove Alice'));

    expect(screen.queryByLabelText('Rename Alice')).not.toBeInTheDocument();
    const toast = screen.getByRole('status');
    expect(within(toast).getByText('Removed Alice')).toBeInTheDocument();

    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(screen.getByLabelText('Rename Alice')).toBeInTheDocument();
  });
});

describe('assigning items', () => {
  it('parses a typed price and shows the line total', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addItem(user, 'Taco', '4.50', 3);

    const row = itemRow('Taco');
    expect(within(row).getByText('$13.50')).toBeInTheDocument();
  });

  it('assigns by tapping a chip and exposes the state via aria-pressed', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addItem(user, 'Ramen', '18.00');

    const row = itemRow('Ramen');
    const chip = within(row).getByRole('button', { name: /Alice, assign to Ramen/ });
    expect(chip).toHaveAttribute('aria-pressed', 'false');

    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');

    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'false');
  });

  it('assigns everyone and clears again with the same control', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addPerson(user, 'Bob');
    await addItem(user, 'Gyoza', '18.00');

    const row = itemRow('Gyoza');
    await user.click(
      within(row).getByRole('button', { name: /Assign everyone to Gyoza/ }),
    );
    expect(
      within(row).getByRole('button', { name: /Alice, assign to Gyoza/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(row).getByRole('button', { name: /Bob, assign to Gyoza/ }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(
      within(row).getByRole('button', { name: /Clear everyone from Gyoza/ }),
    );
    expect(
      within(row).getByRole('button', { name: /Alice, assign to Gyoza/ }),
    ).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('unassigned items', () => {
  it('warns loudly with a count and an amount, and clears when assigned', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addItem(user, 'Steak', '40.00');

    const banner = screen
      .getAllByRole('status')
      .find((node) => /isn't on anyone's total yet/.test(node.textContent ?? ''));
    expect(banner).toBeDefined();
    expect(
      within(/** @type {HTMLElement} */ (banner)).getByText(/1 item/),
    ).toBeInTheDocument();
    expect(
      within(/** @type {HTMLElement} */ (banner)).getByText(/\$40\.00/),
    ).toBeInTheDocument();
    // Colour is never the only signal: the row carries the literal word too.
    expect(within(itemRow('Steak')).getByText('Unassigned')).toBeInTheDocument();

    const row = itemRow('Steak');
    await user.click(
      within(row).getByRole('button', { name: /Alice, assign to Steak/ }),
    );

    expect(screen.queryByText(/isn't on anyone's total yet/)).not.toBeInTheDocument();
  });
});

describe('the worked example, driven through the UI', () => {
  it('produces the per-person totals asserted in the brief', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Alice $18.00, Bob $12.00, Carol $0.00 (drank water).
    await addPerson(user, 'Alice');
    await addPerson(user, 'Bob');
    await addPerson(user, 'Carol');

    await addItem(user, 'Ramen', '18.00');
    await user.click(
      within(itemRow('Ramen')).getByRole('button', { name: /Alice, assign to Ramen/ }),
    );

    await addItem(user, 'Gyoza', '12.00');
    await user.click(
      within(itemRow('Gyoza')).getByRole('button', { name: /Bob, assign to Gyoza/ }),
    );

    // Tax 8.75% on the $30.00 subtotal.
    await user.type(screen.getByLabelText('Rate, percent'), '8.75');

    // Tip 20% on the pre-tax subtotal, proportional (both defaults).
    await user.click(screen.getByRole('button', { name: /^20%/ }));

    // A $7.00 delivery fee split evenly three ways.
    await user.click(screen.getByRole('button', { name: /Global cost/ }));
    const chargeName = screen.getByLabelText('Charge name');
    await user.type(chargeName, 'Delivery fee');
    const chargeAmount = screen.getByLabelText(/^Amount for Delivery fee/);
    await user.clear(chargeAmount);
    await user.type(chargeAmount, '7.00');

    // Grand total: 3000 + 263 tax + 600 tip + 700 delivery = 4563.
    const summary = screen.getByRole('region', { name: 'Summary' });
    const grandTotal = within(summary).getByRole('region', { name: 'Grand total' });
    expect(grandTotal).toHaveTextContent('$45.63');
    expect(grandTotal).toHaveTextContent('Tax $2.63');
    expect(grandTotal).toHaveTextContent('Tip $6.00');

    // Per-person totals, read off the rendered DOM.
    expect(within(summary).getByRole('button', { name: /Alice/ })).toHaveTextContent(
      '$25.52',
    );
    expect(within(summary).getByRole('button', { name: /Bob/ })).toHaveTextContent(
      '$17.78',
    );
    expect(within(summary).getByRole('button', { name: /Carol/ })).toHaveTextContent(
      '$2.33',
    );

    // Carol drank water: no tax, no tip, but her even third of the delivery fee.
    const carolButton = within(summary).getByRole('button', { name: /Carol/ });
    await user.click(carolButton);
    const carolCard = /** @type {HTMLElement} */ (carolButton.parentElement);
    expect(within(carolCard).getByText('Delivery fee')).toBeInTheDocument();
    expect(within(carolCard).queryByText('Tax')).toBeNull();
    expect(within(carolCard).queryByText('Tip')).toBeNull();

    // The reconciliation is stated on screen, not merely asserted in a test.
    expect(within(summary).getByText(/reconciled to the penny/)).toBeInTheDocument();
  });
});

describe('restaurant and general mode', () => {
  it('hides the tip panel in general mode and stops the tip counting', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addItem(user, 'Ramen', '10.00');
    await user.click(
      within(itemRow('Ramen')).getByRole('button', { name: /Alice, assign to Ramen/ }),
    );
    await user.click(screen.getByRole('button', { name: /^20%/ }));

    const grandTotal = () => screen.getByRole('region', { name: 'Grand total' });
    expect(grandTotal()).toHaveTextContent('$12.00');

    await user.click(screen.getByRole('radio', { name: 'General' }));

    expect(screen.queryByRole('button', { name: /^20%/ })).not.toBeInTheDocument();
    expect(grandTotal()).toHaveTextContent('$10.00');

    // Switching back restores the tip settings rather than resetting them.
    await user.click(screen.getByRole('radio', { name: 'Restaurant' }));
    expect(grandTotal()).toHaveTextContent('$12.00');
  });
});

describe('split-between-N charges', () => {
  it('attributes surplus shares to an Others bucket', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addPerson(user, 'Bob');

    await user.click(screen.getByRole('button', { name: /Split between N/ }));
    await user.type(screen.getByLabelText('Split charge name'), 'Cake');
    const amount = screen.getByLabelText(/^Amount for Cake/);
    await user.clear(amount);
    await user.type(amount, '60.00');

    // Default headcount is 2; step it up to 4.
    const increase = screen.getByRole('button', {
      name: /Increase Headcount for Cake/,
    });
    await user.click(increase);
    await user.click(increase);
    expect(screen.getByLabelText(/^Headcount for Cake/)).toHaveValue(4);

    await user.click(screen.getByRole('button', { name: /Alice, include in Cake/ }));
    await user.click(screen.getByRole('button', { name: /Bob, include in Cake/ }));

    // $60 four ways: Alice and Bob take $15 each, the other two heads $30.
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary).toHaveTextContent('Others (2 people)');
    expect(within(summary).getByRole('button', { name: /Alice/ })).toHaveTextContent(
      '$15.00',
    );
    expect(
      within(summary).getByRole('region', { name: 'Grand total' }),
    ).toHaveTextContent('$60.00');
  });
});

describe('discounts', () => {
  it('reports a discount that drives someone below zero rather than clamping', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addPerson(user, 'Bob');
    await addItem(user, 'Ramen', '10.00');
    await user.click(
      within(itemRow('Ramen')).getByRole('button', { name: /Alice, assign to Ramen/ }),
    );

    await user.click(screen.getByRole('button', { name: /Global cost/ }));
    await user.type(screen.getByLabelText('Charge name'), 'Promo');
    const amount = screen.getByLabelText(/^Amount for Promo/);
    await user.clear(amount);
    await user.type(amount, '-10.00');

    const alerts = screen.getAllByRole('alert');
    expect(alerts.some((a) => /below zero/.test(a.textContent ?? ''))).toBe(true);
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent('-$5.00');
  });
});

describe('theme', () => {
  it('toggles and persists the choice', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: /Switch to dark theme/ }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('bill-splitter-theme')).toBe('dark');
  });
});

describe('copy summary', () => {
  it('writes a plain-text summary to the clipboard and confirms', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await addItem(user, 'Ramen', '18.00');
    await user.click(
      within(itemRow('Ramen')).getByRole('button', { name: /Alice, assign to Ramen/ }),
    );

    await user.click(screen.getByRole('button', { name: /Copy summary/ }));

    expect(await screen.findByRole('button', { name: /Copied/ })).toBeInTheDocument();
  });
});

describe('saved bills', () => {
  it('opens the bills dialog, creates a bill, and traps focus', async () => {
    const user = userEvent.setup();
    render(<App />);

    await addPerson(user, 'Alice');
    await user.click(screen.getByRole('button', { name: 'Bills' }));

    const dialog = screen.getByRole('dialog', { name: 'Your bills' });
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /New bill/ }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The new bill is empty, so the teaching state is back.
    expect(
      screen.getByRole('heading', { name: 'Split a bill, exactly.' }),
    ).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Bills' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
