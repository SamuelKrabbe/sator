import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { calculateResults, type FormState } from '@/features/calculator'
import { deleteAllCultivars } from '@/features/cultivars'
import { replaceAllStandards } from '@/features/standards/storage'
import { toaster } from '@/components/ui'
import { formatCountValue, formatCurrency } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { useLocation } from 'react-router-dom'
import { act, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms, renderApp } from '@/test/utils'
declare const __APP_NAME__: string
const BRAND_STORAGE_KEY = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}:partner_brand`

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

const { buildPdfDocumentMock, downloadFileMock } = vi.hoisted(() => ({
    buildPdfDocumentMock: vi.fn(),
    downloadFileMock: vi.fn(),
}))

// A real jsPDF document is not exercisable under jsdom; only delivery matters here.
vi.mock('@/lib/pdf', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    buildPdfDocument: buildPdfDocumentMock,
}))

const { maybeOfferInstallMock } = vi.hoisted(() => ({ maybeOfferInstallMock: vi.fn() }))

vi.mock('@/features/install/installToast', () => ({ maybeOfferInstall: maybeOfferInstallMock }))

vi.mock('@/lib/share', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    downloadFile: downloadFileMock,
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
    buildPdfDocumentMock.mockResolvedValue({
        doc: { output: vi.fn(() => new Blob(['fake'], { type: 'application/pdf' })) },
        filename: 'test.pdf',
        shareTitle: 'Test title',
        shareText: 'Test text',
    })
    downloadFileMock.mockImplementation(() => {})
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
    await user.click(await screen.findByRole('option', { name: 'A lanço' }))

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
    it('shows the same em dash as the cultivar cards while no PMS is known', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        expect(await screen.findByTestId('known-pms-input')).toHaveTextContent('—')
    })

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

        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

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
            quantityMode: 'weight',
            plantTarget: '',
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
            expect(screen.getAllByRole('button', { name: 'Gerar PDF' })).toHaveLength(1),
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
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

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
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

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
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        // Podium is recorded for cultivar A: the PMS field renders read-only.
        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()

        // The method pick advances to the next field on a timer; let it land, or it steals
        // focus from the standard select the next cultivar pick opens.
        await waitFor(() => expect(document.activeElement).toHaveAttribute('inputmode', 'decimal'))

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
        await waitFor(() => expect(customPmsInput).toHaveFocus())
        expect(screen.getAllByText('Campo obrigatório.')).toHaveLength(1)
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

        // Close the auto-opened method select first: jsdom has no layout, so zag deems the
        // tapped input unfocusable and hands focus back to the select, closing the list.
        await screen.findByRole('option', { name: 'A lanço' })
        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.getAllByRole('combobox')[2]).toHaveFocus())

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
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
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

describe('SPVCalculator first load', () => {
    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    // Before the lists land, "Nenhuma cultivar" and a lone "Outro" read as the final answer.
    it('says loading, not none, while the cultivars and the standards are still on their way', async () => {
        let resolveCultivars: (rows: CultivarResponse[]) => void = () => {}
        let resolveStandards: (rows: StandardWithPms[]) => void = () => {}
        getCultivarsMock.mockReturnValue(new Promise((resolve) => { resolveCultivars = resolve }))
        getCultivarsWithDetailsMock.mockReturnValue(new Promise(() => {}))
        getStandardsMock.mockReturnValue(new Promise((resolve) => { resolveStandards = resolve }))
        // Earlier tests leave rows in the fake IndexedDB; a cache hit is not a first load.
        await deleteAllCultivars()
        await replaceAllStandards([], brand().id)
        const user = userEvent.setup()

        renderApp({ pathname: '/' })

        const [cultivarBox, standardSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })
        expect(standardSelect).toHaveAttribute('aria-busy', 'true')
        await user.click(cultivarBox)
        expect(await screen.findByText('Carregando cultivares…')).toBeInTheDocument()
        expect(screen.queryByText('Nenhuma cultivar encontrada')).not.toBeInTheDocument()

        await act(async () => {
            resolveStandards(standards())
            resolveCultivars([cultivar()])
        })
        await waitFor(() => expect(screen.getAllByRole('combobox')[1]).not.toHaveAttribute('aria-busy'))
    }, 15000)
})

describe('SPVCalculator inline required-field errors', () => {
    let create: MockInstance<typeof toaster.create>

    beforeEach(() => {
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    async function openCalculator() {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        await loginAs('ABCD')
        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })
        // Sign-in raises its own welcome toast; only what Calculate raises counts.
        create.mockClear()
        return { user, cultivarSelect }
    }

    it('Calculate on an empty form marks every field and focuses the cultivar', async () => {
        const { user, cultivarSelect } = await openCalculator()

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        expect(create).not.toHaveBeenCalled()
        // Cultivar, standard, method, then purity, viability, pegamento, kg/ha and price.
        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(8)
        await waitFor(() => expect(cultivarSelect).toHaveFocus())
    }, 15000)

    it('focus lands on the first invalid field in form order', async () => {
        const { user, cultivarSelect } = await openCalculator()

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        const [purityInput, , germinationInput, weightInput] = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        await user.type(purityInput, '99')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        await waitFor(() => expect(screen.getByLabelText(/Viabilidade/)).toHaveFocus())
        expect(screen.getAllByText('Campo obrigatório.')).toHaveLength(2)
        expect(create).not.toHaveBeenCalled()
    }, 15000)

    // The result renders beside or below the form, out of the reading position, so it is spoken.
    it('announces the headline result through a live region', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await waitFor(() => expect(screen.getAllByRole('status').map((el) => el.textContent))
            .toContainEqual(expect.stringMatching(/^Resultado calculado\. Sementes puras viáveis \/ (m²|m linear): \S+$/)))
    }, 15000)

    it('offers the install toast after a successful calculation, never after a rejected one', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        expect(maybeOfferInstallMock).toHaveBeenCalledTimes(1)

        await user.clear(screen.getByLabelText(/Viabilidade/))
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await screen.findAllByText('Campo obrigatório.')
        expect(maybeOfferInstallMock).toHaveBeenCalledTimes(1)
    }, 15000)

    it('errors clear once a valid calculation runs', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        // A result on screen came from a valid run; break the form and fail once.
        await user.clear(screen.getByLabelText(/Viabilidade/))
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)

        await user.type(screen.getByLabelText(/Viabilidade/), '90')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        expect(screen.queryByText('Campo obrigatório.')).not.toBeInTheDocument()
    }, 15000)
})

function LocationProbe() {
    const location = useLocation()
    return <output data-testid="router-state">{JSON.stringify(location.state)}</output>
}

describe('SPVCalculator load channel', () => {
    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    it('applies a cultivar load once and leaves no state behind to reapply after a reload', async () => {
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: cultivar().name } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        // history.state survives a reload, so the entry must not still carry the load.
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
    }, 15000)

    it('keeps other fields and resets the standard when the BRS status flips', async () => {
        const brs = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([cultivar(), brs])
        getCultivarsWithDetailsMock.mockResolvedValue([cultivar(), brs].map((c) => ({ ...c, details: null })))
        const held: FormState = {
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
            quantityMode: 'weight',
            plantTarget: '',
        }
        sessionStorage.setItem('spv-calculator-form', JSON.stringify(held))
        sessionStorage.setItem('spv-calculator-result', JSON.stringify(calculateResults(held, cultivar(), standards(), 'pt')))

        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: brs.name } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByDisplayValue(brs.name)).toBeInTheDocument()
        expect(screen.getByDisplayValue('99')).toBeInTheDocument()
        expect(screen.queryByDisplayValue('Podium')).not.toBeInTheDocument()
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 15000)

    it('ignores a malformed load instead of throwing', async () => {
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: 7 } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
    }, 15000)
})

describe('SPVCalculator comparison hint, clear with undo and PDF delivery', () => {
    let create: MockInstance<typeof toaster.create>

    beforeEach(() => {
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    const numericInputs = () =>
        screen.getAllByRole('textbox').filter(el => el.getAttribute('data-testid') !== 'known-pms-input')

    it('first add shows the compare hint', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        create.mockClear()

        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'Adicionado. Altere um campo e calcule de novo para comparar.',
                duration: 6000,
            }),
        )
    }, 15000)

    it('second add keeps the short toast and navigates to the comparison', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        const price = numericInputs()[4]
        await user.clear(price)
        await user.type(price, '30')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        create.mockClear()
        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Cálculo adicionado à comparação' }),
        )
        expect(await screen.findByText('Comparação de cálculos')).toBeInTheDocument()
    }, 20000)

    it('Limpar formulário leaves an empty form without errors', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        await waitFor(() => expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument())
        expect(screen.queryByText('Campo obrigatório.')).not.toBeInTheDocument()
    }, 20000)

    it('Limpar formulário offers undo that restores form, result and area', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await user.type(screen.getByLabelText(/^Área/), '10')
        create.mockClear()

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
        const undoCall = create.mock.calls.find(([options]) => options.action)
        expect(undoCall?.[0]).toEqual(
            expect.objectContaining({ title: 'Formulário limpo', duration: 6000, action: expect.objectContaining({ label: 'Desfazer' }) }),
        )

        act(() => undoCall![0].action!.onClick())

        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByText('Resultados da análise')).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('10')
    }, 20000)

    it('a delivered PDF keeps the form and the result', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        // Both waits are on real async work (a lazy module, then the PDF build), which
        // a loaded runner stretches past findBy's 1000ms default.
        await user.click(await screen.findByRole('button', { name: 'Gerar PDF' }, { timeout: 10000 }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))
        await user.click(await screen.findByRole('button', { name: 'Baixar' }, { timeout: 10000 }))
        await waitFor(() => expect(downloadFileMock).toHaveBeenCalledTimes(1))

        await act(() => new Promise((r) => setTimeout(r, 50)))
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByText('Resultados da análise')).toBeInTheDocument()
    }, 20000)
})

describe('SPVCalculator edit from the comparison', () => {
    let create: MockInstance<typeof toaster.create>
    const COMPARISONS_KEY = 'spv-calculator-comparisons'

    const entryForm = (): FormState => ({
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
        quantityMode: 'weight',
        plantTarget: '',
    })

    const entry = (id: string, areaHa?: string) => ({
        id,
        addedAt: 1,
        cultivarName: cultivar().name,
        standardName: 'Podium',
        form: entryForm(),
        result: calculateResults(entryForm(), cultivar(), standards(), 'pt'),
        ...(areaHa ? { areaHa } : {}),
    })

    const storedIds = () =>
        (JSON.parse(sessionStorage.getItem(COMPARISONS_KEY) ?? '[]') as { id: string }[]).map((e) => e.id)

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
        sessionStorage.setItem(COMPARISONS_KEY, JSON.stringify([entry('a', '12'), entry('b')]))
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    const renderEdit = (entryId: string) =>
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'edit', entryId } } },
            {},
            <LocationProbe />,
        )

    it('moves the entry into the calculator, recalculates and takes it off the comparison', async () => {
        renderEdit('a')

        expect(await screen.findByText('Resultados da análise')).toBeInTheDocument()
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('12')
        await waitFor(() => expect(storedIds()).toEqual(['b']))
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Cálculo movido para a calculadora', duration: 6000 }),
        )
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
    }, 20000)

    it('undo puts the entry back at its index and restores the calculator', async () => {
        renderEdit('a')
        await screen.findByText('Resultados da análise')
        await waitFor(() => expect(storedIds()).toEqual(['b']))
        const undoCall = create.mock.calls.find(([options]) => options.action)

        act(() => undoCall![0].action!.onClick())

        await waitFor(() => expect(storedIds()).toEqual(['a', 'b']))
        // The combobox refills its input in an effect after the form state changes.
        await waitFor(() => expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 20000)

    it('an edit whose id is gone does nothing', async () => {
        renderEdit('missing')

        expect(await screen.findByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
        expect(storedIds()).toEqual(['a', 'b'])
        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
        expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ action: expect.anything() }))
    }, 20000)
})

describe('SPVCalculator restore from the history', () => {
    let create: MockInstance<typeof toaster.create>

    const restoredForm = (): FormState => ({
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
        quantityMode: 'weight',
        plantTarget: '',
    })

    const renderRestore = () =>
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'restore', historyId: 'h1', form: restoredForm(), areaHa: '12' } } },
            {},
            <LocationProbe />,
        )

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    it('on a clean form recalculates, fills the area, scrolls to the result and shows no toast', async () => {
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
        renderRestore()

        expect(await screen.findByText('Resultados da análise')).toBeInTheDocument()
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('12')
        await waitFor(() => expect(scroll).toHaveBeenCalled())
        // Nothing is focused: a keyboard opening would cover the result it came to read.
        expect(document.activeElement).toBe(document.body)
        expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Cálculo restaurado' }))
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
        scroll.mockRestore()
    }, 20000)

    it('on a form with input offers undo, and undo brings the earlier form back', async () => {
        const held = { ...restoredForm(), purityPoint: '80', pricePerKg: '31' }
        sessionStorage.setItem('spv-calculator-form', JSON.stringify(held))
        renderRestore()

        await screen.findByText('Resultados da análise')
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith(
                expect.objectContaining({ title: 'Cálculo restaurado', action: expect.objectContaining({ label: 'Desfazer' }) }),
            ),
        )
        const undoCall = create.mock.calls.find(([options]) => options.title === 'Cálculo restaurado')

        act(() => undoCall![0].action!.onClick())

        await waitFor(() => expect(screen.getByDisplayValue('80')).toBeInTheDocument())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 20000)
})

describe('SPVCalculator reverse calculation', () => {
    const FORM_KEY = 'spv-calculator-form'

    // PMS 200 is typed ("Outro"), so the numbers match the formula's worked example.
    const targetForm = (overrides: Partial<FormState> = {}): FormState => ({
        cultivarName: cultivar().name,
        cultivarStandard: 'other',
        customPMS: '200',
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '98',
        viability: '90',
        germination: '85',
        weightPerHectare: '',
        pricePerKg: '25',
        quantityMode: 'target',
        plantTarget: '30',
        ...overrides,
    })

    const seed = (form: object) => sessionStorage.setItem(FORM_KEY, JSON.stringify(form))
    const storedForm = () => JSON.parse(sessionStorage.getItem(FORM_KEY) ?? '{}') as FormState

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    async function calculate(user: ReturnType<typeof userEvent.setup>) {
        // The input shows the seeded name before the list loads, and Calculate does nothing
        // until it has: an option in the list is the sign it is there.
        await user.click(await screen.findByDisplayValue(cultivar().name))
        await screen.findByRole('option', { name: cultivar().name })
        await user.keyboard('{Escape}')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
    }

    it('target mode computes kg/ha, writes it into the form and leads the result with it', async () => {
        seed(targetForm())
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findByText('Quantidade necessária: 80,1 kg/ha')).toBeInTheDocument()
        await waitFor(() => expect(storedForm().weightPerHectare).toBe('80,1'))
    }, 15000)

    it('swaps the kg/ha field for the target field in target mode', async () => {
        seed(targetForm())
        renderApp('/')

        expect(await screen.findByLabelText('Plantas estabelecidas / m²')).toHaveValue('30')
        expect(screen.queryByLabelText('kg por hectare')).not.toBeInTheDocument()
        expect(screen.getByRole('radio', { name: /Meta de plantas/ })).toBeChecked()
    }, 15000)

    it('inline changes the target label to per linear metre', async () => {
        seed(targetForm({ plantationMethod: 'inline', plantationLineSpacing: '50' }))
        renderApp('/')

        expect(await screen.findByLabelText('Plantas estabelecidas / m linear')).toBeInTheDocument()
    }, 15000)

    it('switching mode clears the result', async () => {
        seed(targetForm())
        renderApp('/')
        const user = userEvent.setup()
        await calculate(user)
        await screen.findByText('Quantidade necessária: 80,1 kg/ha')

        await user.click(screen.getByText('Quantidade (kg/ha)'))

        await waitFor(() => expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument())
        expect(screen.getByLabelText('kg por hectare')).toBeInTheDocument()
    }, 15000)

    it('Calculate in target mode with blank purity marks purity and focuses it', async () => {
        seed(targetForm({ purityPoint: '' }))
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)
        await waitFor(() => expect(screen.getByLabelText(/Ponto de pureza/)).toHaveFocus())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 15000)

    it('a blank target is marked, not the hidden kg/ha', async () => {
        seed(targetForm({ plantTarget: '' }))
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)
        await waitFor(() => expect(screen.getByLabelText('Plantas estabelecidas / m²')).toHaveFocus())
    }, 15000)

    it('a form cached before the feature opens in kg/ha mode', async () => {
        const { quantityMode, plantTarget, ...cached } = targetForm({ weightPerHectare: '15' })
        void quantityMode
        void plantTarget
        seed(cached)
        renderApp('/')

        expect(await screen.findByLabelText('kg por hectare')).toHaveValue('15')
        expect(screen.getByRole('radio', { name: 'Quantidade (kg/ha)' })).toBeChecked()
    }, 15000)
})

