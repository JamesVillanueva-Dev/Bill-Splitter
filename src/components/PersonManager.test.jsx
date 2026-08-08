import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PersonManager } from './PersonManager.jsx';

/** @type {import('../domain/types.js').Person[]} */
const people = [
  { id: 'a', name: 'Alice', color: 'indigo' },
  { id: 'b', name: 'Bob', color: 'teal' },
];

/** @param {Partial<Record<string, any>>} [overrides] */
function setup(overrides = {}) {
  const props = {
    people,
    onAdd: vi.fn(),
    onRename: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };
  render(<PersonManager {...props} />);
  return props;
}

describe('adding', () => {
  it('submits on Enter without needing the button', async () => {
    const user = userEvent.setup();
    const { onAdd } = setup();

    await user.type(screen.getByLabelText('Add a person by name'), 'Carol{Enter}');
    expect(onAdd).toHaveBeenCalledWith('Carol');
  });

  it('clears the field after adding', async () => {
    const user = userEvent.setup();
    setup();

    const input = screen.getByLabelText('Add a person by name');
    await user.type(input, 'Carol{Enter}');
    expect(input).toHaveValue('');
  });
});

describe('renaming', () => {
  it('commits a rename on Enter', async () => {
    const user = userEvent.setup();
    const { onRename } = setup();

    await user.click(screen.getByRole('button', { name: 'Rename Alice' }));
    const field = screen.getByLabelText('Rename Alice');
    await user.clear(field);
    await user.type(field, 'Alicia{Enter}');

    expect(onRename).toHaveBeenCalledWith('a', 'Alicia');
  });

  it('commits a rename on blur', async () => {
    const user = userEvent.setup();
    const { onRename } = setup();

    await user.click(screen.getByRole('button', { name: 'Rename Alice' }));
    const field = screen.getByLabelText('Rename Alice');
    await user.clear(field);
    await user.type(field, 'Alicia');
    await user.tab();

    expect(onRename).toHaveBeenCalledWith('a', 'Alicia');
  });

  it('abandons the rename on Escape', async () => {
    const user = userEvent.setup();
    const { onRename } = setup();

    await user.click(screen.getByRole('button', { name: 'Rename Alice' }));
    const field = screen.getByLabelText('Rename Alice');
    await user.clear(field);
    await user.type(field, 'Nope{Escape}');

    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Rename Alice' })).toBeInTheDocument();
  });

  it('edits only one name at a time', async () => {
    const user = userEvent.setup();
    setup();

    await user.click(screen.getByRole('button', { name: 'Rename Alice' }));
    expect(screen.getByLabelText('Rename Alice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename Bob' })).toBeInTheDocument();
  });
});

describe('removing', () => {
  it('names the person in the remove control, inside the rename state', async () => {
    const user = userEvent.setup();
    const { onRemove } = setup();

    // A permanent delete button beside every chip doubled the width of each
    // one and sat a mis-tap away from the name it deletes (ADR-019).
    expect(
      screen.queryByRole('button', { name: 'Remove Bob' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rename Bob' }));
    await user.click(screen.getByRole('button', { name: 'Remove Bob' }));

    expect(onRemove).toHaveBeenCalledWith('b');
  });
});

describe('empty and edge states', () => {
  it('teaches what to do when nobody has been added', () => {
    setup({ people: [] });
    expect(screen.getByText(/Who's splitting this bill\?/)).toBeInTheDocument();
  });

  it('labels an unnamed person readably', async () => {
    const user = userEvent.setup();
    setup({ people: [{ id: 'x', name: '', color: 'rose' }] });

    await user.click(screen.getByRole('button', { name: 'Rename Unnamed' }));
    expect(screen.getByRole('button', { name: 'Remove Unnamed' })).toBeInTheDocument();
  });

  it('shows a count of the people on the bill', () => {
    setup();
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});
