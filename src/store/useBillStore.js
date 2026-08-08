/**
 * @file The application store.
 *
 * Deliberately thin. It holds input data and calls into `src/domain/` for
 * anything derived; it does no arithmetic of its own. Totals are never stored —
 * they are computed on read by a memoized selector (ADR-012), which makes stale
 * derived state structurally impossible.
 *
 * @import { Bill, GlobalCharge, LineItem, SimpleAllocation, SplitCharge, SplitMode } from '../domain/types.js'
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createBill,
  createGlobalCharge,
  createItem,
  createPerson,
  createSplitCharge,
  duplicateBill,
  nextPersonColor,
  normalizeBill,
} from '../domain/factories.js';

/**
 * Current persisted schema version. Bump this and add a `migrate` branch
 * whenever the shape of a stored bill changes.
 */
export const SCHEMA_VERSION = 1;

/** `localStorage` key holding the persisted store. */
export const STORAGE_KEY = 'bill-splitter-state';

/**
 * What a delete put aside so it can be undone (ADR-014).
 *
 * @typedef {Object} PendingUndo
 * @property {string} id Identifies this undo, so a later toast cannot revert an
 *   earlier one.
 * @property {string} message What to show in the toast.
 * @property {Bill} snapshot The bill exactly as it was before the delete.
 */

/**
 * @typedef {Object} BillStoreState
 * @property {Bill[]} bills Every saved bill.
 * @property {string} activeBillId Which bill the editor is showing.
 * @property {PendingUndo | null} pendingUndo The most recent undoable delete.
 */

/**
 * Every mutation the UI can perform.
 *
 * Declared as a named type so components can accept a typed action bag rather
 * than an untyped object — without it, a typo in an action name inside a
 * component is only discovered by clicking the button.
 *
 * @typedef {Object} BillActions
 * @property {(name: string) => void} setBillName
 * @property {(mode: import('../domain/types.js').BillMode) => void} setMode
 * @property {() => void} newBill
 * @property {(billId: string) => void} selectBill
 * @property {(billId: string) => void} duplicateBillById
 * @property {(billId: string) => void} deleteBill
 * @property {(name: string) => void} addPerson
 * @property {(personId: string, name: string) => void} renamePerson
 * @property {(personId: string) => void} removePerson
 * @property {(overrides?: Partial<LineItem>) => string} addItem
 * @property {(itemId: string, patch: Partial<LineItem>) => void} updateItem
 * @property {(itemId: string) => void} removeItem
 * @property {(itemId: string, personId: string) => void} toggleAssignee
 * @property {(itemId: string) => void} toggleAssignAll
 * @property {(itemId: string, splitMode: SplitMode) => void} setItemSplitMode
 * @property {(itemId: string, personId: string, shares: number) => void} setItemShare
 * @property {(itemId: string, personId: string, cents: number) => void} setItemExact
 * @property {(overrides?: Partial<GlobalCharge>) => void} addGlobalCharge
 * @property {(chargeId: string, patch: Partial<GlobalCharge>) => void} updateGlobalCharge
 * @property {(chargeId: string, personId: string, shares: number) => void} setGlobalChargeShare
 * @property {(chargeId: string) => void} removeGlobalCharge
 * @property {(overrides?: Partial<SplitCharge>) => void} addSplitCharge
 * @property {(chargeId: string, patch: Partial<SplitCharge>) => void} updateSplitCharge
 * @property {(chargeId: string, personId: string) => void} toggleSplitParticipant
 * @property {(chargeId: string) => void} removeSplitCharge
 * @property {(ratePercent: number) => void} setTaxRate
 * @property {(amountCents: number) => void} setTaxAmount
 * @property {(allocation: SimpleAllocation) => void} setTaxAllocation
 * @property {(percent: number) => void} setTipPercent
 * @property {(flatCents: number) => void} setTipFlat
 * @property {(basis: 'pretax' | 'posttax') => void} setTipBasis
 * @property {(allocation: SimpleAllocation) => void} setTipAllocation
 * @property {(roundToCents: number) => void} setTipRounding
 * @property {(raw: unknown) => boolean} importBill
 * @property {() => void} undoLastDelete
 * @property {() => void} dismissUndo
 * @property {() => void} resetAll
 */

