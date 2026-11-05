import { formatCount, formatCurrency, toLocaleFormat } from '@/utils/formatting'
import type { DictKey, Language } from '@/i18n'
// Direto do módulo, não do barrel da feature: ComparisonPage.test.tsx mocka esse barrel,
// e passar por ele pegaria o mock.
import type { IndicatorKey } from '../utils/comparisonMetrics'

export const INDICATOR_LABEL_KEY: Record<IndicatorKey, DictKey> = {
  costPerHectare: 'comparison.indicatorCostPerHectare',
  pvsPerM2: 'comparison.indicatorPvsPerM2',
  plantsPerM2: 'comparison.indicatorPlantsPerM2',
  plantsPerHectare: 'comparison.indicatorPlantsPerHectare',
  costPerThousandPlants: 'comparison.indicatorCostPerThousandPlants',
  efficiencyIndex: 'comparison.indicatorEfficiencyIndex',
  pvsAdvantage: 'comparison.indicatorPvsAdvantage',
  plantsAdvantage: 'comparison.indicatorPlantsAdvantage',
  pvsPerLinearM: 'comparison.indicatorPvsPerLinearM',
  plantsPerLinearM: 'comparison.indicatorPlantsPerLinearM',
}

const MONEY: IndicatorKey[] = ['costPerHectare', 'costPerThousandPlants']
// Coisas contáveis. efficiencyIndex é uma razão, não uma contagem, então mantém o décimo.
const COUNT: IndicatorKey[] = [
  'plantsPerHectare',
  'pvsPerM2',
  'plantsPerM2',
  'pvsPerLinearM',
  'plantsPerLinearM',
  'pvsAdvantage',
  'plantsAdvantage',
]

/** A escala pela qual uma linha de duas células arredonda: o lado maior decide pelos dois. */
export function rowScale(a: number, b: number): number {
  return Math.max(Math.abs(a), Math.abs(b))
}

/**
 * Um indicador inutilizável imprime um travessão em vez de NaN ou Infinity: uma linha
 * quebrada nunca pode parecer um número real.
 */
export function formatIndicator(
  key: IndicatorKey,
  value: number,
  language: Language,
  locale: string,
  // O outro lado da mesma linha, para as duas células arredondarem igual.
  scale?: number,
): string {
  if (!Number.isFinite(value)) return '—'
  if (MONEY.includes(key)) return formatCurrency(value, language)
  if (COUNT.includes(key)) return formatCount(value, locale, scale ?? value)
  // Sempre com a casa decimal: um "999" ao lado de um "1.042,4" parece duas medidas
  // diferentes da mesma linha.
  return toLocaleFormat(value, locale, 1, 1)
}
