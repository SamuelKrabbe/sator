import { useEffect, useState } from 'react';
import { type ComparisonEntry } from '@/features/calculator';

const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';

// One product against one other: a third card has no place in a verdict, so the
// add is blocked rather than silently dropping the oldest.
export const MAX_COMPARISONS = 2;

// Array-safe reader: spreading a parsed value over a fallback is right for objects
// and wrong for arrays.
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function readArrayFromStorage<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    // Fields are type-checked, not counted: 'form' in e is satisfied by form: null,
    // and the card reads straight through it.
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

// Split out so /comparison need not mount useStandards or useCultivars. State is
// per-instance: two mounted copies would desync, so lift it if that is ever needed.
export function useComparisons() {
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY).slice(0, MAX_COMPARISONS),
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(COMPARISONS_STORAGE_KEY, JSON.stringify(comparisons));
    } catch (e) {
      console.warn('Could not persist calculator comparisons to sessionStorage:', e);
    }
  }, [comparisons]);

  // Returns false when the comparison is already full, so the caller can raise
  // the limit message instead of reporting a success that never happened.
  const addComparison = (entry: ComparisonEntry): boolean => {
    if (comparisons.length >= MAX_COMPARISONS) return false;
    setComparisons((prev) => (prev.length >= MAX_COMPARISONS ? prev : [...prev, entry]));
    return true;
  };

  const removeComparison = (id: string) => {
    setComparisons((prev) => prev.filter((entry) => entry.id !== id));
  };

  const clearComparisons = () => setComparisons([]);

  return {
    comparisons,
    isComparisonFull: comparisons.length >= MAX_COMPARISONS,
    addComparison,
    removeComparison,
    clearComparisons,
  };
}