/**
 * @typedef {BillStoreState & BillActions} BillStore
 */

/**
 * Apply a function to the active bill, refreshing `updatedAt`.
 *
 * Every mutation goes through here, so there is exactly one place that knows how
 * to find the active bill and one place that stamps the modification time.
 *
 * @param {(bill: Bill) => Bill} updater
 * @returns {(state: BillStoreState) => Partial<BillStoreState>}
 */
function updateActive(updater) {
  return (state) => ({
    bills: state.bills.map((bill) =>
      bill.id === state.activeBillId
        ? { ...updater(bill), updatedAt: Date.now() }
        : bill,
    ),
  });
}

/**
 * Remove a person id from every place a bill can reference one.
 *
 * Item assignees, per-item share weights and exact amounts, global-charge share
 * maps, and split-charge participant lists. Missing any one of them would leave
 * a share allocated to somebody who is no longer on the bill (US-05).
 *
 * @param {Bill} bill
 * @param {string} personId
 * @returns {Bill}
 */
function detachPerson(bill, personId) {
  /**
   * @param {Record<string, number>} record
   * @returns {Record<string, number>}
   */
  const without = (record) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => id !== personId));

  return {
    ...bill,
    people: bill.people.filter((p) => p.id !== personId),
    items: bill.items.map((item) => ({
      ...item,
      assigneeIds: item.assigneeIds.filter((id) => id !== personId),
      shares: without(item.shares),
      exactCents: without(item.exactCents),
    })),
    globalCharges: bill.globalCharges.map((charge) => ({
      ...charge,
      shares: without(charge.shares),
    })),
    splitCharges: bill.splitCharges.map((charge) => ({
      ...charge,
      participantIds: charge.participantIds.filter((id) => id !== personId),
    })),
  };
}

/**
 * @param {Bill} bill
 * @param {string} itemId
 * @param {(item: LineItem) => LineItem} updater
 * @returns {Bill}
 */
function mapItem(bill, itemId, updater) {
  return {
    ...bill,
    items: bill.items.map((item) => (item.id === itemId ? updater(item) : item)),
  };
}

/**
 * The initial state for a first-time visitor: one empty bill, ready to type into.
 *
 * @returns {BillStoreState}
 */
function initialState() {
  const bill = createBill();
  return { bills: [bill], activeBillId: bill.id, pendingUndo: null };
}

/**
 * Migrate a persisted payload to the current schema version.
 *
 * Runs before the store hydrates. Anything it cannot interpret is repaired by
 * `normalizeBill` rather than thrown away, and an unrecoverable payload falls
 * back to a fresh bill so the app always boots (ADR-013).
 *
 * @param {unknown} persisted Whatever was in `localStorage`.
 * @param {number} version The version it was written with.
 * @returns {BillStoreState}
 *
 * @example
 * migrate({ bills: [legacyBill] }, 0); // → normalised v1 state
 */
export function migrate(persisted, version) {
  if (!persisted || typeof persisted !== 'object') return initialState();

  const state = /** @type {Record<string, unknown>} */ (persisted);
  const rawBills = Array.isArray(state.bills) ? state.bills : [];

  // v0 predates versioning: it had no `globalCharges`/`splitCharges` split and
  // may be missing whole sections. normalizeBill fills those in with defaults,
  // so no special-casing is needed here — only the acknowledgement that a
  // payload this old exists and must not be trusted field by field.
  if (version < 1 || rawBills.length === 0) {
    const bills = rawBills.map(normalizeBill);
    if (bills.length === 0) return initialState();
    return { bills, activeBillId: bills[0].id, pendingUndo: null };
  }

  const bills = rawBills.map(normalizeBill);
  const activeBillId =
    typeof state.activeBillId === 'string' &&
    bills.some((b) => b.id === state.activeBillId)
      ? state.activeBillId
      : bills[0].id;

  return { bills, activeBillId, pendingUndo: null };
}

/**
 * The application store.
 *
 * @example
 * const bill = useBillStore(selectActiveBill);
 * const addPerson = useBillStore((s) => s.addPerson);
 */
