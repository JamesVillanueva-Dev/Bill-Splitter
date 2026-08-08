import { initialsOf } from '../lib/initials.js';

/**
 * @import { Person } from '../domain/types.js'
 */

/**
 * A person's identity marker: colour swatch plus initials.
 *
 * The colour is `aria-hidden` and the initials carry the identity, so meaning is
 * never encoded in colour alone (US-06).
 *
 * When `onToggle` is supplied the chip becomes a toggle button exposing
 * `aria-pressed`, which is how items get assigned — the make-or-break
 * interaction, kept to one tap with no modal (ADR-015).
 *
 * @param {Object} props
 * @param {Person} props.person
 * @param {boolean} [props.selected=false]
 * @param {(personId: string) => void} [props.onToggle]
 * @param {string} [props.labelPrefix] Context for the accessible name, e.g. the
 *   item this chip assigns to.
 * @param {boolean} [props.showName=false] Render the full name beside the mark.
 * @param {'sm' | 'md'} [props.size='md']
 * @returns {import('react').ReactElement}
 */
export function PersonChip({
  person,
  selected = false,
  onToggle,
  labelPrefix,
  showName = false,
  size = 'md',
}) {
  const initials = initialsOf(person.name);
  const displayName = person.name || 'Unnamed';
  const swatch = `var(--color-person-${person.color})`;
  const dimension = size === 'sm' ? 'h-7 min-w-7 text-xs' : 'h-9 min-w-9 text-sm';

  const mark = (
    <>
      <span
        aria-hidden="true"
        className={`flex ${dimension} shrink-0 items-center justify-center rounded-full border font-semibold`}
        style={{
          borderColor: swatch,
          color: selected ? 'var(--color-accent-fg)' : swatch,
          backgroundColor: selected ? swatch : 'transparent',
        }}
      >
        {initials}
      </span>
      {showName && <span className="truncate text-sm text-text">{displayName}</span>}
    </>
  );

  if (!onToggle) {
    return (
      <span className="inline-flex items-center gap-2">
        {mark}
        {!showName && <span className="sr-only">{displayName}</span>}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={labelPrefix ? `${displayName}, ${labelPrefix}` : displayName}
      onClick={() => onToggle(person.id)}
      className={[
        'tap-target inline-flex items-center justify-center gap-2 rounded-full border',
        // Without a name there is nothing to pad away from: the 44px minimum
        // already gives the finger its target, and extra padding would only
        // push the next chip off the strip.
        showName ? 'px-1 pr-2' : 'px-1',
        'transition-colors duration-(--motion-fast) ease-(--ease-out-soft)',
        selected ? 'border-border-strong bg-surface-2' : 'border-transparent',
        'hover:bg-surface-2',
      ].join(' ')}
    >
      {mark}
      {/* Redundant with aria-pressed, but makes the state audible in readers
          that announce content before state. */}
      <span className="sr-only">{selected ? 'assigned' : 'not assigned'}</span>
    </button>
  );
}
