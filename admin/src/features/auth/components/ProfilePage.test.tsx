import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '@/features/users'
import { ApiError } from '@/lib/api/helpers'
import { screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    demoteUserMock,
    updateUserMock,
    getImageURLMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    demoteUserMock: vi.fn(),
    updateUserMock: vi.fn(),
    getImageURLMock: vi.fn(),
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
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/images/api', () => ({
    getImageURL: getImageURLMock,
    getImageURLs: vi.fn().mockResolvedValue({}),
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
    demoteUser: demoteUserMock,
    updateUser: updateUserMock,
}))

// UserResponse é superconjunto de AuthUserResponse, então uma fixture serve de identidade e de
// linha da tabela.
function owner(): UserResponse {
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

function otherSuperuser(): UserResponse {
    return {
        id: 'user-2',
        email: 'other@example.com',
        name: 'Other',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
        pending: false,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
})

// Chega a /profile pelo painel de conta. Abaixo de lg só o trigger do Header monta superfície;
// o da Sidebar está desmontado, não só oculto.
async function loginAndGoToProfile(identity: UserResponse) {
    loginMock.mockResolvedValue(identity)
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(identity)

    const { container } = await loginAs(identity.email, 'password')
    const testUser = userEvent.setup()

    const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }), { timeout: 5000 })
    await testUser.click(accountTrigger)

    const profileLink = await waitFor(() => screen.getByRole('link', { name: 'Gerenciar seu perfil' }), { timeout: 5000 })
    await testUser.click(profileLink)

    return { container, testUser }
}

describe('ProfilePage step down', () => {
    it('disables step down and shows a help message when the viewer is the only superuser', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])

        await loginAndGoToProfile(owner())

        const stepDownButton = await waitFor(() =>
            screen.getByRole('button', { name: 'Deixar de ser superusuário' }),
        )
        await waitFor(() => expect(stepDownButton).toBeDisabled())
        expect(
            screen.getByText("Você é o único superusuário, então não pode deixar de ser. Promova outra pessoa primeiro."),
        ).toBeInTheDocument()
    })

    it('steps down after confirming in the dialog', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner(), otherSuperuser()])
        demoteUserMock.mockResolvedValue({ ...owner(), is_superuser: false })

        const { testUser } = await loginAndGoToProfile(owner())

        const stepDownButton = await waitFor(() =>
            screen.getByRole('button', { name: 'Deixar de ser superusuário' }),
        )
        expect(stepDownButton).not.toBeDisabled()
        await testUser.click(stepDownButton)

        const confirmButton = await waitFor(() => screen.getByRole('button', { name: 'Renunciar' }))
        await testUser.click(confirmButton)

        await waitFor(() => expect(demoteUserMock).toHaveBeenCalledWith('user-1'))
    })
})

describe('ProfilePage structure', () => {
    it('keeps sign out separated from the account rows', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner(), otherSuperuser()])

        await loginAndGoToProfile(owner())

        const stepDown = await waitFor(() =>
            screen.getByRole('button', { name: 'Deixar de ser superusuário' }),
        )
        expect(stepDown.closest('[data-account-rows]')).not.toBeNull()

        const signOut = screen.getByRole('button', { name: 'Sair da conta' })
        expect(signOut.closest('[data-account-rows]')).toBeNull()
    })
})

describe('ProfilePage avatar', () => {
    it('reaches Remover foto with the keyboard and opens the confirmation', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])
        getImageURLMock.mockResolvedValue({ url: 'https://images.test/avatar.png', expires_at: '2099-01-01T00:00:00Z' })

        const { testUser } = await loginAndGoToProfile({ ...owner(), avatar_image_id: 'img-1' })

        const remove = await screen.findByRole('button', { name: 'Remover foto' }, { timeout: 5000 })
        remove.focus()
        expect(remove).toHaveFocus()
        await testUser.keyboard('{Enter}')

        expect(await screen.findByText('Remover foto de perfil')).toBeInTheDocument()
    })
})

describe('ProfilePage password change', () => {
    async function fillAndSubmit(testUser: ReturnType<typeof userEvent.setup>) {
        const current = await waitFor(() => screen.getByLabelText('Senha atual'))
        await testUser.type(current, 'oldPassword1')
        await testUser.type(screen.getByLabelText('Nova senha'), 'brandNewPass1')
        await testUser.type(screen.getByLabelText('Confirmar nova senha'), 'brandNewPass1')
        await testUser.click(screen.getByRole('button', { name: 'Alterar senha' }))
    }

    it('sends the current password with the new one', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])
        updateUserMock.mockResolvedValue(owner())

        const { testUser } = await loginAndGoToProfile(owner())
        await fillAndSubmit(testUser)

        await waitFor(() =>
            expect(updateUserMock).toHaveBeenCalledWith(
                'user-1',
                expect.objectContaining({ password: 'brandNewPass1', current_password: 'oldPassword1' }),
            ),
        )
    })

    it('marks a too-short new password at its field and sends nothing', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])

        const { testUser } = await loginAndGoToProfile(owner())
        await testUser.type(await waitFor(() => screen.getByLabelText('Senha atual')), 'oldPassword1')
        const next = screen.getByLabelText('Nova senha')
        await testUser.type(next, 'short')
        await testUser.click(screen.getByRole('button', { name: 'Alterar senha' }))

        await waitFor(() => expect(next).toHaveFocus())
        expect(next).toHaveAttribute('aria-invalid', 'true')
        expect(updateUserMock).not.toHaveBeenCalled()
    })

    it('shows the translated message when the API rejects the current password', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])
        updateUserMock.mockRejectedValue(new ApiError('current password is incorrect', 403, 'invalid_current_password'))

        const { testUser } = await loginAndGoToProfile(owner())
        await fillAndSubmit(testUser)

        expect(await screen.findByText('A senha atual está incorreta.')).toBeInTheDocument()
    })

    it('tells the user to wait when the API rate-limits the current-password check', async () => {
        acceptLegalTerms()
        getUsersMock.mockResolvedValue([owner()])
        updateUserMock.mockRejectedValue(new ApiError('too many', 429, 'current_password_rate_limited'))

        const { testUser } = await loginAndGoToProfile(owner())
        await fillAndSubmit(testUser)

        expect(await screen.findByText('Muitas tentativas com a senha atual incorreta. Tente novamente mais tarde.')).toBeInTheDocument()
    })
})
