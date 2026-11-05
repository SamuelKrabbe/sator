import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarResponse } from '@/features/cultivars'
import type { FormState, Result } from '@/features/calculator'
import { LanguageProvider } from '@/i18n'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { GeneratePdfDialog } from './GeneratePDFDialog'

// Espelha os shims de GeneratePDFDialog.test.tsx; o diálogo do zag usa APIs do DOM
// que o jsdom não traz.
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

// O barrel, não o módulo de api: este arquivo trata do que o componente lê da lista
// viva, então o provider fica fora.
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
    // Nunca resolve, então a caixa BRS fica carregando o teste inteiro e só a presença
    // dela já diz em que ramo o componente está.
    getBrsBrandMock.mockReturnValue(new Promise(() => {}))
    getCachedDetailsMock.mockResolvedValue(null)
    // null é o "não consegui montar" do próprio builder; o diálogo para aí, e é só disso que este arquivo precisa.
    buildPdfDocumentMock.mockResolvedValue(null)
})

describe('GeneratePdfDialog live-data snapshot', () => {
    // Um sync SSE chegando enquanto o usuário preenchia os dados do cliente virava
    // is_brs com o diálogo aberto, o que troca a marca d'água do relatório.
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

    // O congelamento não pode sobreviver ao diálogo, ou a resolução prévia de que dependem
    // o aviso e o botão Gerar desabilitado ficaria velha.
    it('follows the live list again once the dialog is closed', async () => {
        const { rerender } = renderDialog()
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Gerar PDF' }))
        await waitFor(() => expect(screen.getByText('Cultivar restrita')).toBeInTheDocument())
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByText('Cultivar restrita')).not.toBeInTheDocument())

        // O rerender é o que a mudança real de contexto causaria; uma mutação pura é
        // invisível ao React, e a reabertura ainda leria a lista antiga.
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
