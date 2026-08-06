import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * A modal dialog with focus management.
 *
 * Escape closes it, Tab cycles within it, and focus returns to whatever opened
 * it — the three things a hand-rolled modal usually forgets, and all required by
 * US-25.
 *
 * @param {Object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {string} props.title
 * @param {import('react').ReactNode} props.children
 * @returns {import('react').ReactElement | null}
 */
export function Dialog({ open, onClose, title, children }) {
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const returnFocusRef = useRef(/** @type {Element | null} */ (null));
  const titleId = useId();

  useEffect(() => {
    if (!open) return undefined;

    returnFocusRef.current = document.activeElement;
    const panel = panelRef.current;

    /** @param {KeyboardEvent} event */
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;

      const focusable = /** @type {HTMLElement[]} */ ([
        ...panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ]);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    // Move focus into the dialog so a keyboard user's next Tab lands inside it.
    const initial = /** @type {HTMLElement | null} */ (
      panel?.querySelector('button, input, [tabindex]') ?? null
    );
    initial?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const target = /** @type {HTMLElement | null} */ (returnFocusRef.current);
      target?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      {/* Backdrop click closes; it is not a focus target, and Escape provides
          the keyboard equivalent. */}
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
        data-testid="dialog-backdrop"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-lg border border-border bg-surface p-5 sm:rounded-lg"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-semibold text-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="tap-target -mt-2 -mr-2 flex items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
