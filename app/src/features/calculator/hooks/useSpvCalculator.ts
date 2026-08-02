import { useEffect, useState } from 'react';
import {
  type ComparisonEntry,
  type FormState,
  type Result,
  calculateResults
} from '@/features/calculator';
import {
  type CultivarResponse,
  useCultivars
} from '@/features/cultivars';
import { useStandards } from '@/features/standards';

export const emptyForm: FormState = {
  cultivarName: '',
  cultivarStandard: '',
  customPMS: null,
  plantationMethod: '',
  plantationLineSpacing: '',
  purityPoint: '',
  viability: '',
  germination: '',
  weightPerHectare: '',
  pricePerKg: '',
};

// Android aggressively discards backgrounded tabs/PWAs to reclaim memory,
// which reloads the page and wipes plain useState — sessionStorage survives
// that reload (and is restored on tab-restore) while still clearing once the
// tab is actually closed.
const FORM_STORAGE_KEY = 'spv-calculator-form';
const RESULT_STORAGE_KEY = 'spv-calculator-result';
const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';

function readFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

// readFromStorage spreads the parsed value over the fallback, which is
// correct for objects but wrong for an array — this sibling reader keeps
// that behavior for comparisons instead.
function readArrayFromStorage<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

// Called here, and only here: useStandards() runs its own IndexedDB
// bootstrap effect and SSE listener on every call site, so mounting it a
// second time (e.g. directly inside GeneratePdfDialog too) would duplicate
// network fetches and IndexedDB write cycles. The resulting `standards` are
// threaded down as a prop to whatever else needs them instead.
export function useSPVCalculator() {
  const { cultivars } = useCultivars();
  const { standards } = useStandards();
  const [form, setForm] = useState<FormState>(() => readFromStorage(FORM_STORAGE_KEY, emptyForm));
  const [result, setResult] = useState<Result | null>(() => readFromStorage(RESULT_STORAGE_KEY, null));
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY),
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(form));
    } catch (e) {
      console.warn('Could not persist calculator form to sessionStorage:', e);
    }
  }, [form]);

  useEffect(() => {
    try {
      if (result) {
        sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(result));
      } else {
        sessionStorage.removeItem(RESULT_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Could not persist calculator result to sessionStorage:', e);
    }
  }, [result]);

  useEffect(() => {
    try {
      sessionStorage.setItem(COMPARISONS_STORAGE_KEY, JSON.stringify(comparisons));
    } catch (e) {
      console.warn('Could not persist calculator comparisons to sessionStorage:', e);
    }
  }, [comparisons]);

  const calculate = () => {
    const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name.toString() === form.cultivarName);
    if (!selectedCultivar || !form.cultivarStandard) return;

    const newResult = calculateResults(form, selectedCultivar, standards);
    setResult(newResult);
    return newResult;
  };

  const addToComparison = () => {
    if (!result) return;
    const standard = standards.find((s) => s.id === form.cultivarStandard);
    setComparisons((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        addedAt: Date.now(),
        cultivarName: form.cultivarName,
        standardName: standard?.name ?? '',
        form,
        result,
      },
    ]);
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
  };

  const removeComparison = (id: string) => {
    setComparisons((prev) => prev.filter((entry) => entry.id !== id));
  };

  const clearComparisons = () => setComparisons([]);

  const clearForm = () => {
    setForm(emptyForm);
    setResult(null);
  };

  return {
    form,
    result,
    standards,
    comparisons,
    setForm,
    setResult,
    calculate,
    addToComparison,
    removeComparison,
    clearComparisons,
    clearForm,
    isInline: form.plantationMethod === 'inline',
  };
}
