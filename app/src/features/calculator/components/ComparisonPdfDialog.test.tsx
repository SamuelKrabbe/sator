import { describe, it, expect, vi, beforeEach } from 'vitest'
import { toaster } from '@/components/ui'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import type { ComparisonEntry } from '../types'

const { buildComparisonPdf, shareOrDownloadPdf, resolveForGeneration, usePdfWatermarkMock } = vi.hoisted(() => ({
    buildComparisonPdf: vi.fn(),
    shareOrDownloadPdf: vi.fn(async () => 'shared'),
    resolveForGeneration: vi.fn(async () => ({
        watermarkData: { partnerLogoUrl: '', partnerBrandLogoUrl: '' },
        watermarkFallbacks: { partnerLogo: null, partnerBrandLogo: null },
        footerItems: [{ id: 'c1', name: 'Acme', logo: 'data:acme', plate: 'light' }],
    })),
    usePdfWatermarkMock: vi.fn(),
}))

vi.mock('@/lib/pdf', () => ({ buildComparisonPdf, shareOrDownloadPdf }))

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

describe('ComparisonPdfDialog', () => {
    it('cannot export until two calculations are held', () => {
        render(<ComparisonPdfDialog entries={[entry('Marandu')]} />)
        expect(screen.getByRole('button', { name: /Exportar PDF/i })).toBeDisabled()
    })

    it('builds the document from both entries and opens the preview', async () => {
        const user = userEvent.setup()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))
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

        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))
        expect(screen.getByRole('radio', { name: 'Celular' })).toBeChecked()
        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))

        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        expect(buildComparisonPdf.mock.calls[0][7]).toBe('mobile')
    })

    it('remembers the A4 choice at once, builds with it, and offers it again next time', async () => {
        const user = userEvent.setup()
        const { unmount } = render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)

        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))
        await user.click(screen.getByText('A4 (impressão)'))
        expect(localStorage.getItem('sator-pdf-layout')).toBe('a4')

        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))
        await waitFor(() => expect(buildComparisonPdf).toHaveBeenCalledOnce())
        expect(buildComparisonPdf.mock.calls[0][7]).toBe('a4')

        unmount()
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)
        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))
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

        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))

        expect(screen.getByRole('button', { name: /Gerar Relatório/i })).toBeDisabled()
        expect(buildComparisonPdf).not.toHaveBeenCalled()
    })

    async function openPreview(user: ReturnType<typeof userEvent.setup>) {
        render(<ComparisonPdfDialog entries={[entry('Marandu'), entry('Mombaça')]} />)
        await user.click(screen.getByRole('button', { name: /Exportar PDF/i }))
        await user.click(screen.getByRole('button', { name: /Gerar Relatório/i }))
        await screen.findByText('Pré-visualizar PDF')
    }

    it('confirms delivery once the share sheet completes', async () => {
        const toast = vi.spyOn(toaster, 'create')
        const user = userEvent.setup()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' })))
    })

    it('shows no success and keeps the preview when the share sheet is cancelled', async () => {
        shareOrDownloadPdf.mockResolvedValueOnce('cancelled')
        const toast = vi.spyOn(toaster, 'create')
        const user = userEvent.setup()
        await openPreview(user)

        await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

        await waitFor(() => expect(shareOrDownloadPdf).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar' })).not.toBeDisabled())
        expect(toast).not.toHaveBeenCalled()
        expect(screen.getByText('Pré-visualizar PDF')).toBeInTheDocument()
    })
})
