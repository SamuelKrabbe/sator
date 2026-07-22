export function parsePercentage(value: string): number {
  return parseNumber(value) / 100
}

/**
 * Locale-agnostic parse: treats the LAST comma/dot in the string as the
 * decimal separator and strips all others (thousands grouping), so both
 * "1.234,56" (pt-BR) and "1,234.56" (en-US) resolve to the same number.
 */
export function parseNumber(value: string): number {
  if (!value) return NaN

  const cleaned = value.trim().replace(/\s/g, "")

  const lastComma = cleaned.lastIndexOf(",")
  const lastDot = cleaned.lastIndexOf(".")
  const decimalIndex = Math.max(lastComma, lastDot)

  if (decimalIndex === -1) {
    return Number(cleaned)
  }

  const integerPart = cleaned.slice(0, decimalIndex).replace(/[.,]/g, "")
  const decimalPart = cleaned.slice(decimalIndex + 1)

  return Number(`${integerPart}.${decimalPart}`)
}

/**
 * Permissive onChange keystroke gate: strips anything that isn't a digit,
 * comma, or dot. Allows multiple separators while typing (e.g. "1.234.")
 * since only parseNumber needs to resolve which one is the decimal point.
 */
export function sanitizeNumericInputChars(value: string): string {
  return value.replace(/[^0-9,.]/g, "")
}
