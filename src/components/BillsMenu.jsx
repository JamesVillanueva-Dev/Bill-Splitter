import { Copy, Plus, Trash2 } from 'lucide-react';
import { Dialog } from './ui/Dialog.jsx';
import { Button } from './ui/Button.jsx';
import { formatCents } from '../domain/money.js';
import { computeBill } from '../domain/bill.js';

/**
 * @import { Bill } from '../domain/types.js'
 */

/**
 * The saved-bills list: create, switch, duplicate, delete.
 *
 * @param {Object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {Bill[]} props.bills Already sorted, newest first.
 * @param {string} props.activeBillId
 * @param {import('../store/useBillStore.js').BillActions} props.actions
 * @returns {import('react').ReactElement}
 */
export function BillsMenu({ open, onClose, bills, activeBillId, actions }) {
  return (
    <Dialog open={open} onClose={onClose} title="Your bills">
      <ul className="mb-4 flex flex-col gap-2">
        {bills.map((bill) => {
          const total = computeBill(bill).grandTotalCents;
          const isActive = bill.id === activeBillId;
          return (
            <li
              key={bill.id}
              className={`flex items-center gap-2 rounded-md border p-2 ${
                isActive ? 'border-accent bg-accent-soft' : 'border-border'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  actions.selectBill(bill.id);
                  onClose();
                }}
                className="tap-target min-w-0 flex-1 rounded-sm px-2 text-left"
              >
                <span className="block truncate font-medium text-text">
                  {bill.name || 'Untitled bill'}
                </span>
                <span className="tnum block text-xs text-muted">
                  {new Date(bill.updatedAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  · {formatCents(total)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => actions.duplicateBillById(bill.id)}
                aria-label={`Duplicate ${bill.name || 'Untitled bill'}`}
                className="tap-target flex items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <Copy size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => actions.deleteBill(bill.id)}
                aria-label={`Delete ${bill.name || 'Untitled bill'}`}
                className="tap-target flex items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mb-3 text-xs text-muted">
        Bills you create are saved here automatically.
      </p>

      <Button
        variant="primary"
        fullWidth
        onClick={() => {
          actions.newBill();
          onClose();
        }}
      >
        <Plus size={16} aria-hidden="true" />
        New bill
      </Button>
    </Dialog>
  );
}
