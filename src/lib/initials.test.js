import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials.js';

describe('initialsOf', () => {
  it('takes the first letter of the first and last words', () => {
    expect(initialsOf('Alice Smith')).toBe('AS');
    expect(initialsOf('Mary Jane Watson')).toBe('MW');
  });

  it('takes one letter from a single word', () => {
    expect(initialsOf('Alice')).toBe('A');
  });

  it('uppercases the result', () => {
    expect(initialsOf('alice smith')).toBe('AS');
  });

  it('collapses extra whitespace', () => {
    expect(initialsOf('  Alice   Smith  ')).toBe('AS');
  });

  it('returns a placeholder for a blank name', () => {
    expect(initialsOf('')).toBe('?');
    expect(initialsOf('   ')).toBe('?');
    // @ts-expect-error deliberately passing a non-string
    expect(initialsOf(null)).toBe('?');
    // @ts-expect-error deliberately passing a non-string
    expect(initialsOf(undefined)).toBe('?');
  });

  it('counts astral-plane characters as one glyph, not two code units', () => {
    // Slicing by code unit would split the surrogate pair into mojibake.
    expect(initialsOf('🍣')).toBe('🍣');
    expect(initialsOf('寿司 🍣')).toBe('寿🍣');
    expect([...initialsOf('🍣 🍜')]).toHaveLength(2);
  });

  it('handles non-latin scripts', () => {
    expect(initialsOf('Ана Петрова')).toBe('АП');
    expect(initialsOf('حسن')).toBe('ح');
  });
});
