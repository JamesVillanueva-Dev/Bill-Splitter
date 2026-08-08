/**
 * Tests for the integer stepper.
 *
 * The +/- buttons are exercised all over the split-editor and charge tests; what
 * is covered here is the text field between them, which is the way in for the
 * values the stepper exists to prevent — fractions, negatives, and anything past
 * the ceiling.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NumberStepper } from './NumberStepper.jsx';

describe('the buttons', () => {
  it('steps by one in each direction', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberStepper label="Shares for Alice" value={3} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Increase Shares for Alice' }));
    expect(onChange).toHaveBeenCalledWith(4);

    await user.click(screen.getByRole('button', { name: 'Decrease Shares for Alice' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('disables each button at its bound rather than clamping silently', () => {
    const { rerender } = render(
      <NumberStepper label="Shares" value={0} onChange={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Decrease Shares' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase Shares' })).toBeEnabled();

    rerender(<NumberStepper label="Shares" value={999} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Increase Shares' })).toBeDisabled();
  });

  it('honours custom bounds', () => {
    render(
      <NumberStepper label="Headcount" value={2} onChange={() => {}} min={2} max={8} />,
    );

    expect(screen.getByRole('button', { name: 'Decrease Headcount' })).toBeDisabled();
    expect(screen.getByLabelText('Headcount')).toHaveAttribute('min', '2');
    expect(screen.getByLabelText('Headcount')).toHaveAttribute('max', '8');
  });
});

describe('typing into the field', () => {
  it('accepts a typed number', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberStepper label="Shares" value={0} onChange={onChange} />);

    await user.type(screen.getByLabelText('Shares'), '7');
    expect(onChange).toHaveBeenLastCalledWith(7);
  });

  it('floors a fraction, because half a share means nothing', () => {
    const onChange = vi.fn();
    render(<NumberStepper label="Shares" value={0} onChange={onChange} />);

    // Set in one go rather than typed: a number input rejects the intermediate
    // "2." keystroke, so character-by-character typing never yields a fraction
    // to floor. A paste or a spinner does.
    fireEvent.change(screen.getByLabelText('Shares'), { target: { value: '2.7' } });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('falls back to the minimum for a value that is not a number', () => {
    const onChange = vi.fn();
    render(<NumberStepper label="Shares" value={3} onChange={onChange} min={1} />);

    fireEvent.change(screen.getByLabelText('Shares'), { target: { value: 'abc' } });
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it('clamps a typed value above the ceiling', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberStepper label="Shares" value={0} onChange={onChange} max={8} />);

    await user.type(screen.getByLabelText('Shares'), '99');
    expect(onChange).toHaveBeenLastCalledWith(8);
  });

  it('falls back to the minimum when the field is cleared', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberStepper label="Shares" value={5} onChange={onChange} min={2} />);

    await user.clear(screen.getByLabelText('Shares'));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });
});

describe('labelling', () => {
  it('hides the label visually by default but keeps it for a screen reader', () => {
    render(<NumberStepper label="Shares for Alice" value={0} onChange={() => {}} />);

    const input = screen.getByLabelText('Shares for Alice');
    expect(input).toBeInTheDocument();
    // The visible label would repeat the person's name already on the chip.
    expect(screen.getByText('Shares for Alice')).toHaveClass('sr-only');
  });

  it('shows the label when asked', () => {
    render(
      <NumberStepper
        label="Headcount"
        value={2}
        onChange={() => {}}
        hideLabel={false}
      />,
    );

    expect(screen.getByText('Headcount')).not.toHaveClass('sr-only');
  });
});
