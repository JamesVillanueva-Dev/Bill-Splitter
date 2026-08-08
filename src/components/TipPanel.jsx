import { useId } from 'react';
import { Info } from 'lucide-react';
import { MoneyInput } from './ui/MoneyInput.jsx';
import { PercentInput } from './ui/PercentInput.jsx';
import { SegmentedControl } from './ui/SegmentedControl.jsx';
import { Button } from './ui/Button.jsx';
import { Disclosure } from './ui/Disclosure.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { BillBreakdown, SimpleAllocation, TipConfig } from '../domain/types.js'
 */

const PRESETS = [15, 18, 20, 25];

const BASES = /** @type {Array<{value: 'pretax'|'posttax', label: string}>} */ ([
  { value: 'pretax', label: 'Pre-tax subtotal' },
  { value: 'posttax', label: 'Post-tax total' },
]);

const ALLOCATIONS = /** @type {Array<{value: SimpleAllocation, label: string}>} */ ([
  { value: 'proportional', label: 'Proportional' },
  { value: 'even', label: 'Even' },
]);

/**
 * Describe the tip in one line, including every choice that is not the default.
 *
 * A post-tax basis or an even split changes what people owe, so hiding it
 * behind a closed panel would be hiding a reason the numbers look wrong.
 *
 * @param {TipConfig} tip
 * @param {number} tipCents
 * @returns {string}
 */
function summarise(tip, tipCents) {
  const unset = tipCents === 0 && tip.percent === 0 && tip.flatCents === 0;
  return [
    ...(unset
      ? ['None']
      : [
          tip.kind === 'percent' && tip.percent > 0 ? `${tip.percent}%` : 'flat',
          formatCents(tipCents),
        ]),
    tip.basis === 'posttax' ? 'post-tax' : null,
    tip.allocation === 'even' ? 'split evenly' : null,
    tip.roundToCents > 0 ? `rounds up to ${formatCents(tip.roundToCents)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Gratuity controls: presets, custom percentage, flat amount, and round-up.
 *
 * @param {Object} props
 * @param {TipConfig} props.tip
 * @param {BillBreakdown} props.breakdown
 * @param {(percent: number) => void} props.onPercentChange
 * @param {(cents: number) => void} props.onFlatChange
 * @param {(basis: 'pretax' | 'posttax') => void} props.onBasisChange
 * @param {(allocation: SimpleAllocation) => void} props.onAllocationChange
 * @param {(cents: number) => void} props.onRoundingChange
 * @returns {import('react').ReactElement}
 */
export function TipPanel({
  tip,
  breakdown,
  onPercentChange,
  onFlatChange,
  onBasisChange,
  onAllocationChange,
  onRoundingChange,
}) {
  const tooltipId = useId();
  const isPercent = tip.kind === 'percent';

  return (
    <Disclosure label="Tip" summary={summarise(tip, breakdown.tipCents)}>
      <div className="flex flex-wrap gap-1">
        {PRESETS.map((percent) => {
          const active = isPercent && tip.percent === percent;
          return (
            <button
              key={percent}
              type="button"
              aria-pressed={active}
              onClick={() => onPercentChange(percent)}
              className={[
                'tap-target flex-1 rounded-md border px-3 text-sm font-medium transition-colors',
                active
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-border bg-surface text-text hover:bg-surface-2',
              ].join(' ')}
            >
              {percent}%{active ? ' •' : ''}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <PercentInput
          label="Custom percent"
          value={isPercent ? tip.percent : 0}
          onChange={onPercentChange}
          dimmed={!isPercent}
        />

        <span aria-hidden="true" className="pb-3 text-xs text-muted">
          or
        </span>

        <MoneyInput
          label="Flat amount"
          valueCents={tip.flatCents}
          onChangeCents={onFlatChange}
          className={`w-32 ${isPercent ? 'opacity-50' : ''}`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">Round total up to</span>
        {[500, 1000].map((step) => (
          <Button
            key={step}
            size="sm"
            variant={tip.roundToCents === step ? 'primary' : 'secondary'}
            aria-pressed={tip.roundToCents === step}
            onClick={() => onRoundingChange(tip.roundToCents === step ? 0 : step)}
          >
            {formatCents(step)}
          </Button>
        ))}
        {breakdown.roundingAdjustmentCents > 0 && (
          <span className="tnum text-xs text-muted">
            +{formatCents(breakdown.roundingAdjustmentCents)} added
          </span>
        )}
        {tip.roundToCents > 0 && breakdown.roundingAdjustmentCents === 0 && (
          <span className="text-xs text-muted">
            already {formatCents(breakdown.grandTotalCents)}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted uppercase">
          Basis
          <button
            type="button"
            aria-label="Why pre-tax?"
            aria-describedby={tooltipId}
            className="rounded-full text-muted hover:text-text"
          >
            <Info size={13} aria-hidden="true" />
          </button>
        </span>
        <SegmentedControl
          hideLegend
          legend="Tip basis"
          name="tip-basis"
          value={tip.basis}
          options={BASES}
          onChange={onBasisChange}
        />
        <p id={tooltipId} className="text-xs text-muted">
          Tipping on the pre-tax subtotal is the conventional and fairer choice — a
          post-tax tip means tipping on the sales tax as well as the food.
        </p>
      </div>

      <SegmentedControl
        legend="Tip allocation"
        name="tip-allocation"
        value={tip.allocation}
        options={ALLOCATIONS}
        onChange={onAllocationChange}
      />
    </Disclosure>
  );
}
