import { MoneyInput } from './ui/MoneyInput.jsx';
import { PercentInput } from './ui/PercentInput.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';
import { rateFromAmount } from '../domain/money.js';

/**
 * @import { SimpleAllocation, TaxConfig } from '../domain/types.js'
 */

const ALLOCATIONS = /** @type {Array<{value: SimpleAllocation, label: string}>} */ ([
  { value: 'proportional', label: 'Proportional' },
  { value: 'even', label: 'Even' },
]);

/**
 * Tax entry, as a rate or as the flat figure printed on the receipt.
 *
 * The two fields are one value with two representations. The displayed rate is
 * derived from the amount whenever the amount is pinned, so the pair can never
 * drift apart, and the typed amount always wins — it came off the receipt, so
 * re-deriving it from a rounded rate could move it by a cent (ADR-009).
 *
 * @param {Object} props
 * @param {TaxConfig} props.tax
 * @param {number} props.taxCents The resolved amount from the breakdown.
 * @param {number} props.itemsSubtotalCents
 * @param {(rate: number) => void} props.onRateChange
 * @param {(cents: number) => void} props.onAmountChange
 * @param {(allocation: SimpleAllocation) => void} props.onAllocationChange
 * @returns {import('react').ReactElement}
 */
export function TaxPanel({
  tax,
  taxCents,
  itemsSubtotalCents,
  onRateChange,
  onAmountChange,
  onAllocationChange,
}) {
  const displayedRate =
    tax.pinned === 'amount'
      ? rateFromAmount(taxCents, itemsSubtotalCents)
      : tax.ratePercent;

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Tax</h3>

      <div className="flex flex-wrap items-end gap-3">
        <PercentInput
          label="Rate, percent"
          value={displayedRate}
          onChange={onRateChange}
        />

        <span aria-hidden="true" className="pb-3 text-muted">
          ⇄
        </span>

        <MoneyInput
          label="Amount from the receipt"
          valueCents={taxCents}
          onChangeCents={onAmountChange}
          className="w-32"
        />
      </div>

      <SegmentedControl
        legend="Tax allocation"
        name="tax-allocation"
        value={tax.allocation}
        options={ALLOCATIONS}
        onChange={onAllocationChange}
      />
      <p className="text-xs text-muted">
        {tax.allocation === 'proportional'
          ? 'Weighted by what each person ordered — someone who drank water pays no tax.'
          : 'The same amount of tax for everyone on the bill.'}
      </p>
    </div>
  );
}
