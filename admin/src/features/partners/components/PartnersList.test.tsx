import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, Brand, PartnerBrand } from '@/features/partners'
import { ApiError } from '@/lib/api'
import { toaster } from '@/components/ui'
import { screen, userEvent, waitFor, within, fireEvent, loginAs, acceptLegalTerms, renderApp } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    createPartnerMock,
    updatePartnerMock,
    deletePartnerMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    getImageURLsMock,
    getAllBrandsMock,
    getAllPartnerBrandsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    createPartnerMock: vi.fn(),
    updatePartnerMock: vi.fn(),
    deletePartnerMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    getImageURLsMock: vi.fn(),
    getAllBrandsMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    // getMe roda na montagem e a cada troca de rota, então precisa continuar resolvendo.
    getMe: getMeMock,
}))

// Os três providers fazem bootstrap assim que isAuthenticated vira. Os stubs de marca vão
// junto porque o barrel é importado inteiro.
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: createPartnerMock,
    updatePartner: updatePartnerMock,
    deletePartner: deletePartnerMock,
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: vi.fn(),
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: vi.fn(),
    suggestPartnerBrandCode: vi.fn(),
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
    getAllBrands: getAllBrandsMock,
    getBrandByID: vi.fn(),
    createBrand: vi.fn(),
    updateBrand: vi.fn(),
    deleteBrand: vi.fn(),
    getPartnerBrandLoginAnalytics: vi.fn(),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))
vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn().mockResolvedValue({ url: '', expires_at: '' }),
    getImageURLs: (ids: string[]) => getImageURLsMock(ids),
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

// logo_image_id: '' é seguro aqui: useImageURL/useImageURLs ignoram id falsy e nunca buscam.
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

function brand(id: string, partnerId: string): Brand {
    return {
        id, partner_id: partnerId, name: id, logo_image_id: '', can_sell_brs: false,
        is_default_brs_brand: false, codes_count: 0, created_at: '', updated_at: '',
    }
}

function code(id: string, partnerId: string, brandId: string, value = '1234'): PartnerBrand {
    return { id, partner_id: partnerId, brand_id: brandId, code: value, is_test: false, active_sessions: 0, created_at: '', updated_at: '' }
}

async function loginToPartners() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())
    return loginAs()
}

// O refetch sem espera correria contra um mock estático e apagaria o card novo, então os mocks
// de mutação mantêm este array de servidor em memória sincronizado.
let serverPartners: PartnerResponse[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
    getImageURLsMock.mockResolvedValue({})
    getAllBrandsMock.mockResolvedValue([])
    getAllPartnerBrandsMock.mockResolvedValue([])
})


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

// Desativar desconecta todo vendedor, então pergunta antes; o botão do diálogo repete o verbo.
async function deactivate(testUser: ReturnType<typeof userEvent.setup>) {
    await pickCardAction(testUser, 'Desativar')
    await testUser.click(await screen.findByRole('button', { name: 'Desativar' }))
}

