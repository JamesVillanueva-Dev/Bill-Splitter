/**
 * @file Constructors and defensive normalisation for domain objects.
 *
 * Two jobs. Constructors build well-formed objects so no other code has to
 * remember which fields a `LineItem` needs. Normalisation repairs objects
 * arriving from outside the app — imported JSON, or a `localStorage` payload
 * written by an older version — where every field is untrusted.
 *
 * @import { Bill, BillMode, GlobalCharge, LineItem, Person, PersonColor, SplitCharge } from './types.js'
 */

import { nanoid } from 'nanoid';

/**
 * The fixed person colour palette, assigned round-robin. Colour never carries
 * meaning alone — it always travels with a name or initials (US-06).
 *
 * @type {readonly PersonColor[]}
 */
export const PERSON_COLORS = Object.freeze([
  'indigo',
  'teal',
  'amber',
  'rose',
  'violet',
  'lime',
  'sky',
  'orange',
]);

/**
 * Pick the next colour that no current person is using, falling back to
 * round-robin once the palette is exhausted.
 *
 * @param {Person[]} people Existing people.
 * @returns {PersonColor}
 *
 * @example
 * nextPersonColor([{ color: 'indigo', ... }]); // → 'teal'
 */
export function nextPersonColor(people) {
  const used = new Set(people.map((p) => p.color));
  const free = PERSON_COLORS.find((color) => !used.has(color));
  return free ?? PERSON_COLORS[people.length % PERSON_COLORS.length];
}

/**
 * Create a person.
 *
 * @param {string} name
 * @param {PersonColor} color
 * @param {string} [id] Supply to make the result deterministic in tests.
 * @returns {Person}
 */
export function createPerson(name, color, id = nanoid(10)) {
  return { id, name, color };
}

/**
 * Create an empty line item.
 *
 * @param {Partial<LineItem>} [overrides]
 * @returns {LineItem}
 */
export function createItem(overrides = {}) {
  return {
    id: nanoid(10),
    label: '',
    unitPriceCents: 0,
    quantity: 1,
    assigneeIds: [],
    splitMode: 'even',
    shares: {},
    exactCents: {},
    ...overrides,
  };
}

/**
 * Create a global cost.
 *
 * @param {Partial<GlobalCharge>} [overrides]
 * @returns {GlobalCharge}
 */
export function createGlobalCharge(overrides = {}) {
  return {
    id: nanoid(10),
    label: '',
    amountCents: 0,
    allocation: 'even',
    shares: {},
    ...overrides,
  };
}

/**
 * Create a split-between-N cost.
 *
 * @param {Partial<SplitCharge>} [overrides]
 * @returns {SplitCharge}
 */
export function createSplitCharge(overrides = {}) {
  return {
    id: nanoid(10),
    label: '',
    amountCents: 0,
    participantIds: [],
    headcount: 2,
    ...overrides,
  };
}

/**
 * Create an empty bill with sensible defaults.
 *
 * Defaults encode the fairness decisions from the ADRs: restaurant mode,
 * pre-tax tip basis (ADR-005), and proportional allocation for both tax and tip
 * (ADR-006).
 *
 * @param {Partial<Bill>} [overrides]
 * @returns {Bill}
 *
 * @example
 * createBill({ name: 'Tuesday ramen' });
 */
