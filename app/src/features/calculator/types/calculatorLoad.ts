import type { FormState } from './spvCalculator';

// Handed to the calculator through router state when another route changes what it shows.
export type CalculatorLoad =
  | { kind: 'cultivar'; cultivarName: string }
  | { kind: 'edit'; entryId: string }
  | { kind: 'restore'; historyId: string; form: FormState; areaHa?: string };
