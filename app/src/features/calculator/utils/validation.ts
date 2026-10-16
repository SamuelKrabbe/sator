import { parseNumber } from '@/utils/numbers'
import type { DictKey, Language } from '@/i18n'

export type FieldValidator = (value: string, language: Language) => DictKey | null

const isBlank = (value: string) => value.trim() === ''

export const validatePercentRange: FieldValidator = (value, language) => {
  if (isBlank(value)) return 'common.requiredField'
  const n = parseNumber(value, language)
  return isNaN(n) || n <= 0 || n > 100 ? 'calculator.errorPercentRange' : null
}

export const validatePositive: FieldValidator = (value, language) => {
  if (isBlank(value)) return 'common.requiredField'
  const n = parseNumber(value, language)
  return isNaN(n) || n <= 0 ? 'calculator.errorPositive' : null
}
