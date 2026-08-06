import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.jsx';
import { useBillStore } from '../store/useBillStore.js';
import { clearBreakdownMemo } from '../store/selectors.js';

beforeEach(() => {
  useBillStore.getState().resetAll();
  clearBreakdownMemo();
  // jsdom does not implement scrollIntoView, which the summary shortcut calls.
  Element.prototype.scrollIntoView = vi.fn();
});

describe('keyboard shortcuts', () => {
  it('adds an item with "a"', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(useBillStore.getState().bills[0].items).toHaveLength(0);

    await user.keyboard('a');

    expect(useBillStore.getState().bills[0].items).toHaveLength(1);
  });

  it('focuses the add-person field with "p"', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('p');

    expect(screen.getByLabelText('Add a person by name')).toHaveFocus();
  });

  it('toggles the theme with "t"', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.keyboard('t');

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('jumps to the summary with "s"', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('s');

    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('does not fire while typing in a field', async () => {
    const user = userEvent.setup();
    render(<App />);

    const field = screen.getByLabelText('Add a person by name');
    await user.click(field);
    // "Panini" contains p, a, and n; none may trigger a shortcut.
    await user.type(field, 'Panini');

    expect(field).toHaveValue('Panini');
    expect(useBillStore.getState().bills[0].items).toHaveLength(0);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('ignores keys pressed with a modifier so browser shortcuts still work', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('{Control>}a{/Control}');

    expect(useBillStore.getState().bills[0].items).toHaveLength(0);
  });

  it('is suppressed while a dialog owns the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Bills' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('a');

    expect(useBillStore.getState().bills[0].items).toHaveLength(0);
  });

  it('ignores unmapped keys', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('z');

    expect(useBillStore.getState().bills[0].items).toHaveLength(0);
  });
});
