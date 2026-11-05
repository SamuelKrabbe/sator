import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import type { BrsBrand } from '@/features/brs'
import type { FormState, Result } from '@/features/calculator'
import type { BuiltPdf, WatermarkData } from '@/lib/pdf'
import { LanguageProvider } from '@/i18n'
import { toaster } from '@/components/ui'
import { showSnackbar } from '@/components/ui/undoToast'
import { render, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'
import { deleteAllLogos } from '@/features/images'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { listClients } from '@/features/history/storage/clientStorage'
import { getQueuedNegotiations, removeQueuedNegotiation } from '@/features/negotiations'
import { GeneratePdfDialog } from './GeneratePDFDialog'

// O jsdom não tem as APIs de DOM que o Select do zag usa.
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
    getBrsBrandMock,
    getImageURLMock,
    getStandardsMock,
    getBrsStandardsMock,
    buildPdfDocumentMock,
    downloadPdfWithMessageMock,
    shareOrDownloadPdfMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getBrsBrandMock: vi.fn(),
    getImageURLMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
    buildPdfDocumentMock: vi.fn(),
    downloadPdfWithMessageMock: vi.fn(),
    shareOrDownloadPdfMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// O AuthProvider carrega o vendedor com getPartnerByID; todo render autenticado precisa dele.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// O CultivarsProvider faz bootstrap a cada montagem, então a sync dele precisa de mock.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// O useStandards também faz bootstrap a cada montagem.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// Os padrões BRS são buscados sempre que a cultivar selecionada é is_brs.
vi.mock('@/features/standards/brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
    getCachedBrsStandards: vi.fn().mockResolvedValue([]),
}))

vi.mock('@/features/brs/api', () => ({
    getBrsBrand: getBrsBrandMock,
}))

vi.mock('@/features/images/api', () => ({
    getImageURL: getImageURLMock,
    getImageURLs: vi.fn(),
}))

// Um documento jsPDF real não roda no jsdom, então o módulo é stub; resolveWatermark é
// reimplementado por ser puro e trivial.
vi.mock('@/lib/pdf', () => ({
    buildPdfDocument: buildPdfDocumentMock,
    shareOrDownloadPdf: shareOrDownloadPdfMock,
    downloadPdfWithMessage: downloadPdfWithMessageMock,
    resolveWatermark: (isBrs: boolean, session: WatermarkData, brs: WatermarkData | null) => {
        if (!isBrs) return session
        if (!brs) return null
        return {
            partnerLogoUrl: session.partnerLogoUrl,
            partnerBrandLogoUrl: brs.partnerBrandLogoUrl,
        }
    },
    BUNDLED_WATERMARK_FALLBACKS: { partnerLogo: null, partnerBrandLogo: null },
    BUNDLED_FALLBACK_LOGO: '/logos/basso/basso.png',
}))


function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // partner_id vazio deixa o efeito de sync do parceiro no AuthProvider sem efeito,
        // então o valor resolvido de getPartnerByID não importa aqui.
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
    getStandardsMock.mockResolvedValue(standards())
    // A cultivar do fixture é is_brs, então é isto que alimenta o dropdown, não getStandardsMock.
    getBrsStandardsMock.mockResolvedValue(standards())
    buildPdfDocumentMock.mockResolvedValue(builtPdf())
    downloadPdfWithMessageMock.mockResolvedValue({ messageCopied: false })
})

// Formulário não BRS: cultivarStandard 'other' força isCustomStandard, então a
// validade só precisa de customPMS e nunca resolve um registro real.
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
        quantityMode: 'weight',
        plantTarget: '',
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
        // Só .output() é chamado; o jsPDF em si está fora do escopo aqui.
        doc: { output: vi.fn(() => new Blob(['fake'], { type: 'application/pdf' })) } as unknown as BuiltPdf['doc'],
        filename: 'test.pdf',
        shareTitle: 'Test title',
        shareText: 'Test text',
    }
}

