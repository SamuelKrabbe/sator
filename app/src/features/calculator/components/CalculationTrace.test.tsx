import { describe, it, expect } from 'vitest'
import userEvent from '@testing-library/user-event'
// render() from @/test/utils already wraps Provider (Chakra) and
// LanguageProvider — wrapping again would mount two dictionaries.
import { render, screen } from '@/test/utils'
import { CalculationTrace } from './CalculationTrace'
import { comparisonLabelsById } from '../utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'

const tPt = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries.pt, key), params)

function entry(id: string, cultivarName: string, pricePerKg: string): ComparisonEntry {
    return {
        id,
        addedAt: 1,
        cultivarName,
        standardName: 'Golden',
        form: {
            cultivarName,
            cultivarStandard: 'other',
            customPMS: '19,43',
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '95',
            viability: '85',
            germination: '85',
            weightPerHectare: '10',
            pricePerKg,
        },
        result: { pms: '19,43' },
    } as unknown as ComparisonEntry
}

async function openTrace(entries: ComparisonEntry[]) {
    render(<CalculationTrace entries={entries} labels={comparisonLabelsById(entries, tPt, 'pt')} />)
    await userEvent.click(screen.getByRole('button', { name: /como calculamos/i }))
}

describe('CalculationTrace', () => {
    it('names each column when both entries are the same cultivar', async () => {
        const a = entry('a', 'Decumbens Basilisk', '24')
        const b = entry('b', 'Decumbens Basilisk', '25')

        await openTrace([a, b])

        const columnA = await screen.findByTestId('trace-a')
        const columnB = await screen.findByTestId('trace-b')

        // The letter alone is meaningless here: the sheet covers the legend that
        // maps it back to a price.
        expect(columnA.textContent).toContain('A')
        expect(columnA.textContent).toContain('Decumbens Basilisk')
        expect(columnA.textContent).toContain('24,00')
        expect(columnB.textContent).toContain('B')
        expect(columnB.textContent).toContain('25,00')
    })

    it('carries the cultivar and its standard when the names already differ', async () => {
        await openTrace([entry('a', 'Marandu', '24'), entry('b', 'Mombaça', '25')])

        const columnA = await screen.findByTestId('trace-a')
        expect(columnA.textContent).toContain('Marandu')
        expect(columnA.textContent).toContain('Golden')
    })

    it('explains both kinds of percentage with round numbers', async () => {
        await openTrace([entry('a', 'Marandu', '24'), entry('b', 'Mombaça', '25')])

        const rule = await screen.findByText(/quando mais é melhor/i)
        expect(rule.textContent).toContain('125 plantas contra 100 são 25% a mais')
        expect(rule.textContent).toContain('R$ 80 contra R$ 100 são 20% mais barato')
    })

    it('warns that a hand check can differ by rounding', async () => {
        await openTrace([entry('a', 'Marandu', '24'), entry('b', 'Mombaça', '25')])

        expect(await screen.findByText(/a tela mostra os números arredondados/i)).toBeInTheDocument()
    })
})
