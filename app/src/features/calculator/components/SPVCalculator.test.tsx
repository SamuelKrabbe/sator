import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { calculateResults, type FormState } from '@/features/calculator'
import { formatCurrency, toDisplayFormat } from '@/utils/formatting'
import { act, screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

// jsdom implements none of these DOM APIs, which Chakra's zag-js-backed
// Select (floating-ui positioning + pointer-capture handling) touches when
// opening/closing. Left out of the shared test/setup.ts on purpose — only
// this file's real <Select> interaction needs them, and setup.ts is
// deliberately left alone per the shared-infra contract.
if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = vi.fn()
}
if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = vi.fn()
}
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
    getPartnersMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    getBrsStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// Footer (always rendered in the authenticated Layout) calls usePartners(),
// which calls getPartners() on mount — must be mocked alongside
// getPartnerByID or every authenticated render throws.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

// CultivarsProvider bootstraps unconditionally on mount for every render, so
// these must always be mocked or the provider's background sync throws
// against a real (unmocked) fetch.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// useStandards() bootstraps unconditionally on mount too (SPVCalculator's
// standard dropdown is now data-driven from it) — same requirement as
// cultivars above, or its background sync throws against a real fetch.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// useSPVCalculator fetches BRS standards whenever the selected cultivar is
// is_brs — must be mocked alongside getStandards or the BRS-cultivar test
// below throws against a real (unmocked) fetch.
vi.mock('@/features/standards/brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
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
    getPartnersMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue(standards())
    getBrsStandardsMock.mockResolvedValue([])
})

// Shared by the two Task 6 tests below, which both need a calculated result
// on screen before they can exercise "Add to comparison"/"Clear form" — the
// exact login+select+type+submit sequence the first test in this file
// performs inline. Factored out here rather than duplicated a third time.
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
    it('emphasises exactly one metric in the result', async () => {
        await renderCalculatedResult()
        const emphasised = document.querySelectorAll('[data-emphasis="true"]')
        expect(emphasised).toHaveLength(1)
    })

    // Heaviest interaction in the suite (3 real Select open/select cycles +
    // char-by-char typing into 5 inputs) — default 5000ms testTimeout is too
    // tight under slower/noisier CI runners.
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

        // Derive the expected result from the real calculation utility using
        // the exact same fixture rather than hand-computing/duplicating the
        // math here, so the assertion can't silently drift from the formula.
        const expected = calculateResults(form, cultivar(), standards())

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        // The result screen formats counts at render (they are no longer
        // rounded in the calculation), so the expectation formats too.
        expect(
            screen.getByText(toDisplayFormat(expected.pureAndViableSeedsPerM2, 'pt-BR', 0, 1)),
        ).toBeInTheDocument()
        expect(
            screen.getByText(toDisplayFormat(expected.establishedPlantsPerM2, 'pt-BR', 0, 1)),
        ).toBeInTheDocument()
        expect(
            screen.getByText(formatCurrency(expected.investmentPerHectare, 'pt')),
        ).toBeInTheDocument()

        // Explicitly out of scope: clicking "Generate Report" — jsPDF/canvas
        // rendering isn't meaningfully assertable under jsdom. Just confirm the
        // (lazy-loaded) trigger showed up alongside the results.
        await waitFor(() =>
            expect(screen.getAllByRole('button', { name: 'Gerar Relatório' })).toHaveLength(1),
        )
    }, 15000)

    // Reproduces the reported bug: pressing Enter in the last field
    // (pricePerKg) should submit the form via native implicit submission,
    // same as clicking "Calculate results".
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

    // Regression for the Task 11 review finding: form.customPMS's null-ness
    // used to gate both the editable/read-only render switch AND
    // isFormValid, but it's only resynchronized inside handleStandardChange
    // (a standard change), never on a cultivar change. Picking a standard
    // with a recorded PMS, then switching the cultivar to one with no
    // record for that same standard, used to leave customPMS === null while
    // the UI correctly rendered an empty editable field — so Calculate
    // would sail past isFormValid and crash inside calculateResults with
    // "PMS inválido". This drives that exact sequence through the real UI.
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

        // Same auto-advance as any other select pick: reopens the standard
        // select shortly after (FormSelect's advanceOnSelect). Podium stays
        // selected — just close it deterministically instead of racing its
        // ~100ms delayed re-open against the typing below.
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

        // Must not crash (an uncaught throw from calculateResults would
        // fail this test) and must not produce a result — the form is
        // correctly rejected until a PMS value is typed in.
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

        // Picking a cultivar advances focus to the standard select — it
        // should also *open* on its own; the user shouldn't have to click it
        // again to see "Podium"/"Golden"/"Other".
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

    // Regression for final-review Finding #3: the standard option list swaps
    // wholesale on a BRS<->non-BRS cultivar switch (see the test above), but
    // handleChange('cultivarName', ...) used to leave a retained
    // cultivarStandard id pointing at nothing in the new list. isCustomStandard
    // then silently read that as "Other" and rendered an empty editable
    // custom-PMS field instead of forcing the user back through a fresh
    // selection.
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

        // A cleared selection renders the known-PMS branch (cultivarStandard
        // === '' short-circuits isCustomStandard to false), not a stale
        // custom-PMS field carrying an id that no longer resolves to anything.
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

    // Regression for the reported bug: focusNextField resolves "next field"
    // from the live DOM 100ms after a value is picked. The standard select
    // used to be swapped for a Skeleton (a plain div, absent from
    // FOCUSABLE_SELECTOR) while its BRS-resolved options loaded, so
    // index+1 resolved past it to the method select and clicked it open.
    // The fix keeps the standard trigger mounted and focusable throughout.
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

        // focusNextField's delayed advance (100ms) has long since run by now —
        // the method select must still be closed, not popped open by a
        // .click() that landed on it instead of the (still-loading) standard.
        await act(() => new Promise((r) => setTimeout(r, 150)))
        const method = screen.getByRole('combobox', { name: 'Método de plantio' })
        expect(method).toHaveAttribute('aria-expanded', 'false')
    }, 15000)
})
