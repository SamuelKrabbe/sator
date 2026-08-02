import { useEffect, useState } from 'react';
import {
  type FormState,
  type Result,
  calculateResults
} from '@/features/calculator';
import {
  type CultivarResponse,
  useCultivars
} from '@/features/cultivars';
import { type StandardWithPms, getBrsStandards, useStandards } from '@/features/standards';
import { useAuth, SessionExpiredError } from '@/features/auth';
import { useComparisons } from './useComparisons';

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

function readFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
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
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? '';
  const [form, setForm] = useState<FormState>(() => readFromStorage(FORM_STORAGE_KEY, emptyForm));
  const [result, setResult] = useState<Result | null>(() => readFromStorage(RESULT_STORAGE_KEY, null));
  const { comparisons, addComparison, removeComparison, clearComparisons } = useComparisons();

  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;
  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);

  useEffect(() => {
    if (!isBrsCultivar) return;
    let cancelled = false;
    getBrsStandards(sessionBrandId)
      .then((data) => { if (!cancelled) setBrsStandards(data); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) throw e;
        console.error('[useSPVCalculator] BRS standards fetch failed:', e);
        if (!cancelled) setBrsStandards([]);
      });
    return () => { cancelled = true; };
  }, [isBrsCultivar, sessionBrandId]);

  const activeStandards = isBrsCultivar ? brsStandards : standards;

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

  const calculate = () => {
    if (!selectedCultivar || !form.cultivarStandard) return;

    const newResult = calculateResults(form, selectedCultivar, activeStandards);
    setResult(newResult);
    return newResult;
  };

  const addToComparison = () => {
    if (!result) return;
    const standard = activeStandards.find((s) => s.id === form.cultivarStandard);
    addComparison({
      id: crypto.randomUUID(),
      addedAt: Date.now(),
      cultivarName: form.cultivarName,
      standardName: standard?.name ?? '',
      form,
      result,
    });
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
  };

  const clearForm = () => {
    setForm(emptyForm);
    setResult(null);
  };

  return {
    form,
    result,
    standards: activeStandards,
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
