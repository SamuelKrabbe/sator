import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toaster } from '@/components/ui'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { AuthBrandResponse } from '@/features/partners'
import { listClients } from '@/features/history/storage/clientStorage'
import { getQueuedNegotiations, removeQueuedNegotiation } from '@/features/negotiations'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { showSnackbar } from '@/components/ui'
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import { emptyForm } from '../utils/formState'
import type { ComparisonEntry } from '../types'

const { buildComparisonPdf, shareOrDownloadPdf, downloadPdfWithMessage, resolveForGeneration, usePdfWatermarkMock } = vi.hoisted(() => ({
    buildComparisonPdf: vi.fn(),
    shareOrDownloadPdf: vi.fn(async () => ({ outcome: 'shared', messageCopied: true })),
    downloadPdfWithMessage: vi.fn(async () => ({ messageCopied: true })),
    resolveForGeneration: vi.fn(async () => ({
        watermarkData: { partnerLogoUrl: '', partnerBrandLogoUrl: '' },
        watermarkFallbacks: { partnerLogo: null, partnerBrandLogo: null },
        footerItems: [{ id: 'c1', name: 'Acme', logo: 'data:acme', plate: 'light' }],
    })),
    usePdfWatermarkMock: vi.fn(),
}))

vi.mock('@/lib/pdf', () => ({ buildComparisonPdf, shareOrDownloadPdf, downloadPdfWithMessage }))

vi.mock('../hooks/usePdfWatermark', () => ({
    usePdfWatermark: usePdfWatermarkMock,
    brsErrorMessageKey: () => 'calculator.brsUnavailable',
}))

vi.mock('@/features/cultivars', () => ({ useCultivars: () => ({ cultivars: [] }) }))

// O jsdom não tem a infraestrutura de object URL, e o diálogo de prévia só precisa
// da string de volta.
URL.createObjectURL = vi.fn(() => 'blob:comparison')
URL.revokeObjectURL = vi.fn()

function entry(cultivarName: string): ComparisonEntry {
    return {
        id: cultivarName,
        addedAt: 1,
        cultivarName,
        standardName: 'Revestida',
        form: {},
        result: {},
    } as unknown as ComparisonEntry
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    usePdfWatermarkMock.mockReturnValue({
        brsBrand: null,
        brsWatermarkData: null,
        brsError: null,
        isBrsLoading: false,
        brsUnavailable: false,
        resolveForGeneration,
    })
    buildComparisonPdf.mockResolvedValue({
        doc: { output: () => new Blob(['pdf']) },
        filename: 'comparacao.pdf',
        shareTitle: 'title',
        shareText: 'text',
    })
})

// Um só evento de input, não uma tecla por vez: no jsdom o efeito do zag reescreve o combobox
// entre teclas e um runner lento perdia letras. O Chromium guarda todas, mesmo 20x mais lento.
async function typeClientName(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, name: string) {
    await user.click(field)
    await user.paste(name)
}