describe('PartnersList flow', () => {
    it('renders an empty partners list after login', async () => {
        acceptLegalTerms()

        await loginToPartners()

        expect(await screen.findByText('Nenhum parceiro ainda')).toBeInTheDocument()
    })

    it('marks an inactive partner with a filled chip and a dimmed info block', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', name: 'Active Seeds', is_active: true })
        const inactivePartner = partner({ id: 'partner-inactive', name: 'Inactive Seeds', is_active: false })
        serverPartners = [inactivePartner, activePartner]

        await loginToPartners()

        const inactiveChip = await screen.findByTestId(`partner-status-${inactivePartner.id}`)
        expect(inactiveChip).toHaveTextContent('Inativo')
        expect(screen.getByTestId(`partner-info-${inactivePartner.id}`)).toHaveStyle({ opacity: '0.6' })
        expect(screen.getByTestId(`partner-info-${activePartner.id}`)).not.toHaveStyle({ opacity: '0.6' })
    })

    // Uma sequência CRUD completa por diálogos estoura o padrão de 5000ms no runner do CI.
    it('runs a full create -> update -> delete cycle on a partner', async () => {
        acceptLegalTerms()

        const created = partner()
        createPartnerMock.mockImplementation(async () => {
            serverPartners = [...serverPartners, created]
            return created
        })

        await loginToPartners()
        const testUser = userEvent.setup()

        // PartnersList mostra um skeleton LoadingState no lugar da barra e da lista até a sincronização
        // de bootstrap (getPartners mockado) resolver.
        await screen.findByText('Nenhum parceiro ainda')

        // O rótulo some no breakpoint base do jsdom, então o nome acessível fica vazio: acha o texto e
        // clica no botão ancestral.
        await testUser.click((await screen.findAllByRole('button', { name: 'Adicionar parceiro' }))[0])

        const nameInput = await screen.findByPlaceholderText('Nome do parceiro')
        await testUser.type(nameInput, created.name)

        const fileInput = (nameInput.closest('[role="dialog"]') as HTMLElement).querySelector('input[type="file"]') as HTMLInputElement
        const logoFile = new File(['logo-bytes'], 'logo.png', { type: 'image/png' })
        fireEvent.change(fileInput, { target: { files: [logoFile] } })

        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))

        expect(await screen.findByText(created.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(createPartnerMock).toHaveBeenCalledWith(
                expect.objectContaining({ name: created.name, slug: created.slug, logo: logoFile }),
            ),
        )

        const updated = { ...created, name: 'Acme Seeds Renamed' }
        updatePartnerMock.mockImplementation(async () => {
            serverPartners = serverPartners.map((p) => (p.id === created.id ? updated : p))
            return updated
        })

        await pickCardAction(testUser, 'Editar')

        const editNameInput = await screen.findByDisplayValue(created.name)
        await testUser.clear(editNameInput)
        await testUser.type(editNameInput, updated.name)
        await testUser.click(screen.getByRole('button', { name: 'Salvar' }))

        expect(await screen.findByText(updated.name)).toBeInTheDocument()
        expect(screen.queryByText(created.name)).not.toBeInTheDocument()
        await waitFor(() =>
            expect(updatePartnerMock).toHaveBeenCalledWith(
                created.id,
                expect.objectContaining({ name: updated.name }),
            ),
        )

        deletePartnerMock.mockImplementation(async () => {
            serverPartners = serverPartners.filter((p) => p.id !== created.id)
        })

        await pickCardAction(testUser, 'Excluir parceiro')
        expect(await screen.findByRole('button', { name: 'Excluir' })).toBeInTheDocument()

        await testUser.click(screen.getByRole('button', { name: 'Excluir' }))

        await waitFor(() => expect(deletePartnerMock).toHaveBeenCalledWith(created.id))
        expect(screen.queryByText(updated.name)).not.toBeInTheDocument()
        expect(await screen.findByText('Nenhum parceiro ainda')).toBeInTheDocument()
    }, 15000)

    it('flips the status chip immediately, before the write resolves', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]

        let resolveUpdate: (v: PartnerResponse) => void = () => {}
        updatePartnerMock.mockImplementation(
            () => new Promise<PartnerResponse>((resolve) => { resolveUpdate = resolve }),
        )

        await loginToPartners()
        const testUser = userEvent.setup()

        await deactivate(testUser)

        expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Inativo')

        // Deixa a gravação em andamento assentar para não vazar no próximo teste.
        resolveUpdate!({ ...activePartner, is_active: false })
        await waitFor(() => expect(updatePartnerMock).toHaveBeenCalled())
    })

    it('reverts the chip when the write fails', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]
        updatePartnerMock.mockRejectedValue(new Error('nope'))

        await loginToPartners()
        const testUser = userEvent.setup()

        await deactivate(testUser)

        await waitFor(() => {
            expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Ativo')
        })
    })

    it('ignores a second click while the write is in flight', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]

        let resolveUpdate: (v: PartnerResponse) => void = () => {}
        updatePartnerMock.mockImplementation(
            () => new Promise<PartnerResponse>((resolve) => { resolveUpdate = resolve }),
        )

        await loginToPartners()
        const testUser = userEvent.setup()

        await deactivate(testUser)

        // Vira "Ativar" de forma otimista e fica desabilitado até a gravação assentar, o que impede uma
        // segunda requisição.
        await testUser.click((await screen.findAllByRole('button', { name: 'Mais ações' }))[0])
        expect(await screen.findByRole('menuitem', { name: 'Ativar' })).toHaveAttribute('data-disabled')

        expect(updatePartnerMock).toHaveBeenCalledTimes(1)
        resolveUpdate!({ ...activePartner, is_active: false })
        await waitFor(() => expect(updatePartnerMock).toHaveBeenCalledTimes(1))
    })

    it('drops the optimistic status once the write lands, so a later server change shows', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]
        updatePartnerMock.mockImplementation(async (id: string, data: Partial<PartnerResponse>) => {
            const updatedPartner = { ...activePartner, ...data }
            serverPartners = serverPartners.map((p) => (p.id === id ? updatedPartner : p))
            return updatedPartner
        })

        await loginToPartners()
        const testUser = userEvent.setup()

        await deactivate(testUser)
        await waitFor(() => expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Inativo'))

        // Outro membro do staff o reativa; o salvamento da edição abaixo traz essa linha de volta.
        updatePartnerMock.mockImplementation(async () => {
            const reactivated = { ...activePartner, name: 'Renamed Seeds', is_active: true }
            serverPartners = [reactivated]
            return reactivated
        })
        await pickCardAction(testUser, 'Editar')
        const nameInput = await screen.findByDisplayValue(activePartner.name)
        await testUser.clear(nameInput)
        await testUser.type(nameInput, 'Renamed Seeds')
        await testUser.click(screen.getByRole('button', { name: 'Salvar' }))

        expect(await screen.findByText('Renamed Seeds')).toBeInTheDocument()
        await waitFor(() => expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Ativo'))
        expect(screen.getByTestId(`partner-status-${activePartner.id}`)).not.toHaveTextContent('Inativo')
    })

    it('does not refetch the whole list after a toggle', async () => {
        acceptLegalTerms()

        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]
        updatePartnerMock.mockImplementation(async (id: string, data: Partial<PartnerResponse>) => {
            const updatedPartner = { ...activePartner, ...data }
            serverPartners = serverPartners.map((p) => (p.id === id ? updatedPartner : p))
            return updatedPartner
        })

        await loginToPartners()
        const testUser = userEvent.setup()

        // Aqui getPartners só é chamado na sincronização de bootstrap: uma segunda chamada
        // significaria que o refetch() removido voltou. O card só existe depois dela.
        await screen.findByText(activePartner.name)
        getPartnersMock.mockClear()

        await deactivate(testUser)

        await waitFor(() => expect(screen.getAllByText(/inativo/i).length).toBeGreaterThan(0))
        expect(getPartnersMock).not.toHaveBeenCalled()
    })
})

