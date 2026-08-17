import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { LanguageProvider } from '@/i18n'
import { render, screen, userEvent } from '@/test/utils'
import { ComparisonPage } from './ComparisonPage'

const { removeComparison, clearComparisons, useComparisonsMock } = vi.hoisted(() => ({
    removeComparison: vi.fn(),
    clearComparisons: vi.fn(),
    useComparisonsMock: vi.fn(),
}))

// importOriginal on the barrel deadlocks: the component re-imports the same barrel
// and recurses into the module being mocked. Import the pieces directly.
vi.mock('@/features/calculator', async () => {
    const { ComparisonCard } = await import('./ComparisonCard')
    const metrics = await import('../utils/comparisonMetrics')
    const report = await import('../utils/comparisonReport')
    return {
        ComparisonCard,
        useComparisons: useComparisonsMock,
        ...metrics,
        ...report,
    }
})

function comparisonEntry(id: string, cultivarName: string, weightPerHectare: string, germination: string) {
    return {
        id,
        addedAt: 1,
        cultivarName,
        standardName: 'Podium',
        form: {
            cultivarName,
            cultivarStandard: 'other',
            customPMS: '10',
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '100',
            viability: '100',
            germination,
            weightPerHectare,
            pricePerKg: '30',
        },
        // A real snapshot carries the whole Result; the card reads more of it
        // than the metrics do.
        result: {
            pms: '10',
            pureAndViableSeedsPerM2: String(Number(weightPerHectare) * 10),
            pureAndViableSeedsPerLinearM: '0',
            establishedPlantsPerM2: String(Number(weightPerHectare) * 10 * (Number(germination) / 100)),
            establishedPlantsPerLinearM: '0',
            investmentPerHectare: String(Number(weightPerHectare) * 30),
        },
    }
}

const twoComparisons = () => [
    comparisonEntry('a', 'Marandu', '4', '100'),
    comparisonEntry('b', 'Mombaça', '4', '50'),
]

function renderComparisonPage() {
    return render(
        <MemoryRouter>
            <LanguageProvider>
                <ComparisonPage />
            </LanguageProvider>
        </MemoryRouter>
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    useComparisonsMock.mockReturnValue({
        comparisons: twoComparisons(),
        removeComparison,
        clearComparisons,
    })
})

// Two quotes for the same cultivar under the same standard are the whole reason
// the chip exists: the name alone attributes nothing.
describe('ComparisonPage with indistinguishable entries', () => {
    const collidingPair = () => [
        comparisonEntry('a', 'Humidicola', '4', '100'),
        comparisonEntry('b', 'Humidicola', '6', '50'),
    ]

    beforeEach(() => {
        useComparisonsMock.mockReturnValue({
            comparisons: collidingPair(),
            removeComparison,
            clearComparisons,
        })
    })

    it('argues by letter rather than by a name that names both', () => {
        renderComparisonPage()

        expect(screen.getByText(/^A entrega mais/)).toBeInTheDocument()
    })

    it('spells out what differs, in the legend and in the sticky bar', () => {
        renderComparisonPage()

        expect(screen.getAllByText('4 kg/ha').length).toBeGreaterThan(0)
        expect(screen.getAllByText('6 kg/ha').length).toBeGreaterThan(0)
    })

    // Pinned rather than in-flow, and hidden until the legend it replaces is
    // actually gone — jsdom can only prove the wiring, not the paint.
    it('keeps a pinned legend available once the list scrolls away', () => {
        renderComparisonPage()

        const bar = screen.getByLabelText('Cálculos comparados')
        expect(bar).toHaveStyle({ position: 'fixed' })
        expect(bar).toHaveAttribute('aria-hidden', 'true')
    })
})

describe('ComparisonPage', () => {
    it('shows no letters when the names already differ', () => {
        renderComparisonPage()

        expect(screen.queryByLabelText('Cálculos comparados')).toBeNull()
        expect(screen.queryByLabelText('Cálculo A')).toBeNull()
    })

    it('leads with the verdict and keeps the calculation data collapsed', () => {
        renderComparisonPage()

        expect(screen.getByText(/Marandu entrega mais/)).toBeInTheDocument()
        // The disclosure's content is not rendered until it is opened.
        expect(screen.queryByText('Padrão: Podium')).toBeNull()
        expect(screen.getByRole('button', { name: /Dados dos cálculos/i })).toBeInTheDocument()
    })

    it('reveals both calculation cards when the disclosure is opened', async () => {
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: /Dados dos cálculos/i }))

        expect(await screen.findAllByText('Padrão: Podium')).toHaveLength(2)
    })

    it('renders the report paragraphs', () => {
        renderComparisonPage()
        expect(screen.getByText(/valor entregue no campo/)).toBeInTheDocument()
    })

    it('asks for a second calculation when only one is held', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [comparisonEntry('a', 'Marandu', '4', '100')],
            removeComparison,
            clearComparisons,
        })
        renderComparisonPage()

        expect(screen.getByText(/Adicione um segundo cálculo/)).toBeInTheDocument()
        expect(screen.queryByText(/entrega mais/)).toBeNull()
    })

    it('keeps the empty state when nothing is held', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [],
            removeComparison,
            clearComparisons,
        })
        renderComparisonPage()

        expect(screen.getByText('Nenhuma comparação ainda')).toBeInTheDocument()
    })

    it('removes a single entry from its subject chip', async () => {
        const user = userEvent.setup()
        renderComparisonPage()

        const [firstRemove] = screen.getAllByRole('button', { name: 'Remover cálculo' })
        await user.click(firstRemove)

        expect(removeComparison).toHaveBeenCalledWith('a')
    })

    it('renders both header actions, export before clear, at every width', () => {
        renderComparisonPage()

        const pdfButton = screen.getByRole('button', { name: 'Exportar PDF' })
        const clearButton = screen.getByRole('button', { name: 'Limpar comparação' })

        expect(pdfButton).toBeInTheDocument()
        expect(clearButton).toBeInTheDocument()
        expect(pdfButton.compareDocumentPosition(clearButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('clears every entry from the header button', async () => {
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: 'Limpar comparação' }))

        expect(clearComparisons).toHaveBeenCalledOnce()
    })
})
