import { useEffect, useState } from 'react';
import {
  type FormState,
  type Result,
  calculateResults,
  emptyForm,
  findStaleSelection,
  isFormValid,
  normalizeForm,
  resolveQuantity
} from '@/features/calculator';
import { toaster } from '@/components/ui';
import {
  type CultivarResponse,
  useCultivars
} from '@/features/cultivars';
import { useStandards } from '@/features/standards';
import { type DeliveredClient, type HistorySnapshot, useHistorySession } from '@/features/history/hooks/useHistorySession';
import { useAuth } from '@/features/auth';
import { useLanguage } from '@/i18n';
import { removeSession, writeSession } from '@/lib/sessionStore';
import { warnPersistenceFailed } from './persistence';
import { useComparisons, type AddResult } from './useComparisons';
import { useSettledCommit } from './useSettledCommit';

// Android discards backgrounded PWAs, which reloads and wipes useState;
// sessionStorage survives that but still clears when the tab closes.
const FORM_STORAGE_KEY = 'spv-calculator-form';
const RESULT_STORAGE_KEY = 'spv-calculator-result';
const AREA_STORAGE_KEY = 'spv-calculator-area';
const AREA_PATCH_DELAY_MS = 500;

function readAreaFromStorage(): string {
  try {
    const raw = sessionStorage.getItem(AREA_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : '';
    return typeof parsed === 'string' ? parsed : '';
  } catch {
    return '';
  }
}

function readFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

// A form cached by an older build lacks later fields, so it is normalised on the way in.
function readFormFromStorage(): FormState {
  try {
    const raw = sessionStorage.getItem(FORM_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return typeof parsed === 'object' && parsed !== null ? normalizeForm(parsed) : emptyForm;
  } catch {
    return emptyForm;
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
    isLoading: standardsListLoading,
  } = useStandards();
  const { brand } = useAuth();
  const [form, setForm] = useState<FormState>(readFormFromStorage);
  const [result, setResult] = useState<Result | null>(() => readFromStorage(RESULT_STORAGE_KEY, null));
  const [areaInput, setAreaInput] = useState(readAreaFromStorage);
  // The form loadEntry set, recalculated once the lists it depends on have settled. Held by
  // reference so any later edit drops it rather than recalculating unasked.
  const [pendingRecalc, setPendingRecalc] = useState<FormState | null>(null);
  const history = useHistorySession(brand?.id);
  const { comparisons, isComparisonFull, addComparison, removeComparison, insertComparison } = useComparisons();

  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;

  // The BRS endpoint resolves to the session brand when it holds the licence, so a
  // licensed brand is already looking at the right list.
  const useBrsStandards = isBrsCultivar && brand?.can_sell_brs !== true;
  const activeStandards = useBrsStandards ? brsStandards : standards;
  // Until the first read settles the list is only "Outro", which a seller in a hurry takes.
  const standardsLoading = useBrsStandards ? brsStandardsLoading : standardsListLoading;
  const standardsError = useBrsStandards ? brsStandardsError : null;

  // An SSE sync can replace either list under a held selection, leaving a blank select
  // or a result computed against a standard that no longer exists, both silently.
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

  // Runs after the stale-selection effect, whose findings it reads from the same render:
  // calculateResults throws on a zero PMS, which a vanished standard would produce.
  useEffect(() => {
    if (!pendingRecalc) return;
    if (form !== pendingRecalc) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPendingRecalc(null);
      return;
    }
    // A cold start reaches here before either list has arrived; consuming the flag
    // then would drop the recalculation for good.
    if (standardsLoading || cultivars.length === 0) return;
    if (form.cultivarStandard !== '' && form.cultivarStandard !== 'other' && activeStandards.length === 0) return;
    setPendingRecalc(null);
    if (findStaleSelection(form, cultivars, activeStandards, false)) return;
    if (!selectedCultivar || !isFormValid(form, selectedCultivar, activeStandards, language)) return;
    // Today's PMS may differ from the one the entry was saved with, and the target must still hold.
    const resolved = resolveQuantity(form, selectedCultivar, activeStandards, language);
    if (!resolved) return;
    if (resolved.weightPerHectare !== form.weightPerHectare) setForm(resolved);
    setResult(calculateResults(resolved, selectedCultivar, activeStandards, language));
  }, [pendingRecalc, standardsLoading, form, cultivars, activeStandards, selectedCultivar, language]);

  useEffect(() => {
    if (!writeSession(FORM_STORAGE_KEY, form)) warnPersistenceFailed(t);
  }, [form, t]);

  useEffect(() => {
    const persisted = areaInput
      ? writeSession(AREA_STORAGE_KEY, areaInput)
      : removeSession(AREA_STORAGE_KEY);
    if (!persisted) warnPersistenceFailed(t);
  }, [areaInput, t]);

  useEffect(() => {
    const persisted = result
      ? writeSession(RESULT_STORAGE_KEY, result)
      : removeSession(RESULT_STORAGE_KEY);
    if (!persisted) warnPersistenceFailed(t);
  }, [result, t]);

  // The area is read from the field, not from the entry: it is what the seller is looking at.
  // Settled, not per keystroke: each patch is two IndexedDB transactions on a busy phone.
  // Flushed before every record, freeze and end, so the area reaches the entry it was typed for.
  const { schedule: scheduleAreaPatch, flush: flushAreaPatch } = useSettledCommit(history.patchArea, AREA_PATCH_DELAY_MS);
  useEffect(() => {
    if (result) scheduleAreaPatch(areaInput);
    else flushAreaPatch();
  }, [areaInput, result, scheduleAreaPatch, flushAreaPatch]);

  const snapshot = (forForm: FormState, forResult: Result): HistorySnapshot => ({
    cultivarName: forForm.cultivarName,
    standardName: activeStandards.find((s) => s.id === forForm.cultivarStandard)?.name ?? '',
    form: forForm,
    result: forResult,
    areaHa: areaInput,
  });

  const calculate = () => {
    if (!selectedCultivar || !form.cultivarStandard) return;

    const resolved = resolveQuantity(form, selectedCultivar, activeStandards, language);
    if (!resolved) return;
    if (resolved.weightPerHectare !== form.weightPerHectare) setForm(resolved);
    const newResult = calculateResults(resolved, selectedCultivar, activeStandards, language);
    setResult(newResult);
    flushAreaPatch();
    history.record(snapshot(resolved, newResult));
    return newResult;
  };

  // Called once a PDF has actually left the app, with the names typed for it.
  const freezeHistory = (client: DeliveredClient) => {
    flushAreaPatch();
    history.freeze(client, result ? snapshot(form, result) : null);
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
    flushAreaPatch();
    history.end();
    return 'added';
  };

  const clearForm = () => {
    setForm(emptyForm);
    setResult(null);
    setAreaInput('');
    flushAreaPatch();
    history.end();
  };

  // The option list swaps wholesale on a BRS flip, so a retained standard id can point
  // at nothing, which reads as "Other" with no PMS.
  const selectCultivar = (name: string) => {
    const nextIsBrs = cultivars.find((c: CultivarResponse) => c.name === name)?.is_brs ?? false;
    const nextForm = { ...form, cultivarName: name };
    setForm(isBrsCultivar !== nextIsBrs ? { ...nextForm, cultivarStandard: '', customPMS: null } : nextForm);
    setResult(null);
  };

  // Always recalculates: a stored result is a snapshot, and the calculator shows today's data.
  const loadEntry = (nextForm: FormState, areaHa = '') => {
    setForm(nextForm);
    setAreaInput(areaHa);
    setResult(null);
    setPendingRecalc(nextForm);
    flushAreaPatch();
    history.end();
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
    insertComparison,
    clearForm,
    areaInput,
    setAreaInput,
    selectCultivar,
    loadEntry,
    freezeHistory,
    isInline: form.plantationMethod === 'inline',
  };
}
