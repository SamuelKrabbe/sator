import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { ApiError } from '@/lib/api'
import { renderApp, waitFor, acceptLegalTerms } from '@/test/utils'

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
} = vi.hoisted(() => ({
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

// Same requirement as SignIn.test.tsx: Footer's usePartners() calls getPartners()
// on every authenticated mount, so it must be mocked alongside getPartnerByID.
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

// Wraps the real (IndexedDB-backed) deleteAllStandards/deleteAllBrsStandards in a
// spy so the forced-sign-out path can assert they ran, without losing the actual
// cache-clearing behaviour other tests in this suite rely on.
vi.mock('@/features/standards', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/standards')>()
    return {
        ...actual,
        deleteAllStandards: vi.fn(actual.deleteAllStandards),
        deleteAllBrsStandards: vi.fn(actual.deleteAllBrsStandards),
    }
})

import { deleteAllStandards } from '@/features/standards'

function brandWithPartner(): AuthBrandResponse {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        created_at: '',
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
