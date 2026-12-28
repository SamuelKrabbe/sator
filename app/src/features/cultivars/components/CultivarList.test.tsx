import type { ContextType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import type { StandardWithPms } from '@/features/standards'
import { MemoryRouter } from 'react-router-dom'
import { act, render, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'
import { stubWideWindow } from '@/test/wideWindow'
import { CultivarList } from './CultivarList'

const {
    loginMock,
    getPartnerByIDMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    toDisplayFormatSpy,
    useCultivarsMock,
    useStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    toDisplayFormatSpy: vi.fn(),
    useCultivarsMock: vi.fn(),
    useStandardsMock: vi.fn(),
}))

// Transparente por padrão, sobrescrito só nos casos isolados abaixo, para que os
// testes de fluxo completo continuem exercitando o provider real.
vi.mock('@/features/cultivars', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/cultivars')>()
    useCultivarsMock.mockImplementation(actual.useCultivars)
    return { ...actual, useCultivars: useCultivarsMock }
})

vi.mock('@/features/standards', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/standards')>()
    useStandardsMock.mockImplementation(actual.useStandards)
    return { ...actual, useStandards: useStandardsMock }
})

// O único chamador de toDisplayFormat, então a contagem de chamadas mede
// re-renders sem depender de tempo.
vi.mock('@/utils/formatting', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/utils/formatting')>()
    toDisplayFormatSpy.mockImplementation(actual.toDisplayFormat)
    return { ...actual, toDisplayFormat: toDisplayFormatSpy }
})

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// AuthProvider carrega o vendedor com getPartnerByID, então todo render autenticado precisa dele.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// CultivarsProvider faz bootstrap a cada mount, então a sincronização precisa de um mock.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// A rota inicial monta no caminho e também faz bootstrap dos standards.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // partner_id vazio deixa o efeito de sincronização do parceiro no AuthProvider
        // sem efeito, então o valor resolvido por getPartnerByID não importa aqui.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
        created_at: '',
    }
}

function cultivars(): CultivarWithDetailsResponse[] {
    return [
        {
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
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                uses: ['pastejo'],
                growth_cycle: 'perene',
                propagation: 'seed',
                drought_tolerance: 4,
                crude_protein_pct: { lower: '8', upper: '12' },
                sowing_depth_cm: { lower: '2', upper: '4' },
            },
        },
        {
            id: 'cultivar-2',
            name: 'Xaraés',
            created_by: '',
            updated_by: '',
            created_at: '',
            updated_at: '',
            is_brs: false,
            species: null,
            species_genus: null,
            species_label: null,
            details: {
                id: 'details-2',
                cultivar_id: 'cultivar-2',
                uses: ['feno'],
                growth_cycle: 'anual',
                propagation: 'seed',
                drought_tolerance: 2,
                sowing_depth_cm: { lower: '1', upper: '3' },
            },
        },
    ]
}

// Render isolado para loading, vazio e erro: dentro do provider real esses três
// estados são corridas dependentes de tempo.
function renderListWith(overrides: Partial<ContextType<typeof CultivarsContext>>) {
    useCultivarsMock.mockReturnValue({
        cultivars: [],
        cultivarOptions: [],
        cultivarGroups: [],
        cultivarsCount: 0,
        details: null,
        cultivarId: null,
        setCultivarId: vi.fn(),
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        ...overrides,
    })
    useStandardsMock.mockReturnValue({
        standards: [],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
    })
    return render(
        <MemoryRouter>
            <CultivarList />
        </MemoryRouter>,
    )
}