export function createBill(overrides = {}) {
  const now = Date.now();
  return {
    id: nanoid(10),
    name: '',
    mode: /** @type {BillMode} */ ('restaurant'),
    people: [],
    items: [],
    globalCharges: [],
    splitCharges: [],
    tax: {
      ratePercent: 0,
      amountCents: 0,
      pinned: 'rate',
      allocation: 'proportional',
    },
    tip: {
      kind: 'percent',
      percent: 0,
      flatCents: 0,
      basis: 'pretax',
      allocation: 'proportional',
      roundToCents: 0,
    },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/**
 * Coerce an unknown value to a finite number.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function toNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Coerce an unknown value to a string.
 *
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
function toString_(value, fallback) {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Coerce an unknown value to one of a fixed set.
 *
 * @template {string} T
 * @param {unknown} value
 * @param {readonly T[]} allowed
 * @param {T} fallback
 * @returns {T}
 */
function toEnum(value, allowed, fallback) {
  return allowed.includes(/** @type {T} */ (value))
    ? /** @type {T} */ (value)
    : fallback;
}

/**
 * Coerce an unknown value to a record of string → finite number.
 *
 * @param {unknown} value
 * @returns {Record<string, number>}
 */
function toNumberRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  /** @type {Record<string, number>} */
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

/**
 * Coerce an unknown value to an array of strings.
 *
 * @param {unknown} value
 * @returns {string[]}
 */
function toStringArray(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
}

/**
 * Repair an arbitrary object into a valid {@link Bill}.
 *
 * Applied to imported JSON and to persisted state after a schema migration. It
 * never throws: anything unrecognisable is replaced with a default, because a
 * bill that opens with one field reset is strictly better than an app that
 * refuses to boot (ADR-013).
 *
 * Assignee ids, share keys, and participant ids are all filtered against the
 * people that actually survived normalisation, so a file referencing a deleted
 * person cannot produce a share that lands on nobody.
 *
 * @param {unknown} raw
 * @returns {Bill}
 *
 * @example
 * normalizeBill(JSON.parse(fileContents));
 */
export function normalizeBill(raw) {
  const source = /** @type {Record<string, unknown>} */ (
    raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  );
  const base = createBill();

  const rawPeople = Array.isArray(source.people) ? source.people : [];
  /** @type {Person[]} */
  const people = rawPeople
    .filter((p) => p && typeof p === 'object')
    .map((p, index) => {
      const person = /** @type {Record<string, unknown>} */ (p);
      return {
        id: toString_(person.id, `person-${index}`),
        name: toString_(person.name, ''),
        color: toEnum(person.color, PERSON_COLORS, PERSON_COLORS[index % 8]),
        ...(typeof person.emoji === 'string' ? { emoji: person.emoji } : {}),
      };
    });

  const validIds = new Set(people.map((p) => p.id));
  /**
   * @param {Record<string, number>} record
   * @returns {Record<string, number>}
   */
  const keepKnownPeople = (record) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => validIds.has(id)));

  const rawItems = Array.isArray(source.items) ? source.items : [];
  /** @type {LineItem[]} */
  const items = rawItems
    .filter((i) => i && typeof i === 'object')
    .map((i, index) => {
      const item = /** @type {Record<string, unknown>} */ (i);
      return {
        id: toString_(item.id, `item-${index}`),
        label: toString_(item.label, ''),
        unitPriceCents: Math.round(toNumber(item.unitPriceCents, 0)),
        quantity: Math.max(0, Math.floor(toNumber(item.quantity, 1))),
        assigneeIds: toStringArray(item.assigneeIds).filter((id) => validIds.has(id)),
        splitMode: toEnum(item.splitMode, ['even', 'shares', 'exact'], 'even'),
        shares: keepKnownPeople(toNumberRecord(item.shares)),
        exactCents: keepKnownPeople(toNumberRecord(item.exactCents)),
      };
    });

  const rawGlobal = Array.isArray(source.globalCharges) ? source.globalCharges : [];
  /** @type {GlobalCharge[]} */
  const globalCharges = rawGlobal
    .filter((c) => c && typeof c === 'object')
    .map((c, index) => {
      const charge = /** @type {Record<string, unknown>} */ (c);
      return {
        id: toString_(charge.id, `charge-${index}`),
        label: toString_(charge.label, ''),
        amountCents: Math.round(toNumber(charge.amountCents, 0)),
        allocation: toEnum(
          charge.allocation,
          ['even', 'proportional', 'shares'],
          'even',
        ),
        shares: keepKnownPeople(toNumberRecord(charge.shares)),
      };
    });

  const rawSplit = Array.isArray(source.splitCharges) ? source.splitCharges : [];
  /** @type {SplitCharge[]} */
  const splitCharges = rawSplit
    .filter((c) => c && typeof c === 'object')
    .map((c, index) => {
      const charge = /** @type {Record<string, unknown>} */ (c);
      const participantIds = toStringArray(charge.participantIds).filter((id) =>
        validIds.has(id),
      );
      return {
        id: toString_(charge.id, `split-${index}`),
        label: toString_(charge.label, ''),
        amountCents: Math.round(toNumber(charge.amountCents, 0)),
        participantIds,
        headcount: Math.max(
          participantIds.length,
          Math.floor(toNumber(charge.headcount, participantIds.length)),
        ),
      };
    });

  const rawTax = /** @type {Record<string, unknown>} */ (
    source.tax && typeof source.tax === 'object' ? source.tax : {}
  );
  const rawTip = /** @type {Record<string, unknown>} */ (
    source.tip && typeof source.tip === 'object' ? source.tip : {}
  );

  return {
    id: toString_(source.id, base.id),
    name: toString_(source.name, ''),
    mode: toEnum(source.mode, ['restaurant', 'general'], 'restaurant'),
    people,
    items,
    globalCharges,
    splitCharges,
    tax: {
      ratePercent: Math.max(0, toNumber(rawTax.ratePercent, 0)),
      amountCents: Math.round(toNumber(rawTax.amountCents, 0)),
      pinned: toEnum(rawTax.pinned, ['rate', 'amount'], 'rate'),
      allocation: toEnum(rawTax.allocation, ['proportional', 'even'], 'proportional'),
    },
    tip: {
      kind: toEnum(rawTip.kind, ['percent', 'flat'], 'percent'),
      percent: Math.max(0, toNumber(rawTip.percent, 0)),
      flatCents: Math.round(toNumber(rawTip.flatCents, 0)),
      basis: toEnum(rawTip.basis, ['pretax', 'posttax'], 'pretax'),
      allocation: toEnum(rawTip.allocation, ['proportional', 'even'], 'proportional'),
      roundToCents: Math.max(0, Math.floor(toNumber(rawTip.roundToCents, 0))),
    },
    createdAt: toNumber(source.createdAt, base.createdAt),
    updatedAt: toNumber(source.updatedAt, base.updatedAt),
  };
}

