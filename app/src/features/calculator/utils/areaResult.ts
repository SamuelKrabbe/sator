import type { Language } from '@/i18n'
import { parseCalculatedNumber, parseNumber } from '@/utils/numbers'
import type { AreaResult } from '../types/spvCalculator'

// Shared by the result card and by a history entry rebuilt from its stored values, so
// both show the same totals for the same area.
export function computeAreaResult(
  areaInput: string,
  weightPerHectare: string,
  investmentPerHectare: string,
  language: Language,
): AreaResult | null {
  const areaHa = parseNumber(areaInput, language)
  if (isNaN(areaHa) || areaHa <= 0) return null
  return {
    areaHa,
    totalSeeds: areaHa * parseNumber(weightPerHectare, language),
    totalInvestment: areaHa * parseCalculatedNumber(investmentPerHectare),
  }
}
