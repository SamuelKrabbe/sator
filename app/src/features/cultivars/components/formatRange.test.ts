import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { formatRange } from './formatRange'

const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries.pt, key), params)

describe('formatRange', () => {
    it('joins both ends with the unit, in the viewer locale', () => {
        expect(formatRange({ lower: '1.5', upper: '2.5' }, 'cm', 'pt-BR', t)).toBe('1,5 a 2,5 cm')
        expect(formatRange({ lower: '1200', upper: '1500' }, 'g/animal/dia', 'pt-BR', t)).toBe('1.200 a 1.500 g/animal/dia')
    })

    it('shows one end when only one is present, or both are equal', () => {
        expect(formatRange({ lower: '30', upper: null }, 'cm', 'pt-BR', t)).toBe('30 cm')
        expect(formatRange({ lower: '', upper: '60' }, '% da MS', 'pt-BR', t)).toBe('60 % da MS')
        expect(formatRange({ lower: '3', upper: '3' }, 'UA/ha', 'pt-BR', t)).toBe('3 UA/ha')
    })

    it('is undefined when there is no range, so the row prints an em dash', () => {
        expect(formatRange(null, 'cm', 'pt-BR', t)).toBeUndefined()
        expect(formatRange(undefined, 'cm', 'pt-BR', t)).toBeUndefined()
        expect(formatRange({ lower: null, upper: null }, 'cm', 'pt-BR', t)).toBeUndefined()
        expect(formatRange({ lower: ' ', upper: '' }, 'cm', 'pt-BR', t)).toBeUndefined()
    })
})