describe('PartnersList deactivation', () => {
    beforeEach(() => toaster.remove())

    it('asks before deactivating, naming the sign-out, and sends nothing until confirmed', async () => {
        acceptLegalTerms()
        const activePartner = partner({ id: 'partner-active', is_active: true })
        serverPartners = [activePartner]
        updatePartnerMock.mockImplementation(async (_id: string, data: Partial<PartnerResponse>) => ({ ...activePartner, ...data }))
        await loginToPartners()
        const testUser = userEvent.setup()

        await pickCardAction(testUser, 'Desativar')
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Os vendedores deste parceiro saem do aplicativo na hora.')).toBeInTheDocument()
        expect(updatePartnerMock).not.toHaveBeenCalled()
        expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Ativo')

        await testUser.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(updatePartnerMock).not.toHaveBeenCalled()

        await deactivate(testUser)
        await waitFor(() => expect(updatePartnerMock).toHaveBeenCalledWith(activePartner.id, { is_active: false }))
    })

    it('reactivates in one tap, with no dialog', async () => {
        acceptLegalTerms()
        const inactivePartner = partner({ id: 'partner-off', is_active: false })
        serverPartners = [inactivePartner]
        updatePartnerMock.mockImplementation(async (_id: string, data: Partial<PartnerResponse>) => ({ ...inactivePartner, ...data }))
        await loginToPartners()
        const testUser = userEvent.setup()

        await pickCardAction(testUser, 'Ativar')

        await waitFor(() => expect(updatePartnerMock).toHaveBeenCalledWith(inactivePartner.id, { is_active: true }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})

describe('PartnersList empty states', () => {
    it('invites the first partner when there are none, with no pagination', async () => {
        acceptLegalTerms()
        await loginToPartners()
        const testUser = userEvent.setup()

        expect(await screen.findByText('Nenhum parceiro ainda')).toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Próxima' })).not.toBeInTheDocument()

        // A ação de criar da página e a do estado vazio são o mesmo handler.
        const buttons = screen.getAllByRole('button', { name: 'Adicionar parceiro' })
        await testUser.click(buttons[buttons.length - 1])
        expect(await screen.findByRole('dialog')).toBeInTheDocument()
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('tells a search that matched nothing apart from an empty list, and clears it', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ name: 'Basso' })]
        await loginToPartners()
        const testUser = userEvent.setup()
        await screen.findByText('Basso')

        // Abaixo de md a busca fica atrás do ícone.
        await testUser.click(await screen.findByRole('button', { name: 'Buscar parceiro…' }))
        await testUser.type(await screen.findByPlaceholderText('Buscar parceiro…'), 'zzz')

        expect(await screen.findByText('Nenhum resultado para a busca')).toBeInTheDocument()
        expect(screen.queryByText('Nenhum parceiro ainda')).not.toBeInTheDocument()
        expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()

        const empty = screen.getByText('Nenhum resultado para a busca').parentElement as HTMLElement
        await testUser.click(within(empty).getByRole('button', { name: 'Limpar busca' }))
        expect(await screen.findByText('Basso')).toBeInTheDocument()
    })
})

// O fallback antigo apontava <img src> para ui-avatars.com enquanto a URL real resolvia, então
// todo card pintava o avatar de um estranho e depois trocava.
describe('PartnersList logo states', () => {
    it('never requests a third-party avatar', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p-third-party', logo_image_id: 'img-third-party' })]
        getImageURLsMock.mockResolvedValue({
            'img-third-party': { url: 'https://cdn/logo.png', expires_at: futureISO() },
        })

        await loginToPartners()
        await waitFor(() => expect(document.querySelector('img[src="https://cdn/logo.png"]')).not.toBeNull())

        for (const img of document.querySelectorAll('img')) {
            expect(img.getAttribute('src') ?? '').not.toContain('ui-avatars.com')
        }
    })

    it('holds a skeleton instead of an image while the logo resolves', async () => {
        acceptLegalTerms()
        let settle: (value: Record<string, { url: string; expires_at: string }>) => void = () => { }
        getImageURLsMock.mockReturnValue(new Promise((resolve) => { settle = resolve }))
        serverPartners = [partner({ id: 'p-pending', name: 'Pending Seeds', logo_image_id: 'img-pending' })]

        await loginToPartners()

        expect(await screen.findByText('Pending Seeds')).toBeInTheDocument()
        expect(document.querySelector('img[src="https://cdn/pending.png"]')).toBeNull()

        settle({ 'img-pending': { url: 'https://cdn/pending.png', expires_at: futureISO() } })

        await waitFor(() => expect(document.querySelector('img[src="https://cdn/pending.png"]')).not.toBeNull())
    })

    it('falls back without an image when the logo cannot be resolved', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p-missing', name: 'Missing Seeds', logo_image_id: 'img-missing' })]
        getImageURLsMock.mockResolvedValue({})

        await loginToPartners()

        expect(await screen.findByText('Missing Seeds')).toBeInTheDocument()
        await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(0))
    })
})

