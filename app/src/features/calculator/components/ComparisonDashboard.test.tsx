import { afterEach, beforeEach, describe, it, expect } from 'vitest'
// O render() de @/test/utils já envolve Provider (Chakra) e LanguageProvider;
// envolver de novo montaria dois dicionários.
import { render, screen, within } from '@/test/utils'
import { stubWideWindow } from '@/test/wideWindow'
import { computeComparisonMetrics } from '../utils/comparisonMetrics'
import { ComparisonDashboard } from './ComparisonDashboard'
import type { ComparisonEntry } from '@/features/calculator'
import { comparisonLabelsById } from '../utils/entryLabel'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'

const tPt = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries.pt, key), params)

function entry(overrides: {
    id: string
    weightPerHectare: string
    pricePerKg: string
    germination?: string
    plantationMethod?: 'throw' | 'inline'
    plantationLineSpacing?: string
}): ComparisonEntry {
    return {
        id: overrides.id,
        addedAt: 1,
        cultivarName: overrides.id,
        standardName: 'Revestida',
        form: {
            cultivarName: overrides.id,
            cultivarStandard: 'other',
            customPMS: '10',
            plantationMethod: overrides.plantationMethod ?? 'throw',
            plantationLineSpacing: overrides.plantationLineSpacing ?? '',
            purityPoint: '100',
            viability: '100',
            germination: overrides.germination ?? '100',
            weightPerHectare: overrides.weightPerHectare,
            pricePerKg: overrides.pricePerKg,
        },
        result: { pms: '10' },
    } as unknown as ComparisonEntry
}

function renderDashboard(a: ComparisonEntry, b: ComparisonEntry) {
    return render(<ComparisonDashboard metrics={computeComparisonMetrics(a, b, 'pt')} a={a} b={b} labels={comparisonLabelsById([a, b], tPt, 'pt')} />)
}

describe('ComparisonDashboard', () => {
    it('marks the winning side and only the winning side', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
        )

        const row = screen.getByTestId('indicator-plantsPerHectare')
        const winners = row.querySelectorAll('[data-winner="true"]')
        expect(winners).toHaveLength(1)
        expect(winners[0].textContent).toContain('melhor')
    })

    it('names the cultivar owning each value', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
        )

        // O bloco de chips sai da tela muito antes destas linhas, então a
        // atribuição tem de morar na própria célula.
        const row = screen.getByTestId('indicator-plantsPerHectare')
        expect(row.textContent).toContain('Marandu')
        expect(row.textContent).toContain('Mombaça')
    })

    it('renders every indicator the metrics carry', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
        )

        expect(screen.getByTestId('indicator-costPerHectare')).toBeInTheDocument()
        expect(screen.getByTestId('indicator-costPerThousandPlants')).toBeInTheDocument()
        expect(screen.queryByTestId('indicator-pvsPerLinearM')).toBeNull()
    })

    it('states the basis when the two plantation methods differ', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({
                id: 'Mombaça',
                weightPerHectare: '4',
                pricePerKg: '30',
                germination: '50',
                plantationMethod: 'inline',
                plantationLineSpacing: '50',
            }),
        )

        expect(screen.getByText(/base por m²/i)).toBeInTheDocument()
    })

    it('names the break-even price on the cost row', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
        )

        // Mombaça precisa de R$ 15/kg para igualar o custo por 1 000 plantas do Marandu.
        expect(screen.getByTestId('indicator-costPerThousandPlants').textContent).toContain('R$ 15,00/kg')
    })

    it('prints an em dash instead of a number for an unusable indicator', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '0', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30' }),
        )

        expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    })
})

describe('ComparisonDashboard on a desktop window', () => {
    let restore = () => { }
    beforeEach(() => { restore = stubWideWindow() })
    afterEach(() => restore())

    it('is a table: one row per indicator, one column per calculation', () => {
        renderDashboard(
            entry({ id: 'Marandu', weightPerHectare: '4', pricePerKg: '30' }),
            entry({ id: 'Mombaça', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
        )

        const table = screen.getByRole('table', { name: 'Indicadores' })
        expect(within(table).getByRole('columnheader', { name: 'Marandu' })).toBeInTheDocument()
        expect(within(table).getByRole('columnheader', { name: 'Mombaça' })).toBeInTheDocument()

        const row = within(table).getByRole('row', { name: /^Plantas estabelecidas por hectare/ })
        const [a, b] = within(row).getAllByRole('cell')
        expect(a).toHaveTextContent('melhor')
        expect(b).not.toHaveTextContent('melhor')
        // O nome já está no cabeçalho da coluna; repetido por linha era o ruído a tirar.
        expect(row).not.toHaveTextContent('Marandu')
        expect(screen.getByTestId('indicator-costPerThousandPlants')).toHaveTextContent('R$ 15,00/kg')
    })
})
