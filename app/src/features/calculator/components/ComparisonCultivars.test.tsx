import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/utils'
import type { ComparisonEntry } from '@/features/calculator'
import type { CultivarDetailsResponse } from '@/features/cultivars'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { comparisonLabelsById } from '../utils/entryLabel'
import { ComparisonCultivars } from './ComparisonCultivars'

const PASTO_CERTO = { type: 'embrapa', title: 'Pasto Certo', url: null, checked_on: '2026-10-01' } as const

const DETAILS: Record<string, CultivarDetailsResponse> = {
    'id-marandu': {
        id: 'd1',
        cultivar_id: 'id-marandu',
        uses: ['pastejo'],
        drought_tolerance: 4,
        seeding_rate_kg_spv_ha: { lower: '3', upper: '4' },
        sources: [PASTO_CERTO],
    },
    'id-mombaca': {
        id: 'd2',
        cultivar_id: 'id-mombaca',
        uses: ['pastejo', 'silagem'],
        drought_tolerance: 2,
        sources: [PASTO_CERTO],
    },
    'id-brizantao': {
        id: 'd3',
        cultivar_id: 'id-brizantao',
        uses: ['pastejo'],
        sources: [PASTO_CERTO, { type: 'other', title: 'Boletim Matsuda', url: null, checked_on: null }],
    },
}

vi.mock('@/features/cultivars', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useCultivars: () => ({ cultivars: [{ id: 'id-marandu', name: 'Marandu' }, { id: 'id-mombaca', name: 'Mombaça' }, { id: 'id-brizantao', name: 'Brizantão' }] }),
    useCachedCultivarDetails: (id: string | undefined) => (id ? DETAILS[id] ?? null : null),
}))

const tPt = (key: DictKey, params?: Record<string, string | number>) => interpolate(lookup(dictionaries.pt, key), params)

const entry = (name: string) => ({ id: name, addedAt: 1, cultivarName: name, standardName: 'Revestida', form: {}, result: {} }) as unknown as ComparisonEntry

function renderPair(a: ComparisonEntry, b: ComparisonEntry) {
    return render(<ComparisonCultivars a={a} b={b} labels={comparisonLabelsById([a, b], tPt, 'pt')} />)
}

describe('ComparisonCultivars', () => {
    it('sets the two cultivars side by side, a dash where one has no value', () => {
        renderPair(entry('Marandu'), entry('Mombaça'))

        expect(screen.getByTestId('cultivar-row-uses')).toHaveTextContent('Pastejo, Silagem')
        expect(screen.getByTestId('cultivar-row-drought_tolerance')).toHaveTextContent('Média/alta')
        expect(screen.getByTestId('cultivar-row-drought_tolerance')).toHaveTextContent('Média/baixa')
        expect(screen.getByTestId('cultivar-row-seeding_rate_kg_spv_ha')).toHaveTextContent('3 a 4 kg SPV/ha')
        expect(screen.getByTestId('cultivar-row-seeding_rate_kg_spv_ha')).toHaveTextContent('—')
        // Nenhum tem ciclo, então a linha fica de fora.
        expect(screen.queryByTestId('cultivar-row-growth_cycle')).not.toBeInTheDocument()
        // Uma só linha de fonte quando ambos citam a mesma.
        expect(screen.getAllByText('Fonte: Embrapa – Pasto Certo, consultado em 10/2026')).toHaveLength(1)
    })

    it('lists each cultivar line once, and a multi-source line whole beside a single one', () => {
        renderPair(entry('Marandu'), entry('Brizantão'))

        expect(screen.getByText('Fonte: Embrapa – Pasto Certo, consultado em 10/2026')).toBeInTheDocument()
        expect(screen.getByText('Fontes: Embrapa – Pasto Certo (10/2026); Boletim Matsuda')).toBeInTheDocument()
    })

    it('shows nothing for two lots of one cultivar', () => {
        renderPair(entry('Marandu'), { ...entry('Marandu'), id: 'Marandu-2' })

        expect(screen.queryByRole('region', { name: 'Cultivares' })).not.toBeInTheDocument()
    })

    it('shows nothing when neither cultivar has details', () => {
        renderPair(entry('Sem ficha'), entry('Outra'))

        expect(screen.queryByRole('region', { name: 'Cultivares' })).not.toBeInTheDocument()
    })
})
