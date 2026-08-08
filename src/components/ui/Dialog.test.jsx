/**
 * Tests for the modal's focus contract (US-25).
 *
 * `App.test.jsx` covers the bills dialog end to end; what is tested here is the
 * part a hand-rolled modal gets wrong — Tab wrapping at both edges, and focus
 * returning to whatever opened it. jsdom does not move focus for a real Tab
 * keypress, so the wrap assertions rely on the component's own `preventDefault`
 * and explicit `.focus()`, which is exactly the code path being tested.
 */
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog } from './Dialog.jsx';

/**
 * A dialog with three focusable children, so first and last are distinct.
 *
 * @param {{ onClose: () => void }} props
 */
function ThreeButtonDialog({ onClose }) {
  return (
    <Dialog open title="Saved bills" onClose={onClose}>
      <button type="button">First</button>
      <input aria-label="Middle" />
      <button type="button">Last</button>
    </Dialog>
  );
}

describe('focus management', () => {
  it('moves focus into the panel when it opens', () => {
    render(<ThreeButtonDialog onClose={() => {}} />);

    // The close button is the first focusable node in the panel.
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close dialog' }),
    );
  });

  it('wraps forward from the last control to the first', async () => {
    const user = userEvent.setup();
    render(<ThreeButtonDialog onClose={() => {}} />);

    screen.getByRole('button', { name: 'Last' }).focus();
    await user.keyboard('{Tab}');

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close dialog' }),
    );
  });

  it('wraps backward from the first control to the last', async () => {
    const user = userEvent.setup();
    render(<ThreeButtonDialog onClose={() => {}} />);

    screen.getByRole('button', { name: 'Close dialog' }).focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last' }));
  });

  it('leaves Tab alone in the middle of the panel', async () => {
    const user = userEvent.setup();
    render(<ThreeButtonDialog onClose={() => {}} />);

    screen.getByLabelText('Middle').focus();
    await user.keyboard('{Tab}');

    // No wrap was forced, so the natural tab order still governs and focus
    // advances by one rather than jumping back to the top.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last' }));
  });

  it('ignores keys that are neither Escape nor Tab', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ThreeButtonDialog onClose={onClose} />);

    // Not Enter: that would activate the close button the dialog just focused,
    // which is the button's own behaviour rather than the key handler's.
    await user.keyboard('{ArrowDown}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('returns focus to whatever opened it', async () => {
    const user = userEvent.setup();

    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Dialog open={open} title="Saved bills" onClose={() => setOpen(false)}>
            <button type="button">Inside</button>
          </Dialog>
        </>
      );
    }
    render(<Host />);

    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));

    expect(document.activeElement).toBe(opener);
  });
});

describe('closing', () => {
  it('renders nothing while closed', () => {
    render(
      <Dialog open={false} title="Saved bills" onClose={() => {}}>
        <p>Body</p>
      </Dialog>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on a backdrop click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ThreeButtonDialog onClose={onClose} />);

    await user.click(screen.getByTestId('dialog-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ThreeButtonDialog onClose={onClose} />);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stops Escape short of the window, so it cannot also cancel what is behind', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const outer = vi.fn();

    // The dialog's own listener sits on `document`, so `stopPropagation` can
    // only spare the one remaining target above it — which is the one this app
    // cares about, since an open modal must swallow the key entirely.
    window.addEventListener('keydown', outer);
    try {
      render(<ThreeButtonDialog onClose={onClose} />);
      await user.keyboard('{Escape}');

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(outer).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', outer);
    }
  });

  it('names the panel by its heading', () => {
    render(<ThreeButtonDialog onClose={() => {}} />);

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Saved bills');
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
  });
});
