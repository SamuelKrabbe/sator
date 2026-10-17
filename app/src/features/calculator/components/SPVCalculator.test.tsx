import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { calculateResults, type FormState } from '@/features/calculator'
import { formatCountValue, formatCurrency } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { act, screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'
if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = vi.fn()
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = vi.fn()
}
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}
if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class {
        root = null
        rootMargin = ''
        thresholds: number[] = []
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
            return []
        }
    } as unknown as typeof IntersectionObserver
}

const {
    loginMock,
    getPartnerByIDMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    getBrsStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// AuthProvider loads the seller with getPartnerByID, so every authenticated render needs it.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// CultivarsProvider bootstraps on every mount, so its sync needs a mock.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// useStandards bootstraps on every mount too.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// BRS standards are fetched whenever the selected cultivar is is_brs.
vi.mock('@/features/standards/brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
    getCachedBrsStandards: vi.fn().mockResolvedValue([]),
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // Empty partner_id keeps AuthProvider's partner-sync effect a no-op,
        // so getPartnerByID's resolved value doesn't matter for this test.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
        created_at: '',
    }
}

function cultivar(): CultivarResponse {
    return {
        id: 'cultivar-1',
        name: 'BRS Piatã',
        created_by: '',
        updated_by: '',
        created_at: '',
        updated_at: '',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
    }
}

function standards(): StandardWithPms[] {
    return [
        { id: 'podium', name: 'Podium', pms: { [cultivar().id]: 25 } },
        { id: 'golden', name: 'Golden', pms: { [cultivar().id]: 30 } },
    ]
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    getCultivarsMock.mockResolvedValue([cultivar()])
    getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar(), details: null }])
    getPartnerByIDMock.mockResolvedValue(null)
    getStandardsMock.mockResolvedValue(standards())
    getBrsStandardsMock.mockResolvedValue([])
})

// Both comparison tests need a calculated result on screen first.
async function loginFillAndCalculate(user: ReturnType<typeof userEvent.setup>) {
    acceptLegalTerms()
    loginMock.mockResolvedValue(brand())

    await loginAs('ABCD')

    const [cultivarSelect] = await waitFor(() => {
        const combos = screen.getAllByRole('combobox')
        expect(combos).toHaveLength(3)
        return combos
    })

    await user.click(cultivarSelect)
    await user.click(await screen.findByRole('option', { name: cultivar().name }))
    await user.click(await screen.findByRole('option', { name: 'Podium' }))
    await user.click(await screen.findByRole('option', { name: 'À lanço' }))

    const numericInputs = screen
        .getAllByRole('textbox')
        .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
    const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

    await user.type(purityInput, '99')
    await user.type(viabilityInput, '90')
    await user.type(germinationInput, '85')
    await user.type(weightInput, '15')
    await user.type(priceInput, '25')

    await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
    await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
}

// Step 3 of the P5b calculator task: same sequence as loginFillAndCalculate,
// exposed under the brief's expected name for the emphasis test below.
async function renderCalculatedResult() {
    const user = userEvent.setup()
    await loginFillAndCalculate(user)
}

