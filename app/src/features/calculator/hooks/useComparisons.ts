import { useEffect, useState } from 'react';
import { type ComparisonEntry, type FormState } from '@/features/calculator';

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

export type AddResult = 'added' | 'full' | 'duplicate';

const FORM_FIELDS: (keyof FormState)[] = [
  'cultivarName',
  'cultivarStandard',
  'customPMS',
  'plantationMethod',
  'plantationLineSpacing',
  'purityPoint',
  'viability',
  'germination',
  'weightPerHectare',
  'pricePerKg',
];

function isSameCalculation(a: ComparisonEntry, b: ComparisonEntry): boolean {
  if (a.cultivarName !== b.cultivarName || a.standardName !== b.standardName) return false;
  return FORM_FIELDS.every((field) => (a.form?.[field] ?? null) === (b.form?.[field] ?? null));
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

  // Names why an add was refused, so the caller can raise the matching message
  // instead of reporting a success that never happened.
  const addComparison = (entry: ComparisonEntry): AddResult => {
    if (comparisons.length >= MAX_COMPARISONS) return 'full';
    // An identical pair produces a 0% verdict and two rows nothing can tell
    // apart — refusing is kinder than rendering that.
    if (comparisons.some((held) => isSameCalculation(held, entry))) return 'duplicate';
    setComparisons((prev) => (prev.length >= MAX_COMPARISONS ? prev : [...prev, entry]));
    return 'added';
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
