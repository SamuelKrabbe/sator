import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { CultivarResponse } from '@/features/cultivars'
import { screen, waitFor, within, loginAs, acceptLegalTerms, userEvent, fireEvent } from '@/test/utils'
import { pt } from '@/i18n/translations/pt'
import { toaster } from '@/components/ui'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getUsersMock,
    getCultivarsWithDetailsMock,
    getCultivarSpeciesMock,
    createCultivarMock,
    updateCultivarMock,
    deleteCultivarMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getUsersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getCultivarSpeciesMock: vi.fn(),
    createCultivarMock: vi.fn(),
    updateCultivarMock: vi.fn(),
    deleteCultivarMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    // getMe roda na montagem e a cada troca de rota, então precisa continuar resolvível.
    getMe: getMeMock,
}))

// Os três providers fazem bootstrap assim que isAuthenticated vira, em qualquer rota, então todo
// render autenticado precisa dos três mockados.
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
    getAllBrands: vi.fn().mockResolvedValue([]),
    getBrandByID: vi.fn(),
    createBrand: vi.fn(),
    updateBrand: vi.fn(),
    deleteBrand: vi.fn(),
    getPartnerBrandLoginAnalytics: vi.fn(),
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
    getCultivarSpecies: getCultivarSpeciesMock,
    createCultivar: createCultivarMock,
    updateCultivar: updateCultivarMock,
    deleteCultivar: deleteCultivarMock,
    createCultivarDetails: vi.fn(),
    updateCultivarDetails: vi.fn(),
    deleteCultivarDetails: vi.fn(),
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

function cultivar(overrides: Partial<CultivarResponse> = {}): CultivarResponse {
    return {
        id: 'cult-1',
        name: 'Xaraes',
        created_by: 'user-1',
        updated_by: 'user-1',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
        ...overrides,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getCultivarSpeciesMock.mockResolvedValue([])
})

// matchMedia está fixado estreito, onde o overlay esconde estes controles atrás de um ícone:
// force o ramo largo ou o filtro e a busca nunca montam.
function mockWide() {
    return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    } as unknown as MediaQueryList))
}

// Navega por href porque os links do MobileNav são âncoras; a busca tenta de novo porque o
// MobileNav não está montado no instante em que loginAs resolve.
async function loginAndGoToCultivars() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const cultivarsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/cultivars"]')
        if (!el) throw new Error('cultivars nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(cultivarsLink)

    // O título da página fica na app bar como texto, então a busca se limita ao banner: a mesma
    // palavra também é rótulo de link de navegação.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Cultivares')).toBeInTheDocument(),
    )

    return { container, testUser }
}

// A dica de BRS é um popover com role="dialog" também, e os dois fazem portal para o body.
async function findFormDialog(): Promise<HTMLElement> {
    // A ação de linha abre o diálogo só depois que o menu termina de fechar.
    return waitFor(() => {
        const dialog = screen.getAllByRole('dialog', { hidden: true }).find((el) => el.dataset.scope === 'dialog')
        if (!dialog) throw new Error('form dialog not rendered')
        return dialog
    })
}

function getTable() {
    return screen.getByRole('table', { hidden: true })
}

// Editar e Excluir ficam no menu ⋮ de cada linha: abre-o e escolhe o item pelo nome.
async function pickRowAction(
    testUser: ReturnType<typeof userEvent.setup>,
    scope: HTMLElement,
    name: string,
) {
    await testUser.click(within(scope).getByRole('button', { name: 'Mais ações', hidden: true }))
    await testUser.click(await screen.findByRole('menuitem', { name }))
}

