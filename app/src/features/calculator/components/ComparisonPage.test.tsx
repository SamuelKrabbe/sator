import { afterEach, describe, it, expect, vi, beforeEach, type MockInstance } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { LanguageProvider } from '@/i18n'
import { toaster } from '@/components/ui'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { AuthBrandResponse } from '@/features/partners'
import { listHistory, putHistory } from '@/features/history/storage/historyStorage'
import { act, render, screen, userEvent, waitFor } from '@/test/utils'
import { ComparisonPage } from './ComparisonPage'

const { removeComparison, replaceComparisons, useComparisonsMock, pdfDialog } = vi.hoisted(() => ({
    removeComparison: vi.fn(),
    replaceComparisons: vi.fn(),
    useComparisonsMock: vi.fn(),
    pdfDialog: { props: null as null | { onPdfDelivered: (client: { clientName: string; farmName: string }) => void } },
}))

const { recordNegotiation } = vi.hoisted(() => ({ recordNegotiation: vi.fn() }))
vi.mock('@/features/negotiations/hooks/useRecordNegotiation', () => ({ useRecordNegotiation: () => recordNegotiation }))

// The dialog has its own suite; here only what the page hands it matters.
vi.mock('./ComparisonPdfDialog', () => ({
    ComparisonPdfDialog: (props: NonNullable<typeof pdfDialog.props>) => {
        pdfDialog.props = props
        return <button>Gerar PDF</button>
    },
}))

vi.mock('@/features/history/storage/historyStorage', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/features/history/storage/historyStorage')>()
    return { ...original, putHistory: vi.fn(original.putHistory) }
})

