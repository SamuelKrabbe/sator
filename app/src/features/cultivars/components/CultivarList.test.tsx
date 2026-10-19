import type { ContextType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import type { StandardWithPms } from '@/features/standards'
import { MemoryRouter } from 'react-router-dom'
import { act, render, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'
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

// Transparent by default, overridden only in the isolated cases below, so the
// full-flow tests keep exercising the real provider.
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

// The only caller of toDisplayFormat, so its call count measures re-renders
// without timing.
vi.mock('@/utils/formatting', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/utils/formatting')>()
    toDisplayFormatSpy.mockImplementation(actual.toDisplayFormat)
    return { ...actual, toDisplayFormat: toDisplayFormatSpy }
})

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// AuthProvider loads the seller with getPartnerByID, so every authenticated render needs it.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// CultivarsProvider bootstraps on every mount, so its sync needs a mock.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// The landing route mounts on the way through and bootstraps standards too.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // Empty partner_id keeps AuthProvider's partner-sync effect a no-op,
        // so getPartnerByID's resolved value doesn't matter for this test.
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
                growth_form: 'Cespitosa',
                usage: 'Pastejo',
                rainfall_min_mm: 800,
                dry_matter_protein_percent: { lower: '8', upper: '12' },
                sowing_depth_cm: { lower: '2', upper: '4' },
                growth_cycle: 'perene',
                forage_production_ton_ms_ha_year: { lower: '10', upper: '18' },
                height_cm: { lower: '60', upper: '120' },
                ind_soil_fertility: 15,
                ind_digestibility: 10,
                ind_palatability: 18,
                ind_drought_tolerance: 5,
                ind_cold_tolerance: 12,
                ind_spittlebug_tolerance: 8,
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
                growth_form: 'Decumbente',
                usage: 'Feno',
                rainfall_min_mm: 1000,
                dry_matter_protein_percent: { lower: '9', upper: '14' },
                sowing_depth_cm: { lower: '1', upper: '3' },
                growth_cycle: 'anual',
                forage_production_ton_ms_ha_year: { lower: '12', upper: '20' },
                height_cm: { lower: '50', upper: '100' },
                ind_soil_fertility: 8,
                ind_digestibility: 16,
                ind_palatability: 9,
                ind_drought_tolerance: 14,
                ind_cold_tolerance: 6,
                ind_spittlebug_tolerance: 11,
            },
        },
    ]
}

// Isolated render for loading, empty and error: inside the real provider those
// three states are timing-dependent races.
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

// A user-provided name that would be a giveaway if it ever got routed
// through t() — a real i18n key would never resolve to gibberish like this.
function standards(): StandardWithPms[] {
    const [first, second] = cultivars()
    return [
        { id: 'standard-1', name: 'PMS Alpha ~xyzzy~', pms: { [first.id]: 25.5 } },
        // second cultivar has no recorded PMS for this standard — expected,
        // valid state, must fall back cleanly instead of crashing/"undefined".
        { id: 'standard-2', name: 'PMS Beta ~plugh~', pms: { [second.id]: 30 } },
    ]
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    const list = cultivars()
    // The plain list feeds the cache-miss fallback; the detailed one feeds the
    // background sync behind the details drawer.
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
        // The subtitle is static chrome, but the specs under it wait on the per-cultivar
        // fetch — asserting them without a wait was a real flake.
        await waitFor(() => {
            expect(screen.getByText(first.details!.growth_form! as string)).toBeInTheDocument()
            expect(screen.getByText(first.details!.usage! as string)).toBeInTheDocument()
        })
        // The other cultivar's details must not leak into the open drawer.
        expect(screen.queryByText(second.details!.growth_form! as string)).not.toBeInTheDocument()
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

        // Neither the fallback dash nor any standard name should appear
        // anywhere — a brand with no standards gets no stat boxes at all.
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

        // Standard names are user data rendered verbatim, so this also proves they are not
        // routed through t().
        expect(within(firstCard).getByText('PMS Alpha ~xyzzy~')).toBeInTheDocument()
        expect(within(firstCard).getByText('PMS Beta ~plugh~')).toBeInTheDocument()

        // First cultivar: PMS Alpha recorded (25.5), PMS Beta unrecorded (fallback).
        expect(within(firstCard).getByText('25,5')).toBeInTheDocument()
        expect(within(firstCard).getByText('—')).toBeInTheDocument()

        // Second cultivar: PMS Alpha unrecorded (fallback), PMS Beta recorded (30.0).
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

        // Let the background sync land first: it replaces the array, which is a legitimate
        // re-render that would otherwise count against the click.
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
        // The raw server/Error text must never reach the user.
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

    // Records cached before species_label existed carry no such key at all.
    it('keeps searching when a cached cultivar predates species_label', async () => {
        const list = cultivars()
        list.push({ ...list[1], id: 'cultivar-3', name: 'Marandú', species_label: 'Urochloa brizantha' })
        // Xaraés fails the name test, so the label check is reached on a record without one.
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