describe('ComparisonPdfDialog', () => {
    it('cannot export until two calculations are held', () => {
        render(<ComparisonPdfDialog entries={[entry('Marandu')]} />)
        expect(screen.getByRole('button', { name: /Gerar PDF/i })).toBeDisabled()
    })

    it('builds the document from both entries and opens the preview', async () => {
        const user = userEvent.setup()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))

        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        const [a, b, , , , , footerItems] = buildComparisonPdf.mock.calls[0]
        expect([a.cultivarName, b.cultivarName]).toEqual(['Marandu', 'Mombaça'])
        expect(footerItems.map((c: { name: string }) => c.name)).toEqual(['Acme'])

        expect(await screen.findByText('Pré-visualizar PDF')).toBeInTheDocument()
    })

    it('builds the phone page by default', async () => {
        const user = userEvent.setup()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        expect(screen.getByRole('radio', { name: 'Celular' })).toBeChecked()
        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))

        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        expect(buildComparisonPdf.mock.calls[0][7]).toBe('mobile')
    })

    it('remembers the A4 choice at once, builds with it, and offers it again next time', async () => {
        const user = userEvent.setup()
        const { unmount } = render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await user.click(screen.getByText('A4 (impressão)'))
        expect(localStorage.getItem('sator-pdf-layout')).toBe('a4')

        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))
        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        expect(buildComparisonPdf.mock.calls[0][7]).toBe('a4')

        unmount()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)
        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        expect(screen.getByRole('radio', { name: 'A4 (impressão)' })).toBeChecked()
    })

    it('refuses to generate while the licensed brand is unresolved', async () => {
        usePdfWatermarkMock.mockReturnValue({
            brsBrand: null,
            brsWatermarkData: null,
            brsError: 'unconfigured',
            isBrsLoading: false,
            brsUnavailable: true,
            resolveForGeneration,
        })
        const user = userEvent.setup()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))

        expect(screen.getByRole('button', { name: /Gerar relatório/i })).toBeDisabled()
        expect(buildComparisonPdf).not.toHaveBeenCalled()
    })

    async function openPreview(user: ReturnType<typeof userEvent.setup>) {
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)
        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))
        await screen.findByText('Pré-visualizar PDF')
    }

    it('confirms delivery once the share sheet completes', async () => {
        const toast = vi.spyOn(toaster, 'create')
        const user = userEvent.setup()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'success', description: 'Mensagem copiada. Cole na conversa se ela não aparecer.' }),
            ),
        )
    })

    it('copies the message on a download too', async () => {
        const toast = vi.spyOn(toaster, 'create')
        const user = userEvent.setup()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(downloadPdfWithMessage).toHaveBeenCalledTimes(1))
        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'success', description: 'Mensagem copiada. Cole na conversa se ela não aparecer.' }),
            ),
        )
    })

    it('shows no success and keeps the preview when the share sheet is cancelled', async () => {
        shareOrDownloadPdf.mockResolvedValueOnce({ outcome: 'cancelled', messageCopied: true })
        const toast = vi.spyOn(toaster, 'create')
        const user = userEvent.setup()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(shareOrDownloadPdf).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())
        expect(toast).not.toHaveBeenCalled()
        expect(screen.getByText('Pré-visualizar PDF')).toBeInTheDocument()
    })

    describe('client memory', () => {
        let brandCounter = 0
        const renderForBrand = (brandId: string) =>
            render(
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
                    <ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />
                </AuthContext.Provider>,
            )

        it('remembers a typed client when the document is generated', async () => {
            brandCounter += 1
            const brandId = `comparison-brand-${brandCounter}`
            const user = userEvent.setup()
            renderForBrand(brandId)

            await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
            await typeClientName(user, screen.getByLabelText('Nome do cliente'), 'João Silva')
            await user.type(screen.getByLabelText('Nome da fazenda'), 'Boa Vista')
            await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))

            await screen.findByText('Pré-visualizar PDF')
            await waitFor(async () => {
                expect(await listClients(brandId)).toMatchObject([{ clientName: 'João Silva', farmName: 'Boa Vista' }])
            })
        })

        it('remembers nothing when the client name is blank', async () => {
            brandCounter += 1
            const brandId = `comparison-brand-${brandCounter}`
            const user = userEvent.setup()
            renderForBrand(brandId)

            await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
            await user.type(screen.getByLabelText('Nome da fazenda'), 'Boa Vista')
            await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))

            await screen.findByText('Pré-visualizar PDF')
            expect(await listClients(brandId)).toEqual([])
        })

        it('tells the seller where the names are kept', async () => {
            const user = userEvent.setup()
            render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

            await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))

            expect(screen.getByText(/ficam registrados no Sator junto com o envio/)).toBeInTheDocument()
        })
    })
})

