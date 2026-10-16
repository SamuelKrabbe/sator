import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { formatRange } from './formatRange'

const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries.pt, key), params)

describe('formatRange', () => {
    it('joins both ends with the unit', () => {
        expect(formatRange({ lower: '30', upper: '60' }, 'cm', t)).toBe('30 a 60 cm')
    })

    it('shows only the end that is present, with its unit', () => {
        expect(formatRange({ lower: '30', upper: null }, 'cm', t)).toBe('30 cm')
        expect(formatRange({ lower: '', upper: '60' }, 'percent', t)).toBe('60%')
    })

    it('is undefined when there is no range, so the row prints an em dash', () => {
        expect(formatRange(null, 'cm', t)).toBeUndefined()
        expect(formatRange(undefined, 'cm', t)).toBeUndefined()
        expect(formatRange({ lower: null, upper: null }, 'tonMsHaYear', t)).toBeUndefined()
        expect(formatRange({ lower: ' ', upper: '' }, 'cm', t)).toBeUndefined()
    })
})
