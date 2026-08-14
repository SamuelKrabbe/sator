import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse } from '@/features/partners'
import { screen, userEvent, waitFor, fireEvent, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    createPartnerMock,
    updatePartnerMock,
    deletePartnerMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    createPartnerMock: vi.fn(),
    updatePartnerMock: vi.fn(),
    deletePartnerMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    // AuthProvider calls getMe() on mount AND on every route change (not
    // just once), so this must stay resolvable across the whole test, not
    // consumed by a single mockResolvedValueOnce.
    getMe: getMeMock,
}))

// PartnersProvider/CultivarsProvider/UsersProvider all bootstrap-sync as soon
// as isAuthenticated flips true, regardless of which route is rendered —
// each of these three must be mocked for any authenticated render. The
// partner-brand functions aren't exercised by this test but are included as
// stubs since the barrel is imported wholesale via `import * as api`.
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: createPartnerMock,
    updatePartner: updatePartnerMock,
    deletePartner: deletePartnerMock,
    getPartnerBrandByID: vi.fn(),
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
    createPartnerBrand: vi.fn(),
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: vi.fn(),
    suggestPartnerBrandCode: vi.fn(),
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

// logo_image_id: '' is safe here — useImageURL/useImageURLs guard on a
// falsy id and never actually fetch.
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

async function loginToPartners() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())
    return loginAs()
}

// PartnersGrid's create/update handlers call refetch() (fire-and-forget)
// right after the mutation resolves, which re-runs getPartners() in the
// background and overwrites local state with whatever it returns. A plain
// `mockResolvedValue([])` on getPartners would race that background sync and
// wipe the just-created/updated card back out, so the mutation mocks below
// keep this in-memory "server" array in sync and getPartners always reads
// from it.
let serverPartners: PartnerResponse[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
})

describe('PartnersGrid flow', () => {
    it('renders an empty partners grid after login', async () => {
        acceptLegalTerms()

        await loginToPartners()

        expect(await screen.findByText('Nenhum parceiro encontrado.')).toBeInTheDocument()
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

    it('runs a full create -> update -> delete cycle on a partner', async () => {
        acceptLegalTerms()

        const created = partner()
        createPartnerMock.mockImplementation(async () => {
            serverPartners = [...serverPartners, created]
            return created
        })

        const { container } = await loginToPartners()
        const testUser = userEvent.setup()

        // PartnersGrid renders a LoadingState skeleton in place of the whole
        // header/grid until the bootstrap sync (mocked getPartners) resolves.
        await screen.findByText('Nenhum parceiro encontrado.')

        // --- Create ---
        // The "Add partner" label lives in a Box that's responsive-hidden at
        // jsdom's viewport-less "base" breakpoint (same underlying cause as
        // the Sidebar note in SignIn.test.tsx), which makes the button's
        // *computed accessible name* empty even though the text node is
        // still in the DOM — getByText still finds it since text queries
        // aren't accessibility-filtered, then we click its button ancestor
        // (which is not itself hidden).
        await testUser.click(screen.getByText('Adicionar parceiro').closest('button') as HTMLButtonElement)

        const nameInput = await screen.findByPlaceholderText('Nome do parceiro')
        await testUser.type(nameInput, created.name)

        const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
        const logoFile = new File(['logo-bytes'], 'logo.png', { type: 'image/png' })
        fireEvent.change(fileInput, { target: { files: [logoFile] } })

        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))

        expect(await screen.findByText(created.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(createPartnerMock).toHaveBeenCalledWith(
                expect.objectContaining({ name: created.name, slug: created.slug, logo: logoFile }),
            ),
        )

        // --- Update ---
        const updated = { ...created, name: 'Acme Seeds Renamed' }
        updatePartnerMock.mockImplementation(async () => {
            serverPartners = serverPartners.map((p) => (p.id === created.id ? updated : p))
            return updated
        })

        await testUser.click(screen.getByRole('button', { name: 'Editar' }))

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

        // --- Delete ---
        // The trash button is a plain Button (not IconButton) rendered with no
        // aria-label — it toggles to the "Confirm" text on first click, and a
        // second click on that same button performs the delete (see
        // PartnersGrid.tsx handleDeleteClick / deletingId state).
        deletePartnerMock.mockImplementation(async () => {
            serverPartners = serverPartners.filter((p) => p.id !== created.id)
        })

        const trashButton = Array.from(container.querySelectorAll('button')).find(
            (btn) => !btn.getAttribute('aria-label') && btn.textContent?.trim() === '',
        ) as HTMLButtonElement
        expect(trashButton).toBeTruthy()

        await testUser.click(trashButton)
        expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeInTheDocument()

        await testUser.click(screen.getByRole('button', { name: 'Confirmar' }))

        await waitFor(() => expect(deletePartnerMock).toHaveBeenCalledWith(created.id))
        expect(screen.queryByText(updated.name)).not.toBeInTheDocument()
        expect(await screen.findByText('Nenhum parceiro encontrado.')).toBeInTheDocument()
    })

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

        await testUser.click(await screen.findByLabelText('Desativar'))

        expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Inativo')

        // Let the in-flight write settle so it doesn't leak into the next test.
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

        await testUser.click(await screen.findByLabelText('Desativar'))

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

        const button = await screen.findByLabelText('Desativar')
        await testUser.click(button)
        await testUser.click(button)

        expect(updatePartnerMock).toHaveBeenCalledTimes(1)
        resolveUpdate!({ ...activePartner, is_active: false })
        await waitFor(() => expect(updatePartnerMock).toHaveBeenCalledTimes(1))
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

        // getPartners is only ever called during the initial bootstrap sync
        // here: a second call would mean the deleted refetch() came back.
        getPartnersMock.mockClear()

        await testUser.click(await screen.findByLabelText('Desativar'))

        await waitFor(() => expect(screen.getAllByText(/inativo/i).length).toBeGreaterThan(0))
        expect(getPartnersMock).not.toHaveBeenCalled()
    })
})
