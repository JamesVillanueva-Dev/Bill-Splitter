import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * @import { ReactNode } from 'react'
 */

/**
 * A settings panel collapsed to one row that states its own value.
 *
 * The `summary` is not decoration — it is the contract that makes collapsing
 * safe. A row reading only "Tip" forces a tap to answer "did I set a tip?", and
 * a setting that is active while invisible is how people stop trusting the
 * total. Callers must therefore surface any non-default choice in `summary`
 * (ADR-016).
 *
 * Open state is component state, so it survives every edit the user makes to
 * the bill — the panel stays mounted while they type. It is deliberately not
 * persisted: it is a view preference, and putting it in the bill would mean a
 * schema migration for something that does not affect a single number.
 *
 * @param {Object} props
 * @param {string} props.label Short name of the setting, e.g. "Tax".
 * @param {string} props.summary Its current value in words, e.g. "8.75% · $2.63".
 * @param {ReactNode} props.children The controls, rendered only when open.
 * @param {boolean} [props.defaultOpen=false]
 * @param {'default' | 'warn'} [props.tone='default'] `warn` marks a value that
 *   needs attention, alongside the words in `summary`.
 * @returns {import('react').ReactElement}
 */
export function Disclosure({
  label,
  summary,
  children,
  defaultOpen = false,
  tone = 'default',
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="tap-target flex w-full items-center gap-2 rounded-md px-1 text-left transition-colors hover:bg-surface-2"
      >
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">
          {label}
        </span>
        <span
          className={`tnum ml-auto truncate text-sm ${
            tone === 'warn' ? 'text-warn' : 'text-text'
          }`}
        >
          {summary}
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-(--motion-fast) ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 px-1 pt-3 pb-1">
          {children}
        </div>
      )}
    </div>
  );
}
