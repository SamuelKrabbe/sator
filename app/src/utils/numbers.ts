export function parsePercentage(value: string): number {
  return parseNumber(value) / 100
}

// Locale-agnostic: the last comma or dot is the decimal separator, so "1.234,56"
// and "1,234.56" resolve alike.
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

// Permissive while typing: only parseNumber has to decide which separator is the
// decimal point.
export function sanitizeNumericInputChars(value: string): string {
  return value.replace(/[^0-9,.]/g, "")
}
