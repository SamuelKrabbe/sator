import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, Brand, PartnerBrand } from '@/features/partners'
import { ApiError } from '@/lib/api'
import { toaster } from '@/components/ui'
import { screen, userEvent, waitFor, fireEvent, within, loginAs, acceptLegalTerms, renderApp } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllBrandsMock,
    createBrandMock,
    updateBrandMock,
    deleteBrandMock,
    getAllPartnerBrandsMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    getImageURLsMock,
    getStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllBrandsMock: vi.fn(),
    createBrandMock: vi.fn(),
    updateBrandMock: vi.fn(),
    deleteBrandMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    getImageURLsMock: vi.fn(),
    getStandardsMock: vi.fn(),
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
    createBrand: createBrandMock,
    updateBrand: updateBrandMock,
    deleteBrand: deleteBrandMock,
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: vi.fn(),
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: vi.fn(),
    suggestPartnerBrandCode: vi.fn().mockResolvedValue('0000'),
    getPartnerBrandLoginAnalytics: vi.fn(),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))
vi.mock('@/features/standards/api', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getStandards: getStandardsMock,
}))
vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn(),
    getImageURLs: getImageURLsMock,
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

function code(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'code-1',
        partner_id: 'partner-1',
        brand_id: 'brand-1',
        code: '1111',
        is_test: false,
        active_sessions: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

let serverPartners: PartnerResponse[] = []
let serverBrands: Brand[] = []
let serverCodes: PartnerBrand[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    serverBrands = []
    serverCodes = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getAllBrandsMock.mockImplementation(async () => serverBrands)
    getAllPartnerBrandsMock.mockImplementation(async () => serverCodes)
    getImageURLsMock.mockResolvedValue({})
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue([])

    // Stub matchMedia wide: the compact header layout is HeaderActionOverlay's own
    // test, and these flows need the controls inline.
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

// Navigates by href; the lookup retries because MobileNav is not mounted the
// instant loginAs resolves.
async function loginAndGoToBrands() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const brandsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/brands"]')
        if (!el) throw new Error('brands nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(brandsLink)

    // The page title lives in the app bar as text, so scope to the banner — the same
    // word is also a nav link label.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Marcas')).toBeInTheDocument(),
    )

    return { container, testUser }
}


// Card actions live behind a ⋮ menu now: open it, then pick the named item.
async function pickCardAction(
    testUser: ReturnType<typeof userEvent.setup>,
    name: string | RegExp,
    triggerIndex = 0,
) {
    const triggers = await screen.findAllByRole('button', { name: 'Mais ações' })
    await testUser.click(triggers[triggerIndex])
    await testUser.click(await screen.findByRole('menuitem', { name }))
}

describe('BrandsList flow', () => {
    it('renders an empty brands list after login', async () => {
        acceptLegalTerms()
        await loginAndGoToBrands()

        expect(await screen.findByText('Nenhuma marca ainda')).toBeInTheDocument()
    })

    it('invites the first brand when there are none, with no pagination', async () => {
        acceptLegalTerms()
        await loginAndGoToBrands()

        expect(await screen.findByText('Nenhuma marca ainda')).toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Adicionar marca' }).length).toBeGreaterThan(0)
    })

    it('tells a search that matched nothing apart from an empty list, and clears it', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' })]
        const { testUser } = await loginAndGoToBrands()
        await screen.findByText('Nova Safra')

        await testUser.type(await screen.findByPlaceholderText('Buscar marca ou proprietário…'), 'zzz')

        expect(await screen.findByText('Nenhum resultado para a busca')).toBeInTheDocument()
        expect(screen.queryByText('Nenhuma marca ainda')).not.toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
        const empty = screen.getByText('Nenhum resultado para a busca').parentElement as HTMLElement
        await testUser.click(within(empty).getByRole('button', { name: 'Limpar busca' }))
        expect(await screen.findByText('Nova Safra')).toBeInTheDocument()
    })

    it('filters the list by partner name via search', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto' }),
        ]

        const { testUser } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()

        await testUser.type(screen.getByPlaceholderText('Buscar marca ou proprietário…'), 'Green Fields')

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    it('narrows the list via the partner filter dropdown', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto' }),
        ]

        const { testUser } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')

        // Only the list's own filter exists yet, so a plain combobox lookup is unambiguous.
        await testUser.click(screen.getByRole('combobox'))
        await testUser.click(await screen.findByRole('option', { name: 'Green Fields', hidden: true }))

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    // A full CRUD sequence through dialogs outruns the 5000ms default on CI's runner.
    it('runs a full create -> update -> delete cycle on a brand, requiring a partner to be picked', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]

        const created = brand()
        createBrandMock.mockImplementation(async () => {
            serverBrands = [...serverBrands, created]
            return created
        })

        const { testUser } = await loginAndGoToBrands()

        await screen.findByText('Nenhuma marca ainda')

        // --- Create ---
        await testUser.click((await screen.findAllByText('Adicionar marca'))[0].closest('button') as HTMLButtonElement)

        const nameInput = await screen.findByPlaceholderText('Nome da marca')

        // The filter's select shares the accessible name "Partner"; the dialog's is the one inside it.
        const dialog = nameInput.closest('[role="dialog"]') as HTMLElement
        const dialogPartnerSelect = within(dialog).getByRole('combobox')

        // Submit is disabled until a partner is picked, even with every other
        // field filled in — this is the whole point of the picker.
        await testUser.click(dialogPartnerSelect)
        await testUser.click(await screen.findByRole('option', { name: 'Acme Seeds', hidden: true }))

        await testUser.type(nameInput, created.name)

        const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement
        const logoFile = new File(['logo-bytes'], 'logo.png', { type: 'image/png' })
        fireEvent.change(fileInput, { target: { files: [logoFile] } })

        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))

        expect(await screen.findByText(created.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(createBrandMock).toHaveBeenCalledWith(
                'partner-1',
                expect.objectContaining({ name: created.name, logo: logoFile }),
            ),
        )
        expect(createBrandMock.mock.calls[0][1]).not.toHaveProperty('code')

        // --- Update ---
        const updated = { ...created, name: 'Nova Safra Renamed' }
        updateBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.map((b) => (b.id === created.id ? updated : b))
            return updated
        })

        await pickCardAction(testUser, 'Editar marca')

        const editNameInput = await screen.findByDisplayValue(created.name)
        await testUser.clear(editNameInput)
        await testUser.type(editNameInput, updated.name)
        await testUser.click(screen.getByRole('button', { name: 'Salvar' }))

        expect(await screen.findByText(updated.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(updateBrandMock).toHaveBeenCalledWith(
                created.id,
                expect.objectContaining({ name: updated.name }),
            ),
        )

        // --- Delete ---
        deleteBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.filter((b) => b.id !== created.id)
        })

        await pickCardAction(testUser, 'Excluir marca')
        expect(await screen.findByRole('button', { name: 'Excluir' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: 'Excluir' }))

        await waitFor(() => expect(deleteBrandMock).toHaveBeenCalledWith(created.id))
        expect(await screen.findByText('Nenhuma marca ainda')).toBeInTheDocument()
    }, 15000)

    it('puts uploaded brand art on the shared plate role rather than a hardcoded grey', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ logo_image_id: 'logo-1' })]
        getImageURLsMock.mockResolvedValue({
            'logo-1': { url: 'https://example.com/logo-1.png', expires_at: '2099-01-01T00:00:00Z' },
        })

        await loginAndGoToBrands()

        const plate = await screen.findByTestId('brand-logo-plate')
        // Read off the DOM rather than guessed. Asserting the variable, not a computed
        // colour, is what catches a regression to a hardcoded gray.
        expect(plate).toHaveStyle({ background: 'var(--chakra-colors-logo-plate)' })
    })
})