// Um nome fornecido pelo usuário que denunciaria se um dia passasse por t() — uma
// chave i18n real nunca resolveria para algo sem sentido assim.
function standards(): StandardWithPms[] {
    const [first, second] = cultivars()
    return [
        { id: 'standard-1', name: 'PMS Alpha ~xyzzy~', pms: { [first.id]: 25.5 } },
        // A segunda cultivar não tem PMS registrado para este padrão — estado esperado e
        // válido, que deve cair no fallback sem crash nem "undefined".
        { id: 'standard-2', name: 'PMS Beta ~plugh~', pms: { [second.id]: 30 } },
    ]
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    const list = cultivars()
    // A lista simples alimenta o fallback de cache vazio; a detalhada alimenta a
    // sincronização em segundo plano por trás do drawer de detalhes.
    getCultivarsMock.mockResolvedValue(
        list.map((c) => ({
            id: c.id,
            name: c.name,
            created_by: c.created_by,
            updated_by: c.updated_by,
            created_at: c.created_at,
            updated_at: c.updated_at,
        })),
    )
    getCultivarsWithDetailsMock.mockResolvedValue(list)
    getPartnerByIDMock.mockResolvedValue(null)
    getStandardsMock.mockResolvedValue([])
})

describe('CultivarList flow', () => {
    it('renders cultivar cards and opens details for the clicked one', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')
        const user = userEvent.setup()

        const cultivarsLink = await waitFor(() =>
            screen.getByRole('link', { name: 'Cultivares' }),
        )
        await user.click(cultivarsLink)

        const [first, second] = cultivars()
        await waitFor(() => {
            expect(screen.getByText(first.name)).toBeInTheDocument()
            expect(screen.getByText(second.name)).toBeInTheDocument()
        })

        await user.click(screen.getByText(first.name))

        await waitFor(() => expect(screen.getByText('Detalhes completos da cultivar')).toBeInTheDocument())
        // O subtítulo é fixo, mas as specs abaixo dele esperam o fetch por cultivar —
        // verificá-las sem espera foi um flake real.
        await waitFor(() => {
            expect(screen.getByText('Pastejo')).toBeInTheDocument()
            expect(screen.getByText('8 a 12 % da MS')).toBeInTheDocument()
        })
        // Os detalhes da outra cultivar não podem vazar para o drawer aberto.
        expect(screen.queryByText('Feno')).not.toBeInTheDocument()
        expect(screen.queryByText('1 a 3 cm')).not.toBeInTheDocument()
    })

    it('the primary button opens the calculator with the cultivar', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')
        const user = userEvent.setup()
        await user.click(await waitFor(() => screen.getByRole('link', { name: 'Cultivares' })))
        const [first] = cultivars()
        await user.click(await screen.findByText(first.name))

        await user.click(await screen.findByRole('button', { name: 'Calcular com esta cultivar' }))

        expect(await screen.findByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        expect(await screen.findByDisplayValue(first.name)).toBeInTheDocument()
    }, 15000)

    it('renders zero standards cleanly, with no stat boxes on the cards', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        getStandardsMock.mockResolvedValue([])

        await loginAs('ABCD')
        const user = userEvent.setup()

        const cultivarsLink = await waitFor(() =>
            screen.getByRole('link', { name: 'Cultivares' }),
        )
        await user.click(cultivarsLink)

        const [first, second] = cultivars()
        await waitFor(() => {
            expect(screen.getByText(first.name)).toBeInTheDocument()
            expect(screen.getByText(second.name)).toBeInTheDocument()
        })

        // Nem o traço de fallback nem nome de padrão algum deve aparecer — uma marca
        // sem standards não ganha caixa de estatística nenhuma.
        expect(screen.queryByText('—')).not.toBeInTheDocument()
    })

    it("shows each standard's PMS per cultivar card, verbatim (not via t()), with a fallback for unrecorded values", async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        getStandardsMock.mockResolvedValue(standards())

        await loginAs('ABCD')
        const user = userEvent.setup()

        const cultivarsLink = await waitFor(() =>
            screen.getByRole('link', { name: 'Cultivares' }),
        )
        await user.click(cultivarsLink)

        const [first, second] = cultivars()
        await waitFor(() => {
            expect(screen.getByText(first.name)).toBeInTheDocument()
            expect(screen.getByText(second.name)).toBeInTheDocument()
        })

        const firstCard = screen.getByText(first.name).closest('[role="button"]') as HTMLElement
        const secondCard = screen.getByText(second.name).closest('[role="button"]') as HTMLElement
        expect(firstCard).toBeTruthy()
        expect(secondCard).toBeTruthy()

        // Nomes de padrão são dados do usuário renderizados literalmente, então isto também
        // prova que não passam por t().
        expect(within(firstCard).getByText('PMS Alpha ~xyzzy~')).toBeInTheDocument()
        expect(within(firstCard).getByText('PMS Beta ~plugh~')).toBeInTheDocument()

        // Primeira cultivar: PMS Alpha registrado (25.5), PMS Beta sem registro (fallback).
        expect(within(firstCard).getByText('25,5')).toBeInTheDocument()
        expect(within(firstCard).getByText('—')).toBeInTheDocument()

        // Segunda cultivar: PMS Alpha sem registro (fallback), PMS Beta registrado (30.0).
        expect(within(secondCard).getByText('—')).toBeInTheDocument()
        expect(within(secondCard).getByText('30,0')).toBeInTheDocument()
    })

    it('leaves the cards alone when the details drawer opens', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        getStandardsMock.mockResolvedValue(standards())

        await loginAs('ABCD')
        const user = userEvent.setup()

        const cultivarsLink = await waitFor(() =>
            screen.getByRole('link', { name: 'Cultivares' }),
        )
        await user.click(cultivarsLink)

        const [first] = cultivars()
        await waitFor(() => expect(screen.getByText(first.name)).toBeInTheDocument())

        // Deixa a sincronização em segundo plano terminar antes: ela troca o array, um re-render
        // legítimo que de outro modo contaria contra o clique.
        await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
        toDisplayFormatSpy.mockClear()

        await user.click(screen.getByText(first.name))
        await waitFor(() => expect(screen.getByText('Detalhes completos da cultivar')).toBeInTheDocument())

        expect(toDisplayFormatSpy).not.toHaveBeenCalled()
    })
})

