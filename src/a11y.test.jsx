/**
 * Accessibility contract tests.
 *
 * jsdom does no layout, so pixel widths cannot be asserted here — the responsive
 * sweep is a static check (no fixed width exceeds 360px) plus manual testing.
 * What *is* checkable in jsdom is the structural contract, and that is where the
 * regressions actually happen: an unlabelled icon button, a missing live region,
 * a control that colour alone distinguishes.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';
import { useBillStore } from './store/useBillStore.js';
import { clearBreakdownMemo } from './store/selectors.js';

/** Populate a bill that exercises every panel at once. */
function seedRichBill() {
  const store = /** @type {any} */ (useBillStore.getState());
  store.addPerson('Alice');
  store.addPerson('Bob');
  store.addItem({ label: 'Ramen', unitPriceCents: 1800 });
  store.addItem({ label: 'Unclaimed', unitPriceCents: 900 });
  const bill = useBillStore.getState().bills[0];
  store.toggleAssignee(bill.items[0].id, bill.people[0].id);
  store.setTaxRate(8.75);
  store.setTipPercent(20);
  store.addGlobalCharge({ label: 'Delivery', amountCents: 700 });
  store.addSplitCharge({ label: 'Cake', amountCents: 6000, headcount: 4 });
  clearBreakdownMemo();
}

/**
 * The accessible name of an element, as a screen reader would compute it for
 * the patterns this app uses.
 *
 * @param {Element} el
 * @returns {string}
 */
function accessibleName(el) {
  const label = el.getAttribute('aria-label');
  if (label) return label.trim();

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    return labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const explicit = el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
    if (explicit?.textContent) return explicit.textContent.trim();
    const wrapping = el.closest('label');
    if (wrapping?.textContent) return wrapping.textContent.trim();
  }

  return (el.textContent ?? '').trim();
}

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
});

describe('every interactive control has an accessible name', () => {
  it('holds across the fully populated editor', () => {
    seedRichBill();
    render(<App />);

    const controls = [
      ...document.querySelectorAll('button, input, select, textarea, a[href]'),
    ];
    expect(controls.length).toBeGreaterThan(30);

    const unnamed = controls
      .filter((el) => el.getAttribute('aria-hidden') !== 'true')
      .filter((el) => accessibleName(el) === '')
      .map((el) => `${el.tagName.toLowerCase()}.${el.className.split(' ')[0]}`);

    expect(unnamed).toEqual([]);
  });

  it('holds inside the bills dialog', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Bills' }));

    const dialog = screen.getByRole('dialog');
    const unnamed = [...dialog.querySelectorAll('button, input')]
      .filter((el) => el.getAttribute('aria-hidden') !== 'true')
      .filter((el) => accessibleName(el) === '');

    expect(unnamed).toEqual([]);
  });
});

describe('live regions', () => {
  it('announces the total politely, and only from one place at a time', () => {
    seedRichBill();
    render(<App />);

    const live = [...document.querySelectorAll('[aria-live]')];
    expect(live.length).toBeGreaterThan(0);
    // Never assertive: the totals change on every keystroke, and an assertive
    // region would interrupt the screen reader continuously.
    expect(live.every((el) => el.getAttribute('aria-live') === 'polite')).toBe(true);

    const grandTotal = screen.getByRole('region', { name: 'Grand total' });
    expect(grandTotal).toHaveAttribute('aria-live', 'polite');
    expect(grandTotal).toHaveAttribute('aria-atomic', 'true');
  });

  it('uses status, not alert, for the unassigned banner', () => {
    seedRichBill();
    render(<App />);

    const banner = screen
      .getAllByRole('status')
      .find((n) => /isn't on anyone's total yet/.test(n.textContent ?? ''));
    expect(banner).toBeDefined();
    expect(banner).not.toHaveAttribute('role', 'alert');
  });
});

describe('state is never conveyed by colour alone', () => {
  it('gives assignment chips aria-pressed and a text state', () => {
    seedRichBill();
    render(<App />);

    const chips = screen.getAllByRole('button', { name: /assign to/ });
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(chip).toHaveAttribute('aria-pressed');
      expect(chip.textContent).toMatch(/assigned|not assigned/);
    }
  });

  it('labels an unassigned row in words as well as colour', () => {
    seedRichBill();
    render(<App />);
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('renders negative amounts with an explicit minus sign', () => {
    const store = /** @type {any} */ (useBillStore.getState());
    store.addPerson('Alice');
    store.addGlobalCharge({ label: 'Promo', amountCents: -1000 });
    clearBreakdownMemo();
    render(<App />);

    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary.textContent).toContain('-$10.00');
  });
});

describe('grouping and structure', () => {
  it('gives every section a heading association', () => {
    seedRichBill();
    render(<App />);

    for (const section of document.querySelectorAll('section')) {
      const named =
        section.hasAttribute('aria-labelledby') || section.hasAttribute('aria-label');
      expect(named, `unlabelled <section>: ${section.className}`).toBe(true);
    }
  });

  it('exposes disclosure state on expandable summary cards', async () => {
    const user = userEvent.setup();
    seedRichBill();
    render(<App />);

    const summary = screen.getByRole('region', { name: 'Summary' });
    const card = within(summary).getByRole('button', { name: /Alice/ });
    expect(card).toHaveAttribute('aria-expanded', 'false');

    await user.click(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');
  });

  it('exposes disclosure state on the item split editor', () => {
    seedRichBill();
    render(<App />);

    const toggle = screen.getAllByRole('button', { name: /Split options for/ })[0];
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls');
  });

  it('uses radio groups with legends for allocation choices', () => {
    seedRichBill();
    render(<App />);

    const groups = screen.getAllByRole('group');
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      expect(
        group.hasAttribute('aria-label') || group.querySelector('legend') !== null,
      ).toBe(true);
    }
  });

  it('offers a skip link as the first focusable element', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.tab();
    expect(screen.getByRole('link', { name: /Skip to the receipt/ })).toHaveFocus();
  });
});

describe('tap targets', () => {
  it('applies the 44px minimum to interactive controls', () => {
    seedRichBill();
    render(<App />);

    // Controls opt in via the `tap-target` utility, which sets min-height and
    // min-width to --tap-min (44px). Small inline controls inside an already
    // large target are the documented exception.
    const buttons = [...document.querySelectorAll('button')];
    const withTarget = buttons.filter((b) => b.className.includes('tap-target'));
    expect(withTarget.length / buttons.length).toBeGreaterThan(0.7);
  });
});
