import type { ContextType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarDetailsResponse, CultivarResponse, CultivarUse } from '@/features/cultivars'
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

// modern-screenshot precisa de um canvas real, que o jsdom não tem.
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
    // Os testes abaixo fixam o locale pelo LanguageProvider real (render() o envolve);
    // limpa para que asserções anteriores não vazem para as seguintes.
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
})

describe('CultivarDetails', () => {
    // O provider compartilha isLoading e error entre lista e detalhes, então isto garante
    // que uma falha ao buscar detalhes aparece em vez de parecer "sem detalhes".
    it('shows an ErrorState when the details fetch failed, not the raw error text', () => {
        renderDetailsWith({ details: null, isLoading: false, error: new Error('boom') })

        expect(screen.getByText('Verifique sua conexão e tente novamente.')).toBeInTheDocument()
        expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
        // Sem retry: o provider não tem refetch de uma cultivar só (refetch apenas
        // ressincroniza a lista).
        expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
    })

    it('shows the loading skeleton while the selected cultivar is fetching', () => {
        renderDetailsWith({ details: null, isLoading: true, error: null })

        expect(screen.getByRole('status', { name: 'Carregando…' })).toBeInTheDocument()
    })

    const full: CultivarDetailsResponse = {
        id: 'details-1',
        cultivar_id: 'cultivar-1',
        uses: ['pastejo', 'feno'],
        growth_cycle: 'perene',
        propagation: 'seed',
        fertility_requirement: 4,
        drought_tolerance: 3,
        spittlebug_resistance: null,
        ground_cover_speed: 5,
        dm_yield_t_ha_year: { lower: '10', upper: '15.5' },
        crude_protein_pct: { lower: null, upper: null },
        target_plants_m2: { lower: '30', upper: '50' },
        sowing_depth_cm: { lower: '1', upper: '2' },
        sources: [
            { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/12/piata', checked_on: '2026-10-01' },
        ],
    }

    it('lays the sheet out in the order a seller reads it', () => {
        renderDetailsWith({ details: full })

        const uses = screen.getByRole('list', { name: 'Usos' })
        expect(uses).toHaveTextContent('Pastejo')
        expect(uses).toHaveTextContent('Feno')
        expect(screen.getByText('Perene · Por sementes')).toBeInTheDocument()

        const fit = screen.getByRole('region', { name: 'Onde vai bem' })
        expect(fit).toHaveTextContent('Exigência em fertilidade')
        expect(fit).toHaveTextContent('Média/alta')
        expect(fit).toHaveTextContent('Tolerância à seca')
        // Uma linha sem valor fica de fora em vez de virar um traço.
        expect(fit).not.toHaveTextContent('Resistência às cigarrinhas')

        const cattle = screen.getByRole('region', { name: 'Gado' })
        expect(cattle).toHaveTextContent('10 a 15,5 t MS/ha/ano')
        expect(cattle).not.toHaveTextContent('Proteína bruta')

        const planting = screen.getByRole('region', { name: 'Plantio' })
        expect(planting).toHaveTextContent('30 a 50')
        expect(planting).not.toHaveTextContent('Taxa de semeadura')
        expect(planting).toHaveTextContent('1 a 2 cm')

        expect(screen.getByText('Fonte: Embrapa – Pasto Certo, consultado em 10/2026')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Ver ficha completa no Pasto Certo (Embrapa)' }))
            .toHaveAttribute('href', 'https://www.pastocerto.com/details/12/piata')
    })

    // Valores de um uso que a cultivar não tem ficam no registro, mas não contam a história dela.
    it('shows no block for a use that is not ticked', () => {
        renderDetailsWith({ details: full })

        expect(screen.queryByRole('region', { name: 'Cobertura de solo' })).not.toBeInTheDocument()
    })

    it('renders labels and numbers in the viewer language', async () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en' as Language)
        renderDetailsWith({ details: full })

        expect(await screen.findByText('Medium-high')).toBeInTheDocument()
        expect(screen.getByText('10 to 15.5 t DM/ha/yr')).toBeInTheDocument()
        expect(screen.getByText('Source: Embrapa – Pasto Certo, checked 10/2026')).toBeInTheDocument()
    })

    it('names another reference by its title and links it plainly', () => {
        renderDetailsWith({
            details: {
                ...full,
                sources: [{ type: 'other', title: 'Boletim Matsuda', url: 'https://example.com/mg4', checked_on: null }],
            },
        })

        expect(screen.getByText('Fonte: Boletim Matsuda')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Ver referência: Boletim Matsuda' })).toHaveAttribute('href', 'https://example.com/mg4')
    })

    it('cites every source and links each distinct address in order', () => {
        renderDetailsWith({
            details: {
                ...full,
                sources: [
                    { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/12/piata', checked_on: '2026-10-01' },
                    { type: 'other', title: 'Boletim Matsuda', url: 'https://example.com/mg4', checked_on: null },
                    { type: 'unipasto', title: null, url: 'https://example.com/mg4', checked_on: '2026-09-15' },
                    { type: 'other', title: 'Sem endereço', url: null, checked_on: null },
                    { type: 'other', title: 'Perigo', url: 'javascript:alert(1)', checked_on: null },
                    { type: 'unipasto', title: null, url: 'https://unipasto.example/a', checked_on: null },
                ],
            },
        })

        expect(screen.getByText(
            'Fontes: Embrapa – Pasto Certo (10/2026); Boletim Matsuda; Unipasto (09/2026); Sem endereço; Perigo; Unipasto',
        )).toBeInTheDocument()
        const links = screen.getAllByRole('link')
        expect(links.map((l) => l.textContent)).toEqual([
            'Ver ficha completa no Pasto Certo (Embrapa)',
            'Ver referência: Boletim Matsuda',
            'Ver referência: Unipasto',
        ])
        expect(links.map((l) => l.getAttribute('href'))).toEqual([
            'https://www.pastocerto.com/details/12/piata',
            'https://example.com/mg4',
            'https://unipasto.example/a',
        ])
    })

    it('links nothing that is not a web address', () => {
        renderDetailsWith({ details: { ...full, sources: [{ type: 'other', title: 'X', url: 'javascript:alert(1)', checked_on: null }] } })

        expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    // Um registro em cache no IndexedDB antes da remodelagem não tem nenhum dos campos novos.
    it('reads an old cached record as having no details', () => {
        renderDetailsWith({
            details: { id: 'details-1', cultivar_id: 'cultivar-1', growth_form: 'Cespitosa' } as CultivarDetailsResponse,
        })

        expect(screen.getByText('Nenhum detalhe encontrado.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Baixar especificações como imagem' })).toBeDisabled()
    })

    it('drops a use a newer API added rather than printing its key', () => {
        renderDetailsWith({ details: { ...full, uses: ['pastejo', 'adubacao_verde' as CultivarUse] } })

        expect(screen.queryByText('adubacao_verde')).not.toBeInTheDocument()
    })

    it('replaces the calculator with a note for a cultivar planted from seedlings', () => {
        renderDetailsWith({ details: { ...full, propagation: 'seedlings' } })

        expect(screen.queryByRole('button', { name: 'Calcular com esta cultivar' })).not.toBeInTheDocument()
        expect(screen.getByText('Implantada por mudas: a calculadora de sementes não se aplica.')).toBeInTheDocument()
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
        const loaded = { details: full, isLoading: false, error: null }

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
