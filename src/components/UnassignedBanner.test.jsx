/**
 * Tests for the unassigned-items warning.
 *
 * `App.test.jsx` covers the counting and the clearing; this file covers the
 * "Review →" jump, which is the part that has to move focus rather than merely
 * scroll — a scroll alone leaves a keyboard or screen reader user exactly where
 * they were while the page slides out from under them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UnassignedBanner } from './UnassignedBanner.jsx';
import { useBillStore } from '../store/useBillStore.js';
import { clearBreakdownMemo } from '../store/selectors.js';
import App from '../App.jsx';

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
  // jsdom implements no layout, so scrolling is a no-op it does not define.
  Element.prototype.scrollIntoView = vi.fn();
});

/**
 * One entry of the banner's list.
 *
 * @param {string} itemId
 * @param {string} label
 * @param {number} amountCents
 * @returns {import('../domain/types.js').UnassignedItem}
 */
function item(itemId, label, amountCents) {
  return { itemId, label, amountCents };
}

describe('rendering', () => {
  it('renders nothing when everything is assigned', () => {
    const { container } = render(<UnassignedBanner items={[]} amountCents={0} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('uses the singular for one item and the plural beyond that', () => {
    const { rerender } = render(
      <UnassignedBanner items={[item('a', 'Ramen', 1800)]} amountCents={1800} />,
    );
    expect(screen.getByText('1 item unassigned')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('$18.00');

    rerender(
      <UnassignedBanner
        items={[item('a', 'Ramen', 1800), item('b', 'Gyoza', 900)]}
        amountCents={2700}
      />,
    );
    expect(screen.getByText('2 items unassigned')).toBeInTheDocument();
  });

  it('announces politely, because the count changes on every chip tap', () => {
    render(<UnassignedBanner items={[item('a', 'Ramen', 1800)]} amountCents={1800} />);

    // role="alert" here would interrupt the screen reader on every assignment.
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers no way to dismiss it', () => {
    render(<UnassignedBanner items={[item('a', 'Ramen', 1800)]} amountCents={1800} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName(/review/i);
  });
});

describe('the Review jump', () => {
  it('focuses the first unassigned row, not just scrolls to it', async () => {
    const user = userEvent.setup();
    const store = /** @type {any} */ (useBillStore.getState());
    store.addPerson('Alice');
    store.addItem({ label: 'Ramen', unitPriceCents: 1800 });
    store.addItem({ label: 'Gyoza', unitPriceCents: 900 });
    const bill = useBillStore.getState().bills[0];
    // Assign the first item so the second is the one needing review.
    store.toggleAssignee(bill.items[0].id, bill.people[0].id);
    clearBreakdownMemo();

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Review/ }));

    const target = document.getElementById(`item-${bill.items[1].id}`);
    expect(document.activeElement).toBe(target);
    expect(target?.scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'smooth',
    });
  });

  it('does not throw when the row it points at is gone', async () => {
    const user = userEvent.setup();
    render(
      <UnassignedBanner items={[item('missing', 'Ramen', 1800)]} amountCents={1800} />,
    );

    // Optional chaining is load-bearing: a stale id must not crash the banner.
    await user.click(screen.getByRole('button', { name: /Review/ }));
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