describe('CultivarsTable flow', () => {
    // A lista tem um layout por vez: o largo renderiza a tabela.
    let matchMediaSpy: ReturnType<typeof mockWide>

    beforeEach(() => {
        matchMediaSpy = mockWide()
    })

    afterEach(() => {
        matchMediaSpy.mockRestore()
    })

    it('renders the table with the seeded cultivars', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar(), details: null }])

        await loginAndGoToCultivars()

        // O título do header chega antes de o fetch resolver, então não indica mais que o skeleton
        // foi substituído.
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Xaraes')).toBeInTheDocument())
    })

    it('puts the file menu in the toolbar before Criar', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar(), details: null }])

        await loginAndGoToCultivars()
        await waitFor(() => getTable())

        const menu = await screen.findByRole('button', { name: pt.detailsTransfer.menuLabel })
        const create = screen.getByRole('button', { name: pt.cultivars.addButton })
        expect(menu.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('opens the record page from a table row, with no separate details button', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar({ name: 'Xaraes' }), details: null }])

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        const row = (await within(table).findByText('Xaraes')).closest('tr') as HTMLTableRowElement

        expect(within(row).queryByRole('button', { name: 'Detalhes' })).not.toBeInTheDocument()
        await testUser.click(row)
        expect(await screen.findByRole('heading', { name: 'Xaraes' })).toBeInTheDocument()
    })

    it('shows the empty state when there are no cultivars', async () => {
        acceptLegalTerms()

        await loginAndGoToCultivars()

        // O título do header chega antes de o fetch resolver, e o estado vazio não renderiza tabela
        // para limitar as buscas.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())
    })

    it('renders exactly one empty state when no cultivars match', async () => {
        acceptLegalTerms()

        await loginAndGoToCultivars()

        expect(await screen.findAllByText(pt.cultivars.emptyState)).toHaveLength(1)
    })

    // Um ciclo CRUD inteiro por diálogos passa do padrão de 5000ms no runner do CI.
    it('runs a full create -> update -> delete cycle', async () => {
        acceptLegalTerms()
        const { testUser } = await loginAndGoToCultivars()

        // Sem tabela enquanto a lista está vazia, então não há onde limitar a busca.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())

        const created = cultivar({ id: 'cult-new', name: 'Marandu' })
        createCultivarMock.mockResolvedValue(created)

        const addButton = await screen.findByRole('button', { name: 'Adicionar cultivar' })
        await testUser.click(addButton)

        const dialog = await findFormDialog()
        await testUser.type(within(dialog).getByPlaceholderText('Nome da cultivar'), 'Marandu')
        await testUser.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createCultivarMock).toHaveBeenCalledWith({
            name: 'Marandu',
            is_brs: false,
        }))
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        const updated = { ...created, name: 'Marandu Atualizada' }
        updateCultivarMock.mockResolvedValue(updated)

        const row = within(table).getByText('Marandu').closest('tr') as HTMLTableRowElement
        await pickRowAction(testUser, row, 'Editar')

        const editDialog = await findFormDialog()
        const nameInput = within(editDialog).getByPlaceholderText('Nome da cultivar') as HTMLInputElement
        await waitFor(() => expect(nameInput.value).toBe('Marandu'))
        await testUser.clear(nameInput)
        await testUser.type(nameInput, 'Marandu Atualizada')
        await testUser.click(within(editDialog).getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(updateCultivarMock).toHaveBeenCalledWith('cult-new', {
            name: 'Marandu Atualizada',
            is_brs: false,
        }))
        await waitFor(() => expect(within(table).getByText('Marandu Atualizada')).toBeInTheDocument())
        expect(within(table).queryByText('Marandu')).not.toBeInTheDocument()

        deleteCultivarMock.mockResolvedValue(undefined)

        const updatedRow = within(table).getByText('Marandu Atualizada').closest('tr') as HTMLTableRowElement
        // O item do menu abre um diálogo de confirmação, que fica fora da linha.
        await pickRowAction(testUser, updatedRow, 'Excluir cultivar')
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))

        await waitFor(() => expect(deleteCultivarMock).toHaveBeenCalledWith('cult-new'))
        // De volta a zero cultivares: a tabela desmonta em favor do EmptyState, então esta verificação
        // não usa `within(table)`.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())
        expect(screen.queryByText('Marandu Atualizada')).not.toBeInTheDocument()
    }, 15000)
})

const SPECIES_FIXTURE = [
    { value: 'Urochloa brizantha', genus: 'Brachiaria', label: 'Brachiaria brizantha' },
    { value: 'Urochloa decumbens', genus: 'Brachiaria', label: 'Brachiaria decumbens' },
    { value: 'Megathyrsus maximus', genus: 'Panicum', label: 'Panicum maximum' },
]

