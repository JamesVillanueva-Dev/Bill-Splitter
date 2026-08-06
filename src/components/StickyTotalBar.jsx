import { AlertTriangle } from 'lucide-react';
import { FlashOnChange } from './ui/FlashOnChange.jsx';
import { formatCents } from '../domain/money.js';

/**
 * The running grand total, pinned to the bottom of the viewport on mobile.
 *
 * This is the `aria-live` region at mobile widths; the summary's total block
 * takes over at desktop. Only one live region is ever mounted, so a screen
 * reader never announces the total twice (wireframe 01).
 *
 * @param {Object} props
 * @param {number} props.totalCents
 * @param {number} props.unassignedCount
 * @param {() => void} props.onJumpToSummary
 * @param {boolean} props.canSplit
 * @returns {import('react').ReactElement}
 */
export function StickyTotalBar({
  totalCents,
  unassignedCount,
  onJumpToSummary,
  canSplit,
}) {
  return (
    <div className="sticky bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-sm lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2">
        <div aria-live="polite" aria-atomic="true" className="min-w-0 flex-1">
          {unassignedCount > 0 && (
            <span className="flex items-center gap-1 text-xs text-warn">
              <AlertTriangle size={12} aria-hidden="true" />
              {unassignedCount} unassigned
            </span>
          )}
          <span className="tnum block text-xl font-semibold text-text">
            <FlashOnChange value={formatCents(totalCents)} />
          </span>
        </div>
        <button
          type="button"
          onClick={onJumpToSummary}
          disabled={!canSplit}
          className="tap-target rounded-md border border-accent bg-accent px-5 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
        >
          Split
        </button>
      </div>
    </div>
  );
}
