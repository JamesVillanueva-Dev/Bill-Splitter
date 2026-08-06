import { describe, expect, it } from 'vitest';
import {
  centsToInputValue,
  formatCents,
  parseMoneyToCents,
  percentOfCents,
  rateFromAmount,
  roundHalfAwayFromZero,
  roundUpToMultiple,
} from './money.js';

describe('roundHalfAwayFromZero', () => {
  it('rounds halves away from zero symmetrically', () => {
    expect(roundHalfAwayFromZero(2.5)).toBe(3);
    expect(roundHalfAwayFromZero(-2.5)).toBe(-3);
    expect(roundHalfAwayFromZero(1.5)).toBe(2);
    expect(roundHalfAwayFromZero(-1.5)).toBe(-2);
  });

  it('leaves integers alone', () => {
    expect(roundHalfAwayFromZero(7)).toBe(7);
    expect(roundHalfAwayFromZero(-7)).toBe(-7);
    expect(roundHalfAwayFromZero(0)).toBe(0);
  });

  it('rounds normally below and above the half', () => {
    expect(roundHalfAwayFromZero(2.4)).toBe(2);
    expect(roundHalfAwayFromZero(2.6)).toBe(3);
    expect(roundHalfAwayFromZero(-2.4)).toBe(-2);
    expect(roundHalfAwayFromZero(-2.6)).toBe(-3);
  });
});

describe('parseMoneyToCents', () => {
  it('parses plain decimals', () => {
    expect(parseMoneyToCents('12.50')).toBe(1250);
    expect(parseMoneyToCents('12.5')).toBe(1250);
    expect(parseMoneyToCents('0.01')).toBe(1);
    expect(parseMoneyToCents('0.99')).toBe(99);
  });

  it('parses bare integers as whole units', () => {
    expect(parseMoneyToCents('12')).toBe(1200);
    expect(parseMoneyToCents('0')).toBe(0);
    expect(parseMoneyToCents('1000')).toBe(100_000);
  });

  it('strips currency symbols and whitespace', () => {
    expect(parseMoneyToCents('$12.50')).toBe(1250);
    expect(parseMoneyToCents('12.50 $')).toBe(1250);
    expect(parseMoneyToCents('  £12.50  ')).toBe(1250);
    expect(parseMoneyToCents('€12,50')).toBe(1250);
    expect(parseMoneyToCents('¥1200')).toBe(120_000);
  });

  it('treats a lone comma before two digits as a decimal separator', () => {
    expect(parseMoneyToCents('12,50')).toBe(1250);
    expect(parseMoneyToCents('0,99')).toBe(99);
  });

  it('treats a comma before three digits as a thousands separator', () => {
    expect(parseMoneyToCents('1,234')).toBe(123_400);
    expect(parseMoneyToCents('12,345')).toBe(1_234_500);
  });

  it('handles mixed grouping and decimal separators', () => {
    expect(parseMoneyToCents('1,234.56')).toBe(123_456);
    expect(parseMoneyToCents('1,234,567.89')).toBe(123_456_789);
  });

  it('treats multiple commas as grouping even before two digits', () => {
    expect(parseMoneyToCents('1,234,56')).toBe(123_456_00);
  });

  it('parses negatives, including unicode minus signs', () => {
    expect(parseMoneyToCents('-5')).toBe(-500);
    expect(parseMoneyToCents('-12.50')).toBe(-1250);
    expect(parseMoneyToCents('−12.50')).toBe(-1250); // U+2212
    expect(parseMoneyToCents('–12.50')).toBe(-1250); // en dash
    expect(parseMoneyToCents('-$12.50')).toBe(-1250);
  });

  it('treats parenthesised amounts as negative, per accounting convention', () => {
    expect(parseMoneyToCents('(12.50)')).toBe(-1250);
  });

  it('rounds beyond two decimal places half away from zero', () => {
    expect(parseMoneyToCents('12.567')).toBe(1257);
    expect(parseMoneyToCents('12.564')).toBe(1256);
    expect(parseMoneyToCents('12.565')).toBe(1257);
    expect(parseMoneyToCents('-12.565')).toBe(-1257);
  });

  it('returns null for empty and non-numeric input', () => {
    expect(parseMoneyToCents('')).toBeNull();
    expect(parseMoneyToCents('   ')).toBeNull();
    expect(parseMoneyToCents('abc')).toBeNull();
    expect(parseMoneyToCents('$')).toBeNull();
    expect(parseMoneyToCents('.')).toBeNull();
    expect(parseMoneyToCents(null)).toBeNull();
    expect(parseMoneyToCents(undefined)).toBeNull();
  });

  it('distinguishes an empty field from zero', () => {
    expect(parseMoneyToCents('')).toBeNull();
    expect(parseMoneyToCents('0')).toBe(0);
  });

  it('accepts numbers directly', () => {
    expect(parseMoneyToCents(12.5)).toBe(1250);
    expect(parseMoneyToCents(0)).toBe(0);
    expect(parseMoneyToCents(-3)).toBe(-300);
    expect(parseMoneyToCents(NaN)).toBeNull();
    expect(parseMoneyToCents(Infinity)).toBeNull();
  });

  it('returns null rather than an unsafe integer for absurd input', () => {
    expect(parseMoneyToCents('9'.repeat(20))).toBeNull();
  });

  it('returns null when the digits overflow to Infinity', () => {
    expect(parseMoneyToCents('9'.repeat(400))).toBeNull();
  });

  it('handles a leading decimal point', () => {
    expect(parseMoneyToCents('.50')).toBe(50);
  });
});

