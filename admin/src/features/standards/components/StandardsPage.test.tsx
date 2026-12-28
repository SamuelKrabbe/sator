import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, Brand } from '@/features/partners'
import { screen, userEvent, waitFor, fireEvent, within, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllBrandsMock,
    getStandardsMock,
    getAllStandardsMock,
    getPmsValuesMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllBrandsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getAllStandardsMock: vi.fn(),
    getPmsValuesMock: vi.fn(),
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
    getAllBrands: getAllBrandsMock,
    getBrandByID: vi.fn(),
    createBrand: vi.fn(),
    updateBrand: vi.fn(),
    deleteBrand: vi.fn(),
    getPartnerBrandLoginAnalytics: vi.fn(),
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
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
    getPmsValues: getPmsValuesMock,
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

function brand(overrides: Partial<Brand> = {}): Brand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        can_sell_brs: false,
        is_default_brs_brand: false,
        codes_count: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

let serverPartners: PartnerResponse[] = []
let serverBrands: Brand[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    serverBrands = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getAllBrandsMock.mockImplementation(async () => serverBrands)
    getStandardsMock.mockResolvedValue([])
    getAllStandardsMock.mockResolvedValue([])
    getPmsValuesMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])

    // matchMedia largo para o filtro renderizar em linha; o layout compacto é teste do próprio
    // HeaderActionOverlay.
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

// Navega por href; a busca repete porque o MobileNav não está montado no instante em que loginAs resolve.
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

    // O título da página fica na app bar como texto, então restringe ao banner: a mesma palavra
    // também é rótulo de link da navegação.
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

    it('lists every brand\'s standards by default, and clicking one opens its PMS values without filtering', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto' }),
        ]
        getAllStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', brand_name: 'Nova Safra' },
            { id: 'std-2', brand_id: 'brand-2', name: 'Grafitada', brand_name: 'Ponto Alto' },
        ])
        // A lista entre marcas não traz compartilhamento, então a linha resolve o próprio registro antes.
        getStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', shared_with: [], created_at: '', updated_at: '' },
        ])

        await loginAndGoToStandards()

        expect(await screen.findByText('Revestida')).toBeInTheDocument()
        expect(screen.getByText('Grafitada')).toBeInTheDocument()

        fireEvent.click(screen.getByText('Revestida'))

        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Revestida')).toBeInTheDocument()
        await waitFor(() => expect(getPmsValuesMock).toHaveBeenCalledWith('std-1'))
        expect(getStandardsMock).toHaveBeenCalledWith('brand-1')
        // Ainda a lista entre marcas: a linha não aplicou o filtro de marca.
        expect(screen.getByText('Grafitada')).toBeInTheDocument()
        expect(screen.queryByText('Adicionar padrão')).not.toBeInTheDocument()
    })

    it('opens a standard from the keyboard', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Nova Safra' })]
        getAllStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', brand_name: 'Nova Safra' },
        ])
        getStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', shared_with: [], created_at: '', updated_at: '' },
        ])

        const { testUser } = await loginAndGoToStandards()

        const row = await screen.findByRole('button', { name: 'Revestida' })
        row.focus()
        await testUser.keyboard('{Enter}')

        expect(await screen.findByRole('dialog')).toBeInTheDocument()
        await waitFor(() => expect(getPmsValuesMock).toHaveBeenCalledWith('std-1'))
    })

    it('reaches rename and delete from the row menu, named for the standard', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Nova Safra' })]
        getAllStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', brand_name: 'Nova Safra' },
        ])

        const { testUser } = await loginAndGoToStandards()

        await screen.findByText('Revestida')
        await testUser.click(screen.getByRole('button', { name: 'Mais ações' }))
        expect(await screen.findByRole('menuitem', { name: 'Valores de PMS' })).toBeInTheDocument()
        expect(screen.getByRole('menuitem', { name: 'Renomear padrão' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('menuitem', { name: 'Excluir padrão' }))

        expect(within(await screen.findByRole('dialog')).getByText('Excluir o padrão Revestida?')).toBeInTheDocument()
    })

    it('tells a search with no match apart from an empty list', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Nova Safra' })]
        getAllStandardsMock.mockResolvedValue([
            { id: 'std-1', brand_id: 'brand-1', name: 'Revestida', brand_name: 'Nova Safra' },
        ])

        const { testUser } = await loginAndGoToStandards()

        await screen.findByText('Revestida')
        await testUser.type(screen.getByPlaceholderText('Buscar padrão…'), 'zzz')

        expect(await screen.findByText('Nenhum resultado para a busca')).toBeInTheDocument()
        expect(screen.queryByText('Nenhum padrão cadastrado ainda.')).not.toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
    })

    it('renders the standards section for the brand picked via the filter dropdown', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto' }),
        ]

        const { container } = await loginAndGoToStandards()

        await screen.findByText('Nenhum padrão cadastrado ainda.')

        const brandSelect = container.querySelector('select') as HTMLSelectElement
        // As marcas chegam depois do estado vazio, e escolher uma opção ausente não faz nada.
        await waitFor(() => expect(brandSelect.querySelector('option[value="brand-1"]')).not.toBeNull())
        fireEvent.change(brandSelect, { target: { value: 'brand-1' } })

        // O botão da barra e o estado vazio oferecem os dois.
        expect(await screen.findAllByText('Adicionar padrão')).not.toHaveLength(0)
        expect(screen.queryByText('Nenhum padrão cadastrado ainda.')).not.toBeInTheDocument()
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledWith('brand-1'))
    })

    it('shows a skeleton rather than a spinner while the standards load', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand()]
        // Fica sem resolver para o componente seguir carregando durante a asserção, a mesma técnica de
        // que a checagem instável do spinner precisa.
        getAllStandardsMock.mockImplementation(() => new Promise(() => {}))

        await loginAndGoToStandards()

        expect(await screen.findAllByTestId('skeleton-row')).not.toHaveLength(0)
        expect(document.querySelector('.chakra-spinner')).toBeNull()
    })

    it('labels each brand option "brand name — partner name"', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto' }),
        ]

        const { container } = await loginAndGoToStandards()

        await screen.findByText('Nenhum padrão cadastrado ainda.')

        // As marcas chegam por outra requisição que não a que o estado vazio espera, então ler as opções
        // uma vez corria contra ela sob carga.
        await waitFor(() => {
            const brandSelect = container.querySelector('select') as HTMLSelectElement
            const optionLabels = Array.from(brandSelect.options).map((option) => option.textContent)

            expect(optionLabels).toContain('Nova Safra — Acme Seeds')
            expect(optionLabels).toContain('Ponto Alto — Green Fields')
        })
    })
})
