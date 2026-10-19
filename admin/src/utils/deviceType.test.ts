import { describe, expect, it } from 'vitest'
import { dictionaries, lookup } from '@/i18n'
import { deviceTypeLabel } from './deviceType'

const t = (key: Parameters<typeof lookup>[1]) => lookup(dictionaries.pt, key)

describe('deviceTypeLabel', () => {
    it.each([
        ['mobile', 'Celular'],
        ['tablet', 'Tablet'],
        ['desktop', 'Computador'],
        ['unknown', 'Desconhecido'],
    ])('names %s', (raw, label) => {
        expect(deviceTypeLabel(raw, t)).toBe(label)
    })

    it('reads a value it does not know as unknown, whatever its case', () => {
        expect(deviceTypeLabel('smart-tv', t)).toBe('Desconhecido')
        expect(deviceTypeLabel(' Mobile ', t)).toBe('Celular')
    })

    it('says nothing for a missing value, so callers keep their own placeholder', () => {
        expect(deviceTypeLabel('', t)).toBe('')
        expect(deviceTypeLabel(null, t)).toBe('')
        expect(deviceTypeLabel(undefined, t)).toBe('')
    })
})
