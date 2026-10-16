import { useEffect, useState } from 'react';
import {
  type FormState,
  type Result,
  calculateResults,
  findStaleSelection
} from '@/features/calculator';
import { toaster } from '@/components/ui';
import {
  type CultivarResponse,
  useCultivars
} from '@/features/cultivars';
import { useStandards } from '@/features/standards';
import { useAuth } from '@/features/auth';
import { useLanguage } from '@/i18n';
import { removeSession, writeSession } from '@/lib/sessionStore';
import { warnPersistenceFailed } from './persistence';
import { useComparisons, type AddResult } from './useComparisons';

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

// Android discards backgrounded PWAs, which reloads and wipes useState;
// sessionStorage survives that but still clears when the tab closes.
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

// Reads the standards context; StandardsProvider owns the bootstrap and the SSE
// listener for every call site. Thread the result down as a prop.
export function useSPVCalculator() {
  const { t, language } = useLanguage();
  const { cultivars } = useCultivars();
  const {
    standards,
    brsStandards,
    brsStandardsLoading,
    brsStandardsError,
  } = useStandards();
  const { brand } = useAuth();
  const [form, setForm] = useState<FormState>(() => readFromStorage(FORM_STORAGE_KEY, emptyForm));
  const [result, setResult] = useState<Result | null>(() => readFromStorage(RESULT_STORAGE_KEY, null));
  const { comparisons, isComparisonFull, addComparison, removeComparison } = useComparisons();

  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;

  // The BRS endpoint resolves to the session brand when it holds the licence, so a
  // licensed brand is already looking at the right list.
  const useBrsStandards = isBrsCultivar && brand?.can_sell_brs !== true;
  const activeStandards = useBrsStandards ? brsStandards : standards;
  const standardsLoading = useBrsStandards ? brsStandardsLoading : false;
  const standardsError = useBrsStandards ? brsStandardsError : null;

  // An SSE sync can replace either list under a held selection. Leaving it costs the
  // user a blank select with no reason given, or a result computed against a standard
  // that no longer exists — both silent.
  useEffect(() => {
    const stale = findStaleSelection(form, cultivars, activeStandards, standardsLoading);
    if (!stale) return;

    // The external system here is the SSE-driven list, which reaches this hook as
    // context, so there is no callback to clear the selection from.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((current) => ({
      ...current,
      ...(stale === 'cultivar' ? { cultivarName: '' } : {}),
      cultivarStandard: '',
      customPMS: null,
    }));
    setResult(null);
    toaster.create({
      title: t(stale === 'cultivar' ? 'calculator.staleCultivarToast' : 'calculator.staleStandardToast'),
      type: 'warning',
      duration: 6000,
      closable: true,
    });
  }, [form, cultivars, activeStandards, standardsLoading, t]);

  useEffect(() => {
    if (!writeSession(FORM_STORAGE_KEY, form)) warnPersistenceFailed(t);
  }, [form, t]);

  useEffect(() => {
    const persisted = result
      ? writeSession(RESULT_STORAGE_KEY, result)
      : removeSession(RESULT_STORAGE_KEY);
    if (!persisted) warnPersistenceFailed(t);
  }, [result, t]);

  const calculate = () => {
    if (!selectedCultivar || !form.cultivarStandard) return;

    const newResult = calculateResults(form, selectedCultivar, activeStandards, language);
    setResult(newResult);
    return newResult;
  };

  const addToComparison = (areaInput = ''): AddResult => {
    if (!result) return 'full';
    const standard = activeStandards.find((s) => s.id === form.cultivarStandard);
    const added = addComparison({
      id: crypto.randomUUID(),
      addedAt: Date.now(),
      cultivarName: form.cultivarName,
      standardName: standard?.name ?? '',
      form,
      result,
      // Omitted rather than stored empty, so a blank field is never mistaken for a value.
      ...(areaInput ? { areaHa: areaInput } : {}),
    });
    // A refused add must not cost the user the calculation they just ran.
    if (added !== 'added') return added;
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
    return 'added';
  };

  const clearForm = () => {
    setForm(emptyForm);
    setResult(null);
  };

  return {
    form,
    result,
    standards: activeStandards,
    standardsLoading,
    standardsError,
    comparisons,
    isComparisonFull,
    setForm,
    setResult,
    calculate,
    addToComparison,
    removeComparison,
    clearForm,
    isInline: form.plantationMethod === 'inline',
  };
}
