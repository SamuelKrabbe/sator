import { APP_LOCALE } from "@/i18n/locale"
import { parseNumber } from "@/utils/numbers"

/**
 * "1.234,56" → "1234.56"
 * "1234,56"  → "1234.56"
 * "1234.56"  → "1234.56"
 */
export function toInternationalFormat(value: string): string {
  if (!value) return ""

  const cleaned = value.trim().replace(/\s/g, "")

  const lastComma = cleaned.lastIndexOf(",")
  const lastDot = cleaned.lastIndexOf(".")

  // Determine decimal separator by last occurrence
  const decimalIndex = Math.max(lastComma, lastDot)

  if (decimalIndex === -1) {
    // No decimal separator at all
    return cleaned.replace(/[.,]/g, "")
  }

  const integerPart = cleaned.slice(0, decimalIndex).replace(/[.,]/g, "")
  const decimalPart = cleaned.slice(decimalIndex + 1)

  return `${integerPart}.${decimalPart}`
}

/**
 * 1234.56 → "1.234,56"
 */
export function toLocaleFormat(value: number, locale: string, minDecimals = 0, maxDecimals = 3): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(value)
}

export function toDisplayFormat(value: string, locale: string, minDecimals = 0, maxDecimals = 3): string {
  if (!value) return ""
  const number = parseNumber(value)
  if (Number.isNaN(number)) return "-"
  return toLocaleFormat(number, locale, minDecimals, maxDecimals)
}

// Helper function to safely format numeric values
export function formatValue(value: string | number, suffix = ''): string {
  const num = typeof value === 'string' ? parseNumber(value) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, APP_LOCALE) + suffix;
};

// Helper function to format currency
export function formatCurrency(value: string | number): string {
  const num = typeof value === 'string' ? parseNumber(value) : value;
  if (Number.isNaN(num)) return 'R$ -';
  return 'R$ ' + num.toLocaleString(APP_LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

// Helper function to format percentage
export function formatPercentage(value: string | number): string {
  const num = typeof value === 'string' ? parseNumber(value) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, APP_LOCALE) + '%';
};
