import type { DictKey } from '@/i18n'
import type { NumericRange } from '@/features/cultivars'

type RangeUnit = 'cm' | 'percent' | 'tonMsHaYear'

const KEYS: Record<RangeUnit, { both: DictKey; single: DictKey }> = {
    cm: { both: 'cultivars.rangeCm', single: 'cultivars.valueCm' },
    percent: { both: 'cultivars.rangePercent', single: 'cultivars.valuePercent' },
    tonMsHaYear: { both: 'cultivars.rangeTonMsHaYear', single: 'cultivars.valueTonMsHaYear' },
}

// Undefined, not a placeholder string: DetailRow turns it into the em dash.
export function formatRange(
    range: NumericRange | null | undefined,
    unit: RangeUnit,
    t: (key: DictKey, params?: Record<string, string | number>) => string,
): string | undefined {
    const lower = range?.lower?.trim() ?? ''
    const upper = range?.upper?.trim() ?? ''
    const keys = KEYS[unit]
    if (lower && upper) return t(keys.both, { lower, upper })
    if (lower || upper) return t(keys.single, { value: lower || upper })
    return undefined
}
