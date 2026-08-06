/**
 * @import { ReactNode } from 'react'
 */

/** @type {Record<string, string>} */
const VARIANTS = {
  primary:
    'bg-accent text-accent-fg border-accent hover:bg-accent-hover hover:border-accent-hover',
  secondary: 'bg-surface text-text border-border hover:bg-surface-2',
  ghost:
    'bg-transparent text-muted border-transparent hover:bg-surface-2 hover:text-text',
  danger: 'bg-transparent text-danger border-transparent hover:bg-danger-soft',
};

/** @type {Record<string, string>} */
const SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'tap-target px-4 text-sm',
  lg: 'tap-target px-5 text-base',
  icon: 'tap-target px-0 justify-center',
};

/**
 * The one button in the app.
 *
 * Sizes other than `sm` meet the 44px minimum tap target from US-28; `sm` exists
 * only for controls that sit inside an already-large target.
 *
 * Accepts every native `<button>` attribute in addition to the props below, so
 * callers can pass `onClick`, `aria-pressed`, `disabled`, and the like.
 *
 * @param {import('react').ComponentProps<'button'> & {
 *   children: ReactNode,
 *   variant?: 'primary' | 'secondary' | 'ghost' | 'danger',
 *   size?: 'sm' | 'md' | 'lg' | 'icon',
 *   fullWidth?: boolean,
 * }} props
 * @returns {import('react').ReactElement}
 */
export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  type = 'button',
  fullWidth = false,
  className = '',
  ...rest
}) {
  return (
    <button
      type={type}
      className={[
        'inline-flex items-center gap-2 rounded-md border font-medium',
        'transition-colors duration-(--motion-fast) ease-(--ease-out-soft)',
        'disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        fullWidth ? 'w-full justify-center' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
