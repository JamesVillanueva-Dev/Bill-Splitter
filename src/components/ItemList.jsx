import { Plus, Receipt } from 'lucide-react';
import { ItemRow } from './ItemRow.jsx';
import { Button } from './ui/Button.jsx';

/**
 * @import { LineItem, Person } from '../domain/types.js'
 * @import { ItemSplit } from '../domain/split.js'
 * @import { ItemRowActions } from './ItemRow.jsx'
 */

/**
 * The receipt.
 *
 * @param {Object} props
 * @param {LineItem[]} props.items
 * @param {Person[]} props.people
 * @param {ItemSplit[]} props.splits One per item, in the same order.
 * @param {() => void} props.onAdd
 * @param {(itemId: string) => ItemRowActions} props.makeActions Builds the
 *   action set for one row, so this component stays free of store wiring.
 * @param {string | null} [props.focusItemId] The row that was just added, which
 *   takes the cursor as it mounts.
 * @returns {import('react').ReactElement}
 */
export function ItemList({ items, people, splits, onAdd, makeActions, focusItemId }) {
  return (
    <section
      aria-labelledby="items-heading"
      className="rounded-lg border border-border bg-surface"
    >
      <div className="flex items-baseline justify-between border-b border-border px-3 py-1.5">
        <h2
          id="items-heading"
          className="text-xs font-semibold tracking-wide text-muted uppercase"
        >
          Items
        </h2>
        <span className="tnum text-xs text-faint">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <Receipt size={28} className="mx-auto mb-3 text-faint" aria-hidden="true" />
          <p className="mb-1 text-sm font-medium text-text">
            Nothing on the receipt yet.
          </p>
          <p className="mx-auto mb-4 max-w-xs text-sm text-muted">
            Add each line as it&apos;s printed — &ldquo;3 × Taco $4.50&rdquo; is one
            item with quantity 3.
          </p>
          <Button variant="primary" onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            Add the first item
          </Button>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {items.map((item, index) => (
              <ItemRow
                key={item.id}
                item={item}
                people={people}
                split={splits[index]}
                actions={makeActions(item.id)}
                autoFocus={item.id === focusItemId}
              />
            ))}
          </ul>
          <div className="border-t border-border p-2">
            <Button variant="secondary" fullWidth onClick={onAdd}>
              <Plus size={16} aria-hidden="true" />
              Add item
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
