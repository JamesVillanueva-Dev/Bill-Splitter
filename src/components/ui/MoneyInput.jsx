import { useId, useState } from 'react';
import { centsToInputValue, parseMoneyToCents } from '../../domain/money.js';

/**
 * A money field that edits integer cents.
 *
 * While the user is mid-edit, `draft` holds the raw string they typed and only
 * parsed cents are reported upward. Reformatting on every keystroke would fight
 * the cursor — typing "12." would immediately become "12.00" with the caret in
 * the wrong place — so the field reformats on blur, by clearing the draft.
 *
 * `draft === null` means "not editing", and the displayed value is derived from
 * the prop. That makes external changes (undo, import, the synced tax field)
 * flow in automatically, with no effect synchronising two sources of truth.
 *
 * Empty input reports `0` rather than `null`, because a cleared price field in
 * this UI means "free", and a half-typed value should not blank out the totals.
 *
 * @param {Omit<import('react').ComponentProps<'input'>, 'onChange' | 'value'> & {
 *   label: string,
 *   valueCents: number,
 *   onChangeCents: (cents: number) => void,
 *   hideLabel?: boolean,
 *   allowNegative?: boolean,
 * }} props
 * @returns {import('react').ReactElement}
 */
export function MoneyInput({
  label,
  valueCents,
  onChangeCents,
  hideLabel = false,
  allowNegative = false,
  className = '',
  placeholder = '0.00',
  ...rest
}) {
  const id = useId();
  const [draft, setDraft] = useState(/** @type {string | null} */ (null));
  const displayed = draft ?? centsToInputValue(valueCents);

  /** @param {string} next */
  const handleChange = (next) => {
    setDraft(next);
    const parsed = parseMoneyToCents(next);
    if (parsed === null) {
      onChangeCents(0);
      return;
    }
    onChangeCents(allowNegative ? parsed : Math.max(0, parsed));
  };

  return (
    <div className={hideLabel ? className : `flex flex-col gap-1 ${className}`}>
      <label
        htmlFor={id}
        className={
          hideLabel
            ? 'sr-only'
            : 'text-xs font-medium tracking-wide text-muted uppercase'
        }
      >
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        >
          $
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={displayed}
          placeholder={placeholder}
          onBlur={() => setDraft(null)}
          onChange={(event) => handleChange(event.target.value)}
          className={[
            'tnum tap-target w-full rounded-md border border-border bg-surface',
            'pr-3 pl-7 text-right text-text placeholder:text-faint',
            'transition-colors duration-(--motion-fast)',
            'hover:border-border-strong focus:border-accent focus:outline-none',
          ].join(' ')}
          {...rest}
        />
      </div>
    </div>
  );
}
