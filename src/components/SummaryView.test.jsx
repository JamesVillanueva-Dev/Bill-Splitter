/**
 * Tests for the summary's clipboard fallback (US-20).
 *
 * The happy path lives in `App.test.jsx`. What is covered here is the failure
 * path, which is the one that actually matters in the field: `navigator.clipboard`
 * is unavailable over plain HTTP and can be denied by permission policy, and a
 * copy button that silently does nothing leaves the user with no way to get the
 * numbers out.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SummaryView } from './SummaryView.jsx';
import { useBillStore } from '../store/useBillStore.js';
import { clearBreakdownMemo, selectBreakdownFor } from '../store/selectors.js';

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
});

/**
 * Render the summary for a two-person bill with one assigned item.
 *
 * @returns {{ onExport: any, onImport: any }}
 */
function renderSummary() {
  const store = /** @type {any} */ (useBillStore.getState());
  store.addPerson('Alice');
  store.addPerson('Bob');
  store.addItem({ label: 'Ramen', unitPriceCents: 1800 });
  const seeded = useBillStore.getState().bills[0];
  store.toggleAssignee(seeded.items[0].id, seeded.people[0].id);
  clearBreakdownMemo();

  const bill = useBillStore.getState().bills[0];
  const handlers = { onExport: vi.fn(), onImport: vi.fn() };
  render(
    <SummaryView bill={bill} breakdown={selectBreakdownFor(bill)} {...handlers} />,
  );
  return handlers;
}

/**
 * Replace the clipboard for one test. Assigned rather than spied because
 * `restoreMocks` strips a spy's implementation before each test runs.
 *
 * @param {(text: string) => Promise<unknown>} writeText
 */
function stubClipboard(writeText) {
  Object.defineProperty(navigator, 'clipboard', {
    writable: true,
    configurable: true,
    value: { writeText },
  });
}

describe('copying the summary', () => {
  it('offers the text in a selectable field when the clipboard is denied', async () => {
    const user = userEvent.setup();
    stubClipboard(() => Promise.reject(new Error('Permission denied')));
    renderSummary();

    await user.click(screen.getByRole('button', { name: /copy summary/i }));

    // Announced, not merely rendered — the button appeared to do nothing.
    expect(screen.getByRole('alert')).toHaveTextContent(
      /couldn't reach the clipboard/i,
    );

    const fallback = /** @type {HTMLTextAreaElement} */ (
      screen.getByLabelText('Summary text')
    );
    expect(fallback).toHaveAttribute('readonly');
    expect(fallback.value).toContain('Alice');
  });

  it('puts the same text in the fallback that it tried to copy', async () => {
    const user = userEvent.setup();
    /** @type {string[]} */
    const attempted = [];
    stubClipboard((text) => {
      attempted.push(text);
      return Promise.reject(new Error('nope'));
    });
    renderSummary();

    await user.click(screen.getByRole('button', { name: /copy summary/i }));

    expect(screen.getByLabelText('Summary text')).toHaveValue(attempted[0]);
  });

  it('shows no fallback field while the clipboard is working', async () => {
    const user = userEvent.setup();
    stubClipboard(() => Promise.resolve());
    renderSummary();

    await user.click(screen.getByRole('button', { name: /copy summary/i }));

    expect(screen.queryByLabelText('Summary text')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('export and import', () => {
  it('wires both buttons to their handlers', async () => {
    const user = userEvent.setup();
    const handlers = renderSummary();

    await user.click(screen.getByRole('button', { name: /export json/i }));
    await user.click(screen.getByRole('button', { name: /^import$/i }));

    expect(handlers.onExport).toHaveBeenCalledTimes(1);
    expect(handlers.onImport).toHaveBeenCalledTimes(1);
  });
});
