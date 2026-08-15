import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useAuth } from '@/features/auth';
import { useEvents } from '@/features/events';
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
  const { comparisons, isComparisonFull, addComparison, removeComparison, clearComparisons } = useComparisons();

  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;
  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);
  const [brsStandardsLoading, setBrsStandardsLoading] = useState(false);
  const [brsStandardsError, setBrsStandardsError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();

  // Bumped on every new fetch so a response that resolves after a newer one
  // was already kicked off (stale cultivar/brand, or an SSE-triggered
  // refetch racing the mount fetch) can't clobber fresher state.
  const brsRequestIdRef = useRef(0);

  const fetchBrsStandards = useCallback(() => {
    const requestId = ++brsRequestIdRef.current;
    setBrsStandardsLoading(true);
    setBrsStandardsError(null);
    return getBrsStandards(sessionBrandId)
      .then((data) => {
        if (brsRequestIdRef.current !== requestId) return;
        setBrsStandards(data);
        setBrsStandardsLoading(false);
      })
      .catch((e) => {
        if (brsRequestIdRef.current !== requestId) return;
        console.error('[useSPVCalculator] BRS standards fetch failed:', e);
        setBrsStandards([]);
        setBrsStandardsError(e instanceof Error ? e : new Error(String(e)));
        setBrsStandardsLoading(false);
      });
  }, [sessionBrandId]);

  useEffect(() => {
    // Reacting to an external system (network fetch), same shape allowed
    // elsewhere (e.g. AuthProvider's partner sync) — setBrsStandardsLoading
    // happens synchronously inside fetchBrsStandards before the network call
    // resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isBrsCultivar) void fetchBrsStandards();
  }, [isBrsCultivar, fetchBrsStandards]);

  // getBrsStandards is deliberately network-first (see brsApi.ts) specifically
  // because a can_sell_brs revocation must never keep serving a cached/stale
  // resolved brand's standards — but React state doesn't know a licence
  // changed mid-session unless told. can_sell_brs flips broadcast on the
  // partner_brands SSE entity (not brand_standards, which wouldn't fire for
  // this at all), so that's what triggers the refetch here.
  useEffect(() => {
    if (!isBrsCultivar) return;
    if (!lastEvent || lastEvent.entity !== 'partner_brands') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchBrsStandards();
  }, [lastEvent, isBrsCultivar, fetchBrsStandards]);

  const activeStandards = isBrsCultivar ? brsStandards : standards;
  const standardsLoading = isBrsCultivar ? brsStandardsLoading : false;
  const standardsError = isBrsCultivar ? brsStandardsError : null;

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

  const addToComparison = (areaInput = ''): boolean => {
    if (!result) return false;
    const standard = activeStandards.find((s) => s.id === form.cultivarStandard);
    const added = addComparison({
      id: crypto.randomUUID(),
      addedAt: Date.now(),
      cultivarName: form.cultivarName,
      standardName: standard?.name ?? '',
      form,
      result,
      // Omitted rather than stored empty, so a blank calculator field doesn't
      // become a junk value later mistaken for "the user typed nothing here
      // on purpose."
      ...(areaInput ? { areaHa: areaInput } : {}),
    });
    // A refused add must not cost the user the calculation they just ran.
    if (!added) return false;
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
    return true;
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
    clearComparisons,
    clearForm,
    isInline: form.plantationMethod === 'inline',
  };
}
