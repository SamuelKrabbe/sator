import { useEffect, useRef, useState } from 'react';
import { type ComparisonEntry, type FormState } from '@/features/calculator';
import { normalizeForm } from '../utils/formState';
import { useLanguage } from '@/i18n';
import { writeSession } from '@/lib/sessionStore';
import { warnComparisonsDropped, warnPersistenceFailed } from './persistence';

const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';

// One product against one other: a third card has no place in a verdict, so the
// add is blocked rather than silently dropping the oldest.
export const MAX_COMPARISONS = 2;

// Array-safe reader: spreading a parsed value over a fallback is right for objects
// and wrong for arrays.
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

interface StoredArray<T> {
  entries: T[];
  /** Entries that were stored but unreadable — a silent drop the user must hear about. */
  dropped: number;
}

function readArrayFromStorage<T>(key: string): StoredArray<T> {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return { entries: [], dropped: raw ? 1 : 0 };
    // Fields are type-checked, not counted: 'form' in e is satisfied by form: null,
    // and the card reads straight through it.
    const entries = parsed.filter(
      (e): e is T =>
        isObject(e) &&
        typeof e.id === 'string' &&
        isObject(e.form) &&
        isObject(e.result),
    );
    return { entries, dropped: parsed.length - entries.length };
  } catch {
    return { entries: [], dropped: 1 };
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
  'quantityMode',
  'plantTarget',
];

function isSameCalculation(a: ComparisonEntry, b: ComparisonEntry): boolean {
  if (a.cultivarName !== b.cultivarName || a.standardName !== b.standardName) return false;
  return FORM_FIELDS.every((field) => (a.form?.[field] ?? null) === (b.form?.[field] ?? null));
}

// Split out so /comparison need not mount useStandards or useCultivars. State is
// per-instance: two mounted copies would desync, so lift it if that is ever needed.
export function useComparisons() {
  const { t } = useLanguage();
  const [stored] = useState(() => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY));
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => stored.entries.slice(0, MAX_COMPARISONS).map((e) => ({ ...e, form: normalizeForm(e.form) })),
  );
  // Reported once per mount, not once per session: a user who reopens the page
  // and finds it empty again deserves the same explanation again.
  const hasReportedDrop = useRef(false);

  useEffect(() => {
    if (stored.dropped === 0 || hasReportedDrop.current) return;
    hasReportedDrop.current = true;
    warnComparisonsDropped(t);
  }, [stored.dropped, t]);

  useEffect(() => {
    if (!writeSession(COMPARISONS_STORAGE_KEY, comparisons)) warnPersistenceFailed(t);
  }, [comparisons, t]);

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

  // Puts back what an undo removed, in its old slot. Guarded like addComparison:
  // the user may have added another entry before tapping undo.
  const insertComparison = (entry: ComparisonEntry, index: number) => {
    setComparisons((prev) => {
      if (prev.length >= MAX_COMPARISONS || prev.some((held) => held.id === entry.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, entry);
      return next;
    });
  };

  return {
    comparisons,
    isComparisonFull: comparisons.length >= MAX_COMPARISONS,
    addComparison,
    removeComparison,
    insertComparison,
  };
}
