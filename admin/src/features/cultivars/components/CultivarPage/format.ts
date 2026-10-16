import { type NumericRange } from "@/features/cultivars";
import { APP_LOCALE } from "@/i18n/locale";
import { toDisplayFormat } from "@/utils";

export function formatRange(range: NumericRange | null | undefined): string | null {
    if (!range || (range.lower == null && range.upper == null)) return null;
    const fmt = (v: string | null) => (v != null ? toDisplayFormat(v, APP_LOCALE, 0, 3) : "?");
    return `${fmt(range.lower)}–${fmt(range.upper)}`;
}

export function isRangeInverted(r: NumericRange | null | undefined): boolean {
    return !!(r?.lower?.trim() && r.upper?.trim() && Number(r.lower) > Number(r.upper));
}

export function isFraction(n: number | null | undefined): boolean {
    return n != null && !Number.isInteger(n);
}
