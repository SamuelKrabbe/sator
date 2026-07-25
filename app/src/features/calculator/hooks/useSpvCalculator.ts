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

const emptyForm: FormState = {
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

export function useSPVCalculator() {
  const { cultivars } = useCultivars();
  const [form, setForm] = useState<FormState>(() => readFromStorage(FORM_STORAGE_KEY, emptyForm));
  const [result, setResult] = useState<Result | null>(() => readFromStorage(RESULT_STORAGE_KEY, null));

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
    const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name.toString() === form.cultivarName);
    if (!selectedCultivar || !form.cultivarStandard) return;

    const newResult = calculateResults(form, selectedCultivar);
    setResult(newResult);
    return newResult;
  };

  return {
    form,
    result,
    setForm,
    setResult,
    calculate,
    isInline: form.plantationMethod === 'inline',
  };
}
