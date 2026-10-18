import type { NavigateFunction } from 'react-router-dom';
import type { CalculatorLoad } from '../types/calculatorLoad';

export function openInCalculator(navigate: NavigateFunction, load: CalculatorLoad): void {
  navigate('/', { state: { calculatorLoad: load } });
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
  return null;
}