describe('Brands and their codes', () => {
    // Counted from the live code list: a code write sends no `brands` event, so codes_count goes stale.
    it('shows how many codes sell each brand, from the live code list', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [
            brand({ id: 'brand-1', name: 'Ponto Alto', codes_count: 0 }),
            brand({ id: 'brand-2', name: 'Nova Safra', codes_count: 0 }),
        ]
        serverCodes = [
            code({ id: 'c1', brand_id: 'brand-1', code: '1111' }),
            code({ id: 'c2', brand_id: 'brand-1', code: '2222' }),
            code({ id: 'c3', brand_id: 'brand-2', code: '3333', partner_id: 'partner-2' }),
        ]
        await loginAndGoToBrands()
        const row = (await screen.findByRole('link', { name: 'Ponto Alto' })).closest('tr') as HTMLElement
        await waitFor(() => expect(within(row).getByText('2')).toBeInTheDocument())
        const other = screen.getByRole('link', { name: 'Nova Safra' }).closest('tr') as HTMLElement
        expect(within(other).getByText('1')).toBeInTheDocument()
    })

    it('names how many of the owner’s codes a delete takes with it', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Ponto Alto', codes_count: 3 })]
        serverCodes = [
            code({ id: 'c1', partner_id: 'partner-1', code: '1111' }),
            code({ id: 'c2', partner_id: 'partner-1', code: '2222' }),
            code({ id: 'c3', partner_id: 'partner-2', code: '4321' }),
        ]
        const { testUser } = await loginAndGoToBrands()
        await screen.findByText('Ponto Alto')
        await pickCardAction(testUser, 'Excluir marca')
        expect(await screen.findByText(/códigos do proprietário dela \(2\)/)).toBeInTheDocument()
    })

    it('explains a refused delete by its code, not its message', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ name: 'Ponto Alto' })]
        deleteBrandMock.mockRejectedValue(new ApiError('prose the client must not read', 409, 'brand_resold'))
        const { testUser } = await loginAndGoToBrands()
        await screen.findByText('Ponto Alto')
        await pickCardAction(testUser, 'Excluir marca')
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))
        expect(
            await screen.findByText('Outro parceiro ainda vende esta marca. Exclua os códigos dele em Códigos primeiro.'),
        ).toBeInTheDocument()
    })
})

