import type { ContextType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import type { StandardWithPms } from '@/features/standards'
import { act, render, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms } from '@/test/utils'
import { CultivarList } from './CultivarList'

const {
    loginMock,
    getPartnerByIDMock,
    getPartnersMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    toDisplayFormatSpy,
    useCultivarsMock,
    useStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    toDisplayFormatSpy: vi.fn(),
    useCultivarsMock: vi.fn(),
    useStandardsMock: vi.fn(),
}))

// Transparent by default (forwards to the real hook, which still reads the
// real CultivarsProvider/useStandards context) — only overridden per-test in
// the new isolated-render cases below, so the full-flow tests above keep
// exercising the real provider unchanged.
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

// CultivarCard is the only caller of toDisplayFormat in the whole tree, so its
// call count is a direct, timing-free measure of how many cards actually
// re-rendered.
vi.mock('@/utils/formatting', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/utils/formatting')>()
    toDisplayFormatSpy.mockImplementation(actual.toDisplayFormat)
    return { ...actual, toDisplayFormat: toDisplayFormatSpy }
})

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// Footer (always rendered in the authenticated Layout) calls usePartners(),
// which calls getPartners() on mount — must be mocked alongside
// getPartnerByID or every authenticated render throws.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

// CultivarsProvider bootstraps unconditionally on mount for every render, so
// these must always be mocked or the provider's background sync throws
// against a real (unmocked) fetch.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// The "/" landing route (the calculator) mounts briefly on the way to
// wherever the test navigates, and its dropdown now bootstraps standards on
// mount too — mock it or that background sync throws against a real fetch.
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

// Isolated render for the loading/empty/error branches: bypasses
// CultivarsProvider/useStandards entirely (no login flow, no route) by
// stubbing what the mocked hooks return, since those three states are
// otherwise timing-dependent races inside the real provider's bootstrap.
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
    return render(<CultivarList />)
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
    // getCultivars (the plain, detail-less list) feeds the initial cache-miss
    // fallback in CultivarsProvider; getCultivarsWithDetails feeds the
    // background sync that populates the details drawer's IndexedDB cache.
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
    getPartnersMock.mockResolvedValue([])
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

        await waitFor(() => expect(screen.getByText('Detalhes completos do cultivar')).toBeInTheDocument())
        // The subtitle is static drawer chrome and renders immediately, but the
        // specs below it depend on the per-cultivar details fetch — under load
        // that fetch can still be in flight a tick after the subtitle appears,
        // so this assertion needs the same wait (pre-existing flake, ~1 run in
        // 3 under full-suite load per docs/STATUS.md).
        await waitFor(() => {
            expect(screen.getByText(first.details!.growth_form! as string)).toBeInTheDocument()
            expect(screen.getByText(first.details!.usage! as string)).toBeInTheDocument()
        })
        // The other cultivar's details must not leak into the open drawer.
        expect(screen.queryByText(second.details!.growth_form! as string)).not.toBeInTheDocument()
    })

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

        // Standard names are user data, rendered verbatim — a real i18n key
        // would never resolve to this exact string, so this also proves
        // they aren't being routed through t().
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

        // Let useStandards' background sync land first: it replaces the
        // standards array, which is a legitimate re-render and would otherwise
        // be counted against the click.
        await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
        toDisplayFormatSpy.mockClear()

        await user.click(screen.getByText(first.name))
        await waitFor(() => expect(screen.getByText('Detalhes completos do cultivar')).toBeInTheDocument())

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
