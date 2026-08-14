import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import { screen, userEvent, waitFor, within, renderApp, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    logoutMock,
    getMeMock,
    getPartnersMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    logoutMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    logout: logoutMock,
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
}))

function user(): AuthUserResponse {
    return {
        id: 'user-1',
        email: 'owner@example.com',
        name: 'Owner',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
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

describe('SignIn flow', () => {
    it('redirects an unauthenticated user to /sign-in', async () => {
        acceptLegalTerms()
        renderApp('/')

        await waitFor(() => expect(document.querySelector('input[type="email"]')).toBeInTheDocument())
    })

    it('logs in successfully and lands on partners', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(user())
        // First getMe() call is the pre-login mount check on /sign-in (must
        // stay unauthenticated or GuestRoute redirects before the form even
        // renders); subsequent calls are AuthProvider re-checking on every
        // route change after login, which must reflect the new session.
        getMeMock.mockResolvedValueOnce(null)
        getMeMock.mockResolvedValue(user())

        await loginAs('owner@example.com', 'password')

        expect(loginMock).toHaveBeenCalledWith({ email: 'owner@example.com', password: 'password' })
        // The page's own heading moved into the top app bar (a <Text>, not a
        // heading role) — scope to the <header> (implicit "banner" role)
        // since "Partners" also appears as a nav link's own label.
        await waitFor(() =>
            expect(within(screen.getByRole('banner')).getByText('Parceiros')).toBeInTheDocument(),
        )
    })

    it('shows an error and stays on /sign-in when login fails', async () => {
        acceptLegalTerms()
        loginMock.mockRejectedValue(new Error('invalid credentials'))
        const testUser = userEvent.setup()
        const { container } = renderApp('/sign-in')

        await waitFor(() => expect(container.querySelector('input[type="email"]')).toBeInTheDocument())
        await testUser.type(container.querySelector('input[type="email"]') as HTMLInputElement, 'owner@example.com')
        await testUser.type(container.querySelector('input[type="password"]') as HTMLInputElement, 'wrong')
        await testUser.click(container.querySelector('button[type="submit"]') as HTMLButtonElement)

        await waitFor(() => expect(loginMock).toHaveBeenCalled())
        expect(container.querySelector('input[type="email"]')).toBeInTheDocument()
    })

    it('logs out from the account panel back to /sign-in', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(user())
        getMeMock.mockResolvedValueOnce(null)
        getMeMock.mockResolvedValue(user())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('owner@example.com', 'password')
        const testUser = userEvent.setup()

        // Only Header's compact trigger mounts an AccountSurface below `lg`
        // (jsdom's default matchMedia stub reports no match); Sidebar's own
        // trigger is unmounted in that regime, not just CSS-hidden — see the
        // comment on Header's isSidebarVisible check for why that matters.
        const accountTrigger = await waitFor(
            () => screen.getByRole('button', { name: 'Conta' }),
            { timeout: 5000 },
        )
        await testUser.click(accountTrigger)
        const signOutBtn = await waitFor(
            () => screen.getByRole('button', { name: 'Sair da conta' }),
            { timeout: 5000 },
        )
        await testUser.click(signOutBtn)

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(() => expect(document.querySelector('input[type="email"]')).toBeInTheDocument())
    })
})
