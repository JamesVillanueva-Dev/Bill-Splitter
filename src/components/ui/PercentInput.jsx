import { useId, useState } from 'react';

/**
 * A percentage field.
 *
 * Uses the same draft pattern as {@link MoneyInput}, and for the same reason: a
 * naively controlled field re-derives its value from the parsed number on every
 * keystroke, so typing "8.75" goes 8 → "8." parses to 8 → the field snaps back
 * to "8" → the next keystrokes build "875". The draft holds exactly what was
 * typed until the field is blurred.
 *
 * @param {Object} props
 * @param {string} props.label
 * @param {number} props.value
 * @param {(value: number) => void} props.onChange
 * @param {boolean} [props.dimmed=false] Show as the inactive one of a pair.
 * @param {string} [props.className]
 * @returns {import('react').ReactElement}
 */
export function PercentInput({
  label,
  value,
  onChange,
  dimmed = false,
  className = '',
}) {
  const id = useId();
  const [draft, setDraft] = useState(/** @type {string | null} */ (null));
  const displayed = draft ?? (value === 0 ? '' : String(value));

  return (
    <div className={`flex flex-col gap-1 ${dimmed ? 'opacity-50' : ''} ${className}`}>
      <label
        htmlFor={id}
        className="text-xs font-medium tracking-wide text-muted uppercase"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={displayed}
          placeholder="0"
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            const cleaned = event.target.value.replace(/[^0-9.]/g, '');
            setDraft(cleaned);
            const parsed = Number(cleaned);
            onChange(Number.isFinite(parsed) ? parsed : 0);
          }}
          className="tnum tap-target w-24 rounded-md border border-border bg-surface pr-7 pl-3 text-right text-text placeholder:text-faint hover:border-border-strong focus:border-accent focus:outline-none"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        >
          %
        </span>
      </div>
    </div>
  );
}
