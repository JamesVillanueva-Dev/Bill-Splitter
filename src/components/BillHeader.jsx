import { Moon, Sun } from 'lucide-react';
import { SegmentedControl } from './ui/SegmentedControl.jsx';

/**
 * @import { BillMode } from '../domain/types.js'
 */

const MODES = /** @type {Array<{value: BillMode, label: string}>} */ ([
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'general', label: 'General' },
]);

/**
 * Bill name, date, mode toggle, and the theme control.
 *
 * @param {Object} props
 * @param {string} props.name
 * @param {number} props.createdAt
 * @param {BillMode} props.mode
 * @param {(name: string) => void} props.onNameChange
 * @param {(mode: BillMode) => void} props.onModeChange
 * @param {'light' | 'dark'} props.theme
 * @param {() => void} props.onToggleTheme
 * @returns {import('react').ReactElement}
 */
export function BillHeader({
  name,
  createdAt,
  mode,
  onNameChange,
  onModeChange,
  theme,
  onToggleTheme,
}) {
  const date = new Date(createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <input
          aria-label="Bill name"
          placeholder="New bill"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          className="min-w-0 flex-1 rounded-sm bg-transparent text-2xl font-semibold text-text placeholder:text-faint focus:outline-none"
        />
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="tap-target flex shrink-0 items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          {theme === 'dark' ? (
            <Sun size={16} aria-hidden="true" />
          ) : (
            <Moon size={16} aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{date}</p>
        <SegmentedControl
          hideLegend
          legend="Bill mode"
          name="bill-mode"
          value={mode}
          options={MODES}
          onChange={onModeChange}
        />
      </div>
    </header>
  );
}
