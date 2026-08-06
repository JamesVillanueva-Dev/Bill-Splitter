import { useEffect } from 'react';
import { Button } from './Button.jsx';

/** How long an undo stays available, in milliseconds. */
export const UNDO_TIMEOUT_MS = 6000;

/**
 * A transient message with an optional action.
 *
 * `role="status"` rather than `role="alert"`: it reports something that already
 * happened and offers a way back, so it should not interrupt a screen reader
 * mid-sentence. It also never steals focus — the Undo button is reachable by Tab
 * while the toast is visible (wireframe 03).
 *
 * @param {Object} props
 * @param {string} props.message
 * @param {string} [props.actionLabel]
 * @param {() => void} [props.onAction]
 * @param {() => void} props.onDismiss
 * @returns {import('react').ReactElement}
 */
export function Toast({ message, actionLabel, onAction, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, UNDO_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [onDismiss, message]);

  return (
    <div
      role="status"
      className="pointer-events-auto flex items-center gap-3 rounded-md border border-border bg-surface px-4 py-3"
    >
      <span className="text-sm text-text">{message}</span>
      {actionLabel && onAction && (
        <Button size="sm" variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-auto rounded-sm px-1 text-muted transition-colors hover:text-text"
      >
        ×
      </button>
    </div>
  );
}
