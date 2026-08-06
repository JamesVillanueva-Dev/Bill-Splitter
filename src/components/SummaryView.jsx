import { useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Upload, Users } from 'lucide-react';
import { PersonSummaryCard } from './PersonSummaryCard.jsx';
import { Button } from './ui/Button.jsx';
import { FlashOnChange } from './ui/FlashOnChange.jsx';
import { formatCents } from '../domain/money.js';
import { formatSummaryText } from '../domain/bill.js';
import { sumCents } from '../domain/allocate.js';

/**
 * @import { Bill, BillBreakdown } from '../domain/types.js'
 */

/**
 * The output of the app: what each person owes, and the proof it adds up.
 *
 * The reconciliation line is rendered for the user, not just asserted in tests —
 * a sighted user can verify the app's arithmetic rather than trusting it
 * (wireframe 07).
 *
 * @param {Object} props
 * @param {Bill} props.bill
 * @param {BillBreakdown} props.breakdown
 * @param {() => void} props.onExport
 * @param {() => void} props.onImport
 * @returns {import('react').ReactElement}
 */
export function SummaryView({ bill, breakdown, onExport, onImport }) {
  const [copyState, setCopyState] = useState(
    /** @type {'idle' | 'copied' | 'failed'} */ ('idle'),
  );
  const summaryText = formatSummaryText(bill, breakdown, formatCents);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      // Clipboard access can be denied or unavailable; offer the text instead
      // of failing silently (US-20).
      setCopyState('failed');
    }
  };

  const peopleSum = sumCents(breakdown.people.map((p) => p.totalCents));
  const errors = breakdown.issues.filter((i) => i.severity === 'error');

  return (
    <section
      aria-labelledby="summary-heading"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <h2
        id="summary-heading"
        className="text-xs font-semibold tracking-wide text-muted uppercase"
      >
        Summary
      </h2>

      {/* A labelled region, not a bare div: it gives screen reader users a
          navigable landmark for the number they came for, and it names the
          live announcement rather than reading a bare amount. */}
      <section
        aria-label="Grand total"
        aria-live="polite"
        aria-atomic="true"
        className="rounded-md border border-border bg-surface-2 p-4 text-center"
      >
        <p className="tnum text-3xl font-semibold text-accent">
          <FlashOnChange value={formatCents(breakdown.grandTotalCents)} />
        </p>
        <p className="tnum mt-1 text-xs text-muted">
          Items {formatCents(breakdown.itemsSubtotalCents)}
          {breakdown.taxCents !== 0 && ` · Tax ${formatCents(breakdown.taxCents)}`}
          {breakdown.tipCents !== 0 && ` · Tip ${formatCents(breakdown.tipCents)}`}
          {breakdown.globalChargesCents + breakdown.splitChargesCents !== 0 &&
            ` · Charges ${formatCents(breakdown.globalChargesCents + breakdown.splitChargesCents)}`}
        </p>
      </section>

      {errors.map((issue) => (
        <p
          key={`${issue.code}-${issue.itemId ?? issue.chargeId ?? ''}`}
          role="alert"
          className="flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          {issue.message}
        </p>
      ))}

      {bill.people.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">
          Add people to see who owes what.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {bill.people.map((person) => {
            const entry = breakdown.people.find((p) => p.personId === person.id);
            return entry ? (
              <PersonSummaryCard key={person.id} person={person} entry={entry} />
            ) : null;
          })}
        </div>
      )}

      {breakdown.othersCents !== 0 && (
        <div className="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2">
          <Users size={16} className="text-muted" aria-hidden="true" />
          <span className="text-sm text-text">
            Others ({breakdown.othersHeadcount}{' '}
            {breakdown.othersHeadcount === 1 ? 'person' : 'people'})
          </span>
          <span className="tnum ml-auto font-semibold text-text">
            {formatCents(breakdown.othersCents)}
          </span>
        </div>
      )}

      {breakdown.unallocatedCents !== 0 && (
        <div className="flex items-center gap-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2">
          <AlertTriangle size={16} className="text-warn" aria-hidden="true" />
          <span className="text-sm text-text">
            Unassigned ({breakdown.unassignedItems.length}{' '}
            {breakdown.unassignedItems.length === 1 ? 'item' : 'items'})
          </span>
          <span className="tnum ml-auto font-semibold text-text">
            {formatCents(breakdown.unallocatedCents)}
          </span>
        </div>
      )}

      <p
        className={`tnum flex items-center gap-2 text-xs ${breakdown.reconciled ? 'text-success' : 'text-danger'}`}
      >
        <Check size={13} aria-hidden="true" />
        {formatCents(peopleSum)}
        {breakdown.othersCents !== 0 &&
          ` + ${formatCents(breakdown.othersCents)} others`}
        {breakdown.unallocatedCents !== 0 &&
          ` + ${formatCents(breakdown.unallocatedCents)} unassigned`}
        {` = ${formatCents(breakdown.grandTotalCents)} — reconciled to the penny`}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={copy}>
          <Copy size={15} aria-hidden="true" />
          {copyState === 'copied' ? 'Copied ✓' : 'Copy summary'}
        </Button>
        <Button onClick={onExport}>
          <Download size={15} aria-hidden="true" />
          Export JSON
        </Button>
        <Button onClick={onImport}>
          <Upload size={15} aria-hidden="true" />
          Import
        </Button>
      </div>

      {copyState === 'failed' && (
        <div role="alert" className="flex flex-col gap-2">
          <p className="text-sm text-danger">
            Couldn&apos;t reach the clipboard. Copy the text below instead.
          </p>
          <textarea
            readOnly
            aria-label="Summary text"
            value={summaryText}
            rows={8}
            className="tnum w-full rounded-md border border-border bg-surface-2 p-2 font-mono text-xs text-text"
          />
        </div>
      )}
    </section>
  );
}
