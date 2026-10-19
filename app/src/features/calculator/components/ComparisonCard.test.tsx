import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/utils'
import { emptyForm, type ComparisonEntry } from '@/features/calculator'
import { ComparisonCard } from './ComparisonCard'

const entry = (form: Partial<ComparisonEntry['form']> = {}): ComparisonEntry => ({
    id: 'a',
    addedAt: 1,
    cultivarName: 'Humidicola',
    standardName: 'Revestida',
    form: { ...emptyForm, plantationMethod: 'throw', weightPerHectare: '80,1', pricePerKg: '25', ...form },
    result: {
        pureAndViableSeedsPerM2: '100',
        pureAndViableSeedsPerLinearM: '10',
        establishedPlantsPerM2: '30',
        establishedPlantsPerLinearM: '3',
        investmentPerHectare: '2002.5',
        pms: '200',
    },
})

const renderCard = (e: ComparisonEntry) =>
    render(<ComparisonCard entry={e} onRemove={vi.fn()} onEdit={vi.fn()} />)

describe('ComparisonCard', () => {
    it('prints a Meta row for a target-mode entry', () => {
        renderCard(entry({ quantityMode: 'target', plantTarget: '30' }))

        expect(screen.getByText('Meta')).toBeInTheDocument()
        expect(screen.getByText('30 plantas / m²')).toBeInTheDocument()
    })

    it('prints none for a kg/ha entry', () => {
        renderCard(entry())

        expect(screen.queryByText('Meta')).not.toBeInTheDocument()
    })

    it('reads an entry cached without the new fields as kg/ha mode, with no undefined', () => {
        const cached = entry()
        const { quantityMode, plantTarget, ...form } = cached.form
        void quantityMode
        void plantTarget
        const { container } = renderCard({ ...cached, form: form as ComparisonEntry['form'] })

        expect(screen.queryByText('Meta')).not.toBeInTheDocument()
        expect(container).not.toHaveTextContent('undefined')
    })

    it('writes the PMS with the locale decimal comma', () => {
        renderCard({ ...entry(), result: { ...entry().result, pms: '9.5' } })

        expect(screen.getByText('PMS (g)').parentElement).toHaveTextContent('9,5')
        expect(screen.queryByText('9.5')).not.toBeInTheDocument()
    })

    it('labels line spacing with the form label, which carries its unit', () => {
        renderCard(entry({ plantationMethod: 'inline', plantationLineSpacing: '50' }))

        expect(screen.getByText('Espaçamento entre linhas (cm)').parentElement).toHaveTextContent('50')
        expect(screen.queryByText('Espaçamento entre Linhas')).not.toBeInTheDocument()
    })
})
