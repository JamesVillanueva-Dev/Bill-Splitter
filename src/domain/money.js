/**
 * @file Parsing, formatting, and rounding of money.
 *
 * Money is integer cents everywhere inside the app (ADR-001). Strings become
 * cents here, at the input edge, and cents become strings here, at the display
 * edge. Nothing in between ever holds a fractional amount.
 */

/** Characters treated as a minus sign, including the unicode variants a phone
 * keyboard or a pasted spreadsheet cell can produce. */
const MINUS_CHARS = /[-−–‒]/;

/**
 * Round half away from zero.
 *
 * `Math.round` rounds half *up* on the number line, so it turns -0.5 into -0.0
 * and makes a discount round differently from the equivalent charge. Money
 * rounding should be symmetric about zero: 2.5 → 3 and -2.5 → -3.
 *
 * @param {number} value
 * @returns {number}
 *
 * @example
 * roundHalfAwayFromZero(2.5);  // → 3
 * roundHalfAwayFromZero(-2.5); // → -3
 */
export function roundHalfAwayFromZero(value) {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

/**
 * Parse a user-typed money string into integer cents.
 *
 * Accepts what people actually type at a table: a leading or trailing currency
 * symbol, spaces, a comma as either a decimal separator (`12,50`) or a thousands
 * separator (`1,234.56`), a bare integer, or a negative amount for a discount.
 *
 * Ambiguity between the two comma conventions is resolved by looking at what
 * follows the last comma: exactly two digits at the end of the string with no
 * dot present means it is a decimal separator, otherwise it is a grouping
 * separator. So `12,50` is twelve fifty and `1,234` is one thousand two hundred
 * and thirty-four.
 *
 * More than two decimal places are rounded half away from zero, so `12.567`
 * becomes 1257 cents rather than being silently truncated to 1256.
 *
 * @param {string | number | null | undefined} input Raw user input.
 * @returns {number | null} Integer cents, or `null` if the input is empty or is
 *   not a number. `null` means "no value", which callers distinguish from `0` —
 *   an empty price field is not the same as a free item.
 *
 * @example
 * parseMoneyToCents('$12.50');   // → 1250
 * parseMoneyToCents('12,50');    // → 1250
 * parseMoneyToCents('1,234.56'); // → 123456
 * parseMoneyToCents('12');       // → 1200
 * parseMoneyToCents('-5');       // → -500
 * parseMoneyToCents('12.567');   // → 1257
 * parseMoneyToCents('');         // → null
 * parseMoneyToCents('abc');      // → null
 */
export function parseMoneyToCents(input) {
  if (input === null || input === undefined) return null;

  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return roundHalfAwayFromZero(input * 100);
  }

  let text = String(input).trim();
  if (text === '') return null;

  const negative = MINUS_CHARS.test(text[0]) || /\(.*\)/.test(text);
  // Strip everything that is not a digit or a separator: currency symbols,
  // spaces, thin spaces, non-breaking spaces, parentheses, letters.
  text = text.replace(/[^0-9.,]/g, '');
  if (text === '') return null;

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');

  /** @type {string} */
  let normalised;
  if (lastComma === -1 && lastDot === -1) {
    normalised = text;
  } else if (lastComma > lastDot) {
    // Comma is last. It is a decimal separator only if it is the sole comma and
    // is followed by exactly two digits at the end (`12,50`); otherwise it is
    // grouping (`1,234`).
    const trailing = text.length - lastComma - 1;
    const singleComma = text.indexOf(',') === lastComma;
    if (singleComma && trailing === 2 && lastDot === -1) {
      normalised = `${text.slice(0, lastComma).replace(/[.,]/g, '')}.${text.slice(lastComma + 1)}`;
    } else {
      normalised = text.replace(/,/g, '');
    }
  } else {
    // Dot is last, so it is the decimal separator and commas are grouping.
    normalised = `${text.slice(0, lastDot).replace(/[.,]/g, '')}.${text.slice(lastDot + 1)}`;
  }

  if (normalised === '' || normalised === '.') return null;

  const value = Number(normalised);
  if (!Number.isFinite(value)) return null;

  const cents = roundHalfAwayFromZero(value * 100);
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/**
 * Format integer cents as a currency string for display.
 *
 * @param {number} cents
 * @param {Object} [options]
 * @param {string} [options.currency='USD'] ISO 4217 currency code.
 * @param {string} [options.locale='en-US'] BCP 47 locale.
 * @param {boolean} [options.showSymbol=true] Include the currency symbol.
 * @returns {string}
 *
 * @example
 * formatCents(1250);                       // → '$12.50'
 * formatCents(-1000);                      // → '-$10.00'
 * formatCents(1250, { showSymbol: false }); // → '12.50'
 */
export function formatCents(cents, options = {}) {
  const { currency = 'USD', locale = 'en-US', showSymbol = true } = options;
  const safe = Number.isFinite(cents) ? cents : 0;

  if (!showSymbol) {
    return (safe / 100).toFixed(2);
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}

/**
 * Format integer cents for use as the value of a text input.
 *
 * Deliberately unlocalised and symbol-free: the string round-trips through
 * {@link parseMoneyToCents} unchanged, so editing a field does not rewrite what
 * the user typed into a different format under their cursor.
 *
 * @param {number} cents
 * @returns {string}
 *
 * @example
 * centsToInputValue(1250); // → '12.50'
 * centsToInputValue(0);    // → '0.00'
 */
export function centsToInputValue(cents) {
  const safe = Number.isFinite(cents) ? cents : 0;
  return (safe / 100).toFixed(2);
}

/**
 * Apply a percentage to an amount of cents, rounding half away from zero.
 *
 * @param {number} cents Base amount.
 * @param {number} percent e.g. `8.75` for 8.75%.
 * @returns {number} Integer cents.
 *
 * @example
 * percentOfCents(3000, 8.75); // → 263
 * percentOfCents(3000, 20);   // → 600
 */
export function percentOfCents(cents, percent) {
  if (!Number.isFinite(cents) || !Number.isFinite(percent)) return 0;
  return roundHalfAwayFromZero((cents * percent) / 100);
}

/**
 * Derive the percentage rate that produces `amountCents` from `baseCents`.
 *
 * Used to keep the tax rate field in sync when the user types an amount off the
 * receipt instead (US-15).
 *
 * @param {number} amountCents
 * @param {number} baseCents
 * @returns {number} Percentage rounded to three decimal places, or `0` when the
 *   base is zero — there is no meaningful rate for a zero subtotal, and this is
 *   reached whenever the bill is empty, so it must not produce `Infinity`.
 *
 * @example
 * rateFromAmount(263, 3000); // → 8.767
 * rateFromAmount(100, 0);    // → 0
 */
export function rateFromAmount(amountCents, baseCents) {
  if (!baseCents || !Number.isFinite(baseCents) || !Number.isFinite(amountCents)) {
    return 0;
  }
  return Math.round((amountCents / baseCents) * 100 * 1000) / 1000;
}

/**
 * Round an amount **up** to the next multiple of `stepCents`.
 *
 * Used by the round-up-the-total tip helper (US-17). Rounding is always upward,
 * so the adjustment it produces can never reduce a tip.
 *
 * @param {number} cents
 * @param {number} stepCents Multiple to round to, e.g. `500` for $5. Values of
 *   `0` or less leave the amount unchanged.
 * @returns {number}
 *
 * @example
 * roundUpToMultiple(6340, 500); // → 6500
 * roundUpToMultiple(6500, 500); // → 6500  (already a multiple)
 */
export function roundUpToMultiple(cents, stepCents) {
  if (!Number.isFinite(cents) || !Number.isFinite(stepCents) || stepCents <= 0) {
    return cents;
  }
  return Math.ceil(cents / stepCents) * stepCents;
}
