import type { Language } from "@/i18n"

export function parsePercentage(value: string, language: Language): number {
  return parseNumber(value, language) / 100
}

// A vírgula é sempre decimal. Em pt/es o ponto só agrupa milhares num grupo válido
// ("1.250" = 1250, "0.500" = 0.5); em en é decimal, já que o PMS tem três casas.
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

// Resultados e snapshots guardam números formatados em JS ("1.234" é 1.234), que a
// regra de texto digitado acima leria como milhar.
export function parseCalculatedNumber(value: string | null | undefined): number {
  if (!value || !value.trim()) return NaN
  return Number(value)
}

// Permissivo durante a digitação: só parseNumber decide qual separador é o decimal.
export function sanitizeNumericInputChars(value: string): string {
  return value.replace(/[^0-9,.]/g, "")
}