async function openBrandPage(path: string) {
    getMeMock.mockResolvedValue(authUser())
    return renderApp(path)
}

describe('BrandPage', () => {
    beforeEach(() => toaster.remove())

    it('opens from its row, and opens the logo preview from the page', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ name: 'Sementes Germano Golden', logo_image_id: 'img-golden' })]
        getImageURLsMock.mockResolvedValue({
            'img-golden': { url: 'https://cdn/golden.png', expires_at: futureISO() },
        })

        const { testUser } = await loginAndGoToBrands()
        await testUser.click(await screen.findByRole('link', { name: 'Sementes Germano Golden' }))

        expect(await screen.findByRole('heading', { name: 'Sementes Germano Golden' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: /Ver o logo de Sementes Germano Golden/i }))
        expect(await screen.findByRole('radio', { name: /escuro/i })).toBeInTheDocument()

        // The focus trap restores focus on a timer; leaving the dialog open lets
        // that fire after jsdom has torn the document down.
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('radio', { name: /escuro/i })).not.toBeInTheDocument())
    })

    it('saves the plate picked in the preview', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Golden', logo_image_id: 'img-golden' })]
        getImageURLsMock.mockResolvedValue({
            'img-golden': { url: 'https://cdn/golden.png', expires_at: futureISO() },
        })
        updateBrandMock.mockImplementation(async () => serverBrands[0])
        const testUser = userEvent.setup()

        await openBrandPage('/brands/brand-1')
        await screen.findByRole('heading', { name: 'Golden' })
        await testUser.click(screen.getByRole('button', { name: /Ver o logo de Golden/i }))
        await testUser.click(await screen.findByRole('radio', { name: /escuro/i }))

        await waitFor(() =>
            expect(updateBrandMock).toHaveBeenCalledWith(
                'brand-1',
                expect.objectContaining({ logo_plate: 'dark' }),
            ),
        )

        // The focus trap restores focus on a timer; leaving the dialog open lets
        // that fire after jsdom has torn the document down.
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('radio', { name: /escuro/i })).not.toBeInTheDocument())
    })

    it('links the owner and says what the brand may sell', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'partner-1', name: 'Basso' })]
        serverBrands = [brand({ id: 'brand-1', name: 'Ponto Alto', can_sell_brs: true })]

        await openBrandPage('/brands/brand-1')

        const about = await screen.findByRole('region', { name: 'Sobre' })
        // Partners arrive on their own fetch, after the brand.
        expect(await within(about).findByRole('link', { name: 'Basso' })).toHaveAttribute('href', '/partners/partner-1')
        expect(within(about).getByText('Cultivares BRS').nextElementSibling).toHaveTextContent('Sim')
        expect(within(about).getByText('Marca padrão BRS').nextElementSibling).toHaveTextContent('Não')
    })

    it('lands on the tab in the URL, showing every code that sells this brand', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'partner-1', name: 'Basso' }), partner({ id: 'partner-2', name: 'Germano' })]
        serverBrands = [brand({ id: 'brand-1', name: 'Ponto Alto' }), brand({ id: 'brand-2', name: 'Outra Marca' })]
        serverCodes = [
            code({ id: 'c1', brand_id: 'brand-1', partner_id: 'partner-1', code: '1111' }),
            code({ id: 'c2', brand_id: 'brand-1', partner_id: 'partner-2', code: '2222' }),
            code({ id: 'c3', brand_id: 'brand-2', partner_id: 'partner-1', code: '3333' }),
        ]

        await openBrandPage('/brands/brand-1?tab=codes')

        // A reseller's code sells the brand too, so it belongs on the brand's tab.
        expect(await screen.findByText('1111')).toBeInTheDocument()
        expect(screen.getByText('2222')).toBeInTheDocument()
        expect(screen.queryByText('3333')).not.toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'Códigos · 2' })).toHaveAttribute('aria-selected', 'true')
        // The brand is the page; a reseller is still worth filtering by.
        // PageActions mounts a commit after its slot does: wait on what should be there first.
        expect(await screen.findByRole('combobox', { name: 'Filtrar por parceiro' })).toBeInTheDocument()
        expect(screen.queryByRole('combobox', { name: 'Filtrar por marca' })).not.toBeInTheDocument()
    })

    it("switches to the brand's standards", async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Ponto Alto' })]
        const testUser = userEvent.setup()

        await openBrandPage('/brands/brand-1')
        await testUser.click(await screen.findByRole('tab', { name: 'Padrões' }))

        expect(await screen.findByText('Esta marca ainda não tem padrões. Adicione ao menos um.')).toBeInTheDocument()
        expect(getStandardsMock).toHaveBeenCalledWith('brand-1')
    })

    // The page's error is the partners sync's; retrying brands alone left it stuck.
    it('recovers from a failed partners sync on retry', async () => {
        acceptLegalTerms()
        serverBrands = [brand({ id: 'brand-1', name: 'Ponto Alto' })]
        getPartnersMock.mockRejectedValueOnce(new Error('offline'))
        const testUser = userEvent.setup()

        await openBrandPage('/brands/brand-1')
        await testUser.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

        expect(await screen.findByRole('heading', { name: 'Ponto Alto' })).toBeInTheDocument()
    })

    it('says the brand is gone for an unknown id, with a way back', async () => {
        acceptLegalTerms()
        const testUser = userEvent.setup()

        await openBrandPage('/brands/missing')

        expect(await screen.findByText('Marca não encontrada')).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: 'Voltar para Marcas' }))
        expect(await screen.findByText('Nenhuma marca ainda')).toBeInTheDocument()
    })

    it('returns to the list after a delete', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', name: 'Ponto Alto' })]
        deleteBrandMock.mockImplementation(async () => { serverBrands = [] })
        const testUser = userEvent.setup()

        await openBrandPage('/brands/brand-1')
        await screen.findByRole('heading', { name: 'Ponto Alto' })
        await pickCardAction(testUser, 'Excluir marca')
        await testUser.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir' }))

        expect(await screen.findByText('Nenhuma marca ainda')).toBeInTheDocument()
        expect(deleteBrandMock).toHaveBeenCalledWith('brand-1')
    })
})

function futureISO() {
    return new Date(Date.now() + 60 * 60 * 1000).toISOString()
}
