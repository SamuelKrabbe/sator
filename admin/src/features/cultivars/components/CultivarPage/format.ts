import { type NumericRange } from "@/features/cultivars";
import { APP_LOCALE } from "@/i18n/locale";
import { toDisplayFormat } from "@/utils";

export function formatRange(range: NumericRange | null | undefined): string | null {
    if (!range || (range.lower == null && range.upper == null)) return null;
    const fmt = (v: string | null) => (v != null ? toDisplayFormat(v, APP_LOCALE, 0, 3) : "?");
    return `${fmt(range.lower)}–${fmt(range.upper)}`;
}

/** Um YYYY-MM-DD puro vira meia-noite UTC; formatar em UTC mantém o dia que ele nomeia. */
export function formatCalendarDate(iso: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" })
        .format(new Date(`${iso}T00:00:00Z`));
}
