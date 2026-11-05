import type { FormState } from './spvCalculator';

/** Passado ao calculador pelo router state quando outra rota muda o que ele mostra. */
export type CalculatorLoad =
  | { kind: 'cultivar'; cultivarName: string }
  | { kind: 'edit'; entryId: string }
  | { kind: 'restore'; historyId: string; form: FormState; areaHa?: string };
