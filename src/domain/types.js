/**
 * @file Shared type definitions for the domain layer.
 *
 * This module intentionally contains no runtime code — it exists so every other
 * module can reference real named types via `import('./types.js').Bill` rather
 * than describing object shapes inline (and drifting apart over time).
 *
 * All monetary values in these types are **integer cents**. See ADR-001.
 */

/**
 * How a single line item is divided among the people assigned to it.
 *
 * - `even` — equal shares for every assignee.
 * - `shares` — integer weights per assignee (a 2:1 pitcher split).
 * - `exact` — an explicit cent amount per assignee; must sum to the line total.
 *
 * @typedef {'even' | 'shares' | 'exact'} SplitMode
 */

/**
 * How a charge that is not a line item is spread across people.
 *
 * - `even` — the same amount for everyone on the bill.
 * - `proportional` — weighted by each person's item subtotal.
 * - `shares` — weighted by explicit per-person integers.
 *
 * @typedef {'even' | 'proportional' | 'shares'} Allocation
 */

/**
 * How tax and tip are spread. A narrower set than {@link Allocation} because
 * per-person shares of tax make no sense — tax follows what was ordered.
 *
 * @typedef {'proportional' | 'even'} SimpleAllocation
 */

/**
 * `restaurant` shows the tip and tax panels; `general` hides tip. See ADR-005.
 *
 * @typedef {'restaurant' | 'general'} BillMode
 */

/**
 * A key into the fixed person colour palette. Colour never carries meaning on
 * its own — it always travels with a name or initials.
 *
 * @typedef {'indigo' | 'teal' | 'amber' | 'rose' | 'violet' | 'lime' | 'sky' | 'orange'} PersonColor
 */

/**
 * Someone splitting the bill.
 *
 * @typedef {Object} Person
 * @property {string} id Stable unique id; also the deterministic tiebreak key
 *   when distributing remainder cents.
 * @property {string} name Display name. May be empty, duplicated, or unicode.
 * @property {PersonColor} color Accent colour drawn round-robin from the palette.
 * @property {string} [emoji] Optional decorative avatar.
 */

/**
 * One row off the receipt.
 *
 * @typedef {Object} LineItem
 * @property {string} id Stable unique id.
 * @property {string} label What it is, as printed on the receipt.
 * @property {number} unitPriceCents Price for a single unit, in cents. May be 0.
 * @property {number} quantity Non-negative integer count. May be 0.
 * @property {string[]} assigneeIds People who ordered it. Empty means unassigned.
 * @property {SplitMode} splitMode How to divide it among the assignees.
 * @property {Record<string, number>} shares Person id → integer weight, used
 *   when `splitMode` is `shares`. Missing entries count as 0.
 * @property {Record<string, number>} exactCents Person id → explicit cents, used
 *   when `splitMode` is `exact`. Missing entries count as 0.
 */

/**
 * A cost applying to the whole table — delivery, service charge, a shared
 * bottle, or (when negative) a coupon or group discount.
 *
 * @typedef {Object} GlobalCharge
 * @property {string} id Stable unique id.
 * @property {string} label What the charge is.
 * @property {number} amountCents May be negative to model a discount.
 * @property {Allocation} allocation How it is spread across people.
 * @property {Record<string, number>} shares Person id → integer weight, used
 *   when `allocation` is `shares`.
 */

/**
 * A cost split between an explicit set of people plus, optionally, some number
 * of people who are not profiles on this bill. See ADR-008.
 *
 * @typedef {Object} SplitCharge
 * @property {string} id Stable unique id.
 * @property {string} label What the charge is.
 * @property {number} amountCents May be negative.
 * @property {string[]} participantIds Profiles on this bill taking a share.
 * @property {number} headcount Total number of ways to split. Any surplus over
 *   `participantIds.length` is attributed to the "Others" bucket.
 */

/**
 * Sales tax. Enterable as a rate or as the flat figure printed on the receipt;
 * `pinned` records which one the user typed last so the other can be derived.
 * See ADR-009.
 *
 * @typedef {Object} TaxConfig
 * @property {number} ratePercent e.g. `8.75` for 8.75%.
 * @property {number} amountCents The flat amount.
 * @property {'rate' | 'amount'} pinned Which field is ground truth.
 * @property {SimpleAllocation} allocation Defaults to `proportional`.
 */

/**
 * Gratuity configuration.
 *
 * @typedef {Object} TipConfig
 * @property {'percent' | 'flat'} kind Which entry mode is active.
 * @property {number} percent e.g. `20` for 20%.
 * @property {number} flatCents Flat gratuity, used when `kind` is `flat`.
 * @property {'pretax' | 'posttax'} basis What the percentage applies to.
 *   Defaults to `pretax` — see ADR-005.
 * @property {SimpleAllocation} allocation Defaults to `proportional`.
 * @property {number} roundToCents Round the grand total up to a multiple of this
 *   many cents, with the tip absorbing the difference. `0` disables rounding.
 */

