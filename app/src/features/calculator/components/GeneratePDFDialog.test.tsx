import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import type { BrsBrand } from '@/features/brs'
import type { FormState, Result } from '@/features/calculator'
import type { BuiltPdf, WatermarkData } from '@/lib/pdf'
import { LanguageProvider } from '@/i18n'
import { render, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'
import { GeneratePdfDialog } from './GeneratePDFDialog'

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
    getBrsStandardsMock,
    buildPdfDocumentMock,
    downloadFileMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getBrsBrandMock: vi.fn(),
    getImageURLMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
    buildPdfDocumentMock: vi.fn(),
    downloadFileMock: vi.fn(),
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
// is_brs (true for this file's default cultivar fixture) — must be mocked
// alongside getStandards or the real (unmocked) fetch throws.
vi.mock('@/features/standards/brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
}))

vi.mock('@/features/brs/api', () => ({
    getBrsBrand: getBrsBrandMock,
}))

vi.mock('@/features/images/api', () => ({
    getImageURL: getImageURLMock,
    getImageURLs: vi.fn(),
}))

// handleGenerate/handleShare/handleDownload each dynamically `import("@/lib/pdf")`
// — building a real jsPDF document (fonts, autotable, watermark image fetches)
// isn't meaningfully exercisable under jsdom (see SPVCalculator.test.tsx's
// "Explicitly out of scope" note), so this replaces the whole module with a
// controllable stub. resolveWatermark is reimplemented (not the real one)
// because it's pure and trivial, keeping this mock fully self-contained.
vi.mock('@/lib/pdf', () => ({
    buildPdfDocument: buildPdfDocumentMock,
    shareOrDownloadPdf: vi.fn(),
    resolveWatermark: (isBrs: boolean, session: WatermarkData, brs: WatermarkData | null) => {
        if (!isBrs) return session
        if (!brs) return null
        return {
            partnerLogoUrl: session.partnerLogoUrl,
            partnerBrandLogoUrl: brs.partnerBrandLogoUrl,
        }
    },
    BUNDLED_WATERMARK_FALLBACKS: { partnerLogo: null, partnerBrandLogo: null },
}))

// downloadFile is a plain static import in GeneratePDFDialog.tsx (not dynamic
// like @/lib/pdf above) — stubbed the same way so handleDownload's success/
// failure path is controllable without touching the DOM anchor-click/Blob-URL
// machinery it normally drives.
vi.mock('@/lib/share', () => ({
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
    // Fixture cultivar is_brs: true, so the dropdown is driven by this, not
    // getStandardsMock — same set as `standards()` so existing 'Podium'
    // selections below keep working unchanged.
    getBrsStandardsMock.mockResolvedValue(standards())
    buildPdfDocumentMock.mockResolvedValue(builtPdf())
    downloadFileMock.mockImplementation(() => {})
})

/**
 * A non-BRS form, deliberately not routed through the BRS cultivar/brand
 * resolution flow above (irrelevant to the delivery-callback behavior under
 * test here). cultivarStandard: 'other' makes isCustomStandard() return true
 * unconditionally, so isFormValid() only needs customPMS filled in — it never
 * has to resolve a real cultivar/standard record.
 */
function nonBrsFormState(): FormState {
    return {
        cultivarName: 'Any Cultivar',
        cultivarStandard: 'other',
        customPMS: '25',
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '99',
        viability: '90',
        germination: '85',
        weightPerHectare: '15',
        pricePerKg: '25',
    }
}

function spvResult(): Result {
    return {
        pureAndViableSeedsPerM2: '100',
        pureAndViableSeedsPerLinearM: '10',
        establishedPlantsPerM2: '80',
        establishedPlantsPerLinearM: '8',
        investmentPerHectare: '375',
        pms: '25',
    }
}

function builtPdf(): BuiltPdf {
    return {
        // Only `.output()` is ever called on this (by handleGenerate's preview
        // and handleDownload) — a minimal stand-in is enough since jsPDF
        // itself is out of scope here (see the @/lib/pdf mock above).
        doc: { output: vi.fn(() => new Blob(['fake'], { type: 'application/pdf' })) } as unknown as BuiltPdf['doc'],
        filename: 'test.pdf',
        shareTitle: 'Test title',
        shareText: 'Test text',
    }
}

/**
 * Renders GeneratePdfDialog directly (not through the full app, unlike
 * openGeneratePdfDialogForBrsCultivar above) — onPdfDelivered is a prop only
 * this component exposes, and there's no way to inject a test spy for it
 * through SPVCalculator/SPVResult's real rendering path, which wires it to
 * form-clearing state, not a caller-supplied callback. useAuth()/useCultivars()
 * both fall back to safe empty defaults with no provider mounted, and this
 * form deliberately never needs a real BRS/cultivar/brand resolution.
 */
function renderGeneratePdfDialog(onPdfDelivered: () => void) {
    return render(
        <LanguageProvider>
            <GeneratePdfDialog
                spvResult={spvResult()}
                spvFormState={nonBrsFormState()}
                standards={[]}
                onPdfDelivered={onPdfDelivered}
            />
        </LanguageProvider>
    )
}

async function generatePdfAndOpenPreview(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Gerar Relatório' }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Gerar Relatório' }))

    return screen.findByRole('button', { name: 'Baixar' })
}

