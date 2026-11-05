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
        // A primeira chamada fica sem autenticação, senão o GuestRoute redireciona antes de o formulário
        // renderizar; as seguintes refletem a sessão nova.
        getMeMock.mockResolvedValueOnce(null)
        getMeMock.mockResolvedValue(user())

        await loginAs('owner@example.com', 'password')

        expect(loginMock).toHaveBeenCalledWith({ email: 'owner@example.com', password: 'password' })
        // O título da página fica na app bar como texto, então a busca se limita ao banner: a mesma
        // palavra também é rótulo de link de navegação.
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

        // Abaixo de lg só o trigger do Header monta um AccountSurface; o da Sidebar está desmontado,
        // não só oculto.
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
