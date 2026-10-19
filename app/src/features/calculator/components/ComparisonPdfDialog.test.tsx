import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toaster } from '@/components/ui'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { AuthBrandResponse } from '@/features/partners'
import { listClients } from '@/features/history/storage/clientStorage'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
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

// jsdom has no object-URL plumbing, and the preview dialog only needs the
// string back.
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

// One input event, not a keystroke each: under jsdom zag's effect rewrites the combobox
// between keys and a slow runner lost letters. Chromium keeps every key, even throttled 20x.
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
        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))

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
        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))

        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        expect(buildComparisonPdf.mock.calls[0][7]).toBe('mobile')
    })

    it('remembers the A4 choice at once, builds with it, and offers it again next time', async () => {
        const user = userEvent.setup()
        const { unmount } = render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await user.click(screen.getByText('A4 (impressão)'))
        expect(localStorage.getItem('sator-pdf-layout')).toBe('a4')

        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))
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

        expect(screen.getByRole('button', { name: /Gerar Relatório/i })).toBeDisabled()
        expect(buildComparisonPdf).not.toHaveBeenCalled()
    })

    async function openPreview(user: ReturnType<typeof userEvent.setup>) {
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)
        await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))
        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))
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
            await typeClientName(user, screen.getByLabelText('Nome do Cliente'), 'João Silva')
            await user.type(screen.getByLabelText('Nome da Fazenda'), 'Boa Vista')
            await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))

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
            await user.type(screen.getByLabelText('Nome da Fazenda'), 'Boa Vista')
            await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))

            await screen.findByText('Pré-visualizar PDF')
            expect(await listClients(brandId)).toEqual([])
        })

        it('tells the seller where the names are kept', async () => {
            const user = userEvent.setup()
            render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

            await user.click(screen.getByRole('button', { name: /Gerar PDF/i }))

            expect(screen.getByText(/Nomes ficam salvos só neste aparelho/)).toBeInTheDocument()
        })
    })
})
