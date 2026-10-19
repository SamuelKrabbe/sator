import type { NavigateFunction } from 'react-router-dom';
import type { CalculatorLoad } from '../types/calculatorLoad';
import type { ComparisonEntry } from '../types/comparison';
import type { ComparisonLoad } from '../types/comparisonLoad';
import { normalizeForm } from './formState';

// replace: a load sent from an overlay on this same route should not leave that overlay
// one back-press away.
export function openInCalculator(navigate: NavigateFunction, load: CalculatorLoad, options?: { replace?: boolean }): void {
  navigate('/', { state: { calculatorLoad: load }, replace: options?.replace });
}

// history.state outlives the app and is not typed by anyone, so the shape is checked
// before it is trusted.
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
      // An entry saved by an older build lacks the fields added since.
      form: normalizeForm(candidate.form),
      ...(typeof candidate.areaHa === 'string' ? { areaHa: candidate.areaHa } : {}),
    };
  }
  return null;
}

// replace: the pair is opened from the history sheet, whose entry (?history) back must not return to.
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
  // Snapshots saved by an older build lack the fields added since.
  const [a, b] = (entries as ComparisonEntry[]).map((entry) => ({ ...entry, form: normalizeForm(entry.form) }));
  return { entries: [a, b] };
}