describe('CultivarList states', () => {
    it('shows a layout-matching skeleton while cultivars load', () => {
        renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: true, error: null })
        expect(screen.getByRole('status', { name: 'Carregando…' })).toBeInTheDocument()
        expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThan(0)
    })

    it('shows an EmptyState when the brand has no cultivars', () => {
        renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: false, error: null })
        expect(screen.getByText('Nenhuma cultivar disponível')).toBeInTheDocument()
    })

    it('shows an ErrorState with a retry when the fetch failed', () => {
        renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: false, error: new Error('boom') })
        expect(screen.getByText('Verifique sua conexão e tente novamente.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
        // O texto bruto do servidor ou do Error nunca pode chegar ao usuário.
        expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
    })
})

describe('CultivarList search', () => {
    function renderSearchable() {
        const list = cultivars()
        list.push({ ...list[1], id: 'cultivar-3', name: 'Marandú', species_label: 'Urochloa brizantha' })
        return renderListWith({ cultivars: list, cultivarsCount: list.length })
    }

    it('filters by name ignoring case and accents', async () => {
        renderSearchable()
        await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar cultivar' }), 'MARANDU')
        expect(screen.getByText('Marandú')).toBeInTheDocument()
        expect(screen.queryByText('Xaraés')).not.toBeInTheDocument()
        expect(screen.queryByText('BRS Piatã')).not.toBeInTheDocument()
    })

    it('matches the species label too', async () => {
        renderSearchable()
        await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar cultivar' }), 'brizantha')
        expect(screen.getByText('Marandú')).toBeInTheDocument()
        expect(screen.queryByText('Xaraés')).not.toBeInTheDocument()
    })

    // Registros em cache de antes de species_label não têm essa chave.
    it('keeps searching when a cached cultivar predates species_label', async () => {
        const list = cultivars()
        list.push({ ...list[1], id: 'cultivar-3', name: 'Marandú', species_label: 'Urochloa brizantha' })
        // Xaraés falha no teste do nome, então a checagem do rótulo roda num registro sem ele.
        delete (list[1] as Partial<CultivarWithDetailsResponse>).species_label
        renderListWith({ cultivars: list, cultivarsCount: list.length })

        await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar cultivar' }), 'brizantha')

        expect(screen.getByText('Marandú')).toBeInTheDocument()
        expect(screen.queryByText('Xaraés')).not.toBeInTheDocument()
    })

    it('shows a no-match state that clears the search', async () => {
        renderSearchable()
        const input = screen.getByRole('searchbox', { name: 'Buscar cultivar' })
        await userEvent.type(input, 'zzz')
        expect(screen.getByText('Nenhuma cultivar encontrada')).toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
        expect(input).toHaveValue('')
        expect(screen.getByText('Xaraés')).toBeInTheDocument()
    })

    it('shows filtered of total while a query is active, and the plain total otherwise', async () => {
        renderSearchable()
        expect(screen.getByText('3 cultivares disponíveis')).toBeInTheDocument()

        await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar cultivar' }), 'MARANDU')
        expect(screen.getByText('1 de 3 cultivares disponíveis')).toBeInTheDocument()
        expect(screen.queryByText('3 cultivares disponíveis')).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
        expect(screen.getByText('3 cultivares disponíveis')).toBeInTheDocument()
    })
})

