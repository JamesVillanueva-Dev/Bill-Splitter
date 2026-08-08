import { Layers, Moon, Sun } from 'lucide-react';
import { SegmentedControl } from './ui/SegmentedControl.jsx';

/**
 * @import { BillMode } from '../domain/types.js'
 */

const MODES = /** @type {Array<{value: BillMode, label: string}>} */ ([
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'general', label: 'General' },
]);

/**
 * Bill name, mode toggle, and the two app-level controls.
 *
 * The created-at date used to sit here and is gone: it is never acted on while
 * editing, and the bills list — where you actually pick between two bills — has
 * always shown it. Bills and theme moved in from the row above, which was
 * spending a full 60px band on a single button (ADR-018).
 *
 * @param {Object} props
 * @param {string} props.name
 * @param {BillMode} props.mode
 * @param {(name: string) => void} props.onNameChange
 * @param {(mode: BillMode) => void} props.onModeChange
 * @param {'light' | 'dark'} props.theme
 * @param {() => void} props.onToggleTheme
 * @param {() => void} props.onOpenBills
 * @returns {import('react').ReactElement}
 */
export function BillHeader({
  name,
  mode,
  onNameChange,
  onModeChange,
  theme,
  onToggleTheme,
  onOpenBills,
}) {
  return (
    <header className="flex flex-wrap items-center gap-2">
      {/* Full width on a phone: sharing the line with the mode toggle and two
          buttons left the field 60px wide, and wrapping the whole header cost
          more height than giving the name a line of its own. */}
      <input
        aria-label="Bill name"
        placeholder="New bill"
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        className="w-full min-w-32 rounded-sm bg-transparent text-xl font-semibold text-text placeholder:text-faint focus:outline-none sm:w-auto sm:flex-1"
      />

      <SegmentedControl
        hideLegend
        legend="Bill mode"
        name="bill-mode"
        value={mode}
        options={MODES}
        onChange={onModeChange}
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

      <button
        type="button"
        onClick={onOpenBills}
        aria-label="Bills"
        className="tap-target flex shrink-0 items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <Layers size={16} aria-hidden="true" />
      </button>
    </header>
  );
}