describe('Partners, their brands and their codes', () => {
    // Dois toasts de recusa de exclusão seguidos: o do primeiro tiraria o segundo da tela.
    beforeEach(() => toaster.remove())

    it('explains why a partner whose brand is resold cannot be deleted', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ name: 'Basso' })]
        deletePartnerMock.mockRejectedValue(new ApiError('prose the client must not read', 409, 'brand_resold'))
        await loginToPartners()
        const testUser = userEvent.setup()
        await screen.findByText('Basso')
        await pickCardAction(testUser, 'Excluir parceiro')
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))
        expect(
            await screen.findByText('Outro parceiro ainda vende uma marca deste parceiro. Exclua os códigos dele em Códigos primeiro.'),
        ).toBeInTheDocument()
    })

    it('explains why a partner in the footer cannot be deleted', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ name: 'Basso' })]
        deletePartnerMock.mockRejectedValue(new ApiError('prose the client must not read', 409, 'partner_in_footer'))
        await loginToPartners()
        const testUser = userEvent.setup()
        await screen.findByText('Basso')
        await pickCardAction(testUser, 'Excluir parceiro')
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))
        expect(
            await screen.findByText('Este parceiro aparece no rodapé. Remova-o em Rodapé primeiro.'),
        ).toBeInTheDocument()
    })

    it('shows owned brands and codes held, separately', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p1', name: 'Basso' }), partner({ id: 'p2', name: 'Germano' })]
        getAllBrandsMock.mockResolvedValue([brand('b1', 'p1'), brand('b2', 'p1'), brand('b3', 'p2')])
        getAllPartnerBrandsMock.mockResolvedValue([code('c1', 'p1', 'b3'), code('c2', 'p1', 'b3'), code('c3', 'p2', 'b1')])
        await loginToPartners()
        await screen.findByText('Basso')
        // Marcas e códigos chegam em requisições separadas, então cada contagem espera a sua.
        expect(await screen.findByText('2 marcas')).toBeInTheDocument()
        expect(screen.getByText('1 marca')).toBeInTheDocument()
        expect(await screen.findByText('2 códigos')).toBeInTheDocument()
        expect(screen.getByText('1 código')).toBeInTheDocument()
    })

    // As contagens da própria lista de parceiros só atualizam com evento `partners`, que gravar um código nunca envia.
    it('counts from the live brand and code lists, not the partner list metadata', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p1', name: 'Basso', metadata: { brandsCount: 0, codesCount: 0 } })]
        getAllBrandsMock.mockResolvedValue([brand('b1', 'p1')])
        getAllPartnerBrandsMock.mockResolvedValue([code('c1', 'p1', 'b1')])
        await loginToPartners()
        await screen.findByText('Basso')
        await waitFor(() => expect(screen.getByText('1 código')).toBeInTheDocument())
        await waitFor(() => expect(screen.getByText('1 marca')).toBeInTheDocument())
    })
})

