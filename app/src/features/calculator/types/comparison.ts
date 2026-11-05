import type { FormState, Result } from './spvCalculator';

/**
 * Congelada no momento em que foi adicionada: cultivares e padrões mudam via SSE, e uma
 * comparação tem de continuar mostrando o que foi calculado.
 */
export interface ComparisonEntry {
  id: string;
  addedAt: number;
  cultivarName: string;
  standardName: string;
  form: FormState;
  result: Result;
  /**
   * String crua do input, não número parseado: formatar um de volta para o input depende
   * do locale. Ausente em entradas gravadas antes do campo existir.
   */
  areaHa?: string;
}
