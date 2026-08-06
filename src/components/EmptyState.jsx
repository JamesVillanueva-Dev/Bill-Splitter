import { Receipt } from 'lucide-react';

/**
 * The first-run teaching block.
 *
 * Rendered directly above the person manager rather than wrapping it. Wrapping
 * would move the manager to a different position in the tree the moment the
 * first person is added, unmounting it and throwing away keyboard focus — at
 * exactly the moment the user is mid-typing (wireframe 08).
 *
 * @returns {import('react').ReactElement}
 */
export function EmptyState() {
  return (
    <section
      aria-labelledby="empty-heading"
      className="rounded-lg border border-border bg-surface px-5 py-8 text-center"
    >
      <Receipt size={32} className="mx-auto mb-4 text-faint" aria-hidden="true" />

      <h2 id="empty-heading" className="mb-4 text-lg font-semibold text-text">
        Split a bill, exactly.
      </h2>

      <ol className="mx-auto mb-4 flex max-w-xs list-inside list-decimal flex-col gap-1 text-left text-sm text-muted">
        <li>Add everyone at the table</li>
        <li>Type each line off the receipt</li>
        <li>Tap who ordered what</li>
      </ol>

      <p className="mx-auto max-w-xs text-sm text-muted">
        Tax, tip and shared costs get worked out to the penny.
      </p>

      <p className="mt-5 text-xs text-faint">
        Everything stays on this device. No account, no internet needed.
      </p>
    </section>
  );
}
