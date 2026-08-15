import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '@/features/users'
import { screen, userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    demoteUserMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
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
    demoteUser: demoteUserMock,
}))

// UserResponse is a structural superset of AuthUserResponse (adds `pending`
// and optional `emailSent`), so these fixtures double as both the login/getMe
// identity and a users-list row, same trick UsersTable.test.tsx uses.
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

/**
 * Logs in as `identity` (via the real SignIn form), opens the account panel,
 * and navigates to /profile via its "Profile" row. Only Header's compact
 * trigger mounts an AccountSurface below `lg` (jsdom's default matchMedia
 * stub reports no match) — Sidebar's own trigger is unmounted in that
 * regime, not just CSS-hidden.
 */
async function loginAndGoToProfile(identity: UserResponse) {
    loginMock.mockResolvedValue(identity)
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(identity)

    const { container } = await loginAs(identity.email, 'password')
    const testUser = userEvent.setup()

    const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }), { timeout: 5000 })
    await testUser.click(accountTrigger)

    const profileLink = await waitFor(() => screen.getByRole('link', { name: 'Perfil' }), { timeout: 5000 })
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
            screen.getByText("Você é o único superusuário, então não pode deixar o cargo. Promova outra pessoa primeiro."),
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

        const confirmButton = await waitFor(() => screen.getByRole('button', { name: 'Sim, deixar o cargo' }))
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
