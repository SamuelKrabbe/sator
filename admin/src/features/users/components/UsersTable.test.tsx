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
    // getMe roda na montagem e a cada troca de rota, então precisa continuar resolvendo.
    getMe: getMeMock,
}))

// Os três providers fazem bootstrap assim que isAuthenticated vira, seja qual for a rota, então
// todo render autenticado precisa dos três mockados.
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

// UserResponse é superconjunto de AuthUserResponse, então uma fixture serve de identidade e de linha da tabela.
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

// Navega pela âncora real da navegação e espera a rota de destino assentar: a troca de rota não
// está necessariamente aplicada quando loginAs resolve.
async function loginAndGoToUsers(identity: AuthUserResponse) {
    loginMock.mockResolvedValue(identity)
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(identity)

    const { container } = await loginAs(identity.email, 'password')
    // O título da página fica na app bar como texto, então restringe ao banner: as mesmas palavras
    // também são rótulos de link da navegação.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Parceiros')).toBeInTheDocument(),
    )

    const testUser = userEvent.setup()
    const usersLink = container.querySelector('a[href="/users"]')
    await testUser.click(usersLink as HTMLAnchorElement)

    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Usuários')).toBeInTheDocument(),
    )
    // O título do cabeçalho chega antes de a busca resolver, então espera também conteúdo real da página.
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

            // Mantém a busca pendente para o ramo de carregamento seguir montado na asserção.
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
            // Senão o refetch incondicional após o convite apagaria a linha nova.
            getUsersMock.mockResolvedValue([ownerUser(), created])

            const { testUser } = await loginAndGoToUsers(ownerUser())

            // O jsdom não aplica layout CSS, então o rótulo nunca chega ao nome acessível; buscas por texto
            // ignoram visibilidade, então mira o texto.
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

            // O menu ⋮ é o único controle da linha, então restringe pelo email da linha.
            await openRowMenu(testUser, 'target@example.com')

            // O item do menu abre um diálogo de confirmação que nomeia a conta.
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

            // Um convite não tem conta a promover: excluir é a única ação que resta.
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

            // A promoção é confirmada num diálogo que explica o que um superuser pode fazer.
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

            // O campo de busca tem o próprio botão de limpar; a ação do estado vazio vem por último.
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
    // O toaster é singleton de módulo: toasts de testes anteriores tirariam este da tela.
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
    // O toaster é singleton de módulo: toasts de testes anteriores tirariam este da tela.
    beforeEach(() => toaster.remove())

    it('keeps the dialog open with the email and toasts the conflict once, by code', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([ownerUser()])
        // A mensagem difere de propósito do texto atual da API: só o código pode decidir o texto.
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
