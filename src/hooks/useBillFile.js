import { useCallback, useRef, useState } from 'react';
import { SCHEMA_VERSION } from '../store/useBillStore.js';

/**
 * @import { Bill } from '../domain/types.js'
 */

/**
 * Export a bill to a JSON file and import one back.
 *
 * The only genuinely asynchronous work in the app — reading a file the user
 * picked. Everything else is synchronous, which is why there are no loading
 * spinners anywhere else (wireframe 08).
 *
 * @param {(raw: unknown) => boolean} onImport Applies the parsed payload;
 *   returns whether it was accepted.
 * @returns {{
 *   exportBill: (bill: Bill) => void,
 *   requestImport: () => void,
 *   inputRef: import('react').RefObject<HTMLInputElement | null>,
 *   onFileChange: (event: import('react').ChangeEvent<HTMLInputElement>) => Promise<void>,
 *   importError: string | null,
 *   clearImportError: () => void
 * }}
 */
export function useBillFile(onImport) {
  const inputRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [importError, setImportError] = useState(/** @type {string | null} */ (null));

  const exportBill = useCallback((/** @type {Bill} */ bill) => {
    const payload = JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...bill }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(bill.name || 'bill').replace(/[^\w-]+/g, '-').toLowerCase()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const requestImport = useCallback(() => {
    setImportError(null);
    inputRef.current?.click();
  }, []);

  const handleFile = useCallback(
    async (/** @type {import('react').ChangeEvent<HTMLInputElement>} */ event) => {
      const file = event.target.files?.[0];
      // Reset so re-picking the same file fires `change` again.
      event.target.value = '';
      if (!file) return;

      try {
        const applied = onImport(JSON.parse(await file.text()));
        setImportError(
          applied
            ? null
            : "That file isn't a bill exported by this app, or it's damaged. Your current bill hasn't changed.",
        );
      } catch {
        setImportError("Couldn't read that file. Your current bill hasn't changed.");
      }
    },
    [onImport],
  );

  return {
    exportBill,
    requestImport,
    inputRef,
    onFileChange: handleFile,
    importError,
    clearImportError: () => setImportError(null),
  };
}
