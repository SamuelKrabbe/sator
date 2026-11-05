import type { NavigateFunction } from 'react-router-dom';
import type { CalculatorLoad } from '../types/calculatorLoad';
import type { ComparisonEntry } from '../types/comparison';
import type { ComparisonLoad } from '../types/comparisonLoad';
import { normalizeForm } from './formState';

/**
 * replace: uma carga enviada de um overlay nesta mesma rota não deve deixar esse overlay
 * a um toque de voltar.
 */
export function openInCalculator(navigate: NavigateFunction, load: CalculatorLoad, options?: { replace?: boolean }): void {
  navigate('/', { state: { calculatorLoad: load }, replace: options?.replace });
}

/**
 * history.state sobrevive ao app e ninguém o tipa, então o formato é checado antes de
 * se confiar nele.
 */
export function readCalculatorLoad(state: unknown): CalculatorLoad | null {
  if (typeof state !== 'object' || state === null) return null;
  const load = (state as { calculatorLoad?: unknown }).calculatorLoad;
  if (typeof load !== 'object' || load === null) return null;
  const candidate = load as Record<string, unknown>;
  if (candidate.kind === 'cultivar' && typeof candidate.cultivarName === 'string') {
    return { kind: 'cultivar', cultivarName: candidate.cultivarName };
  }
  if (candidate.kind === 'edit' && typeof candidate.entryId === 'string') {
    return { kind: 'edit', entryId: candidate.entryId };
  }
  if (
    candidate.kind === 'restore' &&
    typeof candidate.historyId === 'string' &&
    typeof candidate.form === 'object' &&
    candidate.form !== null
  ) {
    return {
      kind: 'restore',
      historyId: candidate.historyId,
      // Uma entrada salva por um build antigo não tem os campos adicionados depois.
      form: normalizeForm(candidate.form),
      ...(typeof candidate.areaHa === 'string' ? { areaHa: candidate.areaHa } : {}),
    };
  }
  return null;
}

/**
 * replace: o par é aberto da folha de histórico, cuja entrada (?history) o voltar não
 * deve reabrir.
 */
export function openInComparison(navigate: NavigateFunction, entries: [ComparisonEntry, ComparisonEntry]): void {
  navigate('/comparison', { state: { comparisonLoad: { entries } }, replace: true });
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export function readComparisonLoad(state: unknown): ComparisonLoad | null {
  if (!isObject(state) || !isObject(state.comparisonLoad)) return null;
  const { entries } = state.comparisonLoad;
  if (!Array.isArray(entries) || entries.length !== 2) return null;
  const readable = entries.every(
    (entry) => isObject(entry) && typeof entry.id === 'string' && isObject(entry.form) && isObject(entry.result),
  );
  if (!readable) return null;
  // Snapshots salvos por um build antigo não têm os campos adicionados depois.
  const [a, b] = (entries as ComparisonEntry[]).map((entry) => ({ ...entry, form: normalizeForm(entry.form) }));
  return { entries: [a, b] };
}
