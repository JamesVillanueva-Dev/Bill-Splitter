import { useId } from 'react';
import { Minus, Plus } from 'lucide-react';

/**
 * An integer stepper.
 *
 * A stepper rather than a free text field because it is faster on a phone and
 * cannot be given a non-integer — which matters for share weights, where a
 * fractional value has no meaning (wireframe 04).
 *
 * @param {Object} props
 * @param {string} props.label Accessible name, e.g. "Shares for Alice".
 * @param {number} props.value
 * @param {(value: number) => void} props.onChange
 * @param {number} [props.min=0]
 * @param {number} [props.max=999]
 * @param {boolean} [props.hideLabel=true]
 * @param {string} [props.className]
 * @returns {import('react').ReactElement}
 */
export function NumberStepper({
  label,
  value,
  onChange,
  min = 0,
  max = 999,
  hideLabel = true,
  className = '',
}) {
  const id = useId();
  const clamp = (/** @type {number} */ next) => Math.min(max, Math.max(min, next));

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <label
        htmlFor={id}
        className={hideLabel ? 'sr-only' : 'text-xs font-medium text-muted uppercase'}
      >
        {label}
      </label>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className="tap-target flex items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          const next = Number(event.target.value);
          onChange(Number.isFinite(next) ? clamp(Math.floor(next)) : min);
        }}
        className="tnum tap-target w-14 rounded-md border border-border bg-surface text-center text-text hover:border-border-strong focus:border-accent focus:outline-none"
      />
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className="tap-target flex items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
