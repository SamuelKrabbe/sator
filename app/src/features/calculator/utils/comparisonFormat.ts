import { formatCount, formatCurrency, toLocaleFormat } from '@/utils/formatting'
import type { DictKey, Language } from '@/i18n'
// Straight from the module, not the feature barrel: ComparisonPage.test.tsx
// mocks that barrel, and reaching through it would pick up the mock.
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
// Countable things. efficiencyIndex is a ratio, not a count, so it keeps its tenth.
const COUNT: IndicatorKey[] = [
  'plantsPerHectare',
  'pvsPerM2',
  'plantsPerM2',
  'pvsPerLinearM',
  'plantsPerLinearM',
  'pvsAdvantage',
  'plantsAdvantage',
]

// The scale a two-cell row rounds by: the bigger side decides for both.
export function rowScale(a: number, b: number): number {
  return Math.max(Math.abs(a), Math.abs(b))
}

// An unusable indicator prints an em dash rather than NaN or Infinity — one
// broken row must never look like a real number.
export function formatIndicator(
  key: IndicatorKey,
  value: number,
  language: Language,
  locale: string,
  // The other side of the same row, so both cells round alike.
  scale?: number,
): string {
  if (!Number.isFinite(value)) return '—'
  if (MONEY.includes(key)) return formatCurrency(value, language)
  if (COUNT.includes(key)) return formatCount(value, locale, scale ?? value)
  // Both decimals, always: a "999" beside a "1.042,4" reads as two different
  // measurements of the same row.
  return toLocaleFormat(value, locale, 1, 1)
}
