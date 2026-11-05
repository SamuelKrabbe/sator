import { describe, expect, it } from 'vitest'
import { toSlug } from './slug'

// A API aceita ^[a-z0-9]+(-[a-z0-9]+)*$ e recusa o resto com 400.
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe('toSlug', () => {
    it.each([
        ['Vetmais', 'vetmais'],
        ['Agro Cia', 'agro-cia'],
        ['Agro - Cia', 'agro-cia'],
        ['Sementes &', 'sementes'],
        ['& Sementes', 'sementes'],
        ['  Agro   Cia  ', 'agro-cia'],
        ['Agro -- Cia', 'agro-cia'],
        ['-Agro-', 'agro'],
        ['Fazenda São João', 'fazenda-sao-joao'],
        ['Agro & Cia', 'agro-cia'],
        ['Agro_Cia', 'agrocia'],
    ])('turns %j into %j', (name, slug) => {
        expect(toSlug(name)).toBe(slug)
    })

    it.each(['Agro - Cia', 'Sementes &', 'A -- B', '-x-'])('yields a slug the API accepts for %j', (name) => {
        expect(toSlug(name)).toMatch(SLUG_PATTERN)
    })

    it('yields an empty slug for a name with nothing slug-safe, which the dialog flags', () => {
        expect(toSlug('🌱 & -')).toBe('')
    })
})
