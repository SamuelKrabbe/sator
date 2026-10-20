import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarResponse } from '@/features/cultivars'
import type { FormState, Result } from '@/features/calculator'
import { LanguageProvider } from '@/i18n'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { GeneratePdfDialog } from './GeneratePDFDialog'

// Mirrors the shims in GeneratePDFDialog.test.tsx; zag's dialog touches DOM APIs
// jsdom does not ship.
if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = vi.fn()
}
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

const { cultivarsState, getBrsBrandMock, buildPdfDocumentMock, getCachedDetailsMock } = vi.hoisted(() => ({
    cultivarsState: { cultivars: [] as CultivarResponse[] },
    getBrsBrandMock: vi.fn(),
    buildPdfDocumentMock: vi.fn(),
    getCachedDetailsMock: vi.fn(),
}))

// The barrel, not the api module: this file is about what the component reads from
// the live list, so the provider is out of the picture.
vi.mock('@/features/cultivars', () => ({
    useCultivars: () => ({ cultivars: cultivarsState.cultivars }),
}))

vi.mock('@/features/cultivars/storage', () => ({ getCachedDetailsByCultivarID: getCachedDetailsMock }))

vi.mock('@/features/brs/api', () => ({ getBrsBrand: getBrsBrandMock }))

vi.mock('@/lib/pdf', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/pdf')>()),
    buildPdfDocument: buildPdfDocumentMock,
}))

vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn().mockResolvedValue({ url: 'https://example.com/logo.png', expires_at: '' }),
    getImageURLs: vi.fn(),
}))

function cultivarNamed(name: string, isBrs: boolean): CultivarResponse {
    return {
        id: 'cultivar-1',
        name,
        created_by: '',
        updated_by: '',
        created_at: '',
        updated_at: '',
        is_brs: isBrs,
        species: null,
        species_genus: null,
        species_label: null,
    }
}

function formState(): FormState {
    return {
        cultivarName: 'BRS Piatã',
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

function renderDialog() {
    return render(
        <LanguageProvider>
            <GeneratePdfDialog spvResult={spvResult()} spvFormState={formState()} standards={[]} />
        </LanguageProvider>,
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    cultivarsState.cultivars = [cultivarNamed('BRS Piatã', true)]
    // Never resolves, so the BRS box stays in its loading state for the whole test
    // and its presence alone tells us which branch the component is on.
    getBrsBrandMock.mockReturnValue(new Promise(() => {}))
    getCachedDetailsMock.mockResolvedValue(null)
    // Null is the builder's own "could not build"; the dialog stops there, which is all this file needs.
    buildPdfDocumentMock.mockResolvedValue(null)
})

describe('GeneratePdfDialog live-data snapshot', () => {
    // An SSE sync landing while the user fills in the client fields used to flip
    // is_brs under an open dialog, which changes the watermark the report carries.
    it('keeps the BRS branch it opened with when the cultivar list changes underneath', async () => {
        const { rerender } = renderDialog()
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        await waitFor(() => expect(screen.getByText('Cultivar restrita')).toBeInTheDocument())

        cultivarsState.cultivars = [cultivarNamed('BRS Piatã', false)]
        rerender(
            <LanguageProvider>
                <GeneratePdfDialog spvResult={spvResult()} spvFormState={formState()} standards={[]} />
            </LanguageProvider>,
        )

        expect(screen.getByText('Cultivar restrita')).toBeInTheDocument()
    })

    // The freeze must not outlive the dialog, or the pre-flight resolution that the
    // warning and the disabled Generate button depend on would go stale.
    it('follows the live list again once the dialog is closed', async () => {
        const { rerender } = renderDialog()
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        await waitFor(() => expect(screen.getByText('Cultivar restrita')).toBeInTheDocument())
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByText('Cultivar restrita')).not.toBeInTheDocument())

        // The rerender is what the real context change would cause; a bare mutation
        // is invisible to React, so the reopen would still read the old list.
        cultivarsState.cultivars = [cultivarNamed('BRS Piatã', false)]
        rerender(
            <LanguageProvider>
                <GeneratePdfDialog spvResult={spvResult()} spvFormState={formState()} standards={[]} />
            </LanguageProvider>,
        )
        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))

        await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
        expect(screen.queryByText('Cultivar restrita')).not.toBeInTheDocument()
    })
})

describe('GeneratePdfDialog cultivar profile', () => {
    const profile = { id: 'details-1', cultivar_id: 'cultivar-1', uses: ['pastejo'] }

    it('reads the profile cached for the cultivar when it builds, and hands it to the report', async () => {
        cultivarsState.cultivars = [cultivarNamed('BRS Piatã', false)]
        getCachedDetailsMock.mockResolvedValue(profile)
        renderDialog()
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        await user.click(await screen.findByRole('button', { name: 'Gerar relatório' }))

        await waitFor(() => expect(buildPdfDocumentMock).toHaveBeenCalledOnce())
        expect(getCachedDetailsMock).toHaveBeenCalledWith('cultivar-1')
        expect(buildPdfDocumentMock.mock.calls[0][10]).toEqual(profile)
    })

    it('still builds the report when the cache cannot be read', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        cultivarsState.cultivars = [cultivarNamed('BRS Piatã', false)]
        getCachedDetailsMock.mockRejectedValue(new Error('IndexedDB closed'))
        renderDialog()
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        await user.click(await screen.findByRole('button', { name: 'Gerar relatório' }))

        await waitFor(() => expect(buildPdfDocumentMock).toHaveBeenCalledOnce())
        expect(buildPdfDocumentMock.mock.calls[0][10]).toBeNull()
    })
})
