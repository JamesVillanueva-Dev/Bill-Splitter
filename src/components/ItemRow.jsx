import { useState } from 'react';
import { AlertTriangle, MoreHorizontal } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { SplitModeEditor } from './SplitModeEditor.jsx';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { ItemSplit } from '../domain/split.js'
 * @import { LineItem, Person, SplitMode } from '../domain/types.js'
 */

/**
 * The actions one item row needs, bound to that row's id by the caller.
 *
 * @typedef {Object} ItemRowActions
 * @property {(patch: Partial<LineItem>) => void} update
 * @property {(personId: string) => void} toggleAssignee
 * @property {() => void} toggleAssignAll
 * @property {(mode: SplitMode) => void} setSplitMode
 * @property {(personId: string, shares: number) => void} setShare
 * @property {(personId: string, cents: number) => void} setExact
 * @property {() => void} remove
 */

/**
 * One row off the receipt: two lines of 44px tap targets on a phone, one line
 * from 768px up.
 *
 * A 14-line receipt renders this component 14 times, so every pixel of height
 * here costs 14 pixels of scrolling. Three things were cut to get from four
 * stacked blocks down to two (ADR-017):
 *
 * - The quantity stepper became a single field. Two of its three controls
 *   existed to change a number that is 1 on almost every line.
 * - The line total renders only when quantity ≠ 1. At quantity 1 it repeats
 *   the price field character for character.
 * - Assign-everyone and delete moved into the split-options panel, which is
 *   where everything else about the row already lived.
 *
 * An unassigned row still carries three redundant signals — a warn-coloured
 * left edge, a warning glyph, and the literal word UNASSIGNED — so the state
 * is never conveyed by colour alone (wireframe 09). The word sits at the head
 * of the chip strip, next to the chips that fix it.
 *
 * @param {Object} props
 * @param {LineItem} props.item
 * @param {Person[]} props.people
 * @param {ItemSplit} props.split
 * @param {ItemRowActions} props.actions
 * @param {boolean} [props.autoFocus=false] Take the cursor on mount — set on
 *   the row the user just added.
 * @returns {import('react').ReactElement}
 */
export function ItemRow({ item, people, split, actions, autoFocus = false }) {
  const [expanded, setExpanded] = useState(false);
  const editorId = `split-editor-${item.id}`;
  const unassigned = split.unassigned;
  const name = item.label || 'item';

  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      className={[
        'border-l-3 px-2 py-1 focus:outline-none',
        unassigned ? 'border-l-warn bg-warn-soft/30' : 'border-l-transparent',
      ].join(' ')}
    >
      {/* Two stacked lines on a phone; one line from 768px up, where the chip
          strip was taking a row of its own with 400px of empty space beside
          it. */}
      <div className="md:flex md:items-center md:gap-2">
        <div className="flex flex-wrap items-center gap-1 md:flex-1">
          {/* autoFocus is only ever set on a row the user created a moment ago,
            which is exactly where they are already looking. */}
          <input
            autoFocus={autoFocus}
            aria-label="Item name"
            placeholder="What is it?"
            value={item.label}
            onChange={(event) => actions.update({ label: event.target.value })}
            className="tap-target min-w-24 flex-1 rounded-sm bg-transparent px-1 font-medium text-text placeholder:text-faint focus:outline-none"
          />

          <MoneyInput
            hideLabel
            label={`Unit price for ${name}`}
            valueCents={item.unitPriceCents}
            onChangeCents={(cents) => actions.update({ unitPriceCents: cents })}
            className="w-24 shrink-0"
          />

          <span aria-hidden="true" className="shrink-0 text-sm text-faint">
            ×
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            aria-label={`Quantity for ${name}`}
            value={item.quantity}
            onChange={(event) => {
              const next = Number(event.target.value);
              actions.update({
                quantity: Number.isFinite(next)
                  ? Math.min(999, Math.max(0, Math.floor(next)))
                  : 0,
              });
            }}
            className="tnum tap-target w-12 shrink-0 rounded-md border border-border bg-surface text-center text-text hover:border-border-strong focus:border-accent focus:outline-none"
          />

          {/* At quantity 1 this would repeat the price field exactly. */}
          {item.quantity !== 1 && (
            <span className="tnum shrink-0 pl-1 text-sm font-semibold text-text">
              {formatCents(split.lineTotalCents)}
            </span>
          )}
        </div>

        {/* gap-0.5, not gap-1: five 44px chips plus the options button need 272
          of the 275px a 320px phone has left, and the visible 28px circle
          inside each chip keeps them looking further apart than they are. */}
        <div className="flex flex-wrap items-center gap-0.5 md:shrink-0">
          {unassigned && (
            <span className="flex shrink-0 items-center gap-1 pl-1 text-[10px] font-semibold tracking-wide text-warn uppercase">
              <AlertTriangle size={13} aria-hidden="true" />
              Unassigned
            </span>
          )}

          {people.map((person) => (
            <PersonChip
              key={person.id}
              person={person}
              selected={item.assigneeIds.includes(person.id)}
              onToggle={actions.toggleAssignee}
              labelPrefix={`assign to ${name}`}
              size="sm"
            />
          ))}

          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={editorId}
            onClick={() => setExpanded((open) => !open)}
            aria-label={`Split options for ${name}`}
            className="tap-target ml-auto flex shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <MoreHorizontal size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {expanded && (
        <div id={editorId}>
          <SplitModeEditor
            item={item}
            people={people}
            split={split}
            onModeChange={actions.setSplitMode}
            onShareChange={actions.setShare}
            onExactChange={actions.setExact}
            onToggleAssignAll={actions.toggleAssignAll}
            onRemove={actions.remove}
          />
        </div>
      )}
    </li>
  );
}
