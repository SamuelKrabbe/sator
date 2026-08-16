import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, PartnerBrand } from '@/features/partners'
import { screen, userEvent, waitFor, fireEvent, within, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllPartnerBrandsMock,
    getStandardsMock,
    getAllStandardsMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getAllStandardsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    getMe: getMeMock,
}))

vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: vi.fn(),
    updatePartner: vi.fn(),
    deletePartner: vi.fn(),
    getPartnerBrandByID: vi.fn(),
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: vi.fn(),
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: vi.fn(),
    suggestPartnerBrandCode: vi.fn(),
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
    getAllStandards: getAllStandardsMock,
    createStandard: vi.fn(),
    updateStandard: vi.fn(),
    deleteStandard: vi.fn(),
    getPmsValues: vi.fn(),
    setPmsValue: vi.fn(),
    clearPmsValue: vi.fn(),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))

function authUser(): AuthUserResponse {
    return {
        id: 'user-1',
        email: 'owner@example.com',
        name: 'Owner',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
    }
}

function partner(overrides: Partial<PartnerResponse> = {}): PartnerResponse {
    return {
        id: 'partner-1',
        name: 'Acme Seeds',
        slug: 'acme-seeds',
        logo_image_id: '',
        website_url: '',
        description: '',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        metadata: { brandsCount: 0 },
        ...overrides,
    }
}

function brand(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        code: '1234',
        can_sell_brs: false,
        is_default_brs_brand: false,
        active_sessions: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

let serverPartners: PartnerResponse[] = []
let serverBrands: PartnerBrand[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    serverBrands = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getAllPartnerBrandsMock.mockImplementation(async () => serverBrands)
    getStandardsMock.mockResolvedValue([])
    getAllStandardsMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])

    // This suite exercises the brand-filter flow, not the header's
    // compact-width layout (HeaderActionOverlay.test.tsx owns that) — stub
    // `matchMedia` wide so the filter select renders inline like it does at
    // `md` and up.
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: () => { },
        removeListener: () => { },
        addEventListener: () => { },
        removeEventListener: () => { },
        dispatchEvent: () => false,
    }))
})

/**
 * Logs in through the real SignIn form, then navigates to /standards via
 * MobileNav's icon-only link (found by href — same technique
 * BrandsGrid.test.tsx uses for /brands). MobileNav isn't mounted yet the
 * instant loginAs() resolves, so the href lookup retries.
 */
async function loginAndGoToStandards() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const standardsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/standards"]')
        if (!el) throw new Error('standards nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(standardsLink)

    // The page's own heading moved into the top app bar (a <Text>, not a
    // heading role) — scope to the <header> (implicit "banner" role) since
    // "Padrões" also appears as the MobileNav link's own label.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Padrões')).toBeInTheDocument(),
    )

    return { container, testUser }
}

describe('StandardsPage flow', () => {
    it('renders the empty-all state when no brand is selected and nothing exists yet', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand()]
        getAllStandardsMock.mockResolvedValue([])

        await loginAndGoToStandards()

        expect(await screen.findByText('Nenhum padrão cadastrado ainda.')).toBeInTheDocument()
        expect(screen.queryByText('Adicionar padrão')).not.toBeInTheDocument()
        expect(getStandardsMock).not.toHaveBeenCalled()
    })

    it('lists every brand\'s standards by default, and clicking one drills into that brand', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]
        getAllStandardsMock.mockResolvedValue([
            { id: 'std-1', partner_brand_id: 'brand-1', name: 'Revestida', brand_name: 'Nova Safra' },
            { id: 'std-2', partner_brand_id: 'brand-2', name: 'Grafitada', brand_name: 'Ponto Alto' },
        ])

        await loginAndGoToStandards()

        expect(await screen.findByText('Revestida')).toBeInTheDocument()
        expect(screen.getByText('Grafitada')).toBeInTheDocument()

        fireEvent.click(screen.getByText('Revestida'))

        expect(await screen.findByText('Adicionar padrão')).toBeInTheDocument()
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledWith('brand-1'))
    })

    it('renders the standards section for the brand picked via the filter dropdown', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { container } = await loginAndGoToStandards()

        await screen.findByText('Nenhum padrão cadastrado ainda.')

        const brandSelect = container.querySelector('select') as HTMLSelectElement
        fireEvent.change(brandSelect, { target: { value: 'brand-1' } })

        expect(await screen.findByText('Adicionar padrão')).toBeInTheDocument()
        expect(screen.queryByText('Nenhum padrão cadastrado ainda.')).not.toBeInTheDocument()
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledWith('brand-1'))
    })

    it('shows a skeleton rather than a spinner while the standards load', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand()]
        // Left unresolved so the component stays in its loading state for
        // the assertion, same technique the flake-prone spinner check needs.
        getAllStandardsMock.mockImplementation(() => new Promise(() => {}))

        await loginAndGoToStandards()

        expect(await screen.findAllByTestId('skeleton-row')).not.toHaveLength(0)
        expect(document.querySelector('.chakra-spinner')).toBeNull()
    })

    it('labels each brand option "brand name — partner name"', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { container } = await loginAndGoToStandards()

        await screen.findByText('Nenhum padrão cadastrado ainda.')

        // The brand list arrives from PartnersProvider, not from the
        // standards request the empty state waits on — reading the options
        // once raced it and saw a single-brand select under full-suite load.
        await waitFor(() => {
            const brandSelect = container.querySelector('select') as HTMLSelectElement
            const optionLabels = Array.from(brandSelect.options).map((option) => option.textContent)

            expect(optionLabels).toContain('Nova Safra — Acme Seeds')
            expect(optionLabels).toContain('Ponto Alto — Green Fields')
        })
    })
})