describe('GeneratePdfDialog onPdfDelivered', () => {
    it('calls onPdfDelivered after a successful download, and not on a failure', async () => {
        const onPdfDelivered = vi.fn()
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        const downloadButton = await generatePdfAndOpenPreview(user)
        await user.click(downloadButton)

        await waitFor(() => expect(onPdfDelivered).toHaveBeenCalledTimes(1))
        expect(downloadFileMock).toHaveBeenCalledTimes(1)
    })

    it('does not call onPdfDelivered when download throws', async () => {
        const onPdfDelivered = vi.fn()
        downloadFileMock.mockImplementation(() => {
            throw new Error('boom')
        })
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        const downloadButton = await generatePdfAndOpenPreview(user)
        await user.click(downloadButton)

        await waitFor(() => expect(screen.getByText('Erro ao gerar PDF')).toBeInTheDocument())
        expect(onPdfDelivered).not.toHaveBeenCalled()
    })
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
    await user.click(await screen.findByRole('option', { name: 'À lanço' }))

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

    await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
    await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())

    const trigger = await waitFor(() => {
        const buttons = screen.getAllByRole('button', { name: 'Gerar Relatório' })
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
                    `Esta é uma cultivar BRS, de uso restrito. O relatório será emitido com a marca ${BRS_BRAND.name}.`,
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar Relatório' })
        expect(generateButton).not.toBeDisabled()

        expect(getBrsBrandMock).toHaveBeenCalledWith('brand-1')
    }, 15000)

    it('disables Generate and shows the "not configured" message when no BRS brand is configured', async () => {
        getBrsBrandMock.mockResolvedValue(null)

        const { dialog } = await openGeneratePdfDialogForBrsCultivar()

        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    'Não é possível emitir o relatório desta cultivar BRS: nenhuma marca licenciada está configurada. Fale com o suporte.',
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar Relatório' })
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
                    'Não foi possível carregar a marca licenciada desta cultivar BRS. Tente novamente.',
                ),
            ).toBeInTheDocument(),
        )

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar Relatório' })
        expect(generateButton).toBeDisabled()
    }, 15000)

    // The licensed brand's *partner* logo is deliberately never fetched: a BRS
    // report carries the logged-in user's own partner mark, so requiring that
    // image would let an unrelated brand's broken logo block generation. The
    // reject stub proves a failure of it is harmless; the call assertion is what
    // actually fails if the removed fetch is ever reintroduced.
    it("never fetches the licensed brand's partner logo, so its failure cannot block Generate", async () => {
        getBrsBrandMock.mockResolvedValue(BRS_BRAND)
        getImageURLMock.mockImplementation((id: string) =>
            id === BRS_BRAND.partner_logo_image_id
                ? Promise.reject(new Error('Unable to fetch image URL'))
                : Promise.resolve(resolvedImageURL()),
        )

        const { dialog } = await openGeneratePdfDialogForBrsCultivar()

        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    `Esta é uma cultivar BRS, de uso restrito. O relatório será emitido com a marca ${BRS_BRAND.name}.`,
                ),
            ).toBeInTheDocument(),
        )

        expect(getImageURLMock).toHaveBeenCalledWith(BRS_BRAND.brand_logo_image_id)
        expect(getImageURLMock).not.toHaveBeenCalledWith(BRS_BRAND.partner_logo_image_id)
        expect(within(dialog).getByRole('button', { name: 'Gerar Relatório' })).not.toBeDisabled()
    }, 15000)
})
