import type { Language } from "@/i18n"

export function parsePercentage(value: string, language: Language): number {
  return parseNumber(value, language) / 100
}

// Typed text. The comma is a decimal separator in every language. Under pt and es a
// dot is a thousands separator only in a well-formed group ("1.250" is 1250),
// otherwise a lone dot is a decimal point ("1.5"); the first group cannot lead with
// 0, so "0.500" is 0.5. Under en a dot is always the decimal point: PMS is typed
// with three decimals ("1.125"), and reading that as 1125 is off by a thousand.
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