describe('CultivarList keyboard', () => {
    function renderCards() {
        const list = cultivars()
        return renderListWith({ cultivars: list, cultivarsCount: list.length })
    }

    it.each([['Enter', '{Enter}'], ['Space', ' ']])('%s on a focused card opens its details', async (_name, key) => {
        renderCards()
        const [first] = cultivars()
        const card = screen.getAllByRole('button').find((el) => el.textContent?.includes(first.name))!
        card.focus()
        await userEvent.keyboard(key)
        expect(await screen.findByText('Detalhes completos da cultivar')).toBeInTheDocument()
    })

    it('keeps the page from scrolling on Space', () => {
        renderCards()
        const [first] = cultivars()
        const card = screen.getAllByRole('button').find((el) => el.textContent?.includes(first.name))!
        const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
        card.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
    })
})

describe('CultivarList on a desktop window', () => {
    let restore = () => { }
    beforeEach(() => { restore = stubWideWindow() })
    afterEach(() => restore())

    function renderWide() {
        const list = cultivars()
        return renderListWith({ cultivars: list, cultivarsCount: list.length })
    }
    const card = (name: string) => screen.getAllByRole('button').find((el) => el.textContent?.includes(name))!

    it('shows the first cultivar beside the list before any click', async () => {
        renderWide()

        const pane = await screen.findByRole('region', { name: 'BRS Piatã' })
        expect(within(pane).getByRole('button', { name: 'Calcular com esta cultivar' })).toBeEnabled()
        expect(card('BRS Piatã')).toHaveAttribute('aria-current', 'true')
        expect(card('Xaraés')).not.toHaveAttribute('aria-current')
        // O convite para abrir só faz sentido onde o detalhe está escondido.
        expect(screen.queryByText('Detalhes')).not.toBeInTheDocument()
    })

    it('swaps the pane on a click, with no dialog over the list', async () => {
        renderWide()
        await screen.findByRole('region', { name: 'BRS Piatã' })

        await userEvent.click(card('Xaraés'))

        expect(await screen.findByRole('region', { name: 'Xaraés' })).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: 'BRS Piatã' })).not.toBeInTheDocument()
        expect(card('Xaraés')).toHaveAttribute('aria-current', 'true')
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('follows the search until a cultivar is picked', async () => {
        renderWide()
        await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar cultivar' }), 'xar')
        expect(await screen.findByRole('region', { name: 'Xaraés' })).toBeInTheDocument()

        await userEvent.click(card('Xaraés'))
        await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
        expect(screen.getByRole('region', { name: 'Xaraés' })).toBeInTheDocument()
    })
})
