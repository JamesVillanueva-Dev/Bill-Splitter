/**
 * Briefly highlights its contents whenever the value changes, so the user
 * notices which number moved during real-time recalculation.
 *
 * Implemented with a changing `key` rather than an effect: React remounts the
 * span when the value differs, and a CSS animation replays on mount. No state,
 * no effect, and nothing to clean up. The animation itself is suppressed by the
 * global `prefers-reduced-motion` rule.
 *
 * @param {Object} props
 * @param {string} props.value The rendered text, and the remount key.
 * @param {string} [props.className]
 * @returns {import('react').ReactElement}
 *
 * @example
 * <FlashOnChange value={formatCents(total)} className="text-3xl" />
 */
export function FlashOnChange({ value, className = '' }) {
  return (
    <span key={value} className={`value-flash inline-block rounded-sm ${className}`}>
      {value}
    </span>
  );
}
