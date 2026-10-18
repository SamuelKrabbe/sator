import type { ContextType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import { LANGUAGE_STORAGE_KEY, type Language } from '@/i18n'
import { toaster } from '@/components/ui'
import { MemoryRouter } from 'react-router-dom'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { CultivarDetails } from './CultivarDetails'

const { useCultivarsMock, shareOrDownloadFileMock } = vi.hoisted(() => ({
    useCultivarsMock: vi.fn(),
    shareOrDownloadFileMock: vi.fn(),
}))

vi.mock('@/lib/share', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    shareOrDownloadFile: shareOrDownloadFileMock,
}))

// modern-screenshot needs a real canvas, which jsdom lacks.
vi.mock('./exportCultivarSpecsImage', () => ({
    buildCultivarSpecsImageBlob: vi.fn(async () => new Blob(['png'])),
}))

vi.mock('@/features/cultivars', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/cultivars')>()
    return { ...actual, useCultivars: useCultivarsMock }
})

function cultivar(): CultivarResponse {
    return {
        id: 'cultivar-1',
        name: 'BRS Piatã',
        created_by: '',
        updated_by: '',
        created_at: '',
        updated_at: '',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
    }
}

function renderDetailsWith(overrides: Partial<ContextType<typeof CultivarsContext>>) {
    useCultivarsMock.mockReturnValue({
        cultivars: [cultivar()],
        cultivarOptions: [],
        cultivarGroups: [],
        cultivarsCount: 1,
        details: null,
        cultivarId: 'cultivar-1',
        setCultivarId: vi.fn(),
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        ...overrides,
    })
    return render(
        <MemoryRouter>
            <CultivarDetails selectedCultivarId="cultivar-1" isOpen={true} onOpenChange={vi.fn()} />
        </MemoryRouter>,
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    // Tests below pin the locale via the real LanguageProvider (render()
    // wraps in it); clear so earlier assertions don't leak into later ones.
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
})

describe('CultivarDetails', () => {
    // The provider shares isLoading and error between list and details, so this pins
    // that a failed details fetch surfaces instead of reading as "no details".
    it('shows an ErrorState when the details fetch failed, not the raw error text', () => {
        renderDetailsWith({ details: null, isLoading: false, error: new Error('boom') })

        expect(screen.getByText('Verifique sua conexão e tente novamente.')).toBeInTheDocument()
        expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
        // No retry: there is no working single-cultivar refetch in the
        // provider today (refetch only re-syncs the list) — see task report.
        expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
    })

    it('shows the loading skeleton while the selected cultivar is fetching', () => {
        renderDetailsWith({ details: null, isLoading: true, error: null })

        expect(screen.getByRole('status', { name: 'Carregando…' })).toBeInTheDocument()
    })

    // Smoke-checks the split: the specs view still renders with the canvas logic
    // imported rather than inline.
    it('renders the full specs view for a loaded cultivar', () => {
        renderDetailsWith({
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: 'Cespitosa',
                usage: 'Pastejo',
                growth_cycle: 'perene',
                rainfall_min_mm: 800,
                ind_soil_fertility: 15,
                ind_digestibility: 10,
                ind_palatability: 18,
                ind_drought_tolerance: 5,
                ind_cold_tolerance: 12,
                ind_spittlebug_tolerance: 8,
            },
            isLoading: false,
            error: null,
        })

        expect(screen.getByText('Cespitosa')).toBeInTheDocument()
        expect(screen.getByText('Pastejo')).toBeInTheDocument()
        expect(screen.getAllByText('BRS Piatã').length).toBeGreaterThan(0)
    })

    it.each([
        ['pt', 'Touceira'],
        ['en', 'Bunch grass'],
        ['es', 'Pasto en macolla'],
    ])('renders growth_form in the %s locale', async (language, expected) => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language as Language)

        renderDetailsWith({
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: { pt: 'Touceira', en: 'Bunch grass', es: 'Pasto en macolla', source_lang: 'pt' },
                usage: { pt: 'Pastejo', en: 'Grazing', es: 'Pastoreo', source_lang: 'pt' },
                growth_cycle: 'perene',
            },
            isLoading: false,
            error: null,
        })

        expect(await screen.findByText(expected)).toBeInTheDocument()
    })

    // A row mid-backfill can have its viewer-locale variant still empty;
    // showing the source-language text beats showing nothing.
    it("falls back to source_lang when the viewer's locale variant is empty", async () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')

        renderDetailsWith({
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: { pt: 'Touceira', en: '', es: 'Pasto en macolla', source_lang: 'pt' },
                usage: 'Pastejo',
                growth_cycle: 'perene',
            },
            isLoading: false,
            error: null,
        })

        expect(await screen.findByText('Touceira')).toBeInTheDocument()
    })

    // Records cached in IndexedDB before this feature shipped still have
    // growth_form/usage as bare strings, always Portuguese by convention.
    it('renders a legacy bare-string growth_form as-is', async () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')

        renderDetailsWith({
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: 'Cespitosa',
                usage: 'Pastejo',
                growth_cycle: 'perene',
            },
            isLoading: false,
            error: null,
        })

        expect(await screen.findByText('Cespitosa')).toBeInTheDocument()
    })

    it('offers the calculator button only once the cultivar has resolved', () => {
        renderDetailsWith({ cultivars: [], details: null })

        expect(screen.getByRole('button', { name: 'Calcular com esta cultivar' })).toBeDisabled()
    })

    it('enables the calculator button for a resolved cultivar', () => {
        renderDetailsWith({ details: null })

        expect(screen.getByRole('button', { name: 'Calcular com esta cultivar' })).toBeEnabled()
    })

    describe('image export', () => {
        const loaded = {
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: 'Cespitosa',
                usage: 'Pastejo',
                growth_cycle: 'perene',
            },
            isLoading: false,
            error: null,
        } as const

        it('confirms the export once the file is delivered', async () => {
            shareOrDownloadFileMock.mockResolvedValue('shared')
            const toast = vi.spyOn(toaster, 'create')
            renderDetailsWith({ ...loaded })

            await userEvent.setup().click(screen.getByRole('button', { name: 'Baixar especificações como imagem' }))

            await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' })))
        })

        it('shows no success toast when the share sheet is cancelled', async () => {
            shareOrDownloadFileMock.mockResolvedValue('cancelled')
            const toast = vi.spyOn(toaster, 'create')
            renderDetailsWith({ ...loaded })

            await userEvent.setup().click(screen.getByRole('button', { name: 'Baixar especificações como imagem' }))

            await waitFor(() => expect(shareOrDownloadFileMock).toHaveBeenCalledTimes(1))
            await waitFor(() =>
                expect(screen.getByRole('button', { name: 'Baixar especificações como imagem' })).not.toBeDisabled(),
            )
            expect(toast).not.toHaveBeenCalled()
        })
    })
})
