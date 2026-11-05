import type { Language } from '@/i18n'
import type { NumericRange } from '@/features/cultivars'
import { parseNumber, parsePercentage } from '@/utils/numbers'
import type { FormState } from '../types/spvCalculator'

const rangeEnds = (range: NumericRange | null | undefined) =>
  [range?.lower, range?.upper]
    .map((v) => Number(v?.trim() || NaN))
    .filter((n) => Number.isFinite(n) && n > 0)

/**
 * A meta publicada é por m², e um cálculo em linha conta plantas por metro linear de
 * linha, que é o valor por m² vezes o espaçamento.
 */
export function targetSuggestions(range: NumericRange | null | undefined, form: FormState, language: Language): number[] {
  let spacingMetres = 1
  if (form.plantationMethod === 'inline') {
    spacingMetres = parseNumber(form.plantationLineSpacing, language) / 100
    if (!Number.isFinite(spacingMetres) || spacingMetres <= 0) return []
  }
  const values = rangeEnds(range).map((n) => Math.round(n * spacingMetres * 10) / 10)
  return [...new Set(values)].filter((n) => n > 0)
}

/**
 * A taxa de semeadura publicada conta sementes puras viáveis, então o peso comercial é
 * escalado por pureza e viabilidade antes de ficar ao lado dela.
 */
export function pureViableKgPerHectare(form: FormState, weightPerHectare: string, language: Language): number | null {
  const kg = parseNumber(weightPerHectare, language) * parsePercentage(form.purityPoint, language) * parsePercentage(form.viability, language)
  return Number.isFinite(kg) && kg > 0 ? kg : null
}
