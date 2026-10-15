import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { ApiError } from '@/lib/api'
import { renderApp, waitFor, acceptLegalTerms, screen, userEvent } from '@/test/utils'

declare const __APP_NAME__: string

vi.mock('@/components/ui/toaster', () => ({
    Toaster: () => null,
}))
vi.mock('@/components/ui/toaster-instance', () => ({
    toaster: { create: vi.fn(), remove: vi.fn(), dismiss: vi.fn() },
}))

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`
const STORAGE_KEY = `${APP_NAMESPACE}:partner_brand`

const {
    navigateMock,
    getPartnerByIDMock,
    getPartnersMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    getMeMock,
    loginMock,
} = vi.hoisted(() => ({
    getMeMock: vi.fn(),
    loginMock: vi.fn(),
    navigateMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('react-router-dom', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useNavigate: () => navigateMock,
}))

// Same requirement as SignIn.test.tsx: Footer reads the seller from useAuth(), which
// AuthProvider fills with getPartnerByID. Nothing calls getPartners any more; it stays mocked so
// the module's shape is complete.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// Only getMe and login are replaced: logout and the refresh wrapper are used across
// the app that renderApp mounts.
vi.mock('@/features/auth/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/auth/api')>()),
    getMe: getMeMock,
    login: loginMock,
}))

// Spies on the real cache clearing rather than replacing it, so other tests keep
// the behaviour.
vi.mock('@/features/standards', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/standards')>()
    return {
        ...actual,
        deleteAllStandards: vi.fn(actual.deleteAllStandards),
        deleteAllBrsStandards: vi.fn(actual.deleteAllBrsStandards),
    }
})

import { deleteAllStandards } from '@/features/standards'

function brandWithPartner(overrides: Partial<AuthBrandResponse> = {}): AuthBrandResponse {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
        created_at: '',
        ...overrides,
    }
}

function seedBrand() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(brandWithPartner()))
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    getCultivarsMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getPartnersMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue([])
    getMeMock.mockResolvedValue(brandWithPartner())
})

describe('AuthProvider partner re-sync', () => {
    it('signs out when the partner-sync call reports the partner is inactive', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'partner_inactive' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
        expect(deleteAllStandards).toHaveBeenCalled()
    })

    it('does not sign out when the partner sync fails for any other reason', async () => {
        acceptLegalTerms()
        seedBrand()
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        getPartnerByIDMock.mockRejectedValue(new TypeError('Failed to fetch'))

        renderApp('/')

        await waitFor(() => expect(consoleErrorSpy).toHaveBeenCalled())
        expect(navigateMock).not.toHaveBeenCalled()
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

        consoleErrorSpy.mockRestore()
    })
})

// The refresh token is already dead server-side when this arrives; without it the
// user keeps working for the rest of the access token's life.
describe('AuthProvider session revocation', () => {
    it('signs out when the server revokes this brand\'s sessions', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/', { revokedAt: Date.now() })

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    // revokedAt only ever moves forward, so a second sign-in in the same page sees
    // the same stale timestamp. Signing out again would lock the brand out of its
    // own code until a full reload.
    it('lets the brand sign in again while the revoke timestamp still stands', async () => {
        acceptLegalTerms()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        loginMock.mockResolvedValue(brandWithPartner())

        const user = userEvent.setup()
        renderApp('/sign-in', { revokedAt: Date.now() })

        // Zag's auto-advance drops characters under jsdom, so each cell is typed alone.
        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard('1234'[i])
        }

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/'))
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', {
            state: { reason: 'sessions_revoked' },
        })
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    })

    // The SSE frame only reaches a live stream. A phone that was backgrounded or
    // offline through the revoke hears nothing, so the 403 is the real kick.
    it('signs out when a call reports the sessions were revoked', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('signs out when the partner sync reports the sessions were revoked', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    // An offline-first client can sit for hours making no request at all, so
    // returning to the foreground has to ask the server whether it still exists.
    it('re-checks the session when the app returns to the foreground', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/')
        await waitFor(() => expect(getMeMock).toHaveBeenCalledTimes(1))

        getMeMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
        document.dispatchEvent(new Event('visibilitychange'))

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
    })

    it('does nothing when no revocation has arrived', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/')

        await waitFor(() => expect(getPartnerByIDMock).toHaveBeenCalled())
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', {
            state: { reason: 'sessions_revoked' },
        })
    })
})

describe('AuthProvider session refresh', () => {
    it('refreshes the cached brand on boot, so a licence flip cannot ossify at login', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockResolvedValue(brandWithPartner({ can_sell_brs: true }))

        renderApp('/')

        await waitFor(() => expect(getMeMock).toHaveBeenCalled())
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).can_sell_brs).toBe(true),
        )
    })

    it('keeps the cached brand usable when the refresh fails offline', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        getMeMock.mockRejectedValue(new TypeError('Failed to fetch'))

        renderApp('/')

        await waitFor(() => expect(consoleWarnSpy).toHaveBeenCalled())
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', expect.anything())
        consoleWarnSpy.mockRestore()
    })
})
