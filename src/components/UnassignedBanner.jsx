import { AlertTriangle } from 'lucide-react';
import { formatCents } from '../domain/money.js';

/**
 * The persistent warning that some items belong to nobody.
 *
 * `role="status"` with a polite live region, deliberately **not**
 * `role="alert"`: the count changes on every chip tap while the user works
 * through the list, and an assertive region would interrupt the screen reader on
 * every one of them (wireframe 09).
 *
 * There is no dismiss control. Dismissing it would defeat the entire purpose —
 * it exists precisely because unassigned items silently break the totals.
 *
 * @param {Object} props
 * @param {import('../domain/types.js').UnassignedItem[]} props.items
 * @param {number} props.amountCents
 * @returns {import('react').ReactElement | null}
 */
export function UnassignedBanner({ items, amountCents }) {
  if (items.length === 0) return null;

  const jump = () => {
    const target = document.getElementById(`item-${items[0].itemId}`);
    // Focus, not just scroll, so keyboard and screen reader users land where the
    // fix happens rather than merely having the page move under them.
    target?.focus();
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-md border border-warn/40 bg-warn-soft px-4 py-3"
    >
      <AlertTriangle size={16} className="shrink-0 text-warn" aria-hidden="true" />
      <p className="tnum min-w-0 flex-1 text-sm text-text">
        <span className="font-medium">
          {items.length === 1 ? '1 item' : `${items.length} items`} unassigned
        </span>
        {' — '}
        {formatCents(amountCents)} isn&apos;t on anyone&apos;s total yet.
      </p>
      <button
        type="button"
        onClick={jump}
        className="tap-target shrink-0 rounded-md border border-warn/40 px-3 text-sm font-medium text-warn transition-colors hover:bg-warn/10"
      >
        Review →
      </button>
    </div>
  );
}
