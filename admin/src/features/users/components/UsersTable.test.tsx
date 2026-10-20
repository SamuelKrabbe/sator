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
    resendInviteMock,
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
    resendInviteMock: vi.fn(),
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
    resendInvite: resendInviteMock,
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
    await screen.findByPlaceholderText('Buscar usuário…')

    return { container, testUser }
}

async function openRowMenu(testUser: ReturnType<typeof userEvent.setup>, email: string) {
    const row = (await screen.findByText(email)).closest('tr') as HTMLElement
    await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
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
            const emailInput = await screen.findByPlaceholderText('nome@empresa.com')
            await testUser.type(emailInput, 'invitee@example.com')
            await testUser.click(screen.getByRole('button', { name: 'Enviar convite' }))

            await waitFor(() => expect(createUserMock).toHaveBeenCalledWith({ email: 'invitee@example.com' }))
            await waitFor(() => expect(screen.getByText('invitee@example.com')).toBeInTheDocument())
            expect(screen.getByText('Convite pendente')).toBeInTheDocument()
            await waitFor(() => expect(screen.getByText('Convite enviado')).toBeInTheDocument())
        })

        it('removes a user after confirming', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), targetUser()])
            deleteUserMock.mockResolvedValue(undefined)

            const { testUser } = await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())

            // The ⋮ menu is the row's only control, so scope it by the row's email.
            await openRowMenu(testUser, 'target@example.com')

            // The menu item opens a confirmation dialog naming the account.
            await testUser.click(await screen.findByRole('menuitem', { name: 'Excluir usuário' }))
            await testUser.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir' }))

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

        it('shows a pending invite by its email, with an invite status instead of a dash', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])

            const { testUser } = await loginAndGoToUsers(ownerUser())

            const row = (await screen.findByText('pending@example.com')).closest('tr') as HTMLElement
            expect(within(row).getByText('Convite pendente')).toBeInTheDocument()
            expect(screen.queryByText('—')).not.toBeInTheDocument()

            // An invite has no account to promote: delete is the only action left.
            await testUser.click(within(row).getByRole('button', { name: 'Mais ações' }))
            expect(await screen.findByRole('menuitem', { name: 'Excluir usuário' })).toBeInTheDocument()
            expect(screen.queryByRole('menuitem', { name: 'Tornar superusuário' })).not.toBeInTheDocument()
        })

        it('promotes a user after confirming', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), targetUser()])
            promoteUserMock.mockResolvedValue({ ...targetUser(), is_superuser: true })

            const { testUser } = await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())

            await openRowMenu(testUser, 'target@example.com')

            // Promotion is confirmed in a dialog that spells out what a
            // superuser may do.
            await testUser.click(await screen.findByRole('menuitem', { name: 'Tornar superusuário' }))
            await testUser.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tornar superusuário' }))

            await waitFor(() => expect(promoteUserMock).toHaveBeenCalledWith('user-3'))
        })

        it('hides the promote and delete buttons for an existing superuser (peer-protection)', async () => {
            acceptLegalTerms()
            const otherSuperuser: UserResponse = { ...targetUser(), is_superuser: true }
            getUsersMock.mockResolvedValue([ownerUser(), otherSuperuser])

            await loginAndGoToUsers(ownerUser())

            await waitFor(() => expect(screen.getByText('target@example.com')).toBeInTheDocument())
            expect(screen.queryByText('Tornar superusuário')).not.toBeInTheDocument()

            const row = screen.getByText('target@example.com').closest('tr') as HTMLElement
            expect(within(row).queryByRole('button')).not.toBeInTheDocument()
        })

        it('tells a search with no match apart from an empty list, and clears it', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([ownerUser(), targetUser()])

            const { testUser } = await loginAndGoToUsers(ownerUser())
            await testUser.type(screen.getByPlaceholderText('Buscar usuário…'), 'zzz')

            expect(await screen.findByText('Nenhum resultado para a busca')).toBeInTheDocument()
            expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()

            // The search field has its own clear button; the empty state's action comes last.
            const clears = screen.getAllByRole('button', { name: 'Limpar busca' })
            await testUser.click(clears[clears.length - 1])
            expect(await screen.findByText('target@example.com')).toBeInTheDocument()
        })
    })

    describe('as non-owner', () => {
        it('does not show the invite button', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([nonOwnerUser()])

            await loginAndGoToUsers(nonOwnerUser())

            expect(screen.queryByText('Convidar usuário')).not.toBeInTheDocument()
        })

        it('offers no resend on a pending invite', async () => {
            acceptLegalTerms()
            getUsersMock.mockResolvedValue([nonOwnerUser(), pendingUser()])

            await loginAndGoToUsers(nonOwnerUser())

            const row = (await screen.findByText('pending@example.com')).closest('tr') as HTMLElement
            expect(within(row).queryByRole('button', { name: 'Mais ações' })).not.toBeInTheDocument()
            expect(screen.queryByText('Reenviar convite')).not.toBeInTheDocument()
        })
    })
})

