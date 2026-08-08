import { Plus } from 'lucide-react';
import { GlobalChargeRow } from './GlobalChargeRow.jsx';
import { SplitChargeRow } from './SplitChargeRow.jsx';
import { Button } from './ui/Button.jsx';
import { Disclosure } from './ui/Disclosure.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { BillBreakdown, GlobalCharge, Person, SplitCharge } from '../domain/types.js'
 */

/**
 * Global costs and split-between-N costs.
 *
 * Two distinct sections because the two kinds differ in who is in scope: a
 * global cost applies to everyone on the bill, a split charge to a named subset
 * plus untracked heads (ADR-007).
 *
 * @param {Object} props
 * @param {GlobalCharge[]} props.globalCharges
 * @param {SplitCharge[]} props.splitCharges
 * @param {Person[]} props.people
 * @param {BillBreakdown} props.breakdown
 * @param {import('../store/useBillStore.js').BillActions} props.actions
 * @returns {import('react').ReactElement}
 */
export function ExtraChargesPanel({
  globalCharges,
  splitCharges,
  people,
  breakdown,
  actions,
}) {
  const count = globalCharges.length + splitCharges.length;
  const totalCents = breakdown.globalChargesCents + breakdown.splitChargesCents;

  // One charge is worth naming; several are only worth counting.
  const summary =
    count === 0
      ? 'None'
      : count === 1
        ? `${globalCharges[0]?.label || splitCharges[0]?.label || 'Untitled'} ${formatCents(totalCents)}`
        : `${count} charges · ${formatCents(totalCents)}`;

  /** @param {string} chargeId */
  const allocationFor = (chargeId) =>
    breakdown.chargeAllocations.find((a) => a.chargeId === chargeId);

  return (
    <Disclosure label="Charges" summary={summary}>
      {count === 0 && (
        <p className="text-sm text-muted">
          Delivery fees, service charges, a shared bottle, or a coupon.
        </p>
      )}

      {globalCharges.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-xs font-medium text-faint">
            Global costs — applies to everyone
          </h3>
          {globalCharges.map((charge) => (
            <GlobalChargeRow
              key={charge.id}
              charge={charge}
              people={people}
              allocation={allocationFor(charge.id)}
              onChange={(patch) => actions.updateGlobalCharge(charge.id, patch)}
              onShareChange={(personId, shares) =>
                actions.setGlobalChargeShare(charge.id, personId, shares)
              }
              onRemove={() => actions.removeGlobalCharge(charge.id)}
            />
          ))}
        </div>
      )}

      {splitCharges.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-xs font-medium text-faint">Split between N</h3>
          {splitCharges.map((charge) => (
            <SplitChargeRow
              key={charge.id}
              charge={charge}
              people={people}
              allocation={allocationFor(charge.id)}
              onChange={(patch) => actions.updateSplitCharge(charge.id, patch)}
              onToggleParticipant={(personId) =>
                actions.toggleSplitParticipant(charge.id, personId)
              }
              onRemove={() => actions.removeSplitCharge(charge.id)}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => actions.addGlobalCharge()}>
          <Plus size={16} aria-hidden="true" />
          Global cost
        </Button>
        <Button onClick={() => actions.addSplitCharge()}>
          <Plus size={16} aria-hidden="true" />
          Split between N
        </Button>
      </div>
    </Disclosure>
  );
}
