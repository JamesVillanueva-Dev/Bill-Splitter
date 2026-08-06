import { Trash2 } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { NumberStepper } from './ui/NumberStepper.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { Allocation, GlobalCharge, Person } from '../domain/types.js'
 * @import { ChargeAllocation } from '../domain/charges.js'
 */

const ALLOCATIONS = /** @type {Array<{value: Allocation, label: string}>} */ ([
  { value: 'even', label: 'Even' },
  { value: 'proportional', label: 'Proportional' },
  { value: 'shares', label: 'Shares' },
]);

/**
 * One global cost — delivery, service, a shared bottle, or a coupon.
 *
 * Negative amounts are permitted and render with an explicit minus sign as well
 * as a danger colour, so a discount is never signalled by colour alone (US-13).
 *
 * @param {Object} props
 * @param {GlobalCharge} props.charge
 * @param {Person[]} props.people
 * @param {ChargeAllocation | undefined} props.allocation
 * @param {(patch: Partial<GlobalCharge>) => void} props.onChange
 * @param {(personId: string, shares: number) => void} props.onShareChange
 * @param {() => void} props.onRemove
 * @returns {import('react').ReactElement}
 */
export function GlobalChargeRow({
  charge,
  people,
  allocation,
  onChange,
  onShareChange,
  onRemove,
}) {
  const preview = people
    .map(
      (person) =>
        `${person.name || 'Unnamed'} ${formatCents(allocation?.amounts[person.id] ?? 0)}`,
    )
    .join(' · ');

  return (
    <fieldset className="rounded-md border border-border p-3">
      <legend className="sr-only">{charge.label || 'Untitled charge'}</legend>

      <div className="mb-2 flex items-center gap-2">
        <input
          aria-label="Charge name"
          placeholder="Delivery fee, coupon…"
          value={charge.label}
          onChange={(event) => onChange({ label: event.target.value })}
          className="min-w-0 flex-1 rounded-sm bg-transparent py-1 font-medium text-text placeholder:text-faint focus:outline-none"
        />
        <MoneyInput
          hideLabel
          allowNegative
          label={`Amount for ${charge.label || 'charge'}`}
          valueCents={charge.amountCents}
          onChangeCents={(cents) => onChange({ amountCents: cents })}
          className="w-28"
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${charge.label || 'charge'}`}
          className="tap-target flex shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>

      <SegmentedControl
        hideLegend
        legend="Allocation"
        name={`allocation-${charge.id}`}
        value={charge.allocation}
        options={ALLOCATIONS}
        onChange={(value) => onChange({ allocation: value })}
      />

      {charge.allocation === 'shares' && people.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {people.map((person) => (
            <li key={person.id} className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <PersonChip person={person} showName size="sm" />
              </span>
              <NumberStepper
                label={`Shares for ${person.name || 'Unnamed'} of ${charge.label || 'charge'}`}
                value={charge.shares[person.id] ?? 0}
                onChange={(value) => onShareChange(person.id, value)}
              />
              <span className="tnum w-20 shrink-0 text-right text-sm text-text">
                {formatCents(allocation?.amounts[person.id] ?? 0)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {charge.allocation !== 'shares' && people.length > 0 && (
        <p
          className={`tnum mt-2 text-xs ${charge.amountCents < 0 ? 'text-danger' : 'text-muted'}`}
        >
          {preview}
        </p>
      )}

      {allocation?.usedEvenFallback && (
        <p className="mt-2 text-xs text-warn">
          No usable weights, so this was split evenly.
        </p>
      )}
    </fieldset>
  );
}
