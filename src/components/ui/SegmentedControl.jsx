/**
 * A radio group rendered as a segmented control.
 *
 * Real `<input type="radio">` elements inside a `<fieldset>`, so arrow-key
 * navigation, grouping, and the selected state all come from the platform
 * rather than being reimplemented with ARIA (wireframe 05).
 *
 * @template {string} T
 * @param {Object} props
 * @param {string} props.legend Group label, e.g. "Allocation".
 * @param {T} props.value
 * @param {(value: T) => void} props.onChange
 * @param {Array<{ value: T, label: string, title?: string }>} props.options
 * @param {string} props.name Unique radio group name.
 * @param {boolean} [props.hideLegend=false]
 * @param {string} [props.className]
 * @returns {import('react').ReactElement}
 */
export function SegmentedControl({
  legend,
  value,
  onChange,
  options,
  name,
  hideLegend = false,
  className = '',
}) {
  return (
    <fieldset className={className}>
      <legend
        className={
          hideLegend
            ? 'sr-only'
            : 'mb-1 text-xs font-medium tracking-wide text-muted uppercase'
        }
      >
        {legend}
      </legend>
      <div className="inline-flex flex-wrap rounded-md border border-border bg-surface-2 p-0.5">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              title={option.title}
              className={[
                'tap-target flex cursor-pointer items-center justify-center rounded-sm px-3 text-sm font-medium',
                'transition-colors duration-(--motion-fast)',
                'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent',
                selected
                  ? 'bg-surface text-text shadow-none'
                  : 'text-muted hover:text-text',
              ].join(' ')}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
