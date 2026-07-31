import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { calculateResults, type FormState } from '@/features/calculator'
import { formatCurrency } from '@/utils/formatting'
import { screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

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
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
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
})

describe('SPVCalculator flow', () => {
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

        await user.click(await screen.findByRole('option', { name: 'Broadcast' }))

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

        await user.click(screen.getByRole('button', { name: 'Calculate Results' }))

        // Derive the expected result from the real calculation utility using
        // the exact same fixture rather than hand-computing/duplicating the
        // math here, so the assertion can't silently drift from the formula.
        const expected = calculateResults(form, cultivar(), standards())

        await waitFor(() => expect(screen.getByText('Analysis Results')).toBeInTheDocument())
        expect(screen.getByText(expected.pureAndViableSeedsPerM2)).toBeInTheDocument()
        expect(screen.getByText(expected.establishedPlantsPerM2)).toBeInTheDocument()
        expect(
            screen.getByText(formatCurrency(expected.investmentPerHectare, 'en')),
        ).toBeInTheDocument()

        // Explicitly out of scope: clicking "Generate Report" — jsPDF/canvas
        // rendering isn't meaningfully assertable under jsdom. Just confirm the
        // (lazy-loaded) trigger showed up alongside the results.
        await waitFor(() =>
            expect(screen.getAllByRole('button', { name: 'Generate Report' })).toHaveLength(1),
        )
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
})