// Renderizado direto: nenhum pai real expõe onPdfDelivered a um spy. Sem provider
// montado, os hooks caem em padrões seguros.
function renderGeneratePdfDialog(onPdfDelivered: (client: { clientName: string; farmName: string }) => void) {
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

function renderForBrand(brandId: string) {
    return render(
        <AuthContext.Provider
            value={{
                brand: { ...brand(), id: brandId },
                partner: null,
                isAuthenticated: true,
                isLoading: false,
                setBrand: () => {},
                handleLogout: () => {},
            }}
        >
            <LanguageProvider>
                <GeneratePdfDialog spvResult={spvResult()} spvFormState={nonBrsFormState()} standards={[]} />
            </LanguageProvider>
        </AuthContext.Provider>,
    )
}

// Um único evento de input, não uma tecla por vez: no jsdom o efeito do zag reescreve
// o combobox entre teclas e um runner lento perdia letras. O Chromium não perde nenhuma.
async function typeClientName(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, name: string) {
    await user.click(field)
    await user.paste(name)
}

async function generatePdfAndOpenPreview(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))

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
        expect(downloadPdfWithMessageMock).toHaveBeenCalledTimes(1)
    })

    it('hands the typed client and farm to onPdfDelivered, captured before the form resets', async () => {
        const onPdfDelivered = vi.fn()
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await typeClientName(user, within(dialog).getByLabelText('Nome do cliente'), 'João Silva')
        await user.type(within(dialog).getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))
        await user.click(await screen.findByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(onPdfDelivered).toHaveBeenCalledWith({ clientName: 'João Silva', farmName: 'Boa Vista' }))
    })

    it('calls onPdfDelivered after the share sheet completes', async () => {
        const onPdfDelivered = vi.fn()
        const toast = vi.spyOn(toaster, 'create')
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'shared', messageCopied: false })
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        await generatePdfAndOpenPreview(user)
        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(onPdfDelivered).toHaveBeenCalledTimes(1))
        expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }))
    })

    it('says the message was copied, and only when it was', async () => {
        const toast = vi.spyOn(toaster, 'create')
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'shared', messageCopied: true })
        renderGeneratePdfDialog(vi.fn())
        const user = userEvent.setup()

        await generatePdfAndOpenPreview(user)
        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'success', description: 'Mensagem copiada. Cole na conversa se ela não aparecer.' }),
            ),
        )
    })

    it('leaves the hint out when the copy failed', async () => {
        const toast = vi.spyOn(toaster, 'create')
        renderGeneratePdfDialog(vi.fn())
        const user = userEvent.setup()

        await user.click(await generatePdfAndOpenPreview(user))

        await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' })))
        expect(downloadPdfWithMessageMock).toHaveBeenCalledWith(expect.objectContaining({ filename: 'test.pdf', shareText: 'Test text' }))
        expect(toast.mock.calls.at(-1)![0]).not.toHaveProperty('description')
    })

    it('keeps the form and the preview when the share sheet is cancelled', async () => {
        const onPdfDelivered = vi.fn()
        const toast = vi.spyOn(toaster, 'create')
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'cancelled', messageCopied: true })
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        await generatePdfAndOpenPreview(user)
        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(shareOrDownloadPdfMock).toHaveBeenCalledTimes(1))
        // O botão de compartilhar sai do estado de carregamento quando o handler termina.
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())
        expect(onPdfDelivered).not.toHaveBeenCalled()
        expect(toast).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Baixar' })).toBeInTheDocument()
    })

    it('does not call onPdfDelivered when download throws', async () => {
        const onPdfDelivered = vi.fn()
        downloadPdfWithMessageMock.mockRejectedValue(new Error('boom'))
        renderGeneratePdfDialog(onPdfDelivered)
        const user = userEvent.setup()

        const downloadButton = await generatePdfAndOpenPreview(user)
        await user.click(downloadButton)

        await waitFor(() => expect(screen.getByText('Não foi possível gerar o PDF')).toBeInTheDocument())
        expect(onPdfDelivered).not.toHaveBeenCalled()
    })
})

