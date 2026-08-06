import { useState } from 'react';
import { AlertTriangle, MoreVertical, Trash2, Users } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { SplitModeEditor } from './SplitModeEditor.jsx';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { NumberStepper } from './ui/NumberStepper.jsx';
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
 * One row off the receipt.
 *
 * An unassigned row carries three redundant signals — a warn-coloured left edge,
 * a warning glyph, and the literal word UNASSIGNED — so the state is never
 * conveyed by colour alone (wireframe 09).
 *
 * @param {Object} props
 * @param {LineItem} props.item
 * @param {Person[]} props.people
 * @param {ItemSplit} props.split
 * @param {ItemRowActions} props.actions
 * @returns {import('react').ReactElement}
 */
export function ItemRow({ item, people, split, actions }) {
  const [expanded, setExpanded] = useState(false);
  const editorId = `split-editor-${item.id}`;
  const unassigned = split.unassigned;
  const everyoneAssigned =
    people.length > 0 && people.every((p) => item.assigneeIds.includes(p.id));

  const preview = split.assigneeIds
    .map((id) => {
      const person = people.find((p) => p.id === id);
      return `${person?.name || 'Unnamed'} ${formatCents(split.amounts[id] ?? 0)}`;
    })
    .join(' · ');

  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      className={[
        'border-l-3 p-3 focus:outline-none',
        unassigned ? 'border-l-warn bg-warn-soft/30' : 'border-l-transparent',
      ].join(' ')}
    >
      <div className="mb-2 flex items-center gap-2">
        {unassigned && (
          <AlertTriangle size={14} className="shrink-0 text-warn" aria-hidden="true" />
        )}
        <input
          aria-label="Item name"
          placeholder="What is it?"
          value={item.label}
          onChange={(event) => actions.update({ label: event.target.value })}
          className="min-w-0 flex-1 rounded-sm bg-transparent py-1 font-medium text-text placeholder:text-faint focus:outline-none"
        />
        {unassigned && (
          <span className="shrink-0 text-[10px] font-semibold tracking-wide text-warn uppercase">
            Unassigned
          </span>
        )}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <MoneyInput
          hideLabel
          label={`Unit price for ${item.label || 'item'}`}
          valueCents={item.unitPriceCents}
          onChangeCents={(cents) => actions.update({ unitPriceCents: cents })}
          className="w-28"
        />
        <span aria-hidden="true" className="text-muted">
          ×
        </span>
        <NumberStepper
          label={`Quantity for ${item.label || 'item'}`}
          value={item.quantity}
          min={0}
          onChange={(quantity) => actions.update({ quantity })}
        />
        <span className="tnum ml-auto text-base font-semibold text-text">
          {formatCents(split.lineTotalCents)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {people.map((person) => (
          <PersonChip
            key={person.id}
            person={person}
            selected={item.assigneeIds.includes(person.id)}
            onToggle={actions.toggleAssignee}
            labelPrefix={`assign to ${item.label || 'item'}`}
            size="sm"
          />
        ))}

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={actions.toggleAssignAll}
            disabled={people.length === 0}
            aria-label={
              everyoneAssigned
                ? `Clear everyone from ${item.label || 'item'}`
                : `Assign everyone to ${item.label || 'item'}`
            }
            className="tap-target flex items-center justify-center rounded-md px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
          >
            <Users size={14} aria-hidden="true" />
            <span className="ml-1">{everyoneAssigned ? 'Clear' : 'All'}</span>
          </button>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={editorId}
            onClick={() => setExpanded((open) => !open)}
            aria-label={`Split options for ${item.label || 'item'}`}
            className="tap-target flex items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <MoreVertical size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={actions.remove}
            aria-label={`Remove ${item.label || 'item'}`}
            className="tap-target flex items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {preview && !expanded && (
        <p className="tnum mt-2 text-xs text-muted">{preview}</p>
      )}

      {expanded && (
        <div id={editorId}>
          <SplitModeEditor
            item={item}
            people={people}
            split={split}
            onModeChange={actions.setSplitMode}
            onShareChange={actions.setShare}
            onExactChange={actions.setExact}
          />
        </div>
      )}
    </li>
  );
}
