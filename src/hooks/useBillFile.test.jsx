import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useBillFile } from './useBillFile.js';
import { createBill, createItem, createPerson } from '../domain/factories.js';

/**
 * Build a fake `change` event carrying a file with the given contents.
 *
 * @param {string} contents
 * @returns {any}
 */
function fileEvent(contents) {
  return {
    target: {
      value: 'ignored',
      files: [{ text: () => Promise.resolve(contents) }],
    },
  };
}

beforeEach(() => {
  // jsdom implements neither of these, and both are used by the export path.
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
});

/**
 * Intercept only `createElement('a')`. Spying on every tag would hand React's
 * own renderer the stand-in anchor and break rendering entirely.
 *
 * @returns {{ anchor: any, restore: () => void }}
 */
function stubAnchor() {
  const anchor = { click: vi.fn(), href: '', download: '' };
  const real = document.createElement.bind(document);
  const spy = vi
    .spyOn(document, 'createElement')
    .mockImplementation((tag, options) =>
      tag === 'a' ? /** @type {any} */ (anchor) : real(tag, options),
    );
  return { anchor, restore: () => spy.mockRestore() };
}

describe('exportBill', () => {
  it('downloads a JSON file named after the bill', () => {
    const { anchor, restore } = stubAnchor();
    const { result } = renderHook(() => useBillFile(() => true));
    act(() => result.current.exportBill(createBill({ name: 'Tuesday Ramen!' })));

    expect(anchor.click).toHaveBeenCalled();
    expect(anchor.download).toBe('tuesday-ramen-.json');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');

    restore();
  });

  it('falls back to a generic filename for an unnamed bill', () => {
    const { anchor, restore } = stubAnchor();
    const { result } = renderHook(() => useBillFile(() => true));
    act(() => result.current.exportBill(createBill()));

    expect(anchor.download).toBe('bill.json');
    restore();
  });
});

describe('requestImport', () => {
  it('clicks the hidden file input', () => {
    const { result } = renderHook(() => useBillFile(() => true));
    const click = vi.fn();
    // @ts-expect-error assigning a stand-in for the real input element
    result.current.inputRef.current = { click };

    act(() => result.current.requestImport());
    expect(click).toHaveBeenCalled();
  });

  it('is safe before the input has mounted', () => {
    const { result } = renderHook(() => useBillFile(() => true));
    expect(() => act(() => result.current.requestImport())).not.toThrow();
  });
});

describe('importing a file', () => {
  const validBill = createBill({
    name: 'Ramen',
    people: [createPerson('Alice', 'indigo', 'a')],
    items: [createItem({ id: 'i1', unitPriceCents: 1800, assigneeIds: ['a'] })],
  });

  it('parses the file and hands the payload to the caller', async () => {
    const onImport = vi.fn(() => true);
    const { result } = renderHook(() => useBillFile(onImport));

    await act(async () => {
      await result.current.onFileChange(fileEvent(JSON.stringify(validBill)));
    });

    expect(onImport).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ramen' }));
    expect(result.current.importError).toBeNull();
  });

  it('reports an error when the payload is rejected, leaving the bill alone', async () => {
    const { result } = renderHook(() => useBillFile(() => false));

    await act(async () => {
      await result.current.onFileChange(fileEvent('{"nothing":"useful"}'));
    });

    await waitFor(() =>
      expect(result.current.importError).toMatch(/isn't a bill exported by this app/),
    );
    expect(result.current.importError).toMatch(/hasn't changed/);
  });

  it('reports an error for malformed JSON', async () => {
    const onImport = vi.fn(() => true);
    const { result } = renderHook(() => useBillFile(onImport));

    await act(async () => {
      await result.current.onFileChange(fileEvent('{not json'));
    });

    await waitFor(() =>
      expect(result.current.importError).toMatch(/Couldn't read that file/),
    );
    expect(onImport).not.toHaveBeenCalled();
  });

  it('does nothing when the picker was dismissed with no file', async () => {
    const onImport = vi.fn(() => true);
    const { result } = renderHook(() => useBillFile(onImport));

    await act(async () => {
      await result.current.onFileChange(
        /** @type {any} */ ({ target: { value: '', files: [] } }),
      );
    });

    expect(onImport).not.toHaveBeenCalled();
    expect(result.current.importError).toBeNull();
  });

  it('resets the input value so the same file can be picked twice', async () => {
    const { result } = renderHook(() => useBillFile(() => true));
    const event = fileEvent(JSON.stringify(validBill));

    await act(async () => {
      await result.current.onFileChange(event);
    });

    expect(event.target.value).toBe('');
  });

  it('clears an error on request', async () => {
    const { result } = renderHook(() => useBillFile(() => false));

    await act(async () => {
      await result.current.onFileChange(fileEvent('{}'));
    });
    await waitFor(() => expect(result.current.importError).not.toBeNull());

    act(() => result.current.clearImportError());
    expect(result.current.importError).toBeNull();
  });
});
