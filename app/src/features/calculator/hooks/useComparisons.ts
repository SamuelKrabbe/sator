import { useEffect, useState } from 'react';
import { type ComparisonEntry } from '@/features/calculator';

const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';

// Same array-vs-object caveat as useSpvCalculator's readFromStorage: spreading
// a parsed value over a fallback is correct for objects but wrong for an
// array, so this reader is kept array-safe instead. Duplicated rather than
// imported since this state no longer lives in useSpvCalculator.ts.
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function readArrayFromStorage<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    // A truncated write or a stale entry from a prior app version could
    // survive a reload with a missing field — drop it rather than render
    // a card with `undefined` in it.
    //
    // The fields are type-checked, not just counted: `'form' in e` is satisfied
    // by `form: null`, and ComparisonCard reads straight through it.
    return parsed.filter(
      (e): e is T =>
        isObject(e) &&
        typeof e.id === 'string' &&
        isObject(e.form) &&
        isObject(e.result),
    );
  } catch {
    return [];
  }
}

// Split out of useSPVCalculator() so /comparison can read/remove/clear
// entries without mounting useStandards()/useCultivars() (see the
// single-call-site note on useSPVCalculator) — this hook only touches
// sessionStorage, no network or IndexedDB.
//
// Comparisons are read from sessionStorage once at mount and written on
// every change, not shared across instances — calling this hook from two
// places mounted at once (e.g. a future nav badge count alongside the
// comparison page) would desync them. Lift to a shared context/provider if
// that's ever needed.
export function useComparisons() {
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY),
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(COMPARISONS_STORAGE_KEY, JSON.stringify(comparisons));
    } catch (e) {
      console.warn('Could not persist calculator comparisons to sessionStorage:', e);
    }
  }, [comparisons]);

  const addComparison = (entry: ComparisonEntry) => {
    setComparisons((prev) => [...prev, entry]);
  };

  const removeComparison = (id: string) => {
    setComparisons((prev) => prev.filter((entry) => entry.id !== id));
  };

  const clearComparisons = () => setComparisons([]);

  return {
    comparisons,
    addComparison,
    removeComparison,
    clearComparisons,
  };
}
