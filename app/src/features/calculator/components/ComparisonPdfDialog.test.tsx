import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import type { ComparisonEntry } from '../types'

const { buildComparisonPdf, shareOrDownloadPdf, resolveForGeneration, usePdfWatermarkMock } = vi.hoisted(() => ({
    buildComparisonPdf: vi.fn(),
    shareOrDownloadPdf: vi.fn(async () => {}),
    resolveForGeneration: vi.fn(async () => ({
        watermarkData: { partnerLogoUrl: '', partnerBrandLogoUrl: '', partnerLogoPlate: 'light', partnerBrandLogoPlate: 'light' },
        watermarkFallbacks: { partnerLogo: null, partnerBrandLogo: null },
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
        const [a, b] = buildComparisonPdf.mock.calls[0]
        expect([a.cultivarName, b.cultivarName]).toEqual(['Marandu', 'Mombaça'])

        expect(await screen.findByText('Pré-visualizar PDF')).toBeInTheDocument()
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
})
