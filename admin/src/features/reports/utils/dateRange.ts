import type { CompareMode, DateRange, RangePreset } from "../types/report";

const DAY_MS = 24 * 60 * 60 * 1000;

function parse(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function format(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

// Day-of-month clamps rather than rolls over, so 03-31 minus a month is 02-28, not 03-03.
function shiftMonths(date: string, months: number): string {
  const d = parse(date);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month0 = total - year * 12;
  return format(new Date(Date.UTC(year, month0, Math.min(d.getUTCDate(), daysInMonth(year, month0)))));
}

function addDays(date: string, days: number): string {
  return format(new Date(parse(date).getTime() + days * DAY_MS));
}

function dayCount(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY_MS) + 1;
}

function firstOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function lastOfMonth(date: string): string {
  const d = parse(date);
  return format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), daysInMonth(d.getUTCFullYear(), d.getUTCMonth()))));
}

/** Today as YYYY-MM-DD on the Brasília calendar, where the API draws its day boundaries. */
export function saoPauloToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

function validCustom(custom?: { from: string; to: string }): custom is { from: string; to: string } {
  return !!custom && !!custom.from && !!custom.to && custom.from <= custom.to;
}

function primaryRange(
  preset: RangePreset,
  today: string,
  custom?: { from: string; to: string },
): { from: string; to: string } {
  switch (preset) {
    case "lastMonth": {
      const from = shiftMonths(firstOfMonth(today), -1);
      return { from, to: lastOfMonth(from) };
    }
    case "thisYear":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "last12Months":
      return { from: addDays(shiftMonths(today, -12), 1), to: today };
    case "custom":
      return validCustom(custom) ? custom : { from: firstOfMonth(today), to: today };
    default:
      return { from: firstOfMonth(today), to: today };
  }
}

function previousRange(preset: RangePreset, range: { from: string; to: string }): { from: string; to: string } {
  switch (preset) {
    case "lastMonth": {
      const from = shiftMonths(range.from, -1);
      return { from, to: lastOfMonth(from) };
    }
    case "thisYear":
      return { from: shiftMonths(range.from, -12), to: shiftMonths(range.to, -12) };
    case "last12Months":
      return { from: shiftMonths(range.from, -12), to: addDays(range.from, -1) };
    case "custom": {
      const to = addDays(range.from, -1);
      return { from: addDays(to, -(dayCount(range.from, range.to) - 1)), to };
    }
    default:
      return { from: shiftMonths(range.from, -1), to: shiftMonths(range.to, -1) };
  }
}

/** The primary range for a preset and what it is measured against. */
export function resolveRange(
  preset: RangePreset,
  today: string,
  custom?: { from: string; to: string },
  compareWith: CompareMode = "previous",
): DateRange {
  // An unusable custom range reads as this month, and compares like it.
  const effective: RangePreset = preset === "custom" && !validCustom(custom) ? "thisMonth" : preset;
  const range = primaryRange(effective, today, custom);
  if (compareWith === "yearAgo") {
    return { ...range, compareFrom: shiftMonths(range.from, -12), compareTo: shiftMonths(range.to, -12) };
  }
  const prev = previousRange(effective, range);
  return { ...range, compareFrom: prev.from, compareTo: prev.to };
}