export const useBillStore = create()(
  persist(
    /** @returns {BillStore} */
    (set, get) => ({
      ...initialState(),

      // ---- Bill lifecycle ------------------------------------------------

      /** @param {string} name */
      setBillName: (name) => set(updateActive((bill) => ({ ...bill, name }))),

      /** @param {import('../domain/types.js').BillMode} mode */
      setMode: (mode) => set(updateActive((bill) => ({ ...bill, mode }))),

      /** Create a new empty bill and switch to it. */
      newBill: () =>
        set((state) => {
          const bill = createBill();
          return { bills: [...state.bills, bill], activeBillId: bill.id };
        }),

      /** @param {string} billId */
      selectBill: (billId) => set({ activeBillId: billId }),

      /** @param {string} billId */
      duplicateBillById: (billId) =>
        set((state) => {
          const source = state.bills.find((b) => b.id === billId);
          if (!source) return {};
          const copy = duplicateBill(source);
          return { bills: [...state.bills, copy], activeBillId: copy.id };
        }),

      /**
       * Delete a bill. Deleting the last one leaves a fresh empty bill rather
       * than an unusable empty state (US-23).
       *
       * @param {string} billId
       */
      deleteBill: (billId) =>
        set((state) => {
          const remaining = state.bills.filter((b) => b.id !== billId);
          if (remaining.length === 0) return initialState();
          return {
            bills: remaining,
            activeBillId:
              state.activeBillId === billId ? remaining[0].id : state.activeBillId,
          };
        }),

      // ---- People --------------------------------------------------------

      /**
       * @param {string} name
       * @returns {void}
       */
      addPerson: (name) => {
        const trimmed = name.trim();
        if (trimmed === '') return; // US-04: empty submits are a no-op
        set(
          updateActive((bill) => ({
            ...bill,
            people: [
              ...bill.people,
              createPerson(trimmed, nextPersonColor(bill.people)),
            ],
          })),
        );
      },

      /**
       * @param {string} personId
       * @param {string} name
       */
      renamePerson: (personId, name) =>
        set(
          updateActive((bill) => ({
            ...bill,
            people: bill.people.map((p) => (p.id === personId ? { ...p, name } : p)),
          })),
        ),

      /**
       * Delete a person, detaching them from everything, and stash a snapshot so
       * the whole change can be undone in one step.
       *
       * @param {string} personId
       */
      removePerson: (personId) => {
        const state = get();
        const bill = state.bills.find((b) => b.id === state.activeBillId);
        if (!bill) return;
        const person = bill.people.find((p) => p.id === personId);
        if (!person) return;

        set({
          pendingUndo: {
            id: `undo-${Date.now()}`,
            message: `Removed ${person.name || 'person'}`,
            snapshot: bill,
          },
        });
        set(updateActive((current) => detachPerson(current, personId)));
      },

      // ---- Items ---------------------------------------------------------

      /**
       * Append an empty line item.
       *
       * Returns the new id so the caller can put the cursor in it. Typing the
       * receipt is a loop of add-then-type, and making the user tap the field
       * they just created costs one tap per line (ADR-020).
       *
       * @param {Partial<LineItem>} [overrides]
       * @returns {string} The new item's id.
       */
      addItem: (overrides) => {
        const item = createItem(overrides);
        set(updateActive((bill) => ({ ...bill, items: [...bill.items, item] })));
        return item.id;
      },

      /**
       * @param {string} itemId
       * @param {Partial<LineItem>} patch
       */
      updateItem: (itemId, patch) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => ({ ...item, ...patch })),
          ),
        ),

      /** @param {string} itemId */
      removeItem: (itemId) => {
        const state = get();
        const bill = state.bills.find((b) => b.id === state.activeBillId);
        if (!bill) return;
        const item = bill.items.find((i) => i.id === itemId);
        if (!item) return;

        set({
          pendingUndo: {
            id: `undo-${Date.now()}`,
            message: `Removed ${item.label || 'item'}`,
            snapshot: bill,
          },
        });
        set(
          updateActive((current) => ({
            ...current,
            items: current.items.filter((i) => i.id !== itemId),
          })),
        );
      },

      /**
       * Toggle one person's assignment to an item — the app's most-used action.
       *
       * @param {string} itemId
       * @param {string} personId
       */
      toggleAssignee: (itemId, personId) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => ({
              ...item,
              assigneeIds: item.assigneeIds.includes(personId)
                ? item.assigneeIds.filter((id) => id !== personId)
                : [...item.assigneeIds, personId],
            })),
          ),
        ),

      /**
       * Assign everyone, or clear the row if everyone is already assigned, so
       * the control is a reversible toggle rather than a dead end (US-09).
       *
       * @param {string} itemId
       */
      toggleAssignAll: (itemId) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => {
              const all = bill.people.map((p) => p.id);
              const everyone =
                all.length > 0 && all.every((id) => item.assigneeIds.includes(id));
              return { ...item, assigneeIds: everyone ? [] : all };
            }),
          ),
        ),

      /**
       * @param {string} itemId
       * @param {SplitMode} splitMode
       */
      setItemSplitMode: (itemId, splitMode) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => ({ ...item, splitMode })),
          ),
        ),

      /**
       * @param {string} itemId
       * @param {string} personId
       * @param {number} shares
       */
      setItemShare: (itemId, personId, shares) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => ({
              ...item,
              shares: { ...item.shares, [personId]: Math.max(0, Math.floor(shares)) },
            })),
          ),
        ),

      /**
       * @param {string} itemId
       * @param {string} personId
       * @param {number} cents
       */
      setItemExact: (itemId, personId, cents) =>
        set(
          updateActive((bill) =>
            mapItem(bill, itemId, (item) => ({
              ...item,
              exactCents: { ...item.exactCents, [personId]: Math.round(cents) },
            })),
          ),
        ),

      // ---- Charges -------------------------------------------------------

      /** @param {Partial<GlobalCharge>} [overrides] */
      addGlobalCharge: (overrides) =>
        set(
          updateActive((bill) => ({
            ...bill,
            globalCharges: [...bill.globalCharges, createGlobalCharge(overrides)],
          })),
        ),

      /**
       * @param {string} chargeId
       * @param {Partial<GlobalCharge>} patch
       */
      updateGlobalCharge: (chargeId, patch) =>
        set(
          updateActive((bill) => ({
            ...bill,
            globalCharges: bill.globalCharges.map((c) =>
              c.id === chargeId ? { ...c, ...patch } : c,
            ),
          })),
        ),

      /**
       * @param {string} chargeId
       * @param {string} personId
       * @param {number} shares
       */
      setGlobalChargeShare: (chargeId, personId, shares) =>
        set(
          updateActive((bill) => ({
            ...bill,
            globalCharges: bill.globalCharges.map((c) =>
              c.id === chargeId
                ? {
                    ...c,
                    shares: {
                      ...c.shares,
                      [personId]: Math.max(0, Math.floor(shares)),
                    },
                  }
                : c,
            ),
          })),
        ),

      /** @param {string} chargeId */
      removeGlobalCharge: (chargeId) =>
        set(
          updateActive((bill) => ({
            ...bill,
            globalCharges: bill.globalCharges.filter((c) => c.id !== chargeId),
          })),
        ),

      /** @param {Partial<SplitCharge>} [overrides] */
      addSplitCharge: (overrides) =>
        set(
          updateActive((bill) => ({
            ...bill,
            splitCharges: [...bill.splitCharges, createSplitCharge(overrides)],
          })),
        ),

      /**
       * @param {string} chargeId
       * @param {Partial<SplitCharge>} patch
       */
      updateSplitCharge: (chargeId, patch) =>
        set(
          updateActive((bill) => ({
            ...bill,
            splitCharges: bill.splitCharges.map((c) =>
              c.id === chargeId ? { ...c, ...patch } : c,
            ),
          })),
        ),

      /**
       * Toggle a participant, keeping `headcount` at or above the participant
       * count so the "raise the headcount" state is unreachable rather than
       * merely handled (US-14).
       *
       * @param {string} chargeId
       * @param {string} personId
       */
      toggleSplitParticipant: (chargeId, personId) =>
        set(
          updateActive((bill) => ({
            ...bill,
            splitCharges: bill.splitCharges.map((c) => {
              if (c.id !== chargeId) return c;
              const participantIds = c.participantIds.includes(personId)
                ? c.participantIds.filter((id) => id !== personId)
                : [...c.participantIds, personId];
              return {
                ...c,
                participantIds,
                headcount: Math.max(c.headcount, participantIds.length),
              };
            }),
          })),
        ),

      /** @param {string} chargeId */
      removeSplitCharge: (chargeId) =>
        set(
          updateActive((bill) => ({
            ...bill,
            splitCharges: bill.splitCharges.filter((c) => c.id !== chargeId),
          })),
        ),

      // ---- Tax & tip -----------------------------------------------------

      /**
       * Set the tax rate, pinning the rate as ground truth.
       *
       * @param {number} ratePercent
       */
      setTaxRate: (ratePercent) =>
        set(
          updateActive((bill) => ({
            ...bill,
            tax: { ...bill.tax, ratePercent: Math.max(0, ratePercent), pinned: 'rate' },
          })),
        ),

      /**
       * Set a flat tax amount, pinning the amount as ground truth — it came off
       * the receipt, so it wins over a derived rate (ADR-009).
       *
       * @param {number} amountCents
       */
      setTaxAmount: (amountCents) =>
        set(
          updateActive((bill) => ({
            ...bill,
            tax: {
              ...bill.tax,
              amountCents: Math.round(amountCents),
              pinned: 'amount',
            },
          })),
        ),

      /** @param {SimpleAllocation} allocation */
      setTaxAllocation: (allocation) =>
        set(updateActive((bill) => ({ ...bill, tax: { ...bill.tax, allocation } }))),

      /** @param {number} percent */
      setTipPercent: (percent) =>
        set(
          updateActive((bill) => ({
            ...bill,
            tip: { ...bill.tip, kind: 'percent', percent: Math.max(0, percent) },
          })),
        ),

      /** @param {number} flatCents */
      setTipFlat: (flatCents) =>
        set(
          updateActive((bill) => ({
            ...bill,
            tip: { ...bill.tip, kind: 'flat', flatCents: Math.round(flatCents) },
          })),
        ),

      /** @param {'pretax' | 'posttax'} basis */
      setTipBasis: (basis) =>
        set(updateActive((bill) => ({ ...bill, tip: { ...bill.tip, basis } }))),

      /** @param {SimpleAllocation} allocation */
      setTipAllocation: (allocation) =>
        set(updateActive((bill) => ({ ...bill, tip: { ...bill.tip, allocation } }))),

      /** @param {number} roundToCents */
      setTipRounding: (roundToCents) =>
        set(
          updateActive((bill) => ({
            ...bill,
            tip: { ...bill.tip, roundToCents: Math.max(0, Math.floor(roundToCents)) },
          })),
        ),

      // ---- Import / undo -------------------------------------------------

      /**
       * Replace the active bill with an imported one. The payload is untrusted
       * user input from the filesystem, so it is normalised before it lands.
       *
       * @param {unknown} raw
       * @returns {boolean} Whether the import was applied.
       */
      importBill: (raw) => {
        const normalised = normalizeBill(raw);
        if (normalised.items.length === 0 && normalised.people.length === 0) {
          // Nothing recognisable — treat as a failed import rather than
          // silently wiping the bill the user is working on (US-21).
          return false;
        }
        set((state) => ({
          bills: state.bills.map((bill) =>
            bill.id === state.activeBillId
              ? { ...normalised, id: bill.id, updatedAt: Date.now() }
              : bill,
          ),
        }));
        return true;
      },

      /** Restore the snapshot taken by the most recent undoable delete. */
      undoLastDelete: () =>
        set((state) => {
          if (!state.pendingUndo) return {};
          const { snapshot } = state.pendingUndo;
          return {
            bills: state.bills.map((bill) =>
              bill.id === snapshot.id ? snapshot : bill,
            ),
            pendingUndo: null,
          };
        }),

      /** Dismiss the undo affordance without acting on it. */
      dismissUndo: () => set({ pendingUndo: null }),

      /** Reset everything. Exposed for tests and for a "start over" action. */
      resetAll: () => set(initialState()),
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      migrate,
      // `pendingUndo` is deliberately not persisted: an undo offer that survives
      // a reload would let a user revert a change they made minutes ago.
      partialize: (state) => ({
        bills: state.bills,
        activeBillId: state.activeBillId,
      }),
    },
  ),
);
