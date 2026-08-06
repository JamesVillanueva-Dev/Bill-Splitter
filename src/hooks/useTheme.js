import { useCallback, useEffect, useState } from 'react';

/** `localStorage` key holding an explicit theme choice. */
export const THEME_KEY = 'bill-splitter-theme';

/**
 * @typedef {'light' | 'dark'} Theme
 */

/**
 * Read the theme the inline boot script in `index.html` already applied.
 *
 * Reading from the DOM rather than recomputing means the hook can never
 * disagree with what is on screen.
 *
 * @returns {Theme}
 */
function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/**
 * Whether the user has made an explicit choice, as opposed to following the OS.
 *
 * @returns {boolean}
 */
function hasExplicitChoice() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === 'light' || stored === 'dark';
  } catch {
    // Private browsing modes can throw on access rather than returning null.
    return false;
  }
}

/**
 * Light/dark theme with a manual override that persists.
 *
 * Follows `prefers-color-scheme` until the user picks a theme, after which the
 * choice wins and the OS is no longer consulted — including when the OS setting
 * later changes, which would otherwise silently undo their decision (US-27).
 *
 * @returns {{ theme: Theme, toggleTheme: () => void, setTheme: (theme: Theme) => void }}
 *
 * @example
 * const { theme, toggleTheme } = useTheme();
 */
export function useTheme() {
  const [theme, setThemeState] = useState(currentTheme);

  const setTheme = useCallback((/** @type {Theme} */ next) => {
    document.documentElement.dataset.theme = next;
    setThemeState(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Persisting is a convenience; failing to do so must not break the toggle.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  useEffect(() => {
    // Some embedded webviews expose matchMedia but return nothing useful from
    // it, so the result is checked as well as the function.
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query?.addEventListener) return undefined;

    const onChange = (/** @type {MediaQueryListEvent} */ event) => {
      if (hasExplicitChoice()) return;
      const next = event.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      setThemeState(next);
    };

    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return { theme, toggleTheme, setTheme };
}