describe('SPVCalculator flow', () => {
    // Runs the same heaviest sequence as the tests below, so it needs their timeout.
    it('emphasises exactly one metric in the result', async () => {
        await renderCalculatedResult()
        const emphasised = document.querySelectorAll('[data-emphasis="true"]')
        expect(emphasised).toHaveLength(1)
    }, 15000)

    // Heaviest interaction in the suite; 5000ms is too tight on a slow runner.
    it('calculates and displays SPV results for a filled-in form', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        // Lands on "/" (the calculator) after login; wait for the cultivar
        // options (loaded async via the mocked cultivars API) to be selectable.
        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))

        // Picking a value auto-advances and opens the next select, so no
        // need to click its trigger — just pick straight from the listbox.
        await user.click(await screen.findByRole('option', { name: 'Podium' }))

        await user.click(await screen.findByRole('option', { name: 'À lanço' }))

        const form: FormState = {
            cultivarName: cultivar().name,
            cultivarStandard: 'podium',
            customPMS: null,
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '99',
            viability: '90',
            germination: '85',
            weightPerHectare: '15',
            pricePerKg: '25',
        }

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        expect(numericInputs).toHaveLength(5)
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, form.purityPoint)
        await user.type(viabilityInput, form.viability)
        await user.type(germinationInput, form.germination)
        await user.type(weightInput, form.weightPerHectare)
        await user.type(priceInput, form.pricePerKg)

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        // Derived from the real utility so the assertion cannot drift from the formula.
        const expected = calculateResults(form, cultivar(), standards(), 'pt')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        // The result screen formats counts at render (they are no longer
        // rounded in the calculation), so the expectation formats too.
        expect(
            screen.getByText(formatCountValue(parseCalculatedNumber(expected.pureAndViableSeedsPerM2), 'pt-BR')),
        ).toBeInTheDocument()
        expect(
            screen.getByText(formatCountValue(parseCalculatedNumber(expected.establishedPlantsPerM2), 'pt-BR')),
        ).toBeInTheDocument()
        expect(
            screen.getByText(formatCurrency(parseCalculatedNumber(expected.investmentPerHectare), 'pt')),
        ).toBeInTheDocument()

        // Generating the PDF is out of scope under jsdom; only the trigger is asserted.
        await waitFor(() =>
            expect(screen.getAllByRole('button', { name: 'Gerar Relatório' })).toHaveLength(1),
        )
    }, 15000)

    // Enter in the last field must submit natively, like clicking Calculate.
    it('calculates when Enter is pressed in the last field', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'À lanço' }))

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')
        await user.keyboard('{Enter}')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
    }, 15000)

    // motion makes a whileTap wrapper focusable, so Tab used to land on a div that
    // Enter cannot activate.
    it('calculates when Tab moves from the last field to the button and Enter is pressed', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'À lanço' }))

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')
        await user.tab()
        expect(screen.getByRole('button', { name: 'Calcular resultados' })).toHaveFocus()
        await user.keyboard('{Enter}')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        // The result's own press wrappers must stay out of the Tab order too.
        // Ark parts (the toast root) are focusable on purpose; a bare div is not.
        const wrappers = screen.getAllByRole('button').map(button => button.parentElement)
        expect(wrappers.filter(el => el?.getAttribute('tabindex') === '0' && !el.hasAttribute('data-scope'))).toHaveLength(0)
    }, 15000)

    // Guards the crash where a cultivar change left customPMS null while the field
    // rendered empty, so Calculate sailed past validation.
    it('requires a typed PMS after switching to a cultivar with no recorded value for the selected standard', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const cultivarA: CultivarResponse = { ...cultivar(), id: 'cultivar-a', name: 'BRS Piatã' }
        const cultivarB: CultivarResponse = { ...cultivar(), id: 'cultivar-b', name: 'BRS Zuri' }
        // Podium has a recorded PMS for cultivar A only — cultivar B has no
        // record, which is exactly the gap the bug fell into.
        const gappedStandards: StandardWithPms[] = [
            { id: 'podium', name: 'Podium', pms: { [cultivarA.id]: 25 } },
        ]
        getCultivarsMock.mockResolvedValue([cultivarA, cultivarB])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...cultivarA, details: null },
            { ...cultivarB, details: null },
        ])
        getStandardsMock.mockResolvedValue(gappedStandards)

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivarA.name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'À lanço' }))

        // Podium is recorded for cultivar A: the PMS field renders read-only.
        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()

        // Switch only the cultivar — the standard selection (Podium) is
        // left untouched, same as the reported reproduction.
        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivarB.name }))

        // Close it deterministically rather than racing FormSelect's delayed re-open.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
        await user.keyboard('{Escape}')

        // Podium has no record for cultivar B: the field must now render
        // editable and empty, not stale.
        const customPmsInput = await screen.findByTestId('custom-pms-input')
        expect(customPmsInput).toHaveValue('')
        expect(screen.queryByTestId('known-pms-input')).not.toBeInTheDocument()

        // Fill in every other field, but deliberately leave the PMS blank.
        const otherInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'custom-pms-input')
        expect(otherInputs).toHaveLength(5)
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = otherInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        // Must neither crash nor produce a result: the form is rejected until a PMS is typed.
        await waitFor(() =>
            expect(screen.getByText('Preencha todos os campos para calcular o resultado.')).toBeInTheDocument(),
        )
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()

        // Typing a value now lets the same submission succeed.
        await user.type(customPmsInput, '9,5')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
    }, 15000)

    it('auto-opens the next select after picking a value, not just focuses it', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))

        // Picking a cultivar should open the standard select, not just focus it.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
    }, 15000)

    it('offers the BRS-resolved standards when a BRS cultivar is selected, and the own-brand standards otherwise', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const ownCultivar = cultivar()
        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([ownCultivar, brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...ownCultivar, details: null },
            { ...brsCultivar, details: null },
        ])
        getStandardsMock.mockResolvedValue([{ id: 'revestida', name: 'Revestida', pms: {} }])
        getBrsStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} },
            { id: 'golden', name: 'Golden', pms: {} },
        ])

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: ownCultivar.name }))

        // Picking a cultivar auto-opens the standard select — no extra click.
        expect(await screen.findByRole('option', { name: 'Revestida' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Podium' })).not.toBeInTheDocument()
        await user.keyboard('{Escape}')

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))
        expect(await screen.findByRole('option', { name: 'Podium' })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: 'Golden' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Revestida' })).not.toBeInTheDocument()
    }, 15000)

    // Guards the retained standard id that pointed at nothing after a BRS switch and
    // silently read as "Other".
    it('clears the retained standard selection when switching between a BRS and non-BRS cultivar', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const ownCultivar = cultivar()
        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([ownCultivar, brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...ownCultivar, details: null },
            { ...brsCultivar, details: null },
        ])
        // Recorded for ownCultivar, so selecting it renders the read-only
        // known-PMS box rather than the editable custom one.
        getStandardsMock.mockResolvedValue([{ id: 'revestida', name: 'Revestida', pms: { [ownCultivar.id]: 22 } }])
        getBrsStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} },
            { id: 'golden', name: 'Golden', pms: {} },
        ])

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: ownCultivar.name }))
        await user.click(await screen.findByRole('option', { name: 'Revestida' }))

        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // Standard select auto-opens post-switch (same advanceOnSelect as
        // every other pick) — close it deterministically before asserting.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
        await user.keyboard('{Escape}')

        // A cleared selection renders the known-PMS branch, not a stale custom field.
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()
        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
    }, 15000)

    it('adds the current result to the comparison and keeps the form filled', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        // The form keeps its values so the user can tweak one and add again.
        expect(screen.getByDisplayValue(cultivar().name)).toBeInTheDocument()
        // The result panel is gone until the user calculates again.
        expect(screen.queryByText(/resultados da análise/i)).not.toBeInTheDocument()
    }, 15000)

    it('clears every field when Clear form is pressed', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
    }, 15000)

    // Guards the skeleton that replaced the standard trigger mid-load, so the delayed
    // focus advance skipped past it and opened the method select.
    it('keeps the standard select in the focus chain while its BRS-resolved options load', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...brsCultivar, details: null }])
        // Never resolves within the test, so standardsLoading stays true long
        // enough to assert the trigger's state deterministically.
        getBrsStandardsMock.mockReturnValue(new Promise<StandardWithPms[]>(() => {}))

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // Cultivar, standard, method — the standard trigger must not vanish
        // while loading, or focusNextField advances past it.
        const combos = await waitFor(() => {
            const found = screen.getAllByRole('combobox')
            expect(found).toHaveLength(3)
            return found
        })
        const standardSelect = screen.getByRole('combobox', { name: 'Padrão' })
        expect(combos).toContain(standardSelect)
        await waitFor(() => expect(standardSelect).toHaveAttribute('aria-busy', 'true'))
    }, 15000)

    it('does not open the method select when a BRS cultivar starts a standards load', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...brsCultivar, details: null }])
        getBrsStandardsMock.mockReturnValue(new Promise<StandardWithPms[]>(() => {}))

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // The delayed advance has run by now; the method select must still be closed.
        await act(() => new Promise((r) => setTimeout(r, 150)))
        const method = screen.getByRole('combobox', { name: 'Método de plantio' })
        expect(method).toHaveAttribute('aria-expanded', 'false')
    }, 15000)
})
