import { LOCALE_BY_LANGUAGE, type Language } from "@/i18n"
import { parseNumber } from "@/utils/numbers"

/**
 * 1234.56 → "1.234,56"
 */
export function toLocaleFormat(value: number, locale: string, minDecimals = 0, maxDecimals = 3): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(value)
}

export function toDisplayFormat(value: string | null | undefined, locale: string, minDecimals = 0, maxDecimals = 3): string {
  if (!value) return ""
  const number = parseNumber(value)
  if (Number.isNaN(number)) return "-"
  return toLocaleFormat(number, locale, minDecimals, maxDecimals)
}

// Snapshots persisted by an older build can be missing a field entirely, and a
// missing number must render as a dash, not crash the screen that reads it.
export function formatValue(value: string | number | null | undefined, locale: string, suffix = ''): string {
  if (value === null || value === undefined) return '-';
  const num = typeof value === 'string' ? parseNumber(value) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + suffix;
};

// pt → R$ (Brazilian Real), en/es → US$ (USD, same underlying number —
// no exchange-rate conversion, out of scope)
export function formatCurrency(value: string | number | null | undefined, language: Language): string {
  const num = value === null || value === undefined ? NaN : typeof value === 'string' ? parseNumber(value) : value;
  const locale = LOCALE_BY_LANGUAGE[language];

  if (language === 'pt') {
    if (Number.isNaN(num)) return 'R$ -';
    return 'R$ ' + num.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  if (Number.isNaN(num)) return 'US$ -';
  return 'US$ ' + num.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

export function formatPercentage(value: string | number, locale: string): string {
  const num = typeof value === 'string' ? parseNumber(value) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + '%';
};
