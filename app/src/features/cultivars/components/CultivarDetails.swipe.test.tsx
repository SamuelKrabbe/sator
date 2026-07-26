import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { screen, userEvent, waitFor, fireEvent, loginAs, acceptLegalTerms } from '@/test/utils'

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

vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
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
    ]
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    const list = cultivars()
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

async function openDrawer() {
    acceptLegalTerms()
    loginMock.mockResolvedValue(brand())

    await loginAs('ABCD')
    const user = userEvent.setup()

    const cultivarsLink = await waitFor(() => screen.getByRole('link', { name: 'Cultivares', hidden: true }))
    await user.click(cultivarsLink)

    const [cultivar] = cultivars()
    await waitFor(() => expect(screen.getByText(cultivar.name)).toBeInTheDocument())
    await user.click(screen.getByText(cultivar.name))
    await waitFor(() => expect(screen.getByText('Full cultivar details')).toBeInTheDocument())

    return screen.getByTestId('cultivar-details-sheet')
}

/** jsdom never runs real CSS transitions, so the sheet's own transitionend-driven close/snap-back never fires on its own. */
function settle(sheet: HTMLElement) {
    fireEvent.transitionEnd(sheet)
}

describe('CultivarDetails swipe-to-dismiss', () => {
    it('does not close on a short drag that stays under the commit threshold', async () => {
        const sheet = await openDrawer()

        fireEvent.pointerDown(sheet, { clientY: 100 })
        fireEvent.pointerMove(sheet, { clientY: 104 })
        fireEvent.pointerUp(sheet, { clientY: 104 })
        settle(sheet)

        expect(screen.getByText('Full cultivar details')).toBeInTheDocument()
    })

    it('closes on a downward drag past the threshold from the header', async () => {
        const sheet = await openDrawer()

        fireEvent.pointerDown(sheet, { clientY: 100 })
        fireEvent.pointerMove(sheet, { clientY: 130 }) // commits (past DRAG_COMMIT_THRESHOLD_PX)
        fireEvent.pointerMove(sheet, { clientY: 220 }) // keeps following the finger
        fireEvent.pointerUp(sheet, { clientY: 220 })
        settle(sheet)

        await waitFor(() => expect(screen.queryByText('Full cultivar details')).not.toBeInTheDocument())
    })

    it('lets the body scroll instead of closing while it is not at the top', async () => {
        const sheet = await openDrawer()
        const body = screen.getByTestId('cultivar-details-body')
        body.scrollTop = 50 // pretend the user has already scrolled down

        fireEvent.pointerDown(body, { clientY: 100 })
        fireEvent.pointerMove(body, { clientY: 130 })
        fireEvent.pointerMove(body, { clientY: 220 })
        fireEvent.pointerUp(body, { clientY: 220 })
        settle(sheet)

        expect(screen.getByText('Full cultivar details')).toBeInTheDocument()
    })

    it('converts into a dismiss once the body is scrolled to the top', async () => {
        const sheet = await openDrawer()
        const body = screen.getByTestId('cultivar-details-body')
        body.scrollTop = 0

        fireEvent.pointerDown(body, { clientY: 100 })
        fireEvent.pointerMove(body, { clientY: 130 })
        fireEvent.pointerMove(body, { clientY: 220 })
        fireEvent.pointerUp(body, { clientY: 220 })
        settle(sheet)

        await waitFor(() => expect(screen.queryByText('Full cultivar details')).not.toBeInTheDocument())
    })
})