describe('PartnersList order', () => {
    it('lists active partners first, each group by name', async () => {
        acceptLegalTerms()
        serverPartners = [
            partner({ id: 'p-z', name: 'Zeta Seeds' }),
            partner({ id: 'p-off', name: 'Alfa Seeds', is_active: false }),
            partner({ id: 'p-b', name: 'Beta Seeds' }),
        ]
        await loginToPartners()
        await screen.findByText('Zeta Seeds')

        const names = screen.getAllByRole('link').map((a) => a.textContent).filter((n) => n?.endsWith('Seeds'))
        expect(names).toEqual(['Beta Seeds', 'Zeta Seeds', 'Alfa Seeds'])
    })
})

async function openPartnerPage(path: string) {
    getMeMock.mockResolvedValue(authUser())
    return renderApp(path)
}

describe('PartnerPage', () => {
    beforeEach(() => toaster.remove())

    it('opens from its row, and opens the logo preview from the page', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p-1', name: 'Sementes Germano', logo_image_id: 'img-germano' })]
        getImageURLsMock.mockResolvedValue({
            'img-germano': { url: 'https://cdn/germano.png', expires_at: futureISO() },
        })

        const testUser = userEvent.setup()
        await loginToPartners()
        await testUser.click(await screen.findByRole('link', { name: 'Sementes Germano' }))

        expect(await screen.findByRole('heading', { name: 'Sementes Germano' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: /Ver o logo de Sementes Germano/i }))
        expect(await screen.findByRole('radio', { name: /escuro/i })).toBeInTheDocument()

        // O focus trap devolve o foco num timer; deixar o diálogo aberto o faz disparar depois que o
        // jsdom desmontou o documento.
        await testUser.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('radio', { name: /escuro/i })).not.toBeInTheDocument())
    })

    it('lands on the tab in the URL, showing only the codes this partner sells', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p1', name: 'Basso' }), partner({ id: 'p2', name: 'Germano' })]
        getAllBrandsMock.mockResolvedValue([brand('b1', 'p1'), brand('b3', 'p2')])
        getAllPartnerBrandsMock.mockResolvedValue([code('c1', 'p1', 'b3', '1111'), code('c3', 'p2', 'b1', '3333')])

        await openPartnerPage('/partners/p1?tab=codes')

        expect(await screen.findByText('1111')).toBeInTheDocument()
        expect(screen.queryByText('3333')).not.toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'Códigos · 1' })).toHaveAttribute('aria-selected', 'true')
        // O parceiro é a página: um filtro que escolhesse outro a contradiria.
        // PageActions monta um commit depois do slot: espere primeiro pelo que deve estar lá.
        expect(await screen.findByRole('combobox', { name: 'Filtrar por marca' })).toBeInTheDocument()
        expect(screen.queryByRole('combobox', { name: 'Filtrar por parceiro' })).not.toBeInTheDocument()
    })

    it('switches to the brands this partner owns', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p1', name: 'Basso' }), partner({ id: 'p2', name: 'Germano' })]
        getAllBrandsMock.mockResolvedValue([brand('Ponto Alto', 'p1'), brand('Outra Marca', 'p2')])
        const testUser = userEvent.setup()

        await openPartnerPage('/partners/p1')
        await testUser.click(await screen.findByRole('tab', { name: 'Marcas · 1' }))

        expect(await screen.findByText('Ponto Alto')).toBeInTheDocument()
        expect(screen.queryByText('Outra Marca')).not.toBeInTheDocument()
    })

    it('says the partner is gone for an unknown id, with a way back', async () => {
        acceptLegalTerms()
        const testUser = userEvent.setup()

        await openPartnerPage('/partners/missing')

        expect(await screen.findByText('Parceiro não encontrado')).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: 'Voltar para Parceiros' }))
        expect(await screen.findByText('Nenhum parceiro ainda')).toBeInTheDocument()
    })

    it('returns to the list after a delete', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ id: 'p1', name: 'Basso' })]
        deletePartnerMock.mockImplementation(async () => { serverPartners = [] })
        const testUser = userEvent.setup()

        await openPartnerPage('/partners/p1')
        await screen.findByRole('heading', { name: 'Basso' })
        await pickCardAction(testUser, 'Excluir parceiro')
        await testUser.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir' }))

        expect(await screen.findByText('Nenhum parceiro ainda')).toBeInTheDocument()
        expect(deletePartnerMock).toHaveBeenCalledWith('p1')
    })
})

