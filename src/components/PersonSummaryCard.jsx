import { useId, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { formatCents } from '../domain/money.js';

/**
 * @import { Person, PersonBreakdown } from '../domain/types.js'
 */

/**
 * One person's total, expandable into the itemised breakdown behind it.
 *
 * The breakdown is a `<dl>` so a screen reader reads each label with its amount
 * as a pair, rather than as two unrelated columns (wireframe 07).
 *
 * @param {Object} props
 * @param {Person} props.person
 * @param {PersonBreakdown} props.entry
 * @returns {import('react').ReactElement}
 */
export function PersonSummaryCard({ person, entry }) {
  const [expanded, setExpanded] = useState(false);
  const regionId = useId();
  const negative = entry.totalCents < 0;

  return (
    <div className="rounded-md border border-border bg-surface">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={regionId}
        onClick={() => setExpanded((open) => !open)}
        className="tap-target flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-2"
      >
        <PersonChip person={person} showName size="sm" />
        <span
          className={`tnum ml-auto text-base font-semibold ${negative ? 'text-danger' : 'text-text'}`}
        >
          {formatCents(entry.totalCents)}
        </span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-(--motion-fast) ${expanded ? 'rotate-90' : ''}`}
        />
      </button>

      {expanded && (
        <div id={regionId} className="border-t border-border px-3 py-2">
          {entry.lines.length === 0 ? (
            <p className="py-1 text-sm text-muted">Nothing assigned yet.</p>
          ) : (
            <dl className="flex flex-col gap-1">
              {entry.lines.map((line, index) => (
                <div
                  key={`${line.sourceId}-${index}`}
                  className="flex items-baseline gap-2 text-sm"
                >
                  <dt className="min-w-0 flex-1 truncate text-muted">
                    {line.label}
                    {line.detail && (
                      <span className="ml-1 text-xs text-faint">({line.detail})</span>
                    )}
                  </dt>
                  <dd
                    className={`tnum shrink-0 ${line.amountCents < 0 ? 'text-danger' : 'text-text'}`}
                  >
                    {formatCents(line.amountCents)}
                  </dd>
                </div>
              ))}
              <div className="mt-1 flex items-baseline gap-2 border-t border-border pt-1 text-sm font-semibold">
                <dt className="flex-1 text-text">Total</dt>
                <dd className="tnum text-text">{formatCents(entry.totalCents)}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
