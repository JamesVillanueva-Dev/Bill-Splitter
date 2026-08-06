import { Trash2 } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { NumberStepper } from './ui/NumberStepper.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { Person, SplitCharge } from '../domain/types.js'
 * @import { ChargeAllocation } from '../domain/charges.js'
 */

/**
 * One split-between-N cost.
 *
 * The headcount stepper's minimum is the number of selected participants, so the
 * "headcount below participant count" state is unreachable rather than merely
 * handled (US-14). Surplus heads land in the Others bucket, previewed inline.
 *
 * @param {Object} props
 * @param {SplitCharge} props.charge
 * @param {Person[]} props.people
 * @param {ChargeAllocation | undefined} props.allocation
 * @param {(patch: Partial<SplitCharge>) => void} props.onChange
 * @param {(personId: string) => void} props.onToggleParticipant
 * @param {() => void} props.onRemove
 * @returns {import('react').ReactElement}
 */
export function SplitChargeRow({
  charge,
  people,
  allocation,
  onChange,
  onToggleParticipant,
  onRemove,
}) {
  const othersHeadcount = allocation?.othersHeadcount ?? 0;

  return (
    <fieldset className="rounded-md border border-border p-3">
      <legend className="sr-only">{charge.label || 'Untitled split charge'}</legend>

      <div className="mb-2 flex items-center gap-2">
        <input
          aria-label="Split charge name"
          placeholder="Birthday cake…"
          value={charge.label}
          onChange={(event) => onChange({ label: event.target.value })}
          className="min-w-0 flex-1 rounded-sm bg-transparent py-1 font-medium text-text placeholder:text-faint focus:outline-none"
        />
        <MoneyInput
          hideLabel
          allowNegative
          label={`Amount for ${charge.label || 'split charge'}`}
          valueCents={charge.amountCents}
          onChangeCents={(cents) => onChange({ amountCents: cents })}
          className="w-28"
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${charge.label || 'split charge'}`}
          className="tap-target flex shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <span className="text-sm text-muted">Split between</span>
        <NumberStepper
          label={`Headcount for ${charge.label || 'split charge'}`}
          value={charge.headcount}
          min={Math.max(1, charge.participantIds.length)}
          onChange={(headcount) => onChange({ headcount })}
        />
        <span className="text-sm text-muted">people</span>
      </div>

      {people.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-muted">On this bill:</span>
          {people.map((person) => (
            <PersonChip
              key={person.id}
              person={person}
              selected={charge.participantIds.includes(person.id)}
              onToggle={onToggleParticipant}
              labelPrefix={`include in ${charge.label || 'split charge'}`}
              size="sm"
            />
          ))}
        </div>
      )}

      <div className="tnum mt-2 flex flex-col gap-0.5 text-xs text-muted">
        {people
          .filter((p) => charge.participantIds.includes(p.id))
          .map((person) => (
            <span key={person.id}>
              {person.name || 'Unnamed'}{' '}
              {formatCents(allocation?.amounts[person.id] ?? 0)}
            </span>
          ))}
        {othersHeadcount > 0 && (
          <span>
            Others ({othersHeadcount}) {formatCents(allocation?.othersCents ?? 0)}
          </span>
        )}
      </div>
    </fieldset>
  );
}