/**
 * A complete bill: everything the user typed, and nothing derived from it.
 * Derived values are computed on read by `computeBill` — see ADR-012.
 *
 * @typedef {Object} Bill
 * @property {string} id Stable unique id.
 * @property {string} name User-supplied name.
 * @property {BillMode} mode
 * @property {Person[]} people
 * @property {LineItem[]} items
 * @property {GlobalCharge[]} globalCharges
 * @property {SplitCharge[]} splitCharges
 * @property {TaxConfig} tax
 * @property {TipConfig} tip
 * @property {number} createdAt Epoch milliseconds.
 * @property {number} updatedAt Epoch milliseconds.
 */

/**
 * Which part of the bill a line in a person's breakdown came from.
 *
 * @typedef {'item' | 'tax' | 'tip' | 'globalCharge' | 'splitCharge'} LineKind
 */

/**
 * One row in a person's itemised breakdown.
 *
 * @typedef {Object} BreakdownLine
 * @property {LineKind} kind
 * @property {string} sourceId Id of the item or charge this came from; `'tax'`
 *   or `'tip'` for those two.
 * @property {string} label Human-readable description.
 * @property {string} detail How this person's share was arrived at, e.g.
 *   `"1 of 3 evenly"` — shown so the number can be checked rather than trusted.
 * @property {number} amountCents This person's share.
 */

/**
 * Everything one person owes, and why.
 *
 * @typedef {Object} PersonBreakdown
 * @property {string} personId
 * @property {number} itemSubtotalCents Their share of line items, pre-tax.
 * @property {number} taxCents
 * @property {number} tipCents
 * @property {number} chargesCents Global charges plus split-between-N charges.
 * @property {number} totalCents The sum of the four fields above.
 * @property {BreakdownLine[]} lines
 */

/**
 * How serious a validation issue is. `error` means the totals cannot be trusted
 * until it is resolved; `warning` means the bill is computable but probably not
 * what the user intended.
 *
 * @typedef {'error' | 'warning'} IssueSeverity
 */

/**
 * A problem found while computing the bill.
 *
 * @typedef {Object} ValidationIssue
 * @property {string} code Stable machine-readable code, e.g. `'exact-unbalanced'`.
 * @property {IssueSeverity} severity
 * @property {string} message Human-readable, suitable for display as-is.
 * @property {string} [itemId] The item at fault, when applicable.
 * @property {string} [chargeId] The charge at fault, when applicable.
 * @property {string[]} [personIds] The people affected, when applicable.
 */

/**
 * An item nobody has claimed.
 *
 * @typedef {Object} UnassignedItem
 * @property {string} itemId
 * @property {string} label
 * @property {number} amountCents
 */

/**
 * The complete computed result for a bill.
 *
 * The invariant this whole layer exists to guarantee:
 *
 * ```
 * sum(people[].totalCents) + othersCents + unallocatedCents === grandTotalCents
 * ```
 *
 * where `unallocatedCents` gathers every bucket of money that is in the grand
 * total but on nobody's card: unassigned items, `exact` shortfalls, the tax and
 * tip attributable to unassigned items, and charges with nobody to charge. Money
 * is never silently absorbed by the group and never dropped. See ADR-004.
 *
 * @typedef {Object} BillBreakdown
 * @property {PersonBreakdown[]} people In the same order as `bill.people`.
 * @property {import('./split.js').ItemSplit[]} itemSplits One per item, in bill
 *   order, so the UI can render a per-row preview without re-splitting.
 * @property {import('./charges.js').ChargeAllocation[]} chargeAllocations Global
 *   charges then split charges, so each charge row can show who owes what.
 * @property {number} itemsSubtotalCents Every item, assigned or not.
 * @property {number} assignedSubtotalCents Only items with at least one assignee.
 * @property {number} unassignedCents Line totals of items with no assignees.
 * @property {UnassignedItem[]} unassignedItems
 * @property {number} unbalancedCents Signed shortfall across `exact` items whose
 *   explicit amounts do not sum to the line total. Negative when over-allocated.
 * @property {number} unallocatedCents All money in the grand total that is on
 *   nobody's card: `unassignedCents`, `unbalancedCents`, the tax and tip shares
 *   attributable to unassigned items, and any charge that had nobody to land on.
 * @property {number} taxCents
 * @property {number} tipCents
 * @property {number} tipBeforeRoundingCents Tip prior to any round-up-the-total
 *   adjustment, so the UI can show what the rounding added.
 * @property {number} roundingAdjustmentCents What round-up added to the tip.
 * @property {number} globalChargesCents
 * @property {number} splitChargesCents
 * @property {number} othersCents Shares owed by people who are not profiles.
 * @property {number} othersHeadcount How many untracked people that represents.
 * @property {number} grandTotalCents
 * @property {ValidationIssue[]} issues
 * @property {boolean} reconciled Whether the invariant above holds. Always true
 *   for any input; computed and surfaced so a regression is visible in the UI
 *   rather than only in a test.
 */

export {};
