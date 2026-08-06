/**
 * @file Integer-cent allocation via the largest remainder method.
 *
 * Every division of money in this application routes through `allocateCents`.
 * No other module divides — that is the whole point of this file existing.
 * See ADR-002.
 */

/**
 * Distribute `totalCents` across `weights` so that the parts sum to exactly
 * `totalCents`, using the largest remainder (Hamilton / Hare–Niemeyer) method.
 *
 * Each recipient first gets `floor(total * weight / totalWeight)`. That always
 * leaves 0..n-1 cents undistributed, because flooring n values discards at most
 * n-1 whole units in total. Those leftover cents are then handed out one each to
 * the recipients with the largest fractional remainders.
 *
 * Ties are broken by ascending index. Callers pass weights in a stable order
 * (person id order), so the same bill always produces the same allocation — if
 * the tiebreak were arbitrary, a re-render could move a cent between two people,
 * which reads as a bug and destroys trust in the numbers.
 *
 * The arithmetic uses `BigInt` internally so `total * weight` is exact even for
 * absurdly large inputs, where IEEE-754 doubles would silently lose precision
 * and break the sum guarantee.
 *
 * @param {number} totalCents Amount to distribute. May be negative (a discount)
 *   or zero. Must be a safe integer.
 * @param {number[]} weights Non-negative integer weights, one per recipient.
 *   If every weight is zero the amount is split evenly — with no information
 *   about relative entitlement, equal treatment is the only defensible answer,
 *   and it keeps the sum guarantee intact.
 * @returns {number[]} One integer amount per weight, summing to `totalCents`.
 * @throws {TypeError} If `totalCents` is not a safe integer, or any weight is
 *   negative, fractional, or not finite. A negative weight has no meaning here —
 *   it would say a person's share of a cost is negative *because of how much
 *   they ate* — so it fails loudly rather than producing an unexplainable number.
 *
 * @example
 * allocateCents(1000, [1, 1, 1]);   // → [334, 333, 333]
 * allocateCents(700, [1, 1, 1]);    // → [234, 233, 233]
 * allocateCents(2400, [2, 1]);      // → [1600, 800]
 * allocateCents(-1000, [3, 2]);     // → [-600, -400]
 * allocateCents(100, [0, 0]);       // → [50, 50]  (even fallback)
 */
export function allocateCents(totalCents, weights) {
  if (!Number.isSafeInteger(totalCents)) {
    throw new TypeError(
      `allocateCents: totalCents must be a safe integer, received ${totalCents}`,
    );
  }
  if (!Array.isArray(weights)) {
    throw new TypeError('allocateCents: weights must be an array');
  }

  const n = weights.length;
  if (n === 0) return [];

  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0) {
      throw new TypeError(
        `allocateCents: weights must be non-negative safe integers, received ${w}`,
      );
    }
  }

  // With no relative information, treat everyone equally rather than dividing
  // by zero. Documented above; callers that want to *tell the user* about the
  // fallback check for it themselves before calling.
  let effective = weights;
  let totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight === 0) {
    effective = new Array(n).fill(1);
    totalWeight = n;
  }

  // Allocate the magnitude and re-apply the sign, so that
  // allocate(-n, w) is exactly the negation of allocate(n, w) and the
  // largest-remainder logic exists in precisely one place.
  const sign = totalCents < 0 ? -1 : 1;
  const magnitude = Math.abs(totalCents);

  const bigTotal = BigInt(magnitude);
  const bigWeight = BigInt(totalWeight);

  /** @type {number[]} */
  const parts = new Array(n);
  /** @type {bigint[]} */
  const remainders = new Array(n);
  let distributed = 0;

  for (let i = 0; i < n; i += 1) {
    const numerator = bigTotal * BigInt(effective[i]);
    const floor = Number(numerator / bigWeight);
    parts[i] = floor;
    remainders[i] = numerator % bigWeight;
    distributed += floor;
  }

  // 0 <= leftover < n, by construction.
  const leftover = magnitude - distributed;

  if (leftover > 0) {
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
      if (remainders[a] !== remainders[b]) {
        return remainders[a] > remainders[b] ? -1 : 1;
      }
      return a - b; // deterministic tiebreak
    });
    for (let i = 0; i < leftover; i += 1) {
      parts[order[i]] += 1;
    }
  }

  // `-0` is avoided deliberately: it survives arithmetic, formats as "-$0.00",
  // and compares unequal to 0 under Object.is, so it would surface as a
  // phantom negative on the card of someone who owes nothing.
  return sign === -1 ? parts.map((p) => (p === 0 ? 0 : -p)) : parts;
}

/**
 * Allocate evenly across `count` recipients.
 *
 * A thin, self-documenting wrapper over {@link allocateCents} — an even split is
 * just equal weights, and routing it through the same function means even splits
 * get the same deterministic remainder handling as everything else.
 *
 * @param {number} totalCents Amount to distribute.
 * @param {number} count Number of recipients. Zero returns an empty array.
 * @returns {number[]} `count` amounts summing to `totalCents`.
 * @throws {TypeError} If `count` is negative or not an integer.
 *
 * @example
 * allocateEvenly(1000, 3); // → [334, 333, 333]
 */
export function allocateEvenly(totalCents, count) {
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError(
      `allocateEvenly: count must be a non-negative integer, received ${count}`,
    );
  }
  return allocateCents(totalCents, new Array(count).fill(1));
}

/**
 * Sum an array of integer cents.
 *
 * Exists so that reconciliation code reads as an assertion about money rather
 * than as a `reduce`, and so there is one place to look if summing ever needs to
 * change.
 *
 * @param {number[]} amounts
 * @returns {number}
 *
 * @example
 * sumCents([334, 333, 333]); // → 1000
 */
export function sumCents(amounts) {
  return amounts.reduce((total, amount) => total + amount, 0);
}
