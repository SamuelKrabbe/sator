import { LOCALE_BY_LANGUAGE, type Language } from "@/i18n"
import { parseCalculatedNumber, parseNumber } from "@/utils/numbers"

export function toLocaleFormat(value: number, locale: string, minDecimals = 0, maxDecimals = 3): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(value)
}

export function toDisplayFormat(value: number | null | undefined, locale: string, minDecimals = 0, maxDecimals = 3): string {
  if (value === null || value === undefined) return ""
  if (Number.isNaN(value)) return "-"
  return toLocaleFormat(value, locale, minDecimals, maxDecimals)
}

// Seeds and plants are things you can count: a tenth of a plant is noise on
// screen. Below 10 the tenth is the whole signal, so it stays — rounding 0,4
// plants/m² to "0" would read as none at all. Pass `scale` — the largest value
// shown alongside this one — so that call is made once for the whole row: a
// "8,4" beside a "240" would otherwise read as two different measurements.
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
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(value)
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