// importOriginal on the barrel deadlocks: the component re-imports the same barrel
// and recurses into the module being mocked. Import the pieces directly.
vi.mock('@/features/calculator', async () => {
    const { ComparisonCard } = await import('./ComparisonCard')
    const metrics = await import('../utils/comparisonMetrics')
    const report = await import('../utils/comparisonReport')
    const { openInCalculator } = await import('../utils/calculatorLoad')
    return {
        ComparisonCard,
        openInCalculator,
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

function LocationProbe() {
    const location = useLocation()
    return <output data-testid="location">{JSON.stringify({ path: location.pathname, state: location.state })}</output>
}

function renderComparisonPage(
    initialEntry: string | { pathname: string; state?: unknown } = '/comparison',
    brandId?: string,
) {
    const page = (
        <MemoryRouter initialEntries={[initialEntry]}>
            <LanguageProvider>
                <ComparisonPage />
                <LocationProbe />
            </LanguageProvider>
        </MemoryRouter>
    )
    if (!brandId) return render(page)
    return render(
        <AuthContext.Provider
            value={{
                brand: { id: brandId } as AuthBrandResponse,
                partner: null,
                isAuthenticated: true,
                isLoading: false,
                setBrand: () => {},
                handleLogout: () => {},
            }}
        >
            {page}
        </AuthContext.Provider>,
    )
}

afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
})

beforeEach(() => {
    vi.clearAllMocks()
    useComparisonsMock.mockReturnValue({
        comparisons: twoComparisons(),
        removeComparison,
        replaceComparisons,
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
        })
        renderComparisonPage()

        expect(screen.getByText(/Adicione um segundo cálculo/)).toBeInTheDocument()
        expect(screen.queryByText(/entrega mais/)).toBeNull()
    })

    it('keeps the empty state when nothing is held', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [],
            removeComparison,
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

    it('ends on the two actions a finished comparison earns, export before explain', () => {
        renderComparisonPage()

        const pdfButton = screen.getByRole('button', { name: 'Gerar PDF' })
        const traceButton = screen.getByRole('button', { name: 'Como calculamos' })

        expect(pdfButton.compareDocumentPosition(traceButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('shares the comparison as text from the click itself', async () => {
        const share = vi.fn(async () => {})
        Object.defineProperty(navigator, 'share', { value: share, configurable: true })
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

        expect(share).toHaveBeenCalledOnce()
        const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
        expect(text).toContain('Marandu Podium')
        expect(text).toContain('Mombaça Podium')
        expect(text).toMatch(/valor entregue no campo/)
    })

    it('records the shared comparison summary in add order', async () => {
        recordNegotiation.mockClear()
        Object.defineProperty(navigator, 'share', { value: vi.fn(async () => {}), configurable: true })
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

        await vi.waitFor(() => expect(recordNegotiation).toHaveBeenCalledOnce())
        const [input] = recordNegotiation.mock.calls[0]
        expect(input).toMatchObject({ kind: 'comparison', format: 'summary', delivery: 'shared' })
        expect(input.entries.map((entry: { form: { cultivarName: string } }) => entry.form.cultivarName)).toEqual(['Marandu', 'Mombaça'])
    })

    it('has nothing to share until there are two entries', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [comparisonEntry('a', 'Marandu', '4', '100')],
            removeComparison,
        })
        renderComparisonPage()

        expect(screen.getByRole('button', { name: 'Enviar resumo' })).toBeDisabled()
    })

    it('offers no clear-all: two rows with their own remove is the whole of it', () => {
        renderComparisonPage()

        expect(screen.queryByRole('button', { name: 'Limpar comparação' })).not.toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Remover cálculo' })).toHaveLength(2)
    })

})

describe('ComparisonPage remove and edit', () => {
    let create: MockInstance<typeof toaster.create>

    beforeEach(() => {
        sessionStorage.clear()
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
        sessionStorage.clear()
    })

    it('removing an entry offers undo that puts it back first', async () => {
        const { useComparisons: realUseComparisons } = await import('../hooks/useComparisons')
        sessionStorage.setItem('spv-calculator-comparisons', JSON.stringify(twoComparisons()))
        useComparisonsMock.mockImplementation(realUseComparisons)
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getAllByRole('button', { name: 'Remover cálculo' })[0])

        expect(screen.queryByText('Marandu', { exact: false })).not.toBeInTheDocument()
        const undoCall = create.mock.calls.find(([options]) => options.action)
        expect(undoCall?.[0]).toEqual(
            expect.objectContaining({ title: 'Removido da comparação', duration: 6000 }),
        )

        act(() => undoCall![0].action!.onClick())

        const names = screen.getAllByText(/^(Marandu|Mombaça)$/).map((el) => el.textContent)
        expect(names[0]).toBe('Marandu')
        expect(names[1]).toBe('Mombaça')
        expect(JSON.parse(sessionStorage.getItem('spv-calculator-comparisons')!).map((e: { id: string }) => e.id)).toEqual(['a', 'b'])
    })

    it('Editar hands the entry to the calculator without removing it here', async () => {
        const user = userEvent.setup()
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: /Dados dos cálculos/i }))
        await user.click((await screen.findAllByRole('button', { name: 'Editar' }))[1])

        expect(JSON.parse(screen.getByTestId('location').textContent!)).toEqual({
            path: '/',
            state: { calculatorLoad: { kind: 'edit', entryId: 'b' } },
        })
        expect(removeComparison).not.toHaveBeenCalled()
    })
})

