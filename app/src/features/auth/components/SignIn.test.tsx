import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { screen, userEvent, waitFor, renderApp, loginAs, acceptLegalTerms } from '@/test/utils'

const { loginMock, logoutMock, getPartnerByIDMock, getPartnersMock, getCultivarsMock, getCultivarsWithDetailsMock, getStandardsMock } = vi.hoisted(() => ({
    loginMock: vi.fn(),
    logoutMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    logout: logoutMock,
}))

// Footer (always rendered in the authenticated Layout) calls usePartners(),
// which calls getPartners() on mount — must be mocked alongside
// getPartnerByID or every authenticated render throws.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

// CultivarsProvider bootstraps unconditionally on mount for every render, sign-in
// page included, so these must always be mocked or the provider's background
// sync throws against a real (unmocked) fetch.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// The calculator (the "/" landing route once authenticated) bootstraps
// standards unconditionally on mount too — same requirement as cultivars
// above, or its background sync throws against a real fetch.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // Empty partner_id keeps AuthProvider's partner-sync effect a no-op
        // (it early-returns on a falsy partner_id), so this test doesn't also
        // need to mock getPartnerByID's resolved value.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        created_at: '',
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getCultivarsMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getPartnerByIDMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue([])
})

describe('SignIn flow', () => {
    it('redirects an unauthenticated user to /sign-in', async () => {
        acceptLegalTerms()
        renderApp('/')

        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
    })

    it('logs in successfully and lands on the calculator', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        expect(loginMock).toHaveBeenCalledWith({ code: 'ABCD' })
        // DesktopNav (which has text labels) is responsive-hidden at jsdom's
        // default viewport-less "base" breakpoint; MobileNav's links are
        // icon-only with no accessible name. `hidden: true` bypasses RTL's
        // CSS-visibility filtering, which is meaningless without a real viewport.
        await waitFor(() =>
            expect(screen.getByRole('link', { name: 'Calcuradora', hidden: true })).toBeInTheDocument(),
        )
    })

    it('shows an error and stays on /sign-in when login fails', async () => {
        acceptLegalTerms()
        loginMock.mockRejectedValue(new Error('invalid code'))
        const user = userEvent.setup()
        renderApp('/sign-in')

        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        const chars = 'WXYZ'
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard(chars[i])
        }

        await waitFor(() => expect(loginMock).toHaveBeenCalled())
        expect(screen.getAllByRole('textbox')).toHaveLength(4)
    })

    it('logs out from the profile page back to /sign-in', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('ABCD')
        const user = userEvent.setup()

        // Layout (nav included) mounts a beat after loginAs's own wait
        // condition (pin cells gone) is satisfied, so the nav link needs its
        // own wait rather than an immediate getByRole.
        const profileLink = await waitFor(() => screen.getByRole('link', { name: 'Perfil', hidden: true }))
        await user.click(profileLink)
        await user.click(screen.getByRole('button', { name: 'Sign Out' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
    })
})
