import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PersonChip } from './PersonChip.jsx';
import { Button } from './ui/Button.jsx';

/**
 * Add, rename, and remove the people splitting the bill.
 *
 * Inline on the editor screen rather than a separate page — adding people is the
 * first thing a user does and must not cost a navigation (wireframe 03).
 *
 * One strip: the label, the people, and the field that adds the next one, all
 * flowing together. Removal lives inside the rename state rather than beside
 * every chip, because a permanent delete button per person doubled the width of
 * each chip and put a destructive control one mis-tap from the name it deletes
 * (ADR-019).
 *
 * @param {Object} props
 * @param {import('../domain/types.js').Person[]} props.people
 * @param {(name: string) => void} props.onAdd
 * @param {(personId: string, name: string) => void} props.onRename
 * @param {(personId: string) => void} props.onRemove
 * @returns {import('react').ReactElement}
 */
export function PersonManager({ people, onAdd, onRename, onRemove }) {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState(/** @type {string | null} */ (null));
  const [editDraft, setEditDraft] = useState('');
  const inputRef = useRef(/** @type {HTMLInputElement | null} */ (null));

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault();
    onAdd(draft);
    setDraft('');
    // Keep focus so the next name can be typed straight away (US-04).
    inputRef.current?.focus();
  };

  const commitRename = () => {
    if (editingId) onRename(editingId, editDraft);
    setEditingId(null);
  };

  return (
    <section
      aria-labelledby="people-heading"
      className="rounded-lg border border-border bg-surface p-2"
    >
      <div className="flex flex-wrap items-center gap-1">
        <h2
          id="people-heading"
          className="pl-1 text-xs font-semibold tracking-wide text-muted uppercase"
        >
          People
        </h2>
        <span className="tnum pr-1 text-xs text-faint">{people.length}</span>

        {people.map((person) =>
          editingId === person.id ? (
            <span key={person.id} className="flex items-center gap-1">
              <input
                autoFocus
                aria-label={`Rename ${person.name || 'person'}`}
                value={editDraft}
                onChange={(event) => setEditDraft(event.target.value)}
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitRename();
                  if (event.key === 'Escape') setEditingId(null);
                }}
                className="tap-target w-28 rounded-md border border-accent bg-surface px-2 text-sm text-text focus:outline-none"
              />
              <button
                type="button"
                // onMouseDown, not onClick: the rename field commits on blur,
                // which would unmount this button before the click landed.
                onMouseDown={(event) => {
                  event.preventDefault();
                  onRemove(person.id);
                  setEditingId(null);
                }}
                aria-label={`Remove ${person.name || 'Unnamed'}`}
                className="tap-target flex items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </span>
          ) : (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                setEditingId(person.id);
                setEditDraft(person.name);
              }}
              aria-label={`Rename ${person.name || 'Unnamed'}`}
              className="tap-target flex items-center rounded-full px-1 transition-colors hover:bg-surface-2"
            >
              <PersonChip person={person} showName size="sm" />
            </button>
          ),
        )}

        <form onSubmit={submit} className="flex min-w-36 flex-1 gap-1">
          <input
            ref={inputRef}
            aria-label="Add a person by name"
            placeholder="Add a name…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="tap-target min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-text placeholder:text-faint hover:border-border-strong focus:border-accent focus:outline-none"
          />
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      </div>

      {people.length === 0 && (
        <p className="px-1 pt-2 text-sm text-muted">Who&apos;s splitting this bill?</p>
      )}
    </section>
  );
}