// O gatilho só aparece quando há resultado, então não há atalho para este diálogo
// sem um cálculo real.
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
    await user.click(await screen.findByRole('option', { name: 'A lanço' }))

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
        const buttons = screen.getAllByRole('button', { name: 'Gerar PDF' })
        expect(buttons).toHaveLength(1)
        return buttons[0]
    })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog')
    return { user, dialog }
}

describe('GeneratePdfDialog client memory', () => {
    it('remembers a typed client when the report is generated, before it is delivered', async () => {
        const user = userEvent.setup()
        renderForBrand('pdf-brand-remember')

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await typeClientName(user, within(dialog).getByLabelText('Nome do cliente'), 'João Silva')
        await user.type(within(dialog).getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))

        await screen.findByRole('button', { name: 'Baixar' })
        await waitFor(async () => {
            expect(await listClients('pdf-brand-remember')).toMatchObject([{ clientName: 'João Silva', farmName: 'Boa Vista' }])
        })
    })

    it('remembers nothing when the client name is blank', async () => {
        const user = userEvent.setup()
        renderForBrand('pdf-brand-blank')

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await user.type(within(dialog).getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))

        await screen.findByRole('button', { name: 'Baixar' })
        expect(await listClients('pdf-brand-blank')).toEqual([])
    })

    it('tells the seller the names are recorded with the delivery', async () => {
        const user = userEvent.setup()
        renderGeneratePdfDialog(vi.fn())

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')

        expect(within(dialog).getByText(/ficam registrados no Sator junto com o envio/)).toBeInTheDocument()
    })
})

