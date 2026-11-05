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

// O Android descarta PWAs em segundo plano, o que recarrega e zera o useState;
// o sessionStorage sobrevive a isso e ainda limpa quando a aba fecha.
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

// Um form guardado por um build antigo não tem campos posteriores, então é normalizado na leitura.
function readFormFromStorage(): FormState {
  try {
    const raw = sessionStorage.getItem(FORM_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return typeof parsed === 'object' && parsed !== null ? normalizeForm(parsed) : emptyForm;
  } catch {
    return emptyForm;
  }
}

/**
 * Lê o contexto de padrões; o StandardsProvider é dono do bootstrap e do listener SSE
 * para todo ponto de uso. Passe o resultado adiante como prop.
 */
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
  // O form que loadEntry definiu, recalculado quando as listas de que depende assentam.
  // Guardado por referência para qualquer edição posterior descartá-lo sem recalcular.
  const [pendingRecalc, setPendingRecalc] = useState<FormState | null>(null);
  const history = useHistorySession(brand?.id);
  const { comparisons, isComparisonFull, addComparison, removeComparison, insertComparison } = useComparisons();

  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;

  // O endpoint BRS resolve para a marca da sessão quando ela tem a licença, então uma
  // marca licenciada já está vendo a lista certa.
  const useBrsStandards = isBrsCultivar && brand?.can_sell_brs !== true;
  const activeStandards = useBrsStandards ? brsStandards : standards;
  // Até a primeira leitura assentar a lista é só "Outro", que um vendedor com pressa escolhe.
  const standardsLoading = useBrsStandards ? brsStandardsLoading : standardsListLoading;
  const standardsError = useBrsStandards ? brsStandardsError : null;

  // Um sync SSE pode trocar qualquer lista sob uma seleção mantida, deixando o select em
  // branco ou um resultado contra um padrão que não existe mais, ambos em silêncio.
  useEffect(() => {
    const stale = findStaleSelection(form, cultivars, activeStandards, standardsLoading);
    if (!stale) return;

    // O sistema externo aqui é a lista vinda do SSE, que chega a este hook como contexto,
    // então não há callback de onde limpar a seleção.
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

  // Roda depois do efeito de seleção obsoleta, cujo resultado lê do mesmo render:
  // calculateResults lança com PMS zero, que um padrão sumido produziria.
  useEffect(() => {
    if (!pendingRecalc) return;
    if (form !== pendingRecalc) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPendingRecalc(null);
      return;
    }
    // Um cold start chega aqui antes de qualquer lista; consumir a flag nesse momento
    // perderia o recálculo de vez.
    if (standardsLoading || cultivars.length === 0) return;
    if (form.cultivarStandard !== '' && form.cultivarStandard !== 'other' && activeStandards.length === 0) return;
    setPendingRecalc(null);
    if (findStaleSelection(form, cultivars, activeStandards, false)) return;
    if (!selectedCultivar || !isFormValid(form, selectedCultivar, activeStandards, language)) return;
    // O PMS de hoje pode diferir do salvo com a entrada, e a meta ainda tem de se manter.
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

  // A área vem do campo e assenta antes de gravar: cada patch são duas transações IndexedDB.
  // O flush antes de todo registro, congelamento e fim leva a área à entrada em que foi digitada.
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

  // Chamado quando um PDF de fato saiu do app, com os nomes digitados para ele.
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
      // Omitido em vez de gravado vazio, para um campo em branco nunca passar por valor.
      ...(areaInput ? { areaHa: areaInput } : {}),
    });
    // Uma adição recusada não pode custar ao usuário o cálculo que ele acabou de fazer.
    if (added !== 'added') return added;
    // Mesmo efeito de editar qualquer campo: o usuário precisa calcular de novo antes de
    // adicionar, o que impede adicionar duas vezes a mesma entrada por engano.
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

  // A lista de opções troca inteira numa virada BRS, então um id de padrão retido pode não
  // apontar para nada, o que aparece como "Outro" sem PMS.
  const selectCultivar = (name: string) => {
    const nextIsBrs = cultivars.find((c: CultivarResponse) => c.name === name)?.is_brs ?? false;
    const nextForm = { ...form, cultivarName: name };
    setForm(isBrsCultivar !== nextIsBrs ? { ...nextForm, cultivarStandard: '', customPMS: null } : nextForm);
    setResult(null);
  };

  // Sempre recalcula: um resultado guardado é um snapshot, e o calculador mostra os dados de hoje.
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
