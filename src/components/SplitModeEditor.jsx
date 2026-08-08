import { AlertTriangle, Check, Trash2, Users } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { NumberStepper } from './ui/NumberStepper.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';
import { Button } from './ui/Button.jsx';
import { formatCents } from '../domain/money.js';
import { allocateCents } from '../domain/allocate.js';

/**
 * @import { ItemSplit } from '../domain/split.js'
 * @import { LineItem, Person, SplitMode } from '../domain/types.js'
 */

const MODE_OPTIONS = /** @type {Array<{ value: SplitMode, label: string }>} */ ([
  { value: 'even', label: 'Even' },
  { value: 'shares', label: 'Shares' },
  { value: 'exact', label: 'Exact' },
]);

/**
 * The inline editor that expands beneath an item row.
 *
 * Inline rather than a modal: assignment is repeated once per line on a 15-line
 * receipt, and a modal per item is the single biggest speed killer (ADR-015).
 *
 * It also holds the row's two secondary actions. Assign-everyone and delete
 * were competing with the person chips for the width of a 360px row, and both
 * belong to the same question — "what else about this line?" — that opening
 * this panel asks (ADR-017).
 *
 * @param {Object} props
 * @param {LineItem} props.item
 * @param {Person[]} props.people
 * @param {ItemSplit} props.split
 * @param {(mode: SplitMode) => void} props.onModeChange
 * @param {(personId: string, shares: number) => void} props.onShareChange
 * @param {(personId: string, cents: number) => void} props.onExactChange
 * @param {() => void} props.onToggleAssignAll
 * @param {() => void} props.onRemove
 * @returns {import('react').ReactElement}
 */
export function SplitModeEditor({
  item,
  people,
  split,
  onModeChange,
  onShareChange,
  onExactChange,
  onToggleAssignAll,
  onRemove,
}) {
  const assignees = people.filter((p) => split.assigneeIds.includes(p.id));
  const remainder = split.unbalancedCents;
  const label = item.label || 'item';
  const everyoneAssigned =
    people.length > 0 && people.every((p) => item.assigneeIds.includes(p.id));

  /** Distribute what is left using the same helper everything else uses. */
  const splitRemainder = () => {
    const amounts = allocateCents(
      split.lineTotalCents,
      assignees.map(() => 1),
    );
    assignees.forEach((person, index) => onExactChange(person.id, amounts[index]));
  };

  return (
    <div
      role="group"
      aria-label={`Split options for ${item.label || 'item'}`}
      className="mt-2 mb-2 rounded-md border border-border bg-surface-2 p-3"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <SegmentedControl
          legend="Split mode"
          name={`split-mode-${item.id}`}
          value={item.splitMode}
          options={MODE_OPTIONS}
          onChange={onModeChange}
        />
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            disabled={people.length === 0}
            onClick={onToggleAssignAll}
            aria-label={
              everyoneAssigned
                ? `Clear everyone from ${label}`
                : `Assign everyone to ${label}`
            }
          >
            <Users size={15} aria-hidden="true" />
            {everyoneAssigned ? 'Clear' : 'Everyone'}
          </Button>
          <Button
            size="icon"
            variant="danger"
            onClick={onRemove}
            aria-label={`Remove ${label}`}
          >
            <Trash2 size={15} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {assignees.length === 0 ? (
        <p className="text-sm text-muted">
          Assign someone to this item to choose how it splits.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {assignees.map((person) => (
            <li key={person.id} className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <PersonChip person={person} showName size="sm" />
              </span>

              {item.splitMode === 'shares' && (
                <NumberStepper
                  label={`Shares for ${person.name || 'Unnamed'}`}
                  value={item.shares[person.id] ?? 0}
                  onChange={(value) => onShareChange(person.id, value)}
                />
              )}

              {item.splitMode === 'exact' && (
                <MoneyInput
                  hideLabel
                  label={`Exact amount for ${person.name || 'Unnamed'}`}
                  valueCents={item.exactCents[person.id] ?? 0}
                  onChangeCents={(cents) => onExactChange(person.id, cents)}
                  className="w-28"
                />
              )}

              <span className="tnum w-20 shrink-0 text-right text-sm text-text">
                {formatCents(split.amounts[person.id] ?? 0)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {item.splitMode === 'shares' && split.usedEvenFallback && (
        <p className="mt-3 text-xs text-warn">
          Every share is zero, so this is being split evenly.
        </p>
      )}

      {item.splitMode === 'exact' && assignees.length > 0 && (
        <div
          role="status"
          className={`mt-3 flex items-center justify-between gap-3 rounded-sm px-2 py-2 text-sm ${
            remainder === 0
              ? 'bg-success-soft text-success'
              : 'bg-danger-soft text-danger'
          }`}
        >
          <span className="flex items-center gap-2">
            {remainder === 0 ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} aria-hidden="true" />
            )}
            <span className="tnum">
              {remainder === 0
                ? `Balanced — ${formatCents(split.lineTotalCents)} allocated`
                : remainder > 0
                  ? `${formatCents(remainder)} unallocated`
                  : `${formatCents(-remainder)} over — reduce an amount`}
            </span>
          </span>
          {remainder !== 0 && (
            <Button size="sm" variant="secondary" onClick={splitRemainder}>
              Split evenly
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
