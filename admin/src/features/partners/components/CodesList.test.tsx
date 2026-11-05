import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, Brand, PartnerBrand } from '@/features/partners'
import { deleteCachedBrands, deleteCachedPartnerBrands, deleteCachedPartners } from '@/features/partners/storage'
import { ApiError } from '@/lib/api'
import { screen, userEvent, waitFor, fireEvent, within, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllBrandsMock,
    getAllPartnerBrandsMock,
    createPartnerBrandMock,
    deletePartnerBrandMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    getImageURLsMock,
    getPartnerBrandLoginAnalyticsMock,
    unlockPartnerBrandLoginMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllBrandsMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
    createPartnerBrandMock: vi.fn(),
    deletePartnerBrandMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    getImageURLsMock: vi.fn(),
    getPartnerBrandLoginAnalyticsMock: vi.fn(),
    unlockPartnerBrandLoginMock: vi.fn(),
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
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: createPartnerBrandMock,
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: deletePartnerBrandMock,
    suggestPartnerBrandCode: vi.fn().mockResolvedValue('0000'),
    getPartnerBrandLoginAnalytics: getPartnerBrandLoginAnalyticsMock,
    unlockPartnerBrandLogin: unlockPartnerBrandLoginMock,
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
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

beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    // O fake-indexeddb sobrevive ao teste: o provider pinta as linhas em cache do teste anterior antes da sincronização.
    await Promise.all([deleteCachedPartners(), deleteCachedBrands(), deleteCachedPartnerBrands()])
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

    // matchMedia largo: o layout compacto do cabeçalho é teste do próprio HeaderActionOverlay, e
    // estes fluxos precisam dos controles em linha.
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
async function loginAndGoToCodes() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const codesLink = await waitFor(() => {
        const el = document.querySelector('a[href="/codes"]')
        if (!el) throw new Error('codes nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(codesLink)

    // O título da página fica na app bar como texto, então restringe ao banner: a mesma palavra
    // também é rótulo de link da navegação.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Códigos')).toBeInTheDocument(),
    )

    return { container, testUser }
}


// As ações do card ficam atrás de um menu ⋮: abre-o e escolhe o item pelo nome.
async function pickCardAction(
    testUser: ReturnType<typeof userEvent.setup>,
    name: string | RegExp,
    triggerIndex = 0,
) {
    const triggers = await screen.findAllByRole('button', { name: 'Mais ações' })
    await testUser.click(triggers[triggerIndex])
    await testUser.click(await screen.findByRole('menuitem', { name }))
}

describe('CodesList', () => {
    function seed() {
        serverPartners = [
            partner({ id: 'p-bas', name: 'Basso', slug: 'basso' }),
            partner({ id: 'p-vet', name: 'Vetmais', slug: 'vetmais' }),
        ]
        serverBrands = [
            brand({ id: 'b-pa', partner_id: 'p-bas', name: 'Ponto Alto' }),
            brand({ id: 'b-ns', partner_id: 'p-bas', name: 'Nova Safra' }),
        ]
        serverCodes = [
            code({ id: 'c1', partner_id: 'p-bas', brand_id: 'b-pa', code: '1111', active_sessions: 3 }),
            code({ id: 'c2', partner_id: 'p-vet', brand_id: 'b-pa', code: '4321', active_sessions: 1 }),
            code({ id: 'c3', partner_id: 'p-bas', brand_id: 'b-ns', code: '2222', active_sessions: 0 }),
        ]
    }

    it('lists one row per code with its seller, brand, code and sessions', async () => {
        acceptLegalTerms()
        seed()
        await loginAndGoToCodes()
        // Restrito à linha: os selects de filtro têm os mesmos nomes como opções.
        const row = (await screen.findByText('4321')).closest('[data-testid="code-row"]') as HTMLElement
        expect(within(row).getByText('Vetmais')).toBeInTheDocument()
        expect(within(row).getByText('Ponto Alto')).toBeInTheDocument()
        expect(within(row).getByText('1 sessão ativa')).toBeInTheDocument()
        expect(screen.getAllByTestId('code-row')).toHaveLength(3)
    })

    it('orders rows by partner, then brand', async () => {
        acceptLegalTerms()
        seed()
        await loginAndGoToCodes()
        await screen.findByText('4321')
        const codes = screen.getAllByTestId('code-row').map((r) => within(r).getByText(/^\d{4}$/).textContent)
        expect(codes).toEqual(['2222', '1111', '4321'])
    })

    // Um código não tem página própria; o histórico de acesso é o que a linha abre.
    it("opens the code's access history from its row", async () => {
        acceptLegalTerms()
        seed()
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([])
        const { testUser } = await loginAndGoToCodes()
        await testUser.click(await screen.findByText('4321'))
        const dialog = await screen.findByRole('dialog')
        // Senão dois códigos do mesmo vendedor e marca teriam o mesmo título.
        expect(within(dialog).getByRole('heading', { name: 'Vetmais · Ponto Alto · 4321' })).toBeInTheDocument()
        await waitFor(() => expect(getPartnerBrandLoginAnalyticsMock).toHaveBeenCalledWith('c2'))

        // O focus trap devolve o foco num timer; deixar o diálogo aberto o faz disparar após a desmontagem.
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('invites the first code when there are none, with no pagination', async () => {
        acceptLegalTerms()
        await loginAndGoToCodes()

        expect(await screen.findByText('Nenhum código ainda')).toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Adicionar código' }).length).toBeGreaterThan(0)
    })

    it('tells a search that matched nothing apart from an empty list, and clears it', async () => {
        acceptLegalTerms()
        seed()
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('4321')

        await testUser.type(await screen.findByPlaceholderText('Buscar parceiro, marca ou código…'), 'zzz')

        expect(await screen.findByText('Nenhum resultado para a busca')).toBeInTheDocument()
        expect(screen.queryByText('Nenhum código ainda')).not.toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
        const empty = screen.getByText('Nenhum resultado para a busca').parentElement as HTMLElement
        await testUser.click(within(empty).getByRole('button', { name: 'Limpar busca' }))
        expect(await screen.findByText('4321')).toBeInTheDocument()
    })

    it('narrows to one brand from the brand filter', async () => {
        acceptLegalTerms()
        seed()
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('2222')
        await testUser.click(screen.getByRole('combobox', { name: 'Filtrar por marca' }))
        await testUser.click(await screen.findByRole('option', { name: 'Nova Safra', hidden: true }))
        await waitFor(() => expect(screen.queryByText('4321')).not.toBeInTheDocument())
        expect(screen.getByText('2222')).toBeInTheDocument()
    })

    it('warns that deleting ends every device at once', async () => {
        acceptLegalTerms()
        seed()
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('4321')
        await pickCardAction(testUser, 'Excluir código', 1)
        expect(
            await screen.findByText('Todo aparelho que usa este código sai do aplicativo na hora. Não dá para desfazer.'),
        ).toBeInTheDocument()
    })

    it('badges a test code and warns that deleting it deletes its history', async () => {
        acceptLegalTerms()
        seed()
        serverCodes[1] = { ...serverCodes[1], is_test: true }
        const { testUser } = await loginAndGoToCodes()
        const row = (await screen.findByText('4321')).closest('[data-testid="code-row"]') as HTMLElement
        expect(within(row).getByText('Teste')).toBeInTheDocument()
        expect(screen.getAllByText('Teste')).toHaveLength(1)
        await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
        await testUser.click(await screen.findByRole('menuitem', { name: 'Excluir código' }))
        expect(
            await screen.findByText('Todo aparelho que usa este código sai do aplicativo na hora, e as negociações e o uso que ele registrou são excluídos. Não dá para desfazer.'),
        ).toBeInTheDocument()
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    })

    // Um código de teste só entra quando o staff o libera, e seus logins não são guardados para mostrar.
    it('offers a test code one sign-in instead of its access history', async () => {
        acceptLegalTerms()
        seed()
        serverCodes[1] = { ...serverCodes[1], is_test: true }
        unlockPartnerBrandLoginMock.mockResolvedValue({ unlocked_until: '2026-10-19T17:42:00Z' })
        const { testUser } = await loginAndGoToCodes()
        const row = (await screen.findByText('4321')).closest('[data-testid="code-row"]') as HTMLElement
        await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
        expect(screen.queryByRole('menuitem', { name: 'Ver acessos do código' })).not.toBeInTheDocument()
        await testUser.click(await screen.findByRole('menuitem', { name: 'Liberar um acesso' }))
        await waitFor(() => expect(unlockPartnerBrandLoginMock).toHaveBeenCalledWith('c2'))
        expect(await screen.findByText(/^Código 4321 liberado até \d{2}:\d{2}$/)).toBeInTheDocument()

        await testUser.click(within(row).getByText('4321'))
        expect(await screen.findByLabelText('Código de teste')).toBeChecked()
        expect(getPartnerBrandLoginAnalyticsMock).not.toHaveBeenCalled()
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('narrows to one seller from the partner filter', async () => {
        acceptLegalTerms()
        seed()
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('2222')
        await testUser.click(screen.getByRole('combobox', { name: 'Filtrar por parceiro' }))
        await testUser.click(await screen.findByRole('option', { name: 'Vetmais', hidden: true }))
        await waitFor(() => expect(screen.queryByText('1111')).not.toBeInTheDocument())
        expect(screen.queryByText('2222')).not.toBeInTheDocument()
        expect(screen.getByText('4321')).toBeInTheDocument()
        expect(screen.getAllByTestId('code-row')).toHaveLength(1)
    })

    it('deletes the confirmed code by its id', async () => {
        acceptLegalTerms()
        seed()
        deletePartnerBrandMock.mockResolvedValue(undefined)
        const { testUser } = await loginAndGoToCodes()
        const row = (await screen.findByText('4321')).closest('[data-testid="code-row"]') as HTMLElement
        await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
        await testUser.click(await screen.findByRole('menuitem', { name: 'Excluir código' }))
        await testUser.click(await screen.findByRole('button', { name: 'Excluir código' }))
        await waitFor(() => expect(deletePartnerBrandMock).toHaveBeenCalledWith('c2'))
        await waitFor(() => expect(screen.queryByText('4321')).not.toBeInTheDocument())
    })

    it.each([
        ['partner_brand_exists', 'Este parceiro já tem um código para esta marca.'],
        ['brand_code_unavailable', 'Este código já está em uso. Escolha outro.'],
    ])('explains a refused create by its code: %s', async (errorCode, message) => {
        acceptLegalTerms()
        seed()
        createPartnerBrandMock.mockRejectedValue(new ApiError('prose the client must not read', 409, errorCode))
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('4321')
        await testUser.click((await screen.findByText('Adicionar código')).closest('button') as HTMLButtonElement)
        await screen.findByDisplayValue('0000')
        const [partnerPicker, brandPicker] = within(screen.getByRole('dialog')).getAllByRole('combobox')
        await testUser.click(partnerPicker)
        await testUser.click(await screen.findByRole('option', { name: 'Vetmais', hidden: true }))
        await testUser.click(brandPicker)
        await testUser.click(await screen.findByRole('option', { name: 'Ponto Alto', hidden: true }))
        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))
        expect(await screen.findByText(message)).toBeInTheDocument()
    })
})
