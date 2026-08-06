/**
 * @file Deriving display initials from a name.
 *
 * Lives outside the component that uses it so that file exports only components
 * (which is what React Fast Refresh requires), and so the code-point handling
 * below can be tested directly.
 */

/**
 * Derive up to two initials from a name.
 *
 * Iterates by code point (via the spread operator) rather than by UTF-16 code
 * unit, so an emoji or an astral-plane character counts as one glyph instead of
 * being sliced in half into a replacement character.
 *
 * @param {string} name
 * @returns {string} One or two characters, uppercased; `'?'` for a blank name.
 *
 * @example
 * initialsOf('Alice Smith');   // → 'AS'
 * initialsOf('Alice');         // → 'A'
 * initialsOf('寿司 🍣');        // → '寿🍣'
 * initialsOf('  ');            // → '?'
 */
export function initialsOf(name) {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]][0] ?? '';
  const second = words.length > 1 ? ([...words[words.length - 1]][0] ?? '') : '';
  return (first + second).toUpperCase();
}
