import { parseNumber } from '@/utils/numbers'
import type { DictKey } from '@/i18n'

export type FieldValidator = (value: string) => DictKey | null

const isBlank = (value: string) => value.trim() === ''

export const validatePercentRange: FieldValidator = (value) => {
  if (isBlank(value)) return 'common.requiredField'
  const n = parseNumber(value)
  return isNaN(n) || n <= 0 || n > 100 ? 'calculator.errorPercentRange' : null
}

export const validatePositive: FieldValidator = (value) => {
  if (isBlank(value)) return 'common.requiredField'
  const n = parseNumber(value)
  return isNaN(n) || n <= 0 ? 'calculator.errorPositive' : null
}
