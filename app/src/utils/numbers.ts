import type { Language } from "@/i18n"

export function parsePercentage(value: string, language: Language): number {
  return parseNumber(value, language) / 100
}

// The comma is always decimal. Under pt/es a dot groups thousands only in a valid group
// ("1.250" = 1250, "0.500" = 0.5); under en it is decimal, as PMS has three places.
const THOUSANDS_GROUPED = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/
const PLAIN_DECIMAL = /^(?=.*\d)\d*[.,]?\d*$/

export function parseNumber(value: string, language: Language): number {
  if (!value) return NaN

  const cleaned = value.trim().replace(/\s/g, "")

  if (language !== "en" && THOUSANDS_GROUPED.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."))
  }
  if (PLAIN_DECIMAL.test(cleaned)) {
    return Number(cleaned.replace(",", "."))
  }
  return NaN
}

// Results and snapshots hold JS-formatted numbers ("1.234" is 1.234), which the
// typed-text rule above would misread as a thousand.
export function parseCalculatedNumber(value: string | null | undefined): number {
  if (!value || !value.trim()) return NaN
  return Number(value)
}

// Permissive while typing: only parseNumber has to decide which separator is the
// decimal point.
export function sanitizeNumericInputChars(value: string): string {
  return value.replace(/[^0-9,.]/g, "")
}
