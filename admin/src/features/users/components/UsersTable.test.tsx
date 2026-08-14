import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse, UserResponse } from '@/features/users'
import { screen, waitFor, within, loginAs, acceptLegalTerms, userEvent } from '@/test/utils'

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
    // AuthProvider calls getMe() on mount AND on every route change (not
    // just once), so this must stay resolvable across the whole test, not
    // consumed by a single mockResolvedValueOnce.
    getMe: getMeMock,
}))

// PartnersProvider/CultivarsProvider/UsersProvider all bootstrap-sync as soon
// as isAuthenticated flips true, regardless of which route is rendered —
// each of these three must be mocked for any authenticated render.
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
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

// UserResponse is a structural superset of AuthUserResponse (adds `pending`
// and optional `emailSent`), so these fixtures double as both the login/getMe
// identity and a users-list row.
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

    // This suite exercises the invite/search/promote/delete flows, not the
    // header's compact-width layout (HeaderActionOverlay.test.tsx owns
    // that) — stub `matchMedia` wide so the search box and invite label
    // render inline like they do at `md` and up, same technique
    // Header.test.tsx uses for its own breakpoint.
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
 * Logs in as `identity` (via the real SignIn form) and navigates to /users
 * via MobileNav's real <a href="/users"> link (rendered for every viewport,
 * same trick SignIn.test.tsx uses for /profile). Must wait for the
 * post-login /partners landing to fully settle before looking for the next
 * link — immediately after loginAs() resolves, React hasn't necessarily
 * flushed the route change yet, so container.querySelector would race it.
 */
async function loginAndGoToUsers(identity: AuthUserResponse) {
    loginMock.mockResolvedValue(identity)
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(identity)

    const { container } = await loginAs(identity.email, 'password')
    // The page's own heading moved into the top app bar (a <Text>, not a
    // heading role) — scope to the <header> (implicit "banner" role) since
    // "Partners"/"Users" also appear as MobileNav links' own labels.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Parceiros')).toBeInTheDocument(),
    )

    const testUser = userEvent.setup()
    const usersLink = container.querySelector('a[href="/users"]')
    await testUser.click(usersLink as HTMLAnchorElement)

    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Usuários')).toBeInTheDocument(),
    )
    // usePageHeader fires on mount, before the bootstrap fetch resolves, so
    // the header title no longer implies the table's own content (and the
    // portalled search/invite controls) have replaced the loading skeleton —
    // wait for real page content too.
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

            // Keep the users fetch pending so the loading branch stays
            // mounted long enough to assert against, same technique
            // PartnersGrid.test.tsx uses for its own in-flight request.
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
            // Post-invite refetch (UsersTable always calls refetch() after
            // create, success or failure) must reflect the new user too, or
            // the just-added row would get wiped by the sync response.
            getUsersMock.mockResolvedValue([ownerUser(), created])

            const { testUser } = await loginAndGoToUsers(ownerUser())

            // The button's label span is `display: none` below the "md"
            // breakpoint. matchMedia is stubbed wide in beforeEach, but
            // jsdom still doesn't apply real CSS layout, so the label stays
            // out of the accessible name regardless — a role-based query
            // can't find it by name. Text queries ignore CSS visibility, so
            // target the label text directly.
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

            // The row has no accessible name/label on the delete button (icon
            // only), so scope to the row via the email text. A non-superuser
            // target row also renders a "Make superuser" button ahead of it,
            // so grab the last button in the row rather than the first.
            const row = screen.getByText('target@example.com').closest('div')?.parentElement?.parentElement
            expect(row).toBeTruthy()
            const rowButtons = row!.querySelectorAll('button')
            const deleteButton = rowButtons[rowButtons.length - 1] as HTMLButtonElement
            expect(deleteButton).toBeTruthy()

            // First click arms the confirmation (button label flips to
            // "Confirmar"); second click on the same button actually deletes.
            await testUser.click(deleteButton)
            await waitFor(() => expect(deleteButton).toHaveTextContent('Confirmar'))
            await testUser.click(deleteButton)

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

            // Same two-click arm-then-confirm pattern as the delete button:
            // first click arms (label flips to "Confirmar"), second confirms.
            await testUser.click(promoteButton)
            await waitFor(() => expect(promoteButton).toHaveTextContent('Confirmar'))
            await testUser.click(promoteButton)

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