/**
 * Deep-copy a bill, giving every object a fresh id.
 *
 * Used by "duplicate bill". Ids are remapped consistently so that assignments,
 * share maps, and participant lists in the copy point at the copy's own people —
 * without this, editing the duplicate would mutate the original's assignments
 * (US-23).
 *
 * @param {Bill} bill
 * @param {string} [name] Name for the copy.
 * @returns {Bill}
 */
export function duplicateBill(bill, name = `${bill.name || 'Untitled bill'} (copy)`) {
  /** @type {Record<string, string>} */
  const idMap = {};
  const people = bill.people.map((person) => {
    const id = nanoid(10);
    idMap[person.id] = id;
    return { ...person, id };
  });

  /**
   * @param {Record<string, number>} record
   * @returns {Record<string, number>}
   */
  const remapKeys = (record) =>
    Object.fromEntries(
      Object.entries(record)
        .filter(([id]) => idMap[id])
        .map(([id, value]) => [idMap[id], value]),
    );

  const now = Date.now();
  return {
    ...bill,
    id: nanoid(10),
    name,
    people,
    items: bill.items.map((item) => ({
      ...item,
      id: nanoid(10),
      assigneeIds: item.assigneeIds.map((id) => idMap[id]).filter(Boolean),
      shares: remapKeys(item.shares),
      exactCents: remapKeys(item.exactCents),
    })),
    globalCharges: bill.globalCharges.map((charge) => ({
      ...charge,
      id: nanoid(10),
      shares: remapKeys(charge.shares),
    })),
    splitCharges: bill.splitCharges.map((charge) => ({
      ...charge,
      id: nanoid(10),
      participantIds: charge.participantIds.map((id) => idMap[id]).filter(Boolean),
    })),
    tax: { ...bill.tax },
    tip: { ...bill.tip },
    createdAt: now,
    updatedAt: now,
  };
}