describe('ComparisonPdfDialog delivery', () => {
    const pair = () => [entry('Marandu'), entry('Mombaça')]

    async function generateFor(user: ReturnType<typeof userEvent.setup>, onPdfDelivered: () => void) {
        render(<ComparisonPdfDialog entries={pair()} onPdfDelivered={onPdfDelivered} />)
        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await typeClientName(user, screen.getByLabelText('Nome do cliente'), 'João Silva')
        await user.type(screen.getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))
        await screen.findByText('Pré-visualizar PDF')
    }

    it('reports a shared PDF once, with the names the report carried', async () => {
        const onPdfDelivered = vi.fn()
        const user = userEvent.setup()
        await generateFor(user, onPdfDelivered)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(onPdfDelivered).toHaveBeenCalledOnce())
        expect(onPdfDelivered).toHaveBeenCalledWith({ clientName: 'João Silva', farmName: 'Boa Vista' })
    })

    it('reports a downloaded PDF too', async () => {
        const onPdfDelivered = vi.fn()
        const user = userEvent.setup()
        await generateFor(user, onPdfDelivered)

        await user.click(screen.getByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(onPdfDelivered).toHaveBeenCalledOnce())
        expect(onPdfDelivered).toHaveBeenCalledWith({ clientName: 'João Silva', farmName: 'Boa Vista' })
    })

    it('reports nothing when the share sheet is cancelled or the share fails', async () => {
        const onPdfDelivered = vi.fn()
        shareOrDownloadPdf.mockResolvedValueOnce({ outcome: 'cancelled', messageCopied: false })
        const user = userEvent.setup()
        await generateFor(user, onPdfDelivered)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))
        await waitFor(() => expect(shareOrDownloadPdf).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())

        vi.spyOn(console, 'error').mockImplementationOnce(() => {})
        shareOrDownloadPdf.mockRejectedValueOnce(new Error('boom'))
        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))
        await waitFor(() => expect(shareOrDownloadPdf).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())

        expect(onPdfDelivered).not.toHaveBeenCalled()
    })
})

describe('ComparisonPdfDialog negotiation record', () => {
    const NEG_BRAND = 'comparison-brand-negotiation'
    const stored = { clientName: 'Maria Souza', farmName: 'Santa Rita' }

    // Formulários e resultados reais, ao contrário das entradas abreviadas acima, para o registro ter números.
    function fullEntry(cultivarName: string, areaHa: string | undefined, weight: string, investment: string): ComparisonEntry {
        return {
            id: cultivarName,
            addedAt: 1,
            cultivarName,
            standardName: 'Revestida',
            form: { ...emptyForm, cultivarName, cultivarStandard: 'std', plantationMethod: 'throw', weightPerHectare: weight },
            result: {
                pureAndViableSeedsPerM2: '1',
                pureAndViableSeedsPerLinearM: '1',
                establishedPlantsPerM2: '1',
                establishedPlantsPerLinearM: '1',
                investmentPerHectare: investment,
                pms: '1',
            },
            ...(areaHa ? { areaHa } : {}),
        }
    }
    const pair = () => [fullEntry('Marandu', '10', '20', '300'), fullEntry('Mombaça', undefined, '15', '250')]

    function renderFor(reshare?: { clientData: typeof stored; onDone: () => void }) {
        return render(
            <AuthContext.Provider
                value={{
                    brand: { id: NEG_BRAND } as AuthBrandResponse,
                    partner: null,
                    isAuthenticated: true,
                    isLoading: false,
                    setBrand: () => {},
                    handleLogout: () => {},
                }}
            >
                <ComparisonPdfDialog entries={pair()} reshare={reshare} />
            </AuthContext.Provider>,
        )
    }

    beforeEach(async () => {
        for (const item of await getQueuedNegotiations()) await removeQueuedNegotiation(item.id)
    })

    async function openPreview(user: ReturnType<typeof userEvent.setup>) {
        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await typeClientName(user, screen.getByLabelText('Nome do cliente'), 'João Silva')
        await user.type(screen.getByLabelText('Nome da fazenda'), 'Boa Vista')
        await user.click(screen.getByRole('button', { name: /Gerar relatório/i }))
        await screen.findByText('Pré-visualizar PDF')
    }

    it('records one shared comparison with both entries in the PDF\'s own A, B order', async () => {
        const user = userEvent.setup()
        renderFor()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        const [queued] = await getQueuedNegotiations()
        const [a, b] = buildComparisonPdf.mock.calls[0]
        expect(queued.sessionBrandId).toBe(NEG_BRAND)
        expect(queued.payload).toMatchObject({ kind: 'comparison', delivery: 'shared', client_name: 'João Silva', farm_name: 'Boa Vista' })
        expect(queued.payload.items.map((item) => [item.position, item.cultivar_name])).toEqual([
            [0, a.cultivarName],
            [1, b.cultivarName],
        ])
        expect(queued.payload.items[0]).toMatchObject({ area_ha: 10, volume_kg: 200, value: 3000 })
        expect(queued.payload.items[1]).toMatchObject({ area_ha: null, volume_kg: 0, value: 0 })
    })

    it('records a downloaded comparison once', async () => {
        const user = userEvent.setup()
        renderFor()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Baixar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload.delivery).toBe('downloaded')
    })

    it('records a downloaded comparison when the Share button fell back to a download', async () => {
        shareOrDownloadPdf.mockResolvedValueOnce({ outcome: 'downloaded', messageCopied: false })
        const user = userEvent.setup()
        renderFor()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload.delivery).toBe('downloaded')
    })

    it('records nothing when the share sheet is cancelled', async () => {
        shareOrDownloadPdf.mockResolvedValueOnce({ outcome: 'cancelled', messageCopied: false })
        const user = userEvent.setup()
        renderFor()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))
        await waitFor(() => expect(shareOrDownloadPdf).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())

        expect(await getQueuedNegotiations()).toEqual([])
    })

    it('records a history reshare with the stored client and farm', async () => {
        const onDone = vi.fn()
        const user = userEvent.setup()
        renderFor({ clientData: stored, onDone })

        await user.click(await screen.findByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload).toMatchObject({
            kind: 'comparison',
            delivery: 'shared',
            client_name: 'Maria Souza',
            farm_name: 'Santa Rita',
        })
    })
})

