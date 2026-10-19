import { LOCALE_BY_LANGUAGE, type Language } from "@/i18n"
import { parseCalculatedNumber, parseNumber } from "@/utils/numbers"

// Building an Intl formatter costs far more than using one, and a list formats several
// numbers per row, so each locale/options pair is built once.
const numberFormats = new Map<string, Intl.NumberFormat>()

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${options.minimumFractionDigits ?? ''}|${options.maximumFractionDigits ?? ''}|${options.maximumSignificantDigits ?? ''}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, options)
    numberFormats.set(key, format)
  }
  return format
}

const dateFormats = new Map<string, Intl.DateTimeFormat>()

export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options)
    dateFormats.set(key, format)
  }
  return format
}

export function toLocaleFormat(value: number, locale: string, minDecimals = 0, maxDecimals = 3): string {
  return numberFormat(locale, { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals }).format(value)
}

export function toDisplayFormat(value: number | null | undefined, locale: string, minDecimals = 0, maxDecimals = 3): string {
  if (value === null || value === undefined) return ""
  if (Number.isNaN(value)) return "-"
  return toLocaleFormat(value, locale, minDecimals, maxDecimals)
}

// A tenth of a plant is noise, except below 10, where 0,4 must not read as none. `scale`
// is the row's largest value, so "8,4" beside "240" is not a different measure.
export function formatCount(value: number, locale: string, scale = value): string {
  if (!Number.isFinite(value)) return '-'
  const decimals = Number.isFinite(scale) && Math.abs(scale) < 10 ? 1 : 0
  return toLocaleFormat(value, locale, decimals, decimals)
}

export function formatCountValue(
  value: string | number | null | undefined,
  locale: string,
  scale?: number,
): string {
  if (value === null || value === undefined || value === '') return '-'
  // A stored string is a computed result (JS-formatted), never typed text.
  const num = typeof value === 'string' ? parseCalculatedNumber(value) : value
  return formatCount(num, locale, scale ?? num)
}

// A purchase quantity: whole kilograms once it is worth counting whole, but a small
// area's few grams must not round to "0" beside a non-zero investment.
export function formatMass(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '-'
  if (Math.abs(value) >= 10) return toLocaleFormat(value, locale, 0, 0)
  return numberFormat(locale, { maximumSignificantDigits: 2 }).format(value)
}

// Snapshots persisted by an older build can be missing a field entirely, and a
// missing number must render as a dash, not crash the screen that reads it.
export function formatValue(value: string | number | null | undefined, locale: string, language: Language, suffix = ''): string {
  if (value === null || value === undefined) return '-';
  const num = typeof value === 'string' ? parseNumber(value, language) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + suffix;
};

// pt → R$ (Brazilian Real), en/es → US$ (USD, same underlying number —
// no exchange-rate conversion, out of scope)
export function formatCurrency(value: string | number | null | undefined, language: Language): string {
  const num = value === null || value === undefined ? NaN : typeof value === 'string' ? parseNumber(value, language) : value;
  const locale = LOCALE_BY_LANGUAGE[language];

  if (language === 'pt') {
    if (Number.isNaN(num)) return 'R$ -';
    return 'R$ ' + numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
  }

  if (Number.isNaN(num)) return 'US$ -';
  return 'US$ ' + numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
};

// A derived advantage, not a typed input: the tenth always shows, so a "5,0%"
// never sits beside a "4,2%" looking like a coarser measurement.
export function formatDeltaPercent(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '-'
  return toLocaleFormat(value, locale, 1, 1) + '%'
}

export function formatPercentage(value: string | number, locale: string, language: Language): string {
  const num = typeof value === 'string' ? parseNumber(value, language) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + '%';
};
