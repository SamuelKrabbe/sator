import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse, UserResponse } from '@/features/users'
import { screen, waitFor, within, loginAs, acceptLegalTerms, userEvent } from '@/test/utils'
import { ApiError } from '@/lib/api'
import { toaster } from '@/components/ui'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    createUserMock,
    updateUserMock,
    deleteUserMock,
    promoteUserMock,
    demoteUserMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    createUserMock: vi.fn(),
    updateUserMock: vi.fn(),
    deleteUserMock: vi.fn(),
    promoteUserMock: vi.fn(),
    demoteUserMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    // getMe runs on mount and on every route change, so this must stay resolvable.
    getMe: getMeMock,
}))

// All three providers bootstrap as soon as isAuthenticated flips, whatever route
// is rendered, so every authenticated render needs all three mocked.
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
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
    createUser: createUserMock,
    updateUser: updateUserMock,
    deleteUser: deleteUserMock,
    promoteUser: promoteUserMock,
    demoteUser: demoteUserMock,
}))

// UserResponse is a superset of AuthUserResponse, so one fixture serves as both
// the identity and a table row.
function ownerUser(): UserResponse {
    return {
        id: 'user-1',
        email: 'owner@example.com',
        name: 'Owner',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
        pending: false,
    }
}

function nonOwnerUser(): UserResponse {
    return {
        id: 'user-2',
        email: 'staff@example.com',
        name: 'Staff',
        is_superuser: false,
        avatar_image_id: '',
        created_at: '',
        pending: false,
    }
}

function targetUser(): UserResponse {
    return {
        id: 'user-3',
        email: 'target@example.com',
        name: 'Target User',
        is_superuser: false,
        avatar_image_id: '',
        created_at: '',
        pending: false,
    }
}

function pendingUser(): UserResponse {
    return {
        id: 'user-5',
        email: 'pending@example.com',
        name: null,
        is_superuser: false,
        avatar_image_id: '',
        created_at: '',
        pending: true,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])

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

// Navigates by the real nav anchor, and waits for the landing route to settle —
// the route change is not necessarily flushed when loginAs resolves.
async function loginAndGoToUsers(identity: AuthUserResponse) {
    loginMock.mockResolvedValue(identity)
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(identity)

    const { container } = await loginAs(identity.email, 'password')
    // The page title lives in the app bar as text, so scope to the banner — the same
    // words are also nav link labels.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Parceiros')).toBeInTheDocument(),
    )

    const testUser = userEvent.setup()
    const usersLink = container.querySelector('a[href="/users"]')
    await testUser.click(usersLink as HTMLAnchorElement)

    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Usuários')).toBeInTheDocument(),
    )
    // The header title arrives before the fetch resolves, so wait on real page content
    // as well.
    await screen.findByPlaceholderText('Buscar usuário...')

    return { container, testUser }
}