describe('ComparisonPdfDialog reshare from the history', () => {
    const stored = { clientName: 'João Silva', farmName: 'Boa Vista' }

    function renderReshare(onDone: () => void, onPdfDelivered = vi.fn()) {
        return render(
            <ComparisonPdfDialog
                entries={[entry('Marandu'), entry('Mombaça')]}
                onPdfDelivered={onPdfDelivered}
                reshare={{ clientData: stored, onDone }}
            />,
        )
    }

    it('builds with the stored names without opening the form, then shows the preview', async () => {
        renderReshare(vi.fn())

        expect(await screen.findByText('Pré-visualizar PDF')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Gerar PDF/i })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Gerar relatório/i })).not.toBeInTheDocument()
        expect(buildComparisonPdf).toHaveBeenCalledOnce()
        const [a, b, client] = buildComparisonPdf.mock.calls[0]
        expect([a.cultivarName, b.cultivarName]).toEqual(['Marandu', 'Mombaça'])
        expect(client).toEqual(stored)
    })

    it('waits for the licensed-brand lookup before it builds', async () => {
        usePdfWatermarkMock.mockReturnValue({
            brsBrand: null,
            brsWatermarkData: null,
            brsError: null,
            isBrsLoading: true,
            brsUnavailable: false,
            resolveForGeneration,
        })
        renderReshare(vi.fn())

        await new Promise((resolve) => setTimeout(resolve, 20))

        expect(buildComparisonPdf).not.toHaveBeenCalled()
    })

    it('takes down the "Preparando o PDF" snackbar once the preview is up', async () => {
        const create = vi.spyOn(toaster, 'create')
        const dismiss = vi.spyOn(toaster, 'dismiss')
        showSnackbar('Preparando o PDF')
        const preparing = create.mock.results.at(-1)!.value
        renderReshare(vi.fn())

        await screen.findByText('Pré-visualizar PDF')

        await waitFor(() => expect(dismiss).toHaveBeenCalledWith(preparing))
    })

    it('tells its owner when the share is done and never reports a delivery', async () => {
        const onDone = vi.fn()
        const onPdfDelivered = vi.fn()
        const user = userEvent.setup()
        renderReshare(onDone, onPdfDelivered)

        await user.click(await screen.findByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        expect(onPdfDelivered).not.toHaveBeenCalled()
    })

    it('does the same after a download', async () => {
        const onDone = vi.fn()
        const onPdfDelivered = vi.fn()
        const user = userEvent.setup()
        renderReshare(onDone, onPdfDelivered)

        await user.click(await screen.findByRole('button', { name: 'Baixar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        expect(onPdfDelivered).not.toHaveBeenCalled()
    })

    it('tells its owner when the preview is cancelled', async () => {
        const onDone = vi.fn()
        const user = userEvent.setup()
        renderReshare(onDone)

        await screen.findByText('Pré-visualizar PDF')
        await user.click(screen.getByRole('button', { name: 'Fechar' }))

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    })

    it('shows the usual error and tells its owner when the build throws', async () => {
        const onDone = vi.fn()
        const toast = vi.spyOn(toaster, 'create')
        vi.spyOn(console, 'error').mockImplementationOnce(() => {})
        buildComparisonPdf.mockRejectedValueOnce(new Error('boom'))
        renderReshare(onDone)

        await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
        expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Não foi possível gerar o PDF', type: 'error' }))
    })
})
