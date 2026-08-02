import type { FormState, Result } from './spvCalculator';

// A finished calculation, frozen at the moment it was added. Names are
// resolved and stored rather than looked up on render because the cultivar
// and standard lists can change under the user via SSE, and a comparison
// must keep showing what was actually calculated.
export interface ComparisonEntry {
  id: string;
  addedAt: number;
  cultivarName: string;
  standardName: string;
  form: FormState;
  result: Result;
}
