import type { Granularity, Metric, Totals } from "../types/report";

const TZ = "America/Sao_Paulo";

export type Delta =
  | { kind: "none" }
  | { kind: "new" }
  | { kind: "change"; pct: number };

/** "none" when both sides are zero, "new" when there was nothing to compare against. */
export function computeDelta(current: number, previous: number): Delta {
  if (previous === 0) return current === 0 ? { kind: "none" } : { kind: "new" };
  return { kind: "change", pct: (current - previous) / previous };
}

export function formatPercent(pct: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero",
  }).format(pct);
}

export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

// Results arrive JS-formatted ("37.505"); rounded as the app shows them, where a tenth of a
// plant is noise except below 10.
export function formatCalculated(value: number, locale: string, decimals = Math.abs(value) < 10 ? 1 : 0): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

export function formatKg(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} kg`;
}

// R$ and US$ are written out in every language: the report never converts between them.
export function formatMoney(value: number, currency: "BRL" | "USD", locale: string): string {
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return `${currency === "BRL" ? "R$" : "US$"} ${number}`;
}

export function formatMetric(metric: Metric, value: number, locale: string): string {
  switch (metric) {
    case "volume_kg":
      return formatKg(value, locale);
    case "value_brl":
      return formatMoney(value, "BRL", locale);
    case "value_usd":
      return formatMoney(value, "USD", locale);
    default:
      return formatCount(value, locale);
  }
}

// For a card too narrow for the full figure: "R$ 1,2 mi" over "R$ 1.234.567,89".
export function formatMetricCompact(metric: Metric, value: number, locale: string): string {
  const number = new Intl.NumberFormat(locale, { notation: "compact" }).format(value);
  switch (metric) {
    case "volume_kg":
      return `${number} kg`;
    case "value_brl":
      return `R$ ${number}`;
    case "value_usd":
      return `US$ ${number}`;
    default:
      return number;
  }
}

export function metricOf(source: Pick<Totals, Metric>, metric: Metric): number {
  return source[metric];
}

export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

function utcDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** A bucket's date from the API (YYYY-MM-DD; a month is keyed by its first day). */
export function formatBucket(date: string, granularity: Granularity, locale: string, long = false): string {
  const options: Intl.DateTimeFormatOptions =
    granularity === "month"
      ? { timeZone: "UTC", month: long ? "long" : "short", year: long ? "numeric" : "2-digit" }
      : long
        ? { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }
        : { timeZone: "UTC", day: "2-digit", month: "2-digit" };
  return new Intl.DateTimeFormat(locale, options).format(utcDate(date));
}

/** A YYYY-MM-DD from the range controls, shown as the reader's own date. */
export function formatRangeDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(utcDate(date));
}