describe('ComparisonPage opened from the history', () => {
    let create: MockInstance<typeof toaster.create>
    const loaded = () => [comparisonEntry('x', 'Zuri', '5', '90'), comparisonEntry('y', 'Piatã', '6', '80')]
    const withLoad = (entries: unknown = loaded()) => ({ pathname: '/comparison', state: { comparisonLoad: { entries } } })
    const openedToast = () => create.mock.calls.map(([options]) => options).find((options) => options.title === 'Comparação aberta')

    beforeEach(() => {
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    it('puts the stored pair in the slots and clears the router state', async () => {
        useComparisonsMock.mockReturnValue({ comparisons: [], removeComparison, replaceComparisons })
        renderComparisonPage(withLoad())

        await waitFor(() => expect(replaceComparisons).toHaveBeenCalledOnce())
        expect(replaceComparisons.mock.calls[0][0].map((entry: { id: string }) => entry.id)).toEqual(['x', 'y'])
        await waitFor(() => expect(JSON.parse(screen.getByTestId('location').textContent!)).toEqual({ path: '/comparison', state: null }))
    })

    it('says nothing over empty slots', async () => {
        useComparisonsMock.mockReturnValue({ comparisons: [], removeComparison, replaceComparisons })
        renderComparisonPage(withLoad())

        await waitFor(() => expect(replaceComparisons).toHaveBeenCalledOnce())
        expect(openedToast()).toBeUndefined()
    })

    it('says nothing when the slots already hold this pair', async () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [comparisonEntry('y', 'Piatã', '6', '80'), comparisonEntry('x', 'Zuri', '5', '90')],
            removeComparison,
            replaceComparisons,
        })
        renderComparisonPage(withLoad())

        await waitFor(() => expect(replaceComparisons).toHaveBeenCalledOnce())
        expect(openedToast()).toBeUndefined()
    })

    it('offers undo when it replaces other work, and undo puts the previous slots back', async () => {
        renderComparisonPage(withLoad())

        await waitFor(() => expect(openedToast()).toBeDefined())
        expect(replaceComparisons.mock.calls[0][0].map((entry: { id: string }) => entry.id)).toEqual(['x', 'y'])
        expect(openedToast()!.action).toEqual(expect.objectContaining({ label: 'Desfazer' }))

        act(() => openedToast()!.action!.onClick())

        expect(replaceComparisons).toHaveBeenLastCalledWith(twoComparisons())
    })

    it('ignores a malformed load and applies nothing', () => {
        renderComparisonPage(withLoad([comparisonEntry('x', 'Zuri', '5', '90')]))

        expect(replaceComparisons).not.toHaveBeenCalled()
        expect(openedToast()).toBeUndefined()
    })
})

describe('ComparisonPage records a delivered PDF', () => {
    let brandCounter = 0
    const warn = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

    it('writes a frozen comparison of the two held entries, with the trimmed names', async () => {
        brandCounter += 1
        const brandId = `comparison-page-brand-${brandCounter}`
        renderComparisonPage('/comparison', brandId)

        act(() => pdfDialog.props!.onPdfDelivered({ clientName: ' João Silva ', farmName: '' }))

        await waitFor(async () => expect(await listHistory(brandId)).toHaveLength(1))
        const [saved] = await listHistory(brandId)
        expect(saved).toMatchObject({ kind: 'comparison', clientName: 'João Silva', sessionBrandId: brandId })
        expect(saved.frozenAt).toBe(saved.at)
        expect(saved.farmName).toBeUndefined()
        expect((saved as { entries: { id: string }[] }).entries.map((entry) => entry.id)).toEqual(['a', 'b'])
    })

    it('only warns when the write fails', async () => {
        const warning = warn()
        vi.mocked(putHistory).mockRejectedValueOnce(new Error('quota exceeded'))
        brandCounter += 1
        renderComparisonPage('/comparison', `comparison-page-brand-${brandCounter}`)

        act(() => pdfDialog.props!.onPdfDelivered({ clientName: 'João', farmName: '' }))

        await waitFor(() =>
            expect(warning).toHaveBeenCalledWith('[history] could not save the comparison', expect.any(Error)),
        )
        warning.mockRestore()
    })

    it('writes nothing without a brand', () => {
        vi.mocked(putHistory).mockClear()
        renderComparisonPage('/comparison')

        act(() => pdfDialog.props!.onPdfDelivered({ clientName: 'João', farmName: '' }))

        expect(putHistory).not.toHaveBeenCalled()
    })
})
