import type { Language } from '@/i18n'
import { parseCalculatedNumber, parseNumber } from '@/utils/numbers'
import type { AreaResult } from '../types/spvCalculator'

/**
 * Compartilhado pelo card de resultado e por uma entrada do histórico reconstruída dos
 * valores guardados, para os dois mostrarem os mesmos totais para a mesma área.
 */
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
