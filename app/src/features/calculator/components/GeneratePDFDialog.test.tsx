import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import type { BrsBrand } from '@/features/brs'
import { screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'

// jsdom implements none of these DOM APIs, which Chakra's zag-js-backed
// Select (floating-ui positioning + pointer-capture handling) touches when
// opening/closing. Mirrors SPVCalculator.test.tsx's setup — see that file's
// comment for why this can't live in the shared test/setup.ts.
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
    getBrsBrandMock,
    getImageURLMock,
    getStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getBrsBrandMock: vi.fn(),
    getImageURLMock: vi.fn(),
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

vi.mock('@/features/brs/api', () => ({
    getBrsBrand: getBrsBrandMock,
}))

vi.mock('@/features/images/api', () => ({
    getImageURL: getImageURLMock,
    getImageURLs: vi.fn(),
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
        is_brs: true,
    }
}

function standards(): StandardWithPms[] {
    return [
        { id: 'podium', name: 'Podium', pms: { [cultivar().id]: 25 } },
        { id: 'golden', name: 'Golden', pms: { [cultivar().id]: 30 } },
    ]
}

const BRS_BRAND: BrsBrand = {
    id: 'licensed-brand-1',
    name: 'Licensed Brand',
    partner_logo_image_id: 'partner-logo-1',
    brand_logo_image_id: 'brand-logo-1',
}

function resolvedImageURL() {
    return { url: 'https://example.com/logo.png', expires_at: '' }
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

/**
 * Drives the real calculator flow far enough to open the PDF dialog with a
 * BRS cultivar selected: the "Generate report" trigger only renders once a
 * result has been calculated (see SPVResult.tsx), and its own disabled state
 * is gated by the parent having a computed result — so there's no shortcut
 * past a real calculation to reach the dialog under test.
 */
async function openGeneratePdfDialogForBrsCultivar() {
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
    await user.click(await screen.findByRole('option', { name: 'Broadcast' }))

    const numericInputs = screen
        .getAllByRole('textbox')
        .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
    expect(numericInputs).toHaveLength(5)
    const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

    await user.type(purityInput, '99')
    await user.type(viabilityInput, '90')
    await user.type(germinationInput, '85')
    await user.type(weightInput, '15')
    await user.type(priceInput, '25')

    await user.click(screen.getByRole('button', { name: 'Calculate Results' }))
    await waitFor(() => expect(screen.getByText('Analysis Results')).toBeInTheDocument())

    const trigger = await waitFor(() => {
        const buttons = screen.getAllByRole('button', { name: 'Generate Report' })
        expect(buttons).toHaveLength(1)
        return buttons[0]
    })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog')
    return { user, dialog }
}

describe('GeneratePdfDialog BRS pre-flight resolution', () => {
    // Heaviest interaction in the suite (3 real Select open/select cycles +
    // char-by-char typing into 5 inputs, per test) — default 5000ms
    // testTimeout is too tight under slower/noisier CI runners.
    it('shows the licensed brand and enables Generate when the brand and both logos resolve', async () => {
        getBrsBrandMock.mockResolvedValue(BRS_BRAND)
        getImageURLMock.mockResolvedValue(resolvedImageURL())

        const { dialog } = await openGeneratePdfDialogForBrsCultivar()

        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    `This is a restricted BRS cultivar. The report will be issued under the ${BRS_BRAND.name} brand.`,
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Generate Report' })
        expect(generateButton).not.toBeDisabled()

        expect(getBrsBrandMock).toHaveBeenCalledWith('brand-1')
    }, 15000)

    it('disables Generate and shows the "not configured" message when no BRS brand is configured', async () => {
        getBrsBrandMock.mockResolvedValue(null)

        const { dialog } = await openGeneratePdfDialogForBrsCultivar()

        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    'Cannot issue the report for this BRS cultivar: no licensed brand is configured. Contact support.',
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Generate Report' })
        expect(generateButton).toBeDisabled()
    }, 15000)

    it('disables Generate and shows the logo-failure message when a logo fails to load (regression for Bug A)', async () => {
        getBrsBrandMock.mockResolvedValue(BRS_BRAND)
        getImageURLMock.mockImplementation((id: string) =>
            id === BRS_BRAND.partner_logo_image_id
                ? Promise.resolve(resolvedImageURL())
                : Promise.reject(new Error('Unable to fetch image URL')),
        )

        const { dialog } = await openGeneratePdfDialogForBrsCultivar()

        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    "Couldn't load this BRS cultivar's licensed brand. Please try again.",
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Generate Report' })
        expect(generateButton).toBeDisabled()
    }, 15000)
})