function futureISO() {
    return new Date(Date.now() + 60 * 60 * 1000).toISOString()
}

// Por último: os testes de toggle abrem um menu de card sem esperar a sincronização, e depois deste teste essa corrida perde.
describe('PartnersList edit clears', () => {
    it('sends a cleared website and description so the API can drop them', async () => {
        acceptLegalTerms()

        const saved = partner({ website_url: 'https://acme.com.br', description: 'Sementes' })
        serverPartners = [saved]
        const cleared = { ...saved, website_url: undefined, description: undefined }
        updatePartnerMock.mockImplementation(async () => {
            serverPartners = [cleared]
            return cleared
        })

        await loginToPartners()
        const testUser = userEvent.setup()

        // Espera a linha sincronizada: um menu aberto antes do re-render da sincronização nunca abre.
        await screen.findByRole('link', { name: 'Acme Seeds' })
        await pickCardAction(testUser, 'Editar')
        await testUser.clear(await screen.findByDisplayValue('https://acme.com.br'))
        await testUser.clear(screen.getByDisplayValue('Sementes'))
        await testUser.click(screen.getByRole('button', { name: 'Salvar' }))

        await waitFor(() =>
            expect(updatePartnerMock).toHaveBeenCalledWith(
                saved.id,
                expect.objectContaining({ website_url: '', description: '' }),
            ),
        )
        // Deixa o diálogo fechar para o focus trap não vazar no próximo teste.
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
})

describe('PartnersList failed save', () => {
    // O toaster é singleton de módulo: toasts de testes anteriores do arquivo tirariam este da tela.
    beforeEach(() => toaster.remove())

    it('keeps the dialog open with the input and toasts the slug conflict once, by code', async () => {
        acceptLegalTerms()
        // A mensagem difere de propósito do texto atual da API: só o código pode decidir o texto.
        createPartnerMock.mockRejectedValue(new ApiError('reworded prose', 409, 'slug_unavailable'))

        await loginToPartners()
        const testUser = userEvent.setup()
        await screen.findByText('Nenhum parceiro ainda')

        await testUser.click((await screen.findAllByRole('button', { name: 'Adicionar parceiro' }))[0])
        const nameInput = await screen.findByPlaceholderText('Nome do parceiro')
        await testUser.type(nameInput, 'Acme Seeds')
        const fileInput = (nameInput.closest('[role="dialog"]') as HTMLElement).querySelector('input[type="file"]') as HTMLInputElement
        fireEvent.change(fileInput, { target: { files: [new File(['logo-bytes'], 'logo.png', { type: 'image/png' })] } })
        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createPartnerMock).toHaveBeenCalledTimes(1))
        expect(await screen.findAllByText('Outro parceiro já usa este identificador. Mude o nome.')).toHaveLength(1)
        expect(screen.getByPlaceholderText('Nome do parceiro')).toHaveValue('Acme Seeds')
        expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
})
