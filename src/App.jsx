import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { useBillStore } from './store/useBillStore.js';
import {
  selectActiveBill,
  selectBreakdownFor,
  sortBillsByRecency,
} from './store/selectors.js';
import { useTheme } from './hooks/useTheme.js';
import { useBillFile } from './hooks/useBillFile.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { BillHeader } from './components/BillHeader.jsx';
import { PersonManager } from './components/PersonManager.jsx';
import { ItemList } from './components/ItemList.jsx';
import { TaxPanel } from './components/TaxPanel.jsx';
import { TipPanel } from './components/TipPanel.jsx';
import { ExtraChargesPanel } from './components/ExtraChargesPanel.jsx';
import { SummaryView } from './components/SummaryView.jsx';
import { StickyTotalBar } from './components/StickyTotalBar.jsx';
import { UnassignedBanner } from './components/UnassignedBanner.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { BillsMenu } from './components/BillsMenu.jsx';
import { Toast } from './components/ui/Toast.jsx';
import { Button } from './components/ui/Button.jsx';

/**
 * Application root: composes the editor and the results, and wires the store to
 * the components. All state lives in the store; this holds only UI-local
 * concerns (which dialog is open).
 *
 * @returns {import('react').ReactElement}
 */
export default function App() {
  const bill = useBillStore(selectActiveBill);
  const pendingUndo = useBillStore((state) => state.pendingUndo);
  const allBills = useBillStore((state) => state.bills);
  const store = useBillStore();
  const bills = useMemo(() => sortBillsByRecency(allBills), [allBills]);
  const breakdown = selectBreakdownFor(bill);

  const { theme, toggleTheme } = useTheme();
  const [billsOpen, setBillsOpen] = useState(false);

  const applyImport = useCallback(
    (/** @type {unknown} */ raw) => store.importBill(raw),
    [store],
  );
  const {
    exportBill,
    requestImport,
    inputRef,
    onFileChange,
    importError,
    clearImportError,
  } = useBillFile(applyImport);

  /** @type {(itemId: string) => import('./components/ItemRow.jsx').ItemRowActions} */
  const makeItemActions = useCallback(
    (itemId) => ({
      update: (patch) => store.updateItem(itemId, patch),
      toggleAssignee: (personId) => store.toggleAssignee(itemId, personId),
      toggleAssignAll: () => store.toggleAssignAll(itemId),
      setSplitMode: (mode) => store.setItemSplitMode(itemId, mode),
      setShare: (personId, shares) => store.setItemShare(itemId, personId, shares),
      setExact: (personId, cents) => store.setItemExact(itemId, personId, cents),
      remove: () => store.removeItem(itemId),
    }),
    [store],
  );

  const jumpToSummary = useCallback(() => {
    document.getElementById('summary')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const focusPersonField = useCallback(() => {
    /** @type {HTMLInputElement | null} */
    const field = document.querySelector('input[aria-label="Add a person by name"]');
    field?.focus();
  }, []);

  // Put the cursor straight into the row that was just created, so adding a
  // line and typing it are one motion rather than two.
  const [focusItemId, setFocusItemId] = useState(/** @type {string | null} */ (null));
  const addItem = useCallback(() => setFocusItemId(store.addItem()), [store]);

  useKeyboardShortcuts({
    onAddItem: addItem,
    onFocusPerson: focusPersonField,
    onToggleTheme: toggleTheme,
    onJumpToSummary: jumpToSummary,
  });

  const isEmpty = bill.people.length === 0 && bill.items.length === 0;

  return (
    <div className="min-h-dvh">
      <a
        href="#items-heading"
        className="sr-only-focusable absolute top-2 left-2 z-50 rounded-md border border-border bg-surface px-3 py-2 text-sm"
      >
        Skip to the receipt
      </a>

      <div className="mx-auto max-w-3xl px-3 py-2 lg:max-w-6xl lg:px-4">
        <div className="lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
          {/* gap-2 between blocks, not gap-4: the cards already carry a 1px
              border, so the space between them was doing the same job twice. */}
          <main className="flex min-w-0 flex-col gap-2">
            <BillHeader
              name={bill.name}
              mode={bill.mode}
              onNameChange={store.setBillName}
              onModeChange={store.setMode}
              theme={theme}
              onToggleTheme={toggleTheme}
              onOpenBills={() => setBillsOpen(true)}
            />

            <UnassignedBanner
              items={breakdown.unassignedItems}
              amountCents={breakdown.unassignedCents}
            />

            {importError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger"
              >
                <AlertTriangle
                  size={15}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="flex-1">{importError}</span>
                <button type="button" onClick={clearImportError} aria-label="Dismiss">
                  ×
                </button>
              </p>
            )}

            {isEmpty && <EmptyState />}

            {/* Rendered in one fixed position regardless of `isEmpty`, so
                adding the first person does not remount it and steal focus. */}
            <PersonManager
              people={bill.people}
              onAdd={store.addPerson}
              onRename={store.renamePerson}
              onRemove={store.removePerson}
            />

            {!isEmpty && (
              <ItemList
                items={bill.items}
                people={bill.people}
                splits={breakdown.itemSplits}
                onAdd={addItem}
                makeActions={makeItemActions}
                focusItemId={focusItemId}
              />
            )}

            {isEmpty && (
              <Button variant="secondary" fullWidth onClick={addItem}>
                <Plus size={16} aria-hidden="true" />
                Add an item
              </Button>
            )}

            {/* Tax, tip and charges are one card of collapsed rows. Each states
                its own value, so the card answers "what is being added to this
                bill?" in three lines instead of three expanded panels. */}
            <section
              aria-labelledby="settings-heading"
              className="divide-y divide-border rounded-lg border border-border bg-surface px-2"
            >
              <h2 id="settings-heading" className="sr-only">
                Tax, tip and extra charges
              </h2>
              <TaxPanel
                tax={bill.tax}
                taxCents={breakdown.taxCents}
                itemsSubtotalCents={breakdown.itemsSubtotalCents}
                onRateChange={store.setTaxRate}
                onAmountChange={store.setTaxAmount}
                onAllocationChange={store.setTaxAllocation}
              />
              {bill.mode === 'restaurant' && (
                <TipPanel
                  tip={bill.tip}
                  breakdown={breakdown}
                  onPercentChange={store.setTipPercent}
                  onFlatChange={store.setTipFlat}
                  onBasisChange={store.setTipBasis}
                  onAllocationChange={store.setTipAllocation}
                  onRoundingChange={store.setTipRounding}
                />
              )}
              <ExtraChargesPanel
                globalCharges={bill.globalCharges}
                splitCharges={bill.splitCharges}
                people={bill.people}
                breakdown={breakdown}
                actions={store}
              />
            </section>
          </main>

          <aside id="summary" className="mt-2 min-w-0 lg:mt-0">
            <div className="lg:sticky lg:top-4">
              <SummaryView
                bill={bill}
                breakdown={breakdown}
                onExport={() => exportBill(bill)}
                onImport={requestImport}
              />
            </div>
          </aside>
        </div>
      </div>

      <StickyTotalBar
        totalCents={breakdown.grandTotalCents}
        unassignedCount={breakdown.unassignedItems.length}
        onJumpToSummary={jumpToSummary}
        canSplit={bill.people.length > 0}
      />

      {pendingUndo && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 lg:bottom-6">
          <Toast
            message={pendingUndo.message}
            actionLabel="Undo"
            onAction={store.undoLastDelete}
            onDismiss={store.dismissUndo}
          />
        </div>
      )}

      <BillsMenu
        open={billsOpen}
        onClose={() => setBillsOpen(false)}
        bills={bills}
        activeBillId={bill.id}
        actions={store}
      />

      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        onChange={onFileChange}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
      />
    </div>
  );
}