describe('formatCents', () => {
  it('formats positive and zero amounts', () => {
    expect(formatCents(1250)).toBe('$12.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
  });

  it('formats negative amounts with a visible sign', () => {
    expect(formatCents(-1000)).toBe('-$10.00');
  });

  it('always shows two decimal places', () => {
    expect(formatCents(1200)).toBe('$12.00');
    expect(formatCents(100_000)).toBe('$1,000.00');
  });

  it('can omit the symbol', () => {
    expect(formatCents(1250, { showSymbol: false })).toBe('12.50');
    expect(formatCents(-1250, { showSymbol: false })).toBe('-12.50');
  });

  it('honours a different currency and locale', () => {
    expect(formatCents(1250, { currency: 'EUR', locale: 'en-US' })).toBe('€12.50');
  });

  it('treats non-finite input as zero rather than rendering NaN', () => {
    expect(formatCents(NaN)).toBe('$0.00');
    expect(formatCents(Infinity)).toBe('$0.00');
  });
});

describe('centsToInputValue', () => {
  it('renders a plain editable value', () => {
    expect(centsToInputValue(1250)).toBe('12.50');
    expect(centsToInputValue(0)).toBe('0.00');
    expect(centsToInputValue(-500)).toBe('-5.00');
  });

  it('round-trips through parseMoneyToCents', () => {
    for (const cents of [0, 1, 99, 1250, -1250, 123_456]) {
      expect(parseMoneyToCents(centsToInputValue(cents))).toBe(cents);
    }
  });

  it('treats non-finite input as zero', () => {
    expect(centsToInputValue(NaN)).toBe('0.00');
  });
});

describe('percentOfCents', () => {
  it('computes the worked example tax', () => {
    expect(percentOfCents(3000, 8.75)).toBe(263);
  });

  it('computes the worked example tip', () => {
    expect(percentOfCents(3000, 20)).toBe(600);
  });

  it('rounds half away from zero', () => {
    expect(percentOfCents(1000, 2.55)).toBe(26);
    expect(percentOfCents(-1000, 2.55)).toBe(-26);
  });

  it('returns zero for a zero base or rate', () => {
    expect(percentOfCents(0, 20)).toBe(0);
    expect(percentOfCents(3000, 0)).toBe(0);
  });

  it('returns zero for non-finite input', () => {
    expect(percentOfCents(NaN, 20)).toBe(0);
    expect(percentOfCents(3000, NaN)).toBe(0);
  });
});

describe('rateFromAmount', () => {
  it('derives the rate that produced an amount', () => {
    expect(rateFromAmount(263, 3000)).toBeCloseTo(8.767, 3);
    expect(rateFromAmount(600, 3000)).toBe(20);
  });

  it('returns zero for a zero base rather than Infinity', () => {
    expect(rateFromAmount(100, 0)).toBe(0);
    expect(rateFromAmount(0, 0)).toBe(0);
  });

  it('returns zero for non-finite input', () => {
    expect(rateFromAmount(NaN, 3000)).toBe(0);
    expect(rateFromAmount(100, NaN)).toBe(0);
  });
});

describe('roundUpToMultiple', () => {
  it('rounds up to the next multiple', () => {
    expect(roundUpToMultiple(6340, 500)).toBe(6500);
    expect(roundUpToMultiple(6340, 1000)).toBe(7000);
    expect(roundUpToMultiple(1, 500)).toBe(500);
  });

  it('leaves exact multiples unchanged', () => {
    expect(roundUpToMultiple(6500, 500)).toBe(6500);
    expect(roundUpToMultiple(0, 500)).toBe(0);
  });

  it('is a no-op for a non-positive step', () => {
    expect(roundUpToMultiple(6340, 0)).toBe(6340);
    expect(roundUpToMultiple(6340, -500)).toBe(6340);
  });

  it('is a no-op for non-finite input', () => {
    expect(roundUpToMultiple(NaN, 500)).toBeNaN();
    expect(roundUpToMultiple(6340, NaN)).toBe(6340);
  });
});
