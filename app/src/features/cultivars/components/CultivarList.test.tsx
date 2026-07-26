import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { toDisplayFormat } from '@/utils/formatting'
import { screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getPartnerByIDMock,
    getPartnersMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
}))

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
            pms_podium: '25',
            pms_golden: '30',
            created_by: '',
            updated_by: '',
            created_at: '',
            updated_at: '',
            is_brs: false,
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
            pms_podium: '20',
            pms_golden: '22',
            created_by: '',
            updated_by: '',
            created_at: '',
            updated_at: '',
            is_brs: false,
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
            pms_podium: c.pms_podium,
            pms_golden: c.pms_golden,
            created_by: c.created_by,
            updated_by: c.updated_by,
            created_at: c.created_at,
            updated_at: c.updated_at,
        })),
    )
    getCultivarsWithDetailsMock.mockResolvedValue(list)
    getPartnerByIDMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
})

describe('CultivarList flow', () => {
    it('renders cultivar cards and opens details for the clicked one', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')
        const user = userEvent.setup()

        const cultivarsLink = await waitFor(() =>
            screen.getByRole('link', { name: 'Cultivares', hidden: true }),
        )
        await user.click(cultivarsLink)

        const [first, second] = cultivars()
        await waitFor(() => {
            expect(screen.getByText(first.name)).toBeInTheDocument()
            expect(screen.getByText(second.name)).toBeInTheDocument()
        })

        // Card PMS values are locale-formatted rather than raw strings — derive
        // the expected text from the same formatting util the component uses
        // instead of hand-computing/duplicating its rounding behavior here.
        expect(screen.getByText(toDisplayFormat(first.pms_podium, 'en-US', 1, 1))).toBeInTheDocument()
        expect(screen.getByText(toDisplayFormat(first.pms_golden, 'en-US', 1, 1))).toBeInTheDocument()

        await user.click(screen.getByText(first.name))

        await waitFor(() => expect(screen.getByText('Full cultivar details')).toBeInTheDocument())
        expect(screen.getByText(first.details!.growth_form!)).toBeInTheDocument()
        expect(screen.getByText(first.details!.usage!)).toBeInTheDocument()
        // The other cultivar's details must not leak into the open drawer.
        expect(screen.queryByText(second.details!.growth_form!)).not.toBeInTheDocument()
    })
})
