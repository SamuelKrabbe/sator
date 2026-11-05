import type { DictKey } from '@/i18n'
import type { NumericRange } from '@/features/cultivars'
import { toLocaleFormat } from '@/utils/formatting'

const shown = (value: string | null | undefined, locale: string) => {
    const trimmed = value?.trim()
    if (!trimmed) return ''
    const n = Number(trimmed)
    // A API manda decimais com ponto; um valor que ela não consegue parsear aparece como armazenado.
    return Number.isFinite(n) ? toLocaleFormat(n, locale) : trimmed
}

/** Undefined, não um texto de placeholder: a linha o transforma no travessão. */
export function formatRange(
    range: NumericRange | null | undefined,
    unit: string,
    locale: string,
    t: (key: DictKey, params?: Record<string, string | number>) => string,
): string | undefined {
    const lower = shown(range?.lower, locale)
    const upper = shown(range?.upper, locale)
    if (lower && upper && lower !== upper) return `${t('cultivars.range', { lower, upper })} ${unit}`
    if (lower || upper) return `${lower || upper} ${unit}`
    return undefined
}
