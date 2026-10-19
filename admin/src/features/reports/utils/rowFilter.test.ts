import { describe, expect, it } from 'vitest'
import { filterForRow } from './rowFilter'

const id = '3f2b8c1e-5a4d-4e6f-9a1b-0c2d3e4f5a6b'

describe('filterForRow', () => {
    it('maps brand and partner rows keyed by a UUID', () => {
        expect(filterForRow('brand', id)).toEqual({ filter: 'brandId', value: id })
        expect(filterForRow('partner', id)).toEqual({ filter: 'partnerId', value: id })
    })

    it('refuses a deleted brand keyed by its name, because the API answers 400', () => {
        expect(filterForRow('brand', 'Marca antiga')).toBeNull()
        expect(filterForRow('partner', 'Parceiro antigo')).toBeNull()
    })

    it('maps state and client rows unless the key is empty', () => {
        expect(filterForRow('state', 'MT')).toEqual({ filter: 'state', value: 'MT' })
        expect(filterForRow('client', 'Ana')).toEqual({ filter: 'client', value: 'Ana' })
        expect(filterForRow('state', '')).toBeNull()
        expect(filterForRow('client', '')).toBeNull()
    })

    it('has no filter for city, code and cultivar rows', () => {
        expect(filterForRow('city', 'Sorriso')).toBeNull()
        expect(filterForRow('code', '1234')).toBeNull()
        expect(filterForRow('cultivar', 'BRS')).toBeNull()
    })
})
