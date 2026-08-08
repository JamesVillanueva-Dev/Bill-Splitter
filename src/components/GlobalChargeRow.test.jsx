/**
 * Tests for the global-charge row — delivery fees, service charges, and the
 * coupon case, where the amount is negative.
 *
 * Rendered directly rather than through `App` because the interesting states
 * (shares mode with a per-person stepper, the even-split fallback notice) depend
 * on the `allocation` prop the row is handed. Building that with the real
 * `allocateGlobalCharge` keeps the assertions honest: the amounts asserted below
 * are the ones the domain layer actually produces, not numbers typed by hand.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GlobalChargeRow } from './GlobalChargeRow.jsx';
import { createGlobalCharge, createPerson } from '../domain/factories.js';
import { allocateGlobalCharge } from '../domain/charges.js';

const alice = createPerson('Alice', 'indigo', 'p1');
const bob = createPerson('Bob', 'teal', 'p2');
const people = [alice, bob];

/** Item subtotals used for proportional allocation: Alice 3, Bob 1. */
const subtotals = { p1: 3000, p2: 1000 };

/** Fresh spies per test, so call assertions cannot leak between them. */
const makeHandlers = () => ({
  onChange: vi.fn(),
  onShareChange: vi.fn(),
  onRemove: vi.fn(),
});

let handlers = makeHandlers();

beforeEach(() => {
  handlers = makeHandlers();
});

/**
 * Render a row for `charge`, computing its allocation the way the app does.
 *
 * @param {Partial<import('../domain/types.js').GlobalCharge>} overrides
 * @returns {import('../domain/types.js').GlobalCharge}
 */
function renderRow(overrides) {
  const charge = createGlobalCharge(overrides);
  render(
    <GlobalChargeRow
      charge={charge}
      people={people}
      allocation={allocateGlobalCharge(charge, people, subtotals)}
      {...handlers}
    />,
  );
  return charge;
}

describe('shares allocation', () => {
  it('gives every person a stepper and shows what their shares come to', async () => {
    const user = userEvent.setup();
    renderRow({
      label: 'Bottle of wine',
      amountCents: 6000,
      allocation: 'shares',
      shares: { p1: 2, p2: 1 },
    });

    // 2:1 of $60 — the split the domain layer computes, surfaced per row.
    expect(screen.getByText('$40.00')).toBeInTheDocument();
    expect(screen.getByText('$20.00')).toBeInTheDocument();

    const aliceStepper = screen.getByLabelText('Shares for Alice of Bottle of wine');
    expect(aliceStepper).toHaveValue(2);

    await user.click(
      screen.getByRole('button', {
        name: 'Increase Shares for Alice of Bottle of wine',
      }),
    );
    expect(handlers.onShareChange).toHaveBeenCalledWith('p1', 3);
  });

  it('says so when no one has a share, rather than silently splitting evenly', () => {
    renderRow({ label: 'Service', amountCents: 1000, allocation: 'shares' });

    // The fallback is a real fairness decision, so it is stated, not hidden.
    expect(screen.getByText(/split evenly/i)).toBeInTheDocument();
    expect(screen.getAllByText('$5.00')).toHaveLength(2);
  });

  it('names an untitled charge in its share labels instead of leaving them blank', () => {
    renderRow({ amountCents: 500, allocation: 'shares', shares: { p1: 1 } });

    expect(screen.getByLabelText('Shares for Alice of charge')).toBeInTheDocument();
  });

  it('drops the per-person list when there is nobody to allocate to', () => {
    const charge = createGlobalCharge({ label: 'Delivery', allocation: 'shares' });
    render(
      <GlobalChargeRow
        charge={charge}
        people={[]}
        allocation={allocateGlobalCharge(charge, [], {})}
        {...handlers}
      />,
    );

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});

describe('even and proportional allocation', () => {
  it('previews each person’s cut without needing the row to be expanded', () => {
    renderRow({ label: 'Delivery', amountCents: 1000, allocation: 'even' });

    expect(screen.getByText('Alice $5.00 · Bob $5.00')).toBeInTheDocument();
    // Steppers belong to shares mode only.
    expect(screen.queryByLabelText(/^Shares for/)).not.toBeInTheDocument();
  });

  it('weights the preview by what each person ordered', () => {
    renderRow({ label: 'Service', amountCents: 1000, allocation: 'proportional' });

    // 3:1 subtotals, so $7.50 / $2.50 rather than an even $5.00 each.
    expect(screen.getByText('Alice $7.50 · Bob $2.50')).toBeInTheDocument();
  });

  it('falls back to a placeholder name for an unnamed person', () => {
    const charge = createGlobalCharge({ label: 'Delivery', amountCents: 1000 });
    render(
      <GlobalChargeRow
        charge={charge}
        people={[createPerson('', 'indigo', 'p1')]}
        allocation={allocateGlobalCharge(
          charge,
          [createPerson('', 'indigo', 'p1')],
          {},
        )}
        {...handlers}
      />,
    );

    expect(screen.getByText('Unnamed $10.00')).toBeInTheDocument();
  });
});

describe('discounts', () => {
  it('marks a negative amount with a minus sign, not colour alone', () => {
    renderRow({ label: 'Coupon', amountCents: -1000, allocation: 'even' });

    const preview = screen.getByText(/Alice/);
    // US-13: the sign must survive a greyscale screen or a colour-blind reader.
    expect(preview).toHaveTextContent('-$5.00');
    expect(preview).toHaveClass('text-danger');
  });

  it('keeps a positive amount in the muted style', () => {
    renderRow({ label: 'Delivery', amountCents: 1000, allocation: 'even' });

    expect(screen.getByText(/Alice/)).toHaveClass('text-muted');
  });
});

describe('editing the row', () => {
  it('renames the charge as it is typed', async () => {
    const user = userEvent.setup();
    renderRow({ label: '', amountCents: 0 });

    await user.type(screen.getByLabelText('Charge name'), 'T');
    expect(handlers.onChange).toHaveBeenCalledWith({ label: 'T' });
  });

  it('switches allocation mode', async () => {
    const user = userEvent.setup();
    renderRow({ label: 'Delivery', amountCents: 1000 });

    await user.click(screen.getByRole('radio', { name: 'Proportional' }));
    expect(handlers.onChange).toHaveBeenCalledWith({ allocation: 'proportional' });
  });

  it('removes the charge, naming it in the button so the target is unambiguous', async () => {
    const user = userEvent.setup();
    renderRow({ label: 'Delivery', amountCents: 1000 });

    await user.click(screen.getByRole('button', { name: 'Remove Delivery' }));
    expect(handlers.onRemove).toHaveBeenCalledTimes(1);
  });

  it('labels an untitled charge’s own controls without leaving them bare', () => {
    renderRow({ amountCents: 0 });

    expect(screen.getByRole('button', { name: 'Remove charge' })).toBeInTheDocument();
    expect(screen.getByLabelText('Amount for charge')).toBeInTheDocument();
    // The fieldset still gets a name, so the group is announceable.
    expect(
      within(screen.getByRole('group', { name: 'Untitled charge' })).getByLabelText(
        'Charge name',
      ),
    ).toBeInTheDocument();
  });
});
