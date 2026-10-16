import { describe, it, expect } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { computeComparisonMetrics } from '../utils/comparisonMetrics'
import { ComparisonVerdict } from './ComparisonVerdict'
import type { ComparisonEntry } from '@/features/calculator'
import { comparisonLabelsById } from '../utils/entryLabel'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'

const tPt = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries.pt, key), params)

function entry(
    id: string,
    weightPerHectare: string,
    pricePerKg: string,
    germination = '100',
    areaHa?: string,
): ComparisonEntry {
    return {
        id,
        addedAt: 1,
        cultivarName: id,
        standardName: 'Revestida',
        form: {
            cultivarName: id,
            cultivarStandard: 'other',
            customPMS: '10',
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '100',
            viability: '100',
            germination,
            weightPerHectare,
            pricePerKg,
        },
        result: { pms: '10' },
        areaHa,
    } as unknown as ComparisonEntry
}

function renderVerdict(a: ComparisonEntry, b: ComparisonEntry) {
    return render(<ComparisonVerdict metrics={computeComparisonMetrics(a, b, 'pt')} a={a} b={b} labels={comparisonLabelsById([a, b], tPt, 'pt')} />)
}

describe('ComparisonVerdict', () => {
    it('names the winner in the headline', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30', '50'))
        expect(screen.getByText(/Marandu entrega mais/)).toBeInTheDocument()
    })

    it('attributes each hero figure to the entry that earned it', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '3', '30', '50'))

        for (const hero of screen.getAllByTestId(/^hero-/)) {
            expect(hero.textContent).toContain('Marandu')
        }
    })

    it('leads with cost per thousand plants, then plants per hectare, then PVS', () => {
        // Weight and germination both differ, so all three heroes have a delta:
        // PVS 40 vs 30, plants/ha 400 000 vs 150 000, cost/1 000 R$ 0,30 vs 0,60.
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '3', '30', '50'))

        const order = screen.getAllByTestId(/^hero-/).map((el) => el.getAttribute('data-testid'))
        expect(order).toEqual(['hero-costPerThousandPlants', 'hero-plantsPerHectare', 'hero-pvsPerM2'])
    })

    it('says the two are equivalent instead of picking a winner on a tie', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30'))
        expect(screen.getByText(/se equivalem/)).toBeInTheDocument()
    })

    it('shows no projection until a positive area is typed', async () => {
        const user = userEvent.setup()
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '2', '30'))
        expect(screen.queryByTestId('area-projection')).toBeNull()

        // Field.Root's label/input association is not what this test is about;
        // NumericField's testId prop addresses the input directly.
        await user.type(screen.getByTestId('comparison-area'), '100')

        expect(screen.getByTestId('area-projection')).toHaveTextContent(/100/)
    })

    it('pre-fills the area from A when A carries one, and projects without the user typing', () => {
        renderVerdict(entry('Marandu', '4', '30', '100', '120'), entry('Mombaça', '2', '30'))

        expect(screen.getByTestId('comparison-area')).toHaveValue('120')
        expect(screen.getByTestId('area-projection')).toHaveTextContent(/120/)
    })

    it('falls back to B\'s area when A has none', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '2', '30', '100', '50'))

        expect(screen.getByTestId('comparison-area')).toHaveValue('50')
    })

    it('starts empty when neither entry carries an area', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '2', '30'))

        expect(screen.getByTestId('comparison-area')).toHaveValue('')
    })

    it('keeps a user edit to the area when the entries change identity', async () => {
        const user = userEvent.setup()
        const { rerender } = renderVerdict(entry('Marandu', '4', '30', '100', '120'), entry('Mombaça', '2', '30'))

        const input = screen.getByTestId('comparison-area')
        await user.clear(input)
        await user.type(input, '75')

        const a2 = entry('Marandu', '4', '30', '100', '120')
        const b2 = entry('Mombaça', '2', '30')
        rerender(<ComparisonVerdict metrics={computeComparisonMetrics(a2, b2, 'pt')} a={a2} b={b2} labels={comparisonLabelsById([a2, b2], tPt, 'pt')} />)

        expect(screen.getByTestId('comparison-area')).toHaveValue('75')
    })
})
