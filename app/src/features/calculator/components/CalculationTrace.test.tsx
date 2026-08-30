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

    it('states the percentage rule about the two cultivars by name', async () => {
        await openTrace([entry('a', 'Marandu', '24'), entry('b', 'Mombaça', '25')])

        const rule = await screen.findByText(/a porcentagem compara/i)
        expect(rule.textContent).toContain('Marandu 50% melhor que Mombaça')
        expect(rule.textContent).not.toMatch(/\bA 50% melhor que B\b/)
    })

    it('falls back to the letters when the two entries share a name', async () => {
        const a = entry('a', 'Decumbens Basilisk', '24')
        const b = entry('b', 'Decumbens Basilisk', '25')

        await openTrace([a, b])

        // Naming both sides "Decumbens Basilisk" would say nothing: here the
        // chip is the only thing that tells them apart.
        const rule = await screen.findByText(/a porcentagem compara/i)
        expect(rule.textContent).toContain('A 50% melhor que B')
    })
})
