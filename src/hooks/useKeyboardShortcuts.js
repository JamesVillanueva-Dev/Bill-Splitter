import { useEffect } from 'react';

/**
 * Whether the event originated from somewhere the user is typing.
 *
 * Without this check, typing "Panini" into an item name would fire the
 * add-person shortcut on the "p" — single-key shortcuts are only safe when they
 * are suppressed inside editable fields.
 *
 * @param {EventTarget | null} target
 * @returns {boolean}
 */
function isEditable(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Global single-key shortcuts.
 *
 * Modifier combinations are ignored so browser and OS shortcuts (Ctrl+P,
 * Cmd+A, …) keep working.
 *
 * - `a` — add an item
 * - `p` — focus the add-person field
 * - `t` — toggle the theme
 * - `s` — jump to the summary
 *
 * @param {Object} handlers
 * @param {() => void} handlers.onAddItem
 * @param {() => void} handlers.onFocusPerson
 * @param {() => void} handlers.onToggleTheme
 * @param {() => void} handlers.onJumpToSummary
 * @returns {void}
 *
 * @example
 * useKeyboardShortcuts({ onAddItem, onFocusPerson, onToggleTheme, onJumpToSummary });
 */
export function useKeyboardShortcuts({
  onAddItem,
  onFocusPerson,
  onToggleTheme,
  onJumpToSummary,
}) {
  useEffect(() => {
    /** @param {KeyboardEvent} event */
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditable(event.target)) return;
      // A dialog owns the keyboard while it is open.
      if (document.querySelector('[role="dialog"]')) return;

      switch (event.key.toLowerCase()) {
        case 'a':
          event.preventDefault();
          onAddItem();
          break;
        case 'p':
          event.preventDefault();
          onFocusPerson();
          break;
        case 't':
          event.preventDefault();
          onToggleTheme();
          break;
        case 's':
          event.preventDefault();
          onJumpToSummary();
          break;
        default:
          break;
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onAddItem, onFocusPerson, onToggleTheme, onJumpToSummary]);
}