describe('UsersTable resend invite', () => {
    // The toaster is a module singleton: toasts from earlier tests otherwise crowd this one out.
    beforeEach(() => toaster.remove())

    it('offers the resend only on a pending invite', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), targetUser(), pendingUser()])

        const { testUser } = await loginAndGoToUsers(ownerUser())

        await openRowMenu(testUser, 'target@example.com')
        await screen.findByRole('menuitem', { name: 'Excluir usuário' })
        expect(screen.queryByRole('menuitem', { name: 'Reenviar convite' })).not.toBeInTheDocument()
        await testUser.keyboard('{Escape}')

        await openRowMenu(testUser, 'pending@example.com')
        expect(await screen.findByRole('menuitem', { name: 'Reenviar convite' })).toBeInTheDocument()
    })

    it('resends without a confirm dialog and toasts the address', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])
        resendInviteMock.mockResolvedValue({ ...pendingUser(), emailSent: true })

        const { testUser } = await loginAndGoToUsers(ownerUser())
        await openRowMenu(testUser, 'pending@example.com')
        await testUser.click(await screen.findByRole('menuitem', { name: 'Reenviar convite' }))

        await waitFor(() => expect(resendInviteMock).toHaveBeenCalledWith('user-5'))
        expect(await screen.findByText('Convite reenviado para pending@example.com. O link anterior deixou de valer.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('warns when the new invite was issued but the email failed', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])
        resendInviteMock.mockResolvedValue({ ...pendingUser(), emailSent: false })

        const { testUser } = await loginAndGoToUsers(ownerUser())
        await openRowMenu(testUser, 'pending@example.com')
        await testUser.click(await screen.findByRole('menuitem', { name: 'Reenviar convite' }))

        expect(await screen.findByText('Convite gerado, e-mail não enviado')).toBeInTheDocument()
        expect(screen.queryByText('Convite reenviado')).not.toBeInTheDocument()
    })

    it('toasts and refreshes the list when the invite was already accepted, by code', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])
        resendInviteMock.mockRejectedValue(new ApiError('reworded prose', 409, 'user_not_pending'))

        const { testUser } = await loginAndGoToUsers(ownerUser())
        const loads = getUsersMock.mock.calls.length
        await openRowMenu(testUser, 'pending@example.com')
        await testUser.click(await screen.findByRole('menuitem', { name: 'Reenviar convite' }))

        expect(await screen.findByText('pending@example.com já aceitou o convite. A lista foi atualizada.')).toBeInTheDocument()
        await waitFor(() => expect(getUsersMock.mock.calls.length).toBeGreaterThan(loads))
    })

    it('toasts a generic error on any other failure', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])
        resendInviteMock.mockRejectedValue(new ApiError('boom', 500))

        const { testUser } = await loginAndGoToUsers(ownerUser())
        await openRowMenu(testUser, 'pending@example.com')
        await testUser.click(await screen.findByRole('menuitem', { name: 'Reenviar convite' }))

        expect(await screen.findByText('Não foi possível reenviar o convite')).toBeInTheDocument()
    })

    it('keeps the action disabled while a resend is in flight', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser(), pendingUser()])
        let finish: (u: UserResponse) => void = () => {}
        resendInviteMock.mockReturnValue(new Promise<UserResponse>((resolve) => { finish = resolve }))

        const { testUser } = await loginAndGoToUsers(ownerUser())
        await openRowMenu(testUser, 'pending@example.com')
        await testUser.click(await screen.findByRole('menuitem', { name: 'Reenviar convite' }))
        await waitFor(() => expect(resendInviteMock).toHaveBeenCalledTimes(1))

        await openRowMenu(testUser, 'pending@example.com')
        expect(await screen.findByRole('menuitem', { name: 'Reenviar convite' })).toHaveAttribute('aria-disabled', 'true')

        finish({ ...pendingUser(), emailSent: true })
        await screen.findByText('Convite reenviado')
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
        const emailInput = await screen.findByPlaceholderText('nome@empresa.com')
        await testUser.type(emailInput, 'dup@example.com')
        await testUser.click(screen.getByRole('button', { name: 'Enviar convite' }))

        await waitFor(() => expect(createUserMock).toHaveBeenCalledTimes(1))
        expect(await screen.findAllByText('Este e-mail já está cadastrado.')).toHaveLength(1)
        expect(screen.getByPlaceholderText('nome@empresa.com')).toHaveValue('dup@example.com')
    })

    it('opens a fresh invite after a closed one, not the previous address', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser()])

        const { testUser } = await loginAndGoToUsers(ownerUser())
        const invite = screen.getByText('Convidar usuário').closest('button') as HTMLButtonElement
        await testUser.click(invite)
        await testUser.type(await screen.findByPlaceholderText('nome@empresa.com'), 'first@example.com')
        await testUser.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByPlaceholderText('nome@empresa.com')).not.toBeInTheDocument())

        await testUser.click(invite)
        expect(await screen.findByPlaceholderText('nome@empresa.com')).toHaveValue('')
    })
})
