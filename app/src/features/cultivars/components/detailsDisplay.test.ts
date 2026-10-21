import { describe, expect, it } from 'vitest'
import type { CultivarDetailsResponse, DetailsSource } from '@/features/cultivars'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { sourceLine, sourceName } from './detailsDisplay'

const t = (key: DictKey, params?: Record<string, string | number>) => interpolate(lookup(dictionaries.pt, key), params)

const withSources = (sources?: DetailsSource[]): CultivarDetailsResponse => ({ id: 'd', cultivar_id: 'c', sources })
const src = (type: DetailsSource['type'], title: string | null = null, checked_on: string | null = null): DetailsSource => ({
    type,
    title,
    url: null,
    checked_on,
})

describe('sourceName', () => {
    it('names the first source only', () => {
        expect(sourceName(withSources([src('unipasto'), src('embrapa')]), t)).toBe('Unipasto')
        expect(sourceName(withSources([src('embrapa', 'Pasto Certo'), src('other', 'Boletim')]), t)).toBe('Embrapa')
        expect(sourceName(withSources([src('other', ' Boletim Matsuda '), src('embrapa')]), t)).toBe('Boletim Matsuda')
    })

    it('falls back to a generic reference when there is no source', () => {
        expect(sourceName(withSources([]), t)).toBe('Outra referência')
        expect(sourceName(withSources([src('other')]), t)).toBe('Outra referência')
        expect(sourceName(withSources(), t)).toBe('Outra referência')
    })
})

describe('sourceLine', () => {
    it('keeps the single-source wording', () => {
        expect(sourceLine(withSources([src('embrapa', 'Pasto Certo')]), 'pt-BR', t)).toBe('Fonte: Embrapa – Pasto Certo')
        expect(sourceLine(withSources([src('embrapa', 'Pasto Certo', '2026-10-01')]), 'pt-BR', t))
            .toBe('Fonte: Embrapa – Pasto Certo, consultado em 10/2026')
        expect(sourceLine(withSources([src('other')]), 'pt-BR', t)).toBe('Fonte: Outra referência')
    })

    it('lists every source in order, dating only those that have a date', () => {
        const details = withSources([
            src('embrapa', 'Pasto Certo', '2026-10-01'),
            src('other', 'Boletim Matsuda'),
            src('unipasto', null, '2026-09-15'),
        ])

        expect(sourceLine(details, 'pt-BR', t)).toBe('Fontes: Embrapa – Pasto Certo (10/2026); Boletim Matsuda; Unipasto (09/2026)')
    })

    it('ignores a date that is not a calendar date', () => {
        expect(sourceLine(withSources([src('embrapa', null, 'ontem'), src('unipasto')]), 'pt-BR', t)).toBe('Fontes: Embrapa; Unipasto')
    })

    it('cites nothing when the record has no sources', () => {
        expect(sourceLine(withSources([]), 'pt-BR', t)).toBeNull()
        // A record cached before `sources` existed carries the key not at all.
        expect(sourceLine({ id: 'd', cultivar_id: 'c' }, 'pt-BR', t)).toBeNull()
        expect(sourceLine({ id: 'd', cultivar_id: 'c', source: 'embrapa' } as CultivarDetailsResponse, 'pt-BR', t)).toBeNull()
    })
})