// Um listbox do Chakra, não select nativo: abre o trigger, clica na opção e espera fechar antes
// de verificar.
async function pickGenus(testUser: ReturnType<typeof userEvent.setup>, genus: string) {
    await testUser.click(screen.getByRole('combobox', { name: /gênero/i }))
    await testUser.click(await screen.findByRole('option', { name: genus }))
    await waitFor(() => expect(screen.queryByRole('option', { name: genus })).not.toBeInTheDocument())
}

describe('CultivarsTable genus filter', () => {
    // Força o ramo largo para o select e a busca montarem direto.
    let matchMediaSpy: ReturnType<typeof mockWide>

    beforeEach(() => {
        matchMediaSpy = mockWide()
    })

    afterEach(() => {
        matchMediaSpy.mockRestore()
    })

    function threeCultivars(): CultivarResponse[] {
        return [
            cultivar({ id: '1', name: 'Marandu', species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
            cultivar({ id: '2', name: 'Basilisk', species: 'Urochloa decumbens', species_genus: 'Brachiaria', species_label: 'Brachiaria decumbens' }),
            cultivar({ id: '3', name: 'Mombaça', species: 'Megathyrsus maximus', species_genus: 'Panicum', species_label: 'Panicum maximum' }),
        ]
    }

    it('filters cultivars by the displayed trade genus, not the stored binomial', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(threeCultivars().map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        // "Brachiaria", nunca "Urochloa": o binômio gravado não é texto para o usuário; o dropdown de
        // gênero sai de `species_genus`.
        await testUser.click(screen.getByRole('combobox', { name: /gênero/i }))
        expect(await screen.findByRole('option', { name: 'Brachiaria' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Urochloa' })).not.toBeInTheDocument()
        await testUser.keyboard('{Escape}')

        await pickGenus(testUser, 'Brachiaria')

        expect(within(table).getByText('Marandu')).toBeInTheDocument()
        expect(within(table).getByText('Basilisk')).toBeInTheDocument()
        expect(within(table).queryByText('Mombaça')).not.toBeInTheDocument()
    })

    it('composes the genus filter with the search box', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(threeCultivars().map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        await pickGenus(testUser, 'Brachiaria')

        const searchBox = screen.getByPlaceholderText('Buscar cultivar…')
        await testUser.type(searchBox, 'Maran')

        expect(within(table).getByText('Marandu')).toBeInTheDocument()
        expect(within(table).queryByText('Basilisk')).not.toBeInTheDocument()
    })

    it('resets to page 1 when the genus filter changes', async () => {
        acceptLegalTerms()
        const many = Array.from({ length: 11 }, (_, i) =>
            cultivar({ id: `c-${i}`, name: `Cultivar ${i}`, species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
        )
        getCultivarsWithDetailsMock.mockResolvedValue(many.map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Cultivar 0')).toBeInTheDocument())

        await testUser.click(screen.getByRole('button', { name: 'Próxima' }))
        await waitFor(() => expect(screen.getByText('2 / 2')).toBeInTheDocument())

        await pickGenus(testUser, 'Panicum')

        await waitFor(() => expect(screen.getByText('1 / 1')).toBeInTheDocument())
    })

    it('steps back a page when the last row of the last page is deleted', async () => {
        acceptLegalTerms()
        const many = Array.from({ length: 11 }, (_, i) => cultivar({ id: `c-${i}`, name: `Cultivar ${i}` }))
        getCultivarsWithDetailsMock.mockResolvedValue(many.map((c) => ({ ...c, details: null })))
        deleteCultivarMock.mockResolvedValue(undefined)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Cultivar 0')).toBeInTheDocument())

        await testUser.click(screen.getByRole('button', { name: 'Próxima' }))
        await waitFor(() => expect(screen.getByText('2 / 2')).toBeInTheDocument())
        const [, lastRow] = within(table).getAllByRole('row')

        await pickRowAction(testUser, lastRow, 'Excluir cultivar')
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))

        await waitFor(() => expect(screen.getByText('1 / 1')).toBeInTheDocument())
        expect(within(table).getByText('Cultivar 0')).toBeInTheDocument()
    })
})

describe('CultivarsTable failed save', () => {
    // O toaster é singleton de módulo: toasts de testes anteriores tirariam este de vista.
    beforeEach(() => toaster.remove())

    it('keeps the dialog open with the name and toasts the failure once', async () => {
        acceptLegalTerms()
        createCultivarMock.mockRejectedValue(new Error('boom'))
        const { testUser } = await loginAndGoToCultivars()
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())

        await testUser.click(await screen.findByRole('button', { name: 'Adicionar cultivar' }))
        const dialog = await findFormDialog()
        await testUser.type(within(dialog).getByPlaceholderText('Nome da cultivar'), 'Marandu')
        await testUser.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createCultivarMock).toHaveBeenCalledTimes(1))
        expect(await screen.findAllByText('Não foi possível adicionar a cultivar')).toHaveLength(1)
        expect(within(await findFormDialog()).getByPlaceholderText('Nome da cultivar')).toHaveValue('Marandu')
    })
})

describe('CultivarsTable record rows', () => {
    // matchMedia está fixado estreito por padrão, então estes começam na lista de celular.
    function seeded() {
        return [
            cultivar({ id: 'c-1', name: 'Marandu', is_brs: true, species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
            cultivar({ id: 'c-2', name: 'Basilisk' }),
        ]
    }

    async function phoneRow(name: string) {
        const row = (await screen.findAllByRole('listitem')).find((el) => within(el).queryByText(name))
        if (!row) throw new Error(`no row for ${name}`)
        return row
    }

    it('names the species and the BRS badge on the phone row', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(seeded().map((c) => ({ ...c, details: null })))

        await loginAndGoToCultivars()
        const row = await phoneRow('Marandu')

        expect(within(row).getByText('Brachiaria brizantha (Urochloa brizantha)')).toBeInTheDocument()
        expect(within(row).getByText('BRS')).toBeInTheDocument()
        expect(within(await phoneRow('Basilisk')).queryByText('BRS')).not.toBeInTheDocument()
    })

    it('keeps edit and delete off the row surface, behind one named menu', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(seeded().map((c) => ({ ...c, details: null })))

        const { testUser } = await loginAndGoToCultivars()
        const row = await phoneRow('Marandu')

        expect(within(row).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
        expect(within(row).queryByRole('button', { name: 'Excluir cultivar' })).not.toBeInTheDocument()
        expect(within(row).queryByRole('button', { name: 'Detalhes' })).not.toBeInTheDocument()

        await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
        expect(await screen.findByRole('menuitem', { name: 'Editar' })).toBeInTheDocument()
        expect(screen.getByRole('menuitem', { name: 'Excluir cultivar' })).toBeInTheDocument()
    })

    it('opens the record page from the row, and not from the menu', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(seeded().map((c) => ({ ...c, details: null })))

        const { testUser } = await loginAndGoToCultivars()
        const row = await phoneRow('Marandu')

        await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
        await testUser.keyboard('{Escape}')
        expect(screen.queryByRole('heading', { name: 'Marandu' })).not.toBeInTheDocument()

        await testUser.click(within(row).getByText('Brachiaria brizantha (Urochloa brizantha)'))
        expect(await screen.findByRole('heading', { name: 'Marandu' })).toBeInTheDocument()
    })

    it('edits from the menu without leaving the list', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(seeded().map((c) => ({ ...c, details: null })))

        const { testUser } = await loginAndGoToCultivars()
        await pickRowAction(testUser, await phoneRow('Marandu'), 'Editar')

        const dialog = await findFormDialog()
        await waitFor(() => expect(within(dialog).getByPlaceholderText('Nome da cultivar')).toHaveValue('Marandu'))
        expect(screen.queryByRole('heading', { name: 'Marandu' })).not.toBeInTheDocument()
        await testUser.keyboard('{Escape}')
    })

    it('asks for confirmation before deleting from the menu', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(seeded().map((c) => ({ ...c, details: null })))
        deleteCultivarMock.mockResolvedValue(undefined)

        const { testUser } = await loginAndGoToCultivars()
        await pickRowAction(testUser, await phoneRow('Basilisk'), 'Excluir cultivar')

        expect(deleteCultivarMock).not.toHaveBeenCalled()
        await testUser.click(await screen.findByRole('button', { name: 'Excluir' }))
        await waitFor(() => expect(deleteCultivarMock).toHaveBeenCalledWith('c-2'))
    })
})
