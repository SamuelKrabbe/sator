import type { Language } from '@/i18n'
import type { NumericRange } from '@/features/cultivars'
import { parseNumber, parsePercentage } from '@/utils/numbers'
import type { FormState } from '../types/spvCalculator'

const rangeEnds = (range: NumericRange | null | undefined) =>
  [range?.lower, range?.upper]
    .map((v) => Number(v?.trim() || NaN))
    .filter((n) => Number.isFinite(n) && n > 0)

// The published target is per m², while an inline calculation counts plants per linear
// metre of row, which is the m² figure times the row spacing.
export function targetSuggestions(range: NumericRange | null | undefined, form: FormState, language: Language): number[] {
  let spacingMetres = 1
  if (form.plantationMethod === 'inline') {
    spacingMetres = parseNumber(form.plantationLineSpacing, language) / 100
    if (!Number.isFinite(spacingMetres) || spacingMetres <= 0) return []
  }
  const values = rangeEnds(range).map((n) => Math.round(n * spacingMetres * 10) / 10)
  return [...new Set(values)].filter((n) => n > 0)
}

// The published seeding rate counts pure viable seed, so the commercial weight is scaled
// by purity and viability before it is set beside it.
export function pureViableKgPerHectare(form: FormState, weightPerHectare: string, language: Language): number | null {
  const kg = parseNumber(weightPerHectare, language) * parsePercentage(form.purityPoint, language) * parsePercentage(form.viability, language)
  return Number.isFinite(kg) && kg > 0 ? kg : null
}