describe('GeneratePdfDialog reshare from the history', () => {
    // Entrada salva: o padrão existe só como nome, então isFormValid nunca a aprovaria.
    const storedForm = (): FormState => ({ ...nonBrsFormState(), cultivarStandard: 'stored-standard', customPMS: null })
    const storedStandards = (): StandardWithPms[] => [{ id: 'stored-standard', name: 'Podium', pms: {} }]

    function renderReshare(onDone: () => void, onPdfDelivered = vi.fn()) {
        return render(
            <AuthContext.Provider
                value={{
                    brand: { ...brand(), id: 'pdf-brand-reshare' },
                    partner: null,
                    isAuthenticated: true,
                    isLoading: false,
                    setBrand: () => {},
                    handleLogout: () => {},
                }}
            >
                <LanguageProvider>
                    <GeneratePdfDialog
                        spvResult={spvResult()}
                        spvFormState={storedForm()}
                        standards={storedStandards()}
                        spvAreaResult={{ areaHa: 10, totalSeeds: 150, totalInvestment: 3750 }}
                        onPdfDelivered={onPdfDelivered}
                        reshare={{ clientData: { clientName: 'João Silva', farmName: 'Boa Vista' }, onDone }}
                    />
                </LanguageProvider>
            </AuthContext.Provider>,
        )
    }

    it('builds from the stored result, form, names and area without asking, and opens the preview', async () => {
        renderReshare(vi.fn())

        expect(await screen.findByRole('button', { name: 'Baixar' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Gerar PDF' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Gerar relatório' })).not.toBeInTheDocument()
        expect(buildPdfDocumentMock).toHaveBeenCalledOnce()
        const args = buildPdfDocumentMock.mock.calls[0]
        expect(args[0]).toEqual(spvResult())
        expect(args[1]).toEqual(storedForm())
        expect(args[2]).toEqual({ clientName: 'João Silva', farmName: 'Boa Vista' })
        expect(args[6]).toEqual(storedStandards())
        expect(args[7]).toEqual({ areaHa: 10, totalSeeds: 150, totalInvestment: 3750 })
        expect(args[9]).toBe('mobile')
    })

    // O snackbar fica sobre a barra superior da prévia e o botão de compartilhar.
    it('takes down the "Preparando o PDF" snackbar once the preview is up', async () => {
        const create = vi.spyOn(toaster, 'create')
        const dismiss = vi.spyOn(toaster, 'dismiss')
        showSnackbar('Preparando o PDF')
        const preparing = create.mock.results.at(-1)!.value
        renderReshare(vi.fn())

        await screen.findByRole('button', { name: 'Baixar' })

        await waitFor(() => expect(dismiss).toHaveBeenCalledWith(preparing))
    })

    it('adds no client suggestion and reports no delivery, but tells its owner when the share is done', async () => {
        const onDone = vi.fn()
        const onPdfDelivered = vi.fn()
        const user = userEvent.setup()
        renderReshare(onDone, onPdfDelivered)

        await user.click(await screen.findByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        expect(downloadPdfWithMessageMock).toHaveBeenCalledOnce()
        expect(onPdfDelivered).not.toHaveBeenCalled()
        expect(await listClients('pdf-brand-reshare')).toEqual([])
    })

    it('tells its owner when the preview is cancelled', async () => {
        const onDone = vi.fn()
        const user = userEvent.setup()
        renderReshare(onDone)

        await screen.findByRole('button', { name: 'Baixar' })
        await user.click(screen.getByRole('button', { name: 'Fechar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    })

    it('shows the usual error and tells its owner when the build throws', async () => {
        const onDone = vi.fn()
        const toast = vi.spyOn(toaster, 'create')
        buildPdfDocumentMock.mockRejectedValueOnce(new Error('boom'))
        renderReshare(onDone)

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Não foi possível gerar o PDF', type: 'error' }))
    })
})

describe('GeneratePdfDialog negotiation record', () => {
    const NEG_BRAND = 'pdf-brand-negotiation'

    function renderForNegotiation(reshare?: { clientData: { clientName: string; farmName: string }; onDone: () => void }) {
        return render(
            <AuthContext.Provider
                value={{
                    brand: { ...brand(), id: NEG_BRAND },
                    partner: null,
                    isAuthenticated: true,
                    isLoading: false,
                    setBrand: () => {},
                    handleLogout: () => {},
                }}
            >
                <LanguageProvider>
                    <GeneratePdfDialog
                        spvResult={spvResult()}
                        spvFormState={nonBrsFormState()}
                        spvAreaResult={{ areaHa: 10, totalSeeds: 150, totalInvestment: 3750 }}
                        standards={[]}
                        reshare={reshare}
                    />
                </LanguageProvider>
            </AuthContext.Provider>,
        )
    }

    beforeEach(async () => {
        for (const item of await getQueuedNegotiations()) await removeQueuedNegotiation(item.id)
    })

    async function openPreviewWithClient(user: ReturnType<typeof userEvent.setup>) {
        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await typeClientName(user, within(dialog).getByLabelText('Nome do cliente'), 'João Silva')
        await user.type(within(dialog).getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))
        await screen.findByRole('button', { name: 'Baixar' })
    }

    it('records one downloaded negotiation with the client, the form, the result and the area', async () => {
        const user = userEvent.setup()
        renderForNegotiation()
        await openPreviewWithClient(user)

        await user.click(screen.getByRole('button', { name: 'Baixar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        const [queued] = await getQueuedNegotiations()
        expect(queued.sessionBrandId).toBe(NEG_BRAND)
        expect(queued.payload).toMatchObject({
            kind: 'calculation',
            delivery: 'downloaded',
            currency: 'BRL',
            client_name: 'João Silva',
            farm_name: 'Boa Vista',
        })
        expect(queued.payload.items).toHaveLength(1)
        expect(queued.payload.items[0]).toMatchObject({
            position: 0,
            cultivar_name: 'Any Cultivar',
            standard_ref: 'other',
            area_ha: 10,
            volume_kg: 150,
            value: 3750,
            calculation: { form: nonBrsFormState(), result: spvResult() },
        })
    })

    it('records one shared negotiation when the share sheet completes', async () => {
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'shared', messageCopied: false })
        const user = userEvent.setup()
        renderForNegotiation()
        await openPreviewWithClient(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload.delivery).toBe('shared')
    })

    // Sem compartilhamento de arquivo, o botão Compartilhar salva o arquivo; isso é um download.
    it('records a downloaded negotiation when the Share button fell back to a download', async () => {
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'downloaded', messageCopied: false })
        const user = userEvent.setup()
        renderForNegotiation()
        await openPreviewWithClient(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload.delivery).toBe('downloaded')
    })

    it('records nothing when the share sheet is cancelled or the download throws', async () => {
        shareOrDownloadPdfMock.mockResolvedValue({ outcome: 'cancelled', messageCopied: false })
        downloadPdfWithMessageMock.mockRejectedValue(new Error('boom'))
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const user = userEvent.setup()
        renderForNegotiation()
        await openPreviewWithClient(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))
        await waitFor(() => expect(shareOrDownloadPdfMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())
        await user.click(screen.getByRole('button', { name: 'Baixar' }))
        await waitFor(() => expect(downloadPdfWithMessageMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Baixar' })).not.toBeDisabled())

        expect(await getQueuedNegotiations()).toEqual([])
    })

    // Um recompartilhamento nunca preenche o formulário; os nomes salvos vêm da entrada.
    it('records a history reshare with the stored client and farm', async () => {
        const onDone = vi.fn()
        const user = userEvent.setup()
        renderForNegotiation({ clientData: { clientName: 'Maria Souza', farmName: 'Santa Rita' }, onDone })

        await user.click(await screen.findByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload).toMatchObject({
            delivery: 'downloaded',
            client_name: 'Maria Souza',
            farm_name: 'Santa Rita',
        })
    })

    it('records nothing when there is no signed-in brand', async () => {
        const user = userEvent.setup()
        renderGeneratePdfDialog(vi.fn())
        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))

        await user.click(await screen.findByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(downloadPdfWithMessageMock).toHaveBeenCalledOnce())
        expect(await getQueuedNegotiations()).toEqual([])
    })
})

describe('GeneratePdfDialog BRS pre-flight resolution', () => {
    const realFetch = globalThis.fetch

    // Os bytes do logo vêm da URL pré-assinada, e um logo em cache de um teste anterior
    // esconderia a falha que os casos de regressão abaixo encenam.
    beforeEach(async () => {
        await deleteAllLogos()
        // Não é um Response real: o do Node 22 rejeita corpo Blob do jsdom ("object.stream is
        // not a function"), o que só o Node do CI mostrou.
        globalThis.fetch = vi.fn(async () => ({
            ok: true, status: 200, blob: async () => new Blob(['png'], { type: 'image/png' }),
        })) as unknown as typeof fetch
    })

    afterEach(() => {
        globalThis.fetch = realFetch
    })

    // Interação mais pesada da suíte; 5000ms é pouco num runner lento.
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

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar relatório' })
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

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar relatório' })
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

        const generateButton = within(dialog).getByRole('button', { name: 'Gerar relatório' })
        expect(generateButton).toBeDisabled()
    }, 15000)

    // O logo do parceiro da marca licenciada nunca é buscado: o relatório BRS leva a marca do
    // usuário, então o logo quebrado de outra marca não pode bloquear a geração.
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
        expect(within(dialog).getByRole('button', { name: 'Gerar relatório' })).not.toBeDisabled()
    }, 15000)
})

describe('GeneratePdfDialog layout', () => {
    it('builds the phone page by default', async () => {
        renderGeneratePdfDialog(vi.fn())
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByRole('radio', { name: 'Celular' })).toBeChecked()
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))

        await waitFor(() => expect(buildPdfDocumentMock).toHaveBeenCalledOnce())
        expect(buildPdfDocumentMock.mock.calls[0][9]).toBe('mobile')
    })

    it('remembers the A4 choice at once and builds with it', async () => {
        renderGeneratePdfDialog(vi.fn())
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByText('A4 (impressão)'))
        expect(localStorage.getItem('sator-pdf-layout')).toBe('a4')

        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))
        await waitFor(() => expect(buildPdfDocumentMock).toHaveBeenCalledOnce())
        expect(buildPdfDocumentMock.mock.calls[0][9]).toBe('a4')
    })
})
