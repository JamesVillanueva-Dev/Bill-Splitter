import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { THEME_KEY, useTheme } from './useTheme.js';

/**
 * Install a controllable `prefers-color-scheme` media query.
 *
 * @param {boolean} prefersDark
 * @returns {{ fire: (matches: boolean) => void, listeners: number }}
 */
function stubMatchMedia(prefersDark) {
  /** @type {Array<(event: { matches: boolean }) => void>} */
  const handlers = [];
  const state = { listeners: 0 };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (/** @type {string} */ query) => ({
      matches: prefersDark,
      media: query,
      addEventListener: (
        /** @type {string} */ _type,
        /** @type {(event: { matches: boolean }) => void} */ handler,
      ) => {
        handlers.push(handler);
        state.listeners += 1;
      },
      removeEventListener: () => {
        state.listeners -= 1;
      },
    }),
  });

  return {
    get listeners() {
      return state.listeners;
    },
    fire: (matches) => {
      for (const handler of handlers) handler({ matches });
    },
  };
}

beforeEach(() => {
  document.documentElement.dataset.theme = 'light';
  localStorage.clear();
});

describe('useTheme', () => {
  it('reads the theme the boot script already applied', () => {
    document.documentElement.dataset.theme = 'dark';
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
  });

  it('toggles, applies the attribute, and persists the choice', () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('sets a theme directly', () => {
    const { result } = renderHook(() => useTheme());
    act(() => result.current.setTheme('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('follows the OS while no explicit choice has been made', () => {
    const media = stubMatchMedia(false);
    const { result } = renderHook(() => useTheme());

    act(() => media.fire(true));
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('stops following the OS once the user has chosen', () => {
    const media = stubMatchMedia(false);
    const { result } = renderHook(() => useTheme());

    act(() => result.current.setTheme('light'));
    act(() => media.fire(true));

    // An explicit choice must not be silently undone by an OS change.
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('unsubscribes on unmount', () => {
    const media = stubMatchMedia(false);
    const { unmount } = renderHook(() => useTheme());
    expect(media.listeners).toBe(1);
    unmount();
    expect(media.listeners).toBe(0);
  });

  it('does nothing when matchMedia is unavailable', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: undefined,
    });
    expect(() => renderHook(() => useTheme())).not.toThrow();
  });

  it('does nothing when matchMedia returns something unusable', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: () => undefined,
    });
    expect(() => renderHook(() => useTheme())).not.toThrow();
  });

  it('survives localStorage throwing, as it can in private browsing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });

    const media = stubMatchMedia(false);
    const { result } = renderHook(() => useTheme());

    expect(() => act(() => result.current.toggleTheme())).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');

    // With storage unreadable, no explicit choice can be detected, so the OS
    // still wins — degraded but not broken.
    act(() => media.fire(false));
    expect(document.documentElement.dataset.theme).toBe('light');

    setItem.mockRestore();
    getItem.mockRestore();
  });
});
