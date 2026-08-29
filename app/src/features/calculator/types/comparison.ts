import type { FormState, Result } from './spvCalculator';

// Frozen at the moment it was added: cultivars and standards change under the user
// via SSE, and a comparison must keep showing what was calculated.
export interface ComparisonEntry {
  id: string;
  addedAt: number;
  cultivarName: string;
  standardName: string;
  form: FormState;
  result: Result;
  // A raw input string, not a parsed number: formatting one back into an input is
  // not locale-agnostic. Absent on entries written before the field existed.
  areaHa?: string;
}
