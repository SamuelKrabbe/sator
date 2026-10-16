import { describe, it, expect } from 'vitest'
// render() from @/test/utils already wraps Provider (Chakra) and
// LanguageProvider — wrapping again would mount two dictionaries.
import { render, screen } from '@/test/utils'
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

        // The chip block scrolls away long before these rows do, so the
        // attribution has to live in the cell itself.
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

        // Mombaça needs R$ 15/kg to match Marandu's cost per 1 000 plants.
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
