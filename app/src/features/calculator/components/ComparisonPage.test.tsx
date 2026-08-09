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

// Mocking the whole '@/features/calculator' barrel via importOriginal()
// deadlocks here: ComparisonPage.tsx itself re-imports from that same
// barrel, so the original-module reload triggered by importOriginal()
// recurses back into the very module currently being mocked and resolves
// to the unmocked useComparisons. Importing ComparisonCard directly
// (bypassing the barrel) sidesteps the cycle.
vi.mock('@/features/calculator', async () => {
    const { ComparisonCard } = await import('./ComparisonCard')
    return {
        ComparisonCard,
        useComparisons: useComparisonsMock,
    }
})

function oneComparison() {
    return [
        {
            id: 'a',
            addedAt: 1,
            cultivarName: 'Marandu',
            standardName: 'Podium',
            form: { pricePerKg: '30', weightPerHectare: '10' },
            result: { pureAndViableSeedsPerM2: '120', investmentPerHectare: '300', pms: '8' },
        },
    ]
}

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
        comparisons: oneComparison(),
        removeComparison,
        clearComparisons,
    })
})

describe('ComparisonPage', () => {
    it('renders one card per entry', () => {
        renderComparisonPage()
        expect(screen.getByText('Marandu')).toBeInTheDocument()
        // "Podium" itself is a sibling text node inside a "Standard: Podium"
        // <p> (t() interpolation split across JSX expressions), so an exact
        // match on 'Podium' alone won't isolate it — a substring match does.
        expect(screen.getByText(/Podium/)).toBeInTheDocument()
    })

    it('removes the targeted entry', async () => {
        const user = userEvent.setup()
        renderComparisonPage()
        await user.click(screen.getByRole('button', { name: /remove/i }))
        expect(removeComparison).toHaveBeenCalledWith('a')
    })

    it('clears every entry when Clear comparison is pressed', async () => {
        const user = userEvent.setup()
        renderComparisonPage()
        await user.click(screen.getByRole('button', { name: /limpar comparação/i }))
        expect(clearComparisons).toHaveBeenCalledTimes(1)
    })

    it('shows the empty-state copy when there are no comparisons', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [],
            removeComparison,
            clearComparisons,
        })
        renderComparisonPage()
        expect(
            screen.getByText('Nenhum cálculo adicionado ainda. Faça um cálculo e toque em "Adicionar à comparação".'),
        ).toBeInTheDocument()
    })

    it('shows an EmptyState with a route back to the calculator when nothing is compared', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [],
            removeComparison,
            clearComparisons,
        })
        renderComparisonPage()
        expect(screen.getByText('Nenhuma comparação ainda')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
    })
})