describe('UsersTable flow', () => {
    describe('as owner', () => {
        it('shows a skeleton shaped like the table while loading, not a spinner', async () => {
            acceptLegalTerms()
            loginMock.mockResolvedValue(ownerUser())
            getMeMock.mockResolvedValueOnce(null)
            getMeMock.mockResolvedValue(ownerUser())

            // Keep the fetch pending so the loading branch stays mounted to assert against.
            let resolveUsers: (users: UserResponse[]) => void = () => {}
            getUsersMock.mockReturnValue(new Promise<UserResponse[]>((resolve) => { resolveUsers = resolve }))

            const { container } = await loginAs(ownerUser().email, 'password')
            await waitFor(() =>
                expect(within(screen.getByRole('banner')).getByText('Parceiros')).toBeInTheDocument(),
            )
            const testUser = userEvent.setup()
            const usersLink = container.querySelector('a[href="/users"]')
            await testUser.click(usersLink as HTMLAnchorElement)

            expect(await screen.findAllByTestId('skeleton-row')).toHaveLength(5)
            expect(document.querySelector('.chakra-spinner')).toBeNull()

            resolveUsers([ownerUser()])
        })

        it('invites a user through the dialog', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValueOnce([ownerUser()])
            const created: UserResponse = {
                id: 'user-4',
                email: 'invitee@example.com',
                name: null,
                is_superuser: false,
                avatar_image_id: '',
                created_at: '',
                pending: true,
                emailSent: true,
            }
            createUserMock.mockResolvedValue(created)
            // The unconditional post-invite refetch would otherwise wipe the new row.
            getUsersMock.mockResolvedValue([ownerUser(), created])

            const { testUser } = await loginAndGoToUsers(ownerUser())

            // jsdom applies no CSS layout, so the label never reaches the accessible name;
            // text queries ignore visibility, so target the text.
            const inviteButton = screen.getByText('Convidar usuário').closest('button')
            await testUser.click(inviteButton as HTMLButtonElement)
            const emailInput = await screen.findByPlaceholderText('email@exemplo.com')
            await testUser.type(emailInput, 'invitee@example.com')
            await testUser.click(screen.getByRole('button', { name: 'Enviar convite' }))

            await waitFor(() => expect(createUserMock).toHaveBeenCalledWith({ email: 'invitee@example.com' }))
            await waitFor(() => expect(screen.getByText('invitee@example.com')).toBeInTheDocument())
            expect(screen.getByText('Pendente')).toBeInTheDocument()
            await waitFor(() => expect(screen.getByText('Convite enviado')).toBeInTheDocument())
        })

        it('removes a user after confirming', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), targetUser()])
            deleteUserMock.mockResolvedValue(undefined)

            const { testUser } = await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())

            // The delete button is icon-only, so scope by the row's email; a non-superuser row
            // puts "Make superuser" ahead of it, so take the last button.
            const row = screen.getByText('target@example.com').closest('div')?.parentElement?.parentElement
            expect(row).toBeTruthy()
            const rowButtons = row!.querySelectorAll('button')
            const deleteButton = rowButtons[rowButtons.length - 1] as HTMLButtonElement
            expect(deleteButton).toBeTruthy()

            // The trash icon opens a confirmation dialog naming the account.
            await testUser.click(deleteButton)
            await testUser.click(await screen.findByRole('button', { name: 'Confirmar' }))

            await waitFor(() => expect(deleteUserMock).toHaveBeenCalledWith('user-3'))
            await waitFor(() => expect(screen.queryByText('target@example.com')).not.toBeInTheDocument())
        })

        it('does not show the promote button for a pending (invite-not-accepted) user', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])

            await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('pending@example.com')).toBeInTheDocument())
            expect(screen.queryByText('Tornar superusuário')).not.toBeInTheDocument()
        })

        it('promotes a user after confirming', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), targetUser()])
            promoteUserMock.mockResolvedValue({ ...targetUser(), is_superuser: true })

            const { testUser } = await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())

            const promoteButton = screen.getByText('Tornar superusuário').closest('button') as HTMLButtonElement
            expect(promoteButton).toBeTruthy()

            // Promotion is confirmed in a dialog that spells out what a
            // superuser may do.
            await testUser.click(promoteButton)
            await testUser.click(await screen.findByRole('button', { name: 'Confirmar' }))

            await waitFor(() => expect(promoteUserMock).toHaveBeenCalledWith('user-3'))
        })

        it('hides the promote and delete buttons for an existing superuser (peer-protection)', async () => {
            acceptLegalTerms()
            const otherSuperuser: UserResponse = { ...targetUser(), is_superuser: true }
            getUsersMock.mockResolvedValue([ownerUser(), otherSuperuser])

            await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())
            expect(screen.queryByText('Tornar superusuário')).not.toBeInTheDocument()

            const row = screen.getByText('target@example.com').closest('div')?.parentElement?.parentElement
            expect(row).toBeTruthy()
            expect(row!.querySelectorAll('button').length).toBe(0)
        })
    })

    describe('as non-owner', () => {
        it('does not show the invite button', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([nonOwnerUser()])

            await loginAndGoToUsers(nonOwnerUser())

            expect(screen.queryByText('Convidar usuário')).not.toBeInTheDocument()
        })
    })
})

describe('UsersTable failed invite', () => {
    // The toaster is a module singleton: toasts from earlier tests otherwise crowd this one out.
    beforeEach(() => toaster.remove())

    it('keeps the dialog open with the email and toasts the conflict once, by code', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser()])
        // The message is deliberately not the API's current prose: only the code may drive the copy.
        createUserMock.mockRejectedValue(new ApiError('reworded prose', 409, 'email_unavailable'))

        const { testUser } = await loginAndGoToUsers(ownerUser())
        await testUser.click(screen.getByText('Convidar usuário').closest('button') as HTMLButtonElement)
        const emailInput = await screen.findByPlaceholderText('email@exemplo.com')
        await testUser.type(emailInput, 'dup@example.com')
        await testUser.click(screen.getByRole('button', { name: 'Enviar convite' }))

        await waitFor(() => expect(createUserMock).toHaveBeenCalledTimes(1))
        expect(await screen.findAllByText('Este e-mail já está cadastrado no sistema.')).toHaveLength(1)
        expect(screen.getByPlaceholderText('email@exemplo.com')).toHaveValue('dup@example.com')
    })

    it('opens a fresh invite after a closed one, not the previous address', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser()])

        const { testUser } = await loginAndGoToUsers(ownerUser())
        const invite = screen.getByText('Convidar usuário').closest('button') as HTMLButtonElement
        await testUser.click(invite)
        await testUser.type(await screen.findByPlaceholderText('email@exemplo.com'), 'first@example.com')
        await testUser.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByPlaceholderText('email@exemplo.com')).not.toBeInTheDocument())

        await testUser.click(invite)
        expect(await screen.findByPlaceholderText('email@exemplo.com')).toHaveValue('')
    })
})
